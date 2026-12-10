import * as XLSX from "xlsx";
import type { AnyAsset, PersonnelJabatan, PersonnelRecord } from "@/types/ibpr";

export type CertUrgency = "expired" | "critical" | "warning" | "valid" | "none";

export interface CertExpiryInfo {
  label: string;
  noSertifikat: string;
  expiryDate: string;
  daysLeft: number | null;
  urgency: CertUrgency;
}

export function parseDateFlexible(raw: string | number | undefined | null): Date | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 20000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const s = String(raw).trim();
  if (!s || s === "-" || s === "00.00.0000") return null;

  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s.slice(0, 10) + "T00:00:00");
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const dd = Number(dmy[1]);
    const mm = Number(dmy[2]);
    const yyyy = Number(dmy[3]);
    const d = new Date(yyyy, mm - 1, dd);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function formatIsoDate(raw: string | number | undefined | null): string {
  const d = parseDateFlexible(raw);
  if (!d) return raw ? String(raw).trim() : "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getSoonestCertExpiry(
  person: PersonnelRecord,
  refDate: Date = new Date()
): CertExpiryInfo {
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const candidates: Array<{ label: string; no: string; rawDate?: string }> = [
    {
      label: "Sertifikasi Utama",
      no: person.noSertifikat,
      rawDate: person.masaBerlakuSertifikat,
    },
    {
      label: "Sertifikat Pemeriksa",
      no: person.noSertifikatPemeriksa || "-",
      rawDate: person.masaBerlakuPemeriksa,
    },
    {
      label: "Sertifikat Perawat",
      no: person.noSertifikatPerawat || "-",
      rawDate: person.masaBerlakuPerawat,
    },
    {
      label: "Sertifikat ASP",
      no: person.noSertifikatAsp || "-",
      rawDate: person.masaBerlakuAsp,
    },
    {
      label: "Sertifikat DJKA 2 (PMP)",
      no: person.noSertifikatDjka2 || "-",
      rawDate: person.masaBerlakuDjka2,
    },
  ];

  let best: { label: string; no: string; dateStr: string; daysLeft: number } | null = null;
  for (const c of candidates) {
    const d = parseDateFlexible(c.rawDate);
    if (!d) continue;
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const daysLeft = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (!best || daysLeft < best.daysLeft) {
      best = {
        label: c.label,
        no: c.no || "-",
        dateStr: formatIsoDate(c.rawDate),
        daysLeft,
      };
    }
  }

  if (!best) {
    return {
      label: "Belum Ada Sertifikat",
      noSertifikat: person.noSertifikat || "-",
      expiryDate: person.masaBerlakuSertifikat || "-",
      daysLeft: null,
      urgency: "none",
    };
  }

  let urgency: CertUrgency = "valid";
  if (best.daysLeft < 0) urgency = "expired";
  else if (best.daysLeft <= 30) urgency = "critical";
  else if (best.daysLeft <= 90) urgency = "warning";

  return {
    label: best.label,
    noSertifikat: best.no,
    expiryDate: best.dateStr,
    daysLeft: best.daysLeft,
    urgency,
  };
}

export function deriveCertStatus(person: PersonnelRecord): PersonnelRecord["statusSertifikasi"] {
  const info = getSoonestCertExpiry(person);
  if (info.urgency === "expired") return "Expired";
  if (info.urgency === "critical" || info.urgency === "warning") return "Hampir Habis";
  if (info.urgency === "valid") return "Valid";
  return "Belum Ada";
}

export type RetirementUrgency = "retired" | "critical" | "warning" | "normal" | "none";

export interface RetirementInfo {
  retirementDate: string;
  daysLeft: number | null;
  monthsLeft: number | null;
  urgency: RetirementUrgency;
}

