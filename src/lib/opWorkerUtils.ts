import * as XLSX from "xlsx";
import type {
  AnyAsset,
  PersonnelJabatan,
  PersonnelRecord,
  TemuanStasiunItem,
} from "@/types/ibpr";
import { deriveCertStatus, formatIsoDate } from "@/lib/certification";
import { normalizeDaop } from "@/lib/risk";

export const DATA_PEKERJA_OP_HEADERS = [
  "NIPP",
  "NAMA",
  "TEMPAT LAHIR",
  "TANGGAL LAHIR",
  "TMT KERJA",
  "TMT ORGANIK",
  "PERSONNEL AREA",
  "POSISI",
  "KEDUDUKAN",
  "ABBR. ORG",
  "ABBR. KORSA",
  "KORSA TEXT",
  "PY GROUP",
  "JOB GROUP",
  "TMT JABATAN",
  "JENIS KELAMIN",
  "STATUS NIKAH",
  "EMP. SUBGROUP",
  "TMT PENSIUN",
  "PEND. DIAKUI",
  "JURUSAN",
  "TGL LULUS",
  "SEKOLAH/PT",
  "NO TELEPON",
  "ALAMAT",
];

function mapPosisi(posisi: string): PersonnelJabatan {
  const u = posisi.toUpperCase();
  if (u.includes("PPKA") || u.includes("PENGATUR PERJALANAN")) return "PPKA";
  if (u.includes("LANGSIR") || u.includes("PLR")) return "Petugas Langsir";
  if (u.includes("PJL") || u.includes("PENJAGA JALAN") || u.includes("PERLINTASAN")) return "PJL";
  return posisi ? posisi.slice(0, 32) : "Operasional";
}

export function parseDataPekerjaOpRows(
  rows: Record<string, unknown>[],
  allAssets: AnyAsset[],
  existingRoster: PersonnelRecord[] = []
): PersonnelRecord[] {
  const existingMap = new Map(existingRoster.map((p) => [p.nipp, p]));
  const result: PersonnelRecord[] = [];

  for (const r of rows) {
    const nipp = String(r.NIPP || r.nipp || "").trim();
    const nama = String(r.NAMA || r.Nama || r.nama || "").trim();
    if (!nipp || !nama) continue;

    const posisi = String(r.POSISI || r.JABATAN || r.jabatan || "").trim();
    const kedudukan = String(r.KEDUDUKAN || r.kedudukan || "").trim();
    const area = String(r["PERSONNEL AREA"] || r.WILAYAH || r.wilayah || "").trim();
    const korsa = String(r["KORSA TEXT"] || r["ABBR. KORSA"] || "").trim();
    const daop = normalizeDaop(area || korsa || kedudukan);

    const kedLower = kedudukan.toLowerCase();
    const matchedAsset =
      (kedLower.length >= 3 &&
        allAssets.find((a) => {
          const nm = a.name.toLowerCase().replace(/^stasiun\s+/i, "");
          return nm === kedLower || nm.includes(kedLower) || kedLower.includes(nm);
        })) ||
      allAssets.find(
        (a) =>
          (posisi && a.name.toLowerCase().includes(posisi.toLowerCase())) ||
          (korsa && a.name.toLowerCase().includes(korsa.toLowerCase()))
      );

    const prev = existingMap.get(nipp);
    let mutasiStatus: PersonnelRecord["mutasiStatus"] = "Tetap";
    let mutasiKeterangan = prev?.mutasiKeterangan || "Terdaftar pada periode terkini";
    let prevPosisi = prev?.prevPosisi;
    let prevArea = prev?.prevArea;
    let prevKedudukan = prev?.prevKedudukan;
    if (!prev) {
      mutasiStatus = "Baru";
      mutasiKeterangan = "Personel baru ditambahkan";
    } else if (
      (prev.posisiAsli && posisi && prev.posisiAsli !== posisi) ||
      (prev.personnelArea && area && prev.personnelArea !== area) ||
      (prev.kedudukan && kedudukan && prev.kedudukan !== kedudukan)
    ) {
      mutasiStatus = "Mutasi/Rotasi";
      prevPosisi = prev.posisiAsli || prev.jabatan;
      prevArea = prev.personnelArea || prev.wilayah;
      prevKedudukan = prev.kedudukan || prev.lokasi;
      mutasiKeterangan = `Sebelumnya: ${prevPosisi} (${prevKedudukan || prevArea}) -> Baru: ${posisi} (${kedudukan || area})`;
    }

    const empSub = String(r["EMP. SUBGROUP"] || r["PY GROUP"] || "").trim();
    const statusKepegawaian: "Organik" | "Non Organik" = empSub.toLowerCase().includes("non")
      ? "Non Organik"
      : "Organik";

    const tmtPensiun = formatIsoDate(r["TMT PENSIUN"] as string | number | undefined);
    const rec: PersonnelRecord = {
      id: `PER-${nipp}`,
      nipp,
      nama,
      jabatan: mapPosisi(posisi),
      posisiAsli: posisi,
      personnelArea: area,
      abbrOrg: String(r["ABBR. ORG"] || "").trim(),
      abbrKorsa: String(r["ABBR. KORSA"] || "").trim(),
      korsaText: korsa,
      pyGroup: String(r["PY GROUP"] ?? "").trim(),
      jobGroup: String(r["JOB GROUP"] || "").trim(),
      empSubgroup: empSub,
      tempatLahir: String(r["TEMPAT LAHIR"] || "").trim(),
      tanggalLahir: formatIsoDate(r["TANGGAL LAHIR"] as string | number | undefined),
      tmtBekerja: formatIsoDate(r["TMT KERJA"] as string | number | undefined),
      tmtOrganik: formatIsoDate(r["TMT ORGANIK"] as string | number | undefined),
      tmtJabatan: formatIsoDate(r["TMT JABATAN"] as string | number | undefined),
      tmtPensiun,
      tahunPensiun: tmtPensiun ? tmtPensiun.slice(0, 4) : "",
      ijazah: String(r["PEND. DIAKUI"] || r.IJAZAH || "").trim(),
      jurusan: String(r.JURUSAN || "").trim(),
      tglLulus: formatIsoDate(r["TGL LULUS"] as string | number | undefined),
      sekolah: String(r["SEKOLAH/PT"] || "").trim(),
      noTelepon: String(r["NO TELEPON"] || "").trim(),
      alamat: String(r.ALAMAT || "").trim(),
      assetId: matchedAsset?.id || prev?.assetId || "",
      lokasi: matchedAsset?.name || kedudukan || area || korsa || "-",
      kedudukan: kedudukan || area || korsa || "-",
      wilayah: daop,
      statusKepegawaian,
      noSertifikat: String(r["NO SERTIFIKAT"] || prev?.noSertifikat || "-").trim(),
      masaBerlakuSertifikat:
        formatIsoDate(r["MASA BERLAKU"] as string | number | undefined) ||
        prev?.masaBerlakuSertifikat ||
        "",
      statusSertifikasi: "Valid",
      statusAktif: "Aktif",
      mutasiStatus,
      mutasiKeterangan,
      prevPosisi,
      prevArea,
      prevKedudukan,
      mandatoryCount: prev?.mandatoryCount || 0,
      nonMandatoryCount: prev?.nonMandatoryCount || 0,
      recentTrainings: prev?.recentTrainings || [],
    };
    rec.statusSertifikasi = deriveCertStatus(rec);
    result.push(rec);
  }
  return result;
}