export function getRetirementStatus(
  person: PersonnelRecord,
  refDate: Date = new Date()
): RetirementInfo {
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  let raw = person.tmtPensiun;
  if (!raw && person.tahunPensiun && /^\d{4}$/.test(person.tahunPensiun.trim())) {
    raw = `${person.tahunPensiun.trim()}-12-31`;
  }
  const d = parseDateFlexible(raw);
  if (!d) {
    return {
      retirementDate: person.tmtPensiun || person.tahunPensiun || "-",
      daysLeft: null,
      monthsLeft: null,
      urgency: "none",
    };
  }
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysLeft = Math.round((target.getTime() - today.getTime()) / 86400000);
  const monthsLeft = Math.max(0, Math.round(daysLeft / 30.44));
  let urgency: RetirementUrgency = "normal";
  if (daysLeft < 0) urgency = "retired";
  else if (daysLeft <= 180) urgency = "critical"; // <= 6 bulan
  else if (daysLeft <= 365) urgency = "warning"; // <= 12 bulan

  return {
    retirementDate: formatIsoDate(raw),
    daysLeft,
    monthsLeft,
    urgency,
  };
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") {
      return String(row[k]).trim();
    }
  }
  return "";
}

export function parseTemplateSdmRows(
  rows: Record<string, unknown>[],
  allAssets: AnyAsset[]
): PersonnelRecord[] {
  const result: PersonnelRecord[] = [];
  const assetById = new Map(allAssets.map((a) => [a.id.toUpperCase(), a]));

  rows.forEach((r, idx) => {
    const nama = pickField(r, ["NAMA", "Nama", "nama"]);
    if (!nama) return;

    const nipp = pickField(r, ["NIPP", "nipp"]) || `TMP-${Date.now()}-${idx}`;
    const jabRaw = pickField(r, ["JABATAN", "Jabatan", "jabatan", "JABATAN 2"]).toUpperCase();
    let jabatan: PersonnelJabatan = "PJL";
    if (jabRaw.includes("PPKA")) jabatan = "PPKA";
    else if (jabRaw.includes("LANGSIR")) jabatan = "Petugas Langsir";
    else if (jabRaw.includes("PJL") || jabRaw.includes("PERLINTASAN")) jabatan = "PJL";

    const kedudukan = pickField(r, ["KEDUDUKAN", "Kedudukan", "LOKASI", "Lokasi", "lokasi"]);
    const wilayah = pickField(r, ["WILAYAH", "Wilayah", "wilayah", "DAOP", "Daop"]);
    const rawAssetId = pickField(r, ["ID ASET", "ID_ASET", "assetId"]);

    const matchedAsset =
      (rawAssetId && assetById.get(rawAssetId.toUpperCase())) ||
      allAssets.find(
        (a) =>
          kedudukan &&
          (a.name.toLowerCase().includes(kedudukan.toLowerCase()) ||
            kedudukan.toLowerCase().includes(a.name.toLowerCase()))
      );

    const pyGroup = pickField(r, ["PY GROUP", "pyGroup", "STATUS KEPEGAWAIAN", "statusKepegawaian"]);
    const statusKepegawaian: "Organik" | "Non Organik" = pyGroup.toLowerCase().includes("non")
      ? "Non Organik"
      : "Organik";

    const rawMasaBerlaku =
      r["MASA BERLAKU"] ??
      r["masaBerlakuSertifikat"] ??
      r["MASA BERLAKU SERTIFIKAT PEMERIKSA"] ??
      r["MASA BERLAKU (2)"];
    const masaBerlakuSertifikat = formatIsoDate(
      rawMasaBerlaku as string | number | undefined
    );

    const noSertifikat =
      pickField(r, [
        "NO SERTIFIKAT",
        "noSertifikat",
        "NO SERTIFIKAT PEMERIKSA",
        "NO SERTIFIKAT DIKLAT DASAR",
      ]) || "-";

    const statusRaw = pickField(r, ["STATUS", "statusAktif"]).toLowerCase();
    let statusAktif: PersonnelRecord["statusAktif"] = "Aktif";
    if (statusRaw.includes("cuti")) statusAktif = "Cuti";
    else if (statusRaw.includes("diklat")) statusAktif = "Diklat";
    else if (statusRaw.includes("non")) statusAktif = "Non Aktif";

    const record: PersonnelRecord = {
      id: pickField(r, ["id"]) || `PER-${nipp.replace(/\s+/g, "")}`,
      nipp,
      nama,
      jabatan,
      assetId: matchedAsset?.id || rawAssetId || "ST-THN",
      lokasi: matchedAsset?.name || kedudukan || "-",
      wilayah: wilayah || matchedAsset?.daop || "-",
      kedudukan: kedudukan || matchedAsset?.name || "-",
      pyGroup: pyGroup || statusKepegawaian,
      unitCode: pickField(r, ["UNIT CODE", "unitCode"]),
      statusKepegawaian,
      tmtBekerja: formatIsoDate(r["TMT BEKERJA"] as string | number | undefined),
      tmtJabatan: formatIsoDate(r["TMT JABATAN"] as string | number | undefined),
      tmtPensiun: formatIsoDate(r["TMT PENSIUN"] as string | number | undefined),
      tahunPensiun: pickField(r, ["TAHUN PENSIUN", "tahunPensiun"]),
      ijazah: pickField(r, ["IJAZAH", "ijazah"]),
      noSertifikat,
      masaBerlakuSertifikat,
      sertifikasiDimiliki: pickField(r, ["SERTIFIKASI YANG DIMILIKI", "sertifikasiDimiliki"]),
      sertifikasiStandar: pickField(r, [
        "SERTIFIKASI STANDAR SESUAI JABATAN",
        "sertifikasiStandar",
      ]),
      kesesuaianSertifikasi: pickField(r, [
        "KESESUAIAN SERTIFIKASI BERDASARKAN JABATAN",
        "kesesuaianSertifikasi",
      ]),
      statusSertifikasi: "Valid",
      pengajuanSelanjutnya: pickField(r, [
        "PENGAJUAN SERTIFIKASI SELANJUTNYA",
        "pengajuanSelanjutnya",
      ]),
      noSertifikatPemeriksa: pickField(r, ["NO SERTIFIKAT PEMERIKSA"]),
      masaBerlakuPemeriksa: formatIsoDate(
        r["MASA BERLAKU SERTIFIKAT PEMERIKSA"] as string | number | undefined
      ),
      noSertifikatPerawat: pickField(r, ["NO SERTIFIKAT PERAWAT"]),
      masaBerlakuPerawat: formatIsoDate(
        r["MASA BERLAKU SERTIFIKAT PERAWAT"] as string | number | undefined
      ),
      noSertifikatAsp: pickField(r, ["NO SERTIFIKAT ASP"]),
      masaBerlakuAsp: formatIsoDate(
        r["MASA BERLAKU SERTIFIKAT ASP"] as string | number | undefined
      ),
      noSertifikatDjka2: pickField(r, ["NO SERTIFIKAT DJKA 2 (PMP)"]),
      masaBerlakuDjka2: formatIsoDate(r["MASA BERLAKU (2)"] as string | number | undefined),
      statusAktif,
    };

    record.statusSertifikasi = deriveCertStatus(record);
    result.push(record);
  });

  return result;
}

export const TEMPLATE_SDM_JJ_HEADERS = [
  "NO",
  "KEDUDUKAN",
  "WILAYAH",
  "NIPP",
  "NAMA",
  "PY GROUP",
  "JABATAN",
  "TMT BEKERJA",
  "TMT JABATAN",
  "TMT PENSIUN",
  "TAHUN PENSIUN",
  "IJAZAH",
  "UNIT CODE",
  "NO SERTIFIKAT PEMERIKSA",
  "MASA BERLAKU SERTIFIKAT PEMERIKSA",
  "NO SERTIFIKAT PERAWAT",
  "MASA BERLAKU SERTIFIKAT PERAWAT",
  "NO SERTIFIKAT ASP",
  "MASA BERLAKU SERTIFIKAT ASP",
  "NO SERTIFIKAT",
  "MASA BERLAKU",
  "SERTIFIKASI YANG DIMILIKI",
  "SERTIFIKASI STANDAR SESUAI JABATAN",
  "KESESUAIAN SERTIFIKASI BERDASARKAN JABATAN",
  "STATUS SERTIFIKASI",
  "PENGAJUAN SERTIFIKASI SELANJUTNYA",
  "NO SERTIFIKAT DJKA 2 (PMP)",
  "MASA BERLAKU (2)",
  "STATUS",
];