export function exportDataPekerjaOpWorkbook(
  records: PersonnelRecord[],
  filename = "Data_Pekerja_OP_Export.xlsx"
) {
  const source =
    records.length > 0
      ? records
      : [
          {
            id: "SAMPLE",
            nipp: "54321",
            nama: "Contoh Pekerja OP",
            jabatan: "PPKA",
            posisiAsli: "PPKA Stasiun Tarahan",
            personnelArea: "Divre IV Tanjungkarang",
            abbrOrg: "OP",
            abbrKorsa: "OP IV",
            korsaText: "Operasi Divre IV",
            pyGroup: "14",
            jobGroup: "Pegawai Operasi",
            empSubgroup: "Pelaksana",
            assetId: "ST-THN-150",
            lokasi: "Stasiun TARAHAN",
            wilayah: "DIVRE IV TANJUNGKARANG",
            statusKepegawaian: "Organik" as const,
            noSertifikat: "-",
            masaBerlakuSertifikat: "",
            statusSertifikasi: "Belum Ada" as const,
            statusAktif: "Aktif" as const,
          },
        ];

  const rows = source.map((p) => ({
    NIPP: p.nipp,
    NAMA: p.nama,
    "TEMPAT LAHIR": p.tempatLahir || "",
    "TANGGAL LAHIR": p.tanggalLahir || "",
    "TMT KERJA": p.tmtBekerja || "",
    "TMT ORGANIK": p.tmtOrganik || "",
    "PERSONNEL AREA": p.personnelArea || p.wilayah,
    POSISI: p.posisiAsli || p.jabatan,
    KEDUDUKAN: p.kedudukan || "",
    "ABBR. ORG": p.abbrOrg || "",
    "ABBR. KORSA": p.abbrKorsa || "",
    "KORSA TEXT": p.korsaText || "",
    "PY GROUP": p.pyGroup || "",
    "JOB GROUP": p.jobGroup || "",
    "TMT JABATAN": p.tmtJabatan || "",
    "JENIS KELAMIN": "",
    "STATUS NIKAH": "",
    "EMP. SUBGROUP": p.empSubgroup || p.statusKepegawaian,
    "TMT PENSIUN": p.tmtPensiun || "",
    "PEND. DIAKUI": p.ijazah || "",
    JURUSAN: p.jurusan || "",
    "TGL LULUS": p.tglLulus || "",
    "SEKOLAH/PT": p.sekolah || "",
    "NO TELEPON": p.noTelepon || "",
    ALAMAT: p.alamat || "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: DATA_PEKERJA_OP_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data Pekerja");
  XLSX.writeFile(wb, filename);
}

export const TEMUAN_STASIUN_HEADERS = [
  "NO",
  "DAOP/DIVRE",
  "QC",
  "STASIUN",
  "TANGGAL TEMUAN",
  "KATEGORI",
  "TEMUAN",
  "TANGGAL TL",
  "DETAIL TL",
  "LINK DOKUMENTASI",
  "STATUS",
];

export function parseTemuanStasiunRows(
  rows: Record<string, unknown>[],
  allAssets: AnyAsset[],
  sourceName = "Import Excel/Sheets"
): TemuanStasiunItem[] {
  const stAssets = allAssets.filter((a) => a.type === "stasiun");
  const result: TemuanStasiunItem[] = [];

  rows.forEach((r, idx) => {
    const temuan = String(r.TEMUAN || r.temuan || "").trim();
    if (!temuan) return;
    const daop = normalizeDaop(String(r["DAOP/DIVRE"] || r.daop || ""));
    const stRaw = String(r.STASIUN || r.stasiunName || "").trim();
    const matched = stAssets.find(
      (s) =>
        s.name.toLowerCase() === stRaw.toLowerCase() ||
        s.name.toLowerCase().includes(stRaw.toLowerCase())
    );
    const stRawUpper = String(r.STATUS || r.status || "OPEN").toUpperCase();

    result.push({
      id: String(r.id || `TMN-${Date.now()}-${idx + 1}`),
      no: String(r.NO || r.no || idx + 1),
      daop,
      qc: String(r.QC || r.qc || "-").trim(),
      stasiunName: matched?.name || stRaw || "-",
      assetId: matched?.id || String(r.assetId || ""),
      tanggalTemuan: formatIsoDate(r["TANGGAL TEMUAN"] as string | number | undefined) || "-",
      kategori: String(r.KATEGORI || r.kategori || "Operasional").trim(),
      temuan,
      tanggalTl: formatIsoDate(r["TANGGAL TL"] as string | number | undefined) || "-",
      detailTl: String(r["DETAIL TL"] || r.detailTl || "-").trim(),
      linkDokumentasi: String(r["LINK DOKUMENTASI"] || r.linkDokumentasi || "").trim(),
      status: stRawUpper.includes("CLOSE") ? "CLOSE" : "OPEN",
      source: sourceName,
    });
  });

  return result;
}

export function exportTemuanStasiunWorkbook(
  items: TemuanStasiunItem[],
  filename = "Temuan_Stasiun_Export.xlsx"
) {
  const src =
    items.length > 0
      ? items
      : [
          {
            id: "SAMPLE",
            no: "1",
            daop: "DIVRE IV TANJUNGKARANG",
            qc: "IV.A",
            stasiunName: "Stasiun TARAHAN",
            assetId: "ST-THN-150",
            tanggalTemuan: "2026-12-01",
            kategori: "Administratif",
            temuan: "Contoh temuan rampcheck / cek lintas stasiun",
            tanggalTl: "2026-12-05",
            detailTl: "Sudah dilakukan pembinaan & perbaikan administrasi",
            linkDokumentasi: "",
            status: "CLOSE" as const,
          },
        ];

  const rows = src.map((t, idx) => ({
    NO: t.no || String(idx + 1),
    "DAOP/DIVRE": t.daop,
    QC: t.qc,
    STASIUN: t.stasiunName,
    "TANGGAL TEMUAN": t.tanggalTemuan,
    KATEGORI: t.kategori,
    TEMUAN: t.temuan,
    "TANGGAL TL": t.tanggalTl,
    "DETAIL TL": t.detailTl,
    "LINK DOKUMENTASI": t.linkDokumentasi,
    STATUS: t.status,
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: TEMUAN_STASIUN_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Temuan Stasiun");
  XLSX.writeFile(wb, filename);
}