export function exportTemplateSdmWorkbook(
  records: PersonnelRecord[],
  filename = "Template_SDM_JJ_Export.xlsx"
) {
  const sourceRows =
    records.length > 0
      ? records
      : [
          {
            id: "SAMPLE",
            nipp: "54321",
            nama: "Contoh Nama Personel",
            jabatan: "PJL" as PersonnelJabatan,
            assetId: "ST-THN",
            lokasi: "Stasiun TARAHAN",
            kedudukan: "Stasiun TARAHAN",
            wilayah: "DIVRE IV TANJUNGKARANG",
            statusKepegawaian: "Organik" as const,
            pyGroup: "Organik",
            noSertifikat: "DJKA-PJL-2025-001",
            masaBerlakuSertifikat: "2027-02-15",
            sertifikasiDimiliki: "PJL Tingkat Dasar",
            sertifikasiStandar: "Sertifikat Kecakapan PJL",
            kesesuaianSertifikasi: "Sesuai",
            statusSertifikasi: "Hampir Habis" as const,
            statusAktif: "Aktif" as const,
          },
        ];

  const sheetData = sourceRows.map((p, idx) => ({
    NO: idx + 1,
    KEDUDUKAN: p.kedudukan || p.lokasi,
    WILAYAH: p.wilayah,
    NIPP: p.nipp,
    NAMA: p.nama,
    "PY GROUP": p.pyGroup || p.statusKepegawaian,
    JABATAN: p.jabatan,
    "TMT BEKERJA": p.tmtBekerja || "",
    "TMT JABATAN": p.tmtJabatan || "",
    "TMT PENSIUN": p.tmtPensiun || "",
    "TAHUN PENSIUN": p.tahunPensiun || "",
    IJAZAH: p.ijazah || "",
    "UNIT CODE": p.unitCode || p.assetId,
    "NO SERTIFIKAT PEMERIKSA": p.noSertifikatPemeriksa || "",
    "MASA BERLAKU SERTIFIKAT PEMERIKSA": p.masaBerlakuPemeriksa || "",
    "NO SERTIFIKAT PERAWAT": p.noSertifikatPerawat || "",
    "MASA BERLAKU SERTIFIKAT PERAWAT": p.masaBerlakuPerawat || "",
    "NO SERTIFIKAT ASP": p.noSertifikatAsp || "",
    "MASA BERLAKU SERTIFIKAT ASP": p.masaBerlakuAsp || "",
    "NO SERTIFIKAT": p.noSertifikat,
    "MASA BERLAKU": p.masaBerlakuSertifikat,
    "SERTIFIKASI YANG DIMILIKI": p.sertifikasiDimiliki || "",
    "SERTIFIKASI STANDAR SESUAI JABATAN": p.sertifikasiStandar || "",
    "KESESUAIAN SERTIFIKASI BERDASARKAN JABATAN": p.kesesuaianSertifikasi || "",
    "STATUS SERTIFIKASI": p.statusSertifikasi,
    "PENGAJUAN SERTIFIKASI SELANJUTNYA": p.pengajuanSelanjutnya || "",
    "NO SERTIFIKAT DJKA 2 (PMP)": p.noSertifikatDjka2 || "",
    "MASA BERLAKU (2)": p.masaBerlakuDjka2 || "",
    STATUS: p.statusAktif,
  }));

  const ws = XLSX.utils.json_to_sheet(sheetData, { header: TEMPLATE_SDM_JJ_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Template SDM JJ");
  XLSX.writeFile(wb, filename);
}
