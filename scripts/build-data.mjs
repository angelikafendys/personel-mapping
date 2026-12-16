import fs from "fs";
import path from "path";
import XLSX from "xlsx";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "Data");
const DEPLOY_DIR = path.join(DATA_DIR, "deploy");
const OUT_DIR = path.join(ROOT, "public", "data");

fs.mkdirSync(OUT_DIR, { recursive: true });

function isValidIndonesiaCoord(lat, lon) {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -11.5 &&
    lat <= 6.5 &&
    lon >= 94.5 &&
    lon <= 141.5 &&
    !(Math.abs(lat) < 0.01 && Math.abs(lon) < 0.01)
  );
}

function toNum(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const cleaned = v.replace(",", ".").trim();
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function normalizeDaop(raw) {
  if (!raw) return "LAINNYA";
  const u = String(raw).toUpperCase().replace(/\s+/g, " ").trim();
  if (u.includes("DAOP 1") || u.includes("DAOP I ") || u === "D1" || u.includes("JAKARTA")) return "DAOP 1 JAKARTA";
  if (u.includes("DAOP 2") || u.includes("DAOP II") || u === "D2" || u.includes("BANDUNG")) return "DAOP 2 BANDUNG";
  if (u.includes("DAOP 3") || u.includes("DAOP III") || u === "D3" || u.includes("CIREBON")) return "DAOP 3 CIREBON";
  if (u.includes("DAOP 4") || u.includes("DAOP IV") || u === "D4" || u.includes("SEMARANG")) return "DAOP 4 SEMARANG";
  if (u.includes("DAOP 5") || u.includes("DAOP V") || u === "D5" || u.includes("PURWOKERTO")) return "DAOP 5 PURWOKERTO";
  if (u.includes("DAOP 6") || u.includes("DAOP VI") || u === "D6" || u.includes("YOGYAKARTA")) return "DAOP 6 YOGYAKARTA";
  if (u.includes("DAOP 7") || u.includes("DAOP VII") || u === "D7" || u.includes("MADIUN")) return "DAOP 7 MADIUN";
  if (u.includes("DAOP 8") || u.includes("DAOP VIII") || u === "D8" || u.includes("SURABAYA")) return "DAOP 8 SURABAYA";
  if (u.includes("DAOP 9") || u.includes("DAOP IX") || u === "D9" || u.includes("JEMBER")) return "DAOP 9 JEMBER";
  if (u.includes("DIVRE 1") || u.includes("DIVRE I ") || u.endsWith("DIVRE I") || u.includes("SUMATERA UTARA") || u.includes("MEDAN")) return "DIVRE I SUMATERA UTARA";
  if (u.includes("DIVRE 2") || u.includes("DIVRE II") || u.includes("SUMATERA BARAT") || u.includes("PADANG")) return "DIVRE II SUMATERA BARAT";
  if (u.includes("DIVRE 3") || u.includes("DIVRE III") || u.includes("PALEMBANG") || u.includes("LAHAT")) return "DIVRE III PALEMBANG";
  if (u.includes("DIVRE 4") || u.includes("DIVRE IV") || u.includes("TANJUNGKARANG") || u.includes("TANJUNG KARANG") || u.includes("TARAHAN")) return "DIVRE IV TANJUNGKARANG";
  return u;
}

function classifyIbprScore(score) {
  if (score >= 16) return "Ekstrem";
  if (score >= 10) return "Tinggi";
  if (score >= 5) return "Sedang";
  return "Rendah";
}

function parseExcelDate(val) {
  if (val === undefined || val === null || val === "") return "";
  if (typeof val === "number" && Number.isFinite(val) && val > 20000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const s = String(val).trim();
  if (!s || s === "00.00.0000" || s === "-") return "";
  const dmy = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s;
}

// =========================================================================
// 1. PARSE data_gabungan_carto.csv (Jalur Rel, Stasiun, JPL, Griya Karya, Rumah Singgah)
// =========================================================================
console.log("1. Parsing Data/deploy/data_gabungan_carto.csv...");
const wbCarto = XLSX.readFile(path.join(DEPLOY_DIR, "data_gabungan_carto.csv"));
const cartoRows = XLSX.utils.sheet_to_json(wbCarto.Sheets[wbCarto.SheetNames[0]]);

const jalurList = [];
const stasiunList = [];
const jplList = [];
const rumahList = [];

for (const r of cartoRows) {
  const kat = String(r.kategori_aset || "").trim();
  if (kat === "Patok KM/HM") continue; // Skip 56k patok markers for map performance

  const daop = normalizeDaop(r.daop_divre);
  const ownershipRaw = String(r.kepemilikan || "").trim();
  const ownership = ownershipRaw.toUpperCase().includes("KAI")
    ? "KAI"
    : ownershipRaw.toUpperCase().includes("LUAR")
    ? "Pihak Luar"
    : "DJKA (BMN)";

  if (kat === "Jalur Rel") {
    const lat1 = toNum(r.lat_start);
    const lon1 = toNum(r.lon_start);
    const lat2 = toNum(r.lat_end);
    const lon2 = toNum(r.lon_end);
    if (!isValidIndonesiaCoord(lat1, lon1) || !isValidIndonesiaCoord(lat2, lon2)) continue;
    const petakParts = String(r.petak_jalan || "-").split(" - ");
    const tech = String(r.detail_teknis || "");
    const jmlMatch = tech.match(/Jumlah Jalur:\s*(\d+)/i);
    jalurList.push({
      id: String(r.id_aset || `JR-${jalurList.length + 1}`),
      lintas: String(r.lintas || r.nama_aset || "-").trim(),
      petak1: (petakParts[0] || "-").trim(),
      petak2: (petakParts[1] || "-").trim(),
      kmStart: String(r.km_lokasi || "-").trim(),
      kmEnd: "-",
      daop,
      wilker: String(r.kab_kota || "-").trim(),
      status: String(r.status_operasi || "Aktif").trim(),
      jmlRel: jmlMatch ? Number(jmlMatch[1]) : 1,
      tqi: tech || "-",
      coords: [
        [Number(lat1.toFixed(6)), Number(lon1.toFixed(6))],
        [Number(lat2.toFixed(6)), Number(lon2.toFixed(6))],
      ],
    });
    continue;
  }

  const lat = toNum(r.latitude);
  const lon = toNum(r.longitude);
  if (!isValidIndonesiaCoord(lat, lon)) continue;

  if (kat === "Stasiun") {
    const code = String(r.kode_aset || "").trim();
    const tech = String(r.detail_teknis || "");
    const ppkaMatch = tech.match(/PPKA:\s*(\d+)/i);
    const sinMatch = tech.match(/Persinyalan:\s*([^|]+)/i);
    stasiunList.push({
      id: String(r.id_aset || `ST-${code || stasiunList.length + 1}`),
      type: "stasiun",
      code: code || "-",
      name: String(r.nama_aset || "Stasiun").trim(),
      daop,
      kelas: String(r.sub_kategori || "-").replace(/^Stasiun\s+/i, "").trim(),
      status: String(r.status_operasi || "Aktif").trim(),
      persinyalan: sinMatch ? sinMatch[1].trim() : "-",
      kabkot: String(r.kab_kota || "-").trim(),
      provinsi: String(r.provinsi || "-").trim(),
      jmlPpkaExisting: ppkaMatch ? Number(ppkaMatch[1]) : 0,
      ownership: ownershipRaw.toUpperCase().includes("DJKA") ? "DJKA (BMN)" : "KAI",
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
    });
  } else if (kat === "JPL") {
    jplList.push({
      id: String(r.id_aset || `JPL-${jplList.length + 1}`),
      type: "jpl",
      noJpl: String(r.no_jpl || r.kode_aset || "-").trim(),
      name: String(r.nama_aset || r.no_jpl || "JPL").trim(),
      daop,
      remark: String(r.detail_teknis || r.sub_kategori || "-").trim(),
      kabkot: String(r.kab_kota || "-").trim(),
      provinsi: String(r.provinsi || "-").trim(),
      ownership,
      guardStatus: String(r.status_penjagaan || r.sub_kategori || "Dijaga JJ").trim(),
      km: String(r.km_lokasi || "-").trim(),
      petak: String(r.petak_jalan || r.no_kai || "-").trim(),
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
    });
  } else if (kat === "Griya Karya" || kat === "Rumah Singgah") {
    rumahList.push({
      id: String(r.id_aset || `RI-${rumahList.length + 1}`),
      type: "rumah_istirahat",
      name: String(r.nama_aset || kat).trim(),
      category: kat,
      lokasi: String(r.stasiun_terdekat || "-").trim(),
      alamat: String(r.detail_teknis || `${r.kab_kota || ""}, ${r.provinsi || ""}`).trim(),
      daop,
      ownership: "KAI",
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
    });
  }
}

fs.writeFileSync(path.join(OUT_DIR, "jalur.json"), JSON.stringify(jalurList));
fs.writeFileSync(path.join(OUT_DIR, "stasiun.json"), JSON.stringify(stasiunList));
fs.writeFileSync(path.join(OUT_DIR, "jpl.json"), JSON.stringify(jplList));
fs.writeFileSync(path.join(OUT_DIR, "rumah-istirahat.json"), JSON.stringify(rumahList));
console.log(
  `   -> Carto CSV: ${jalurList.length} Jalur, ${stasiunList.length} Stasiun, ${jplList.length} JPL, ${rumahList.length} Griya Karya/Rumah Singgah.`
);

// Build Station lookup by normalized name & code
const stationByName = new Map();
const stationByCode = new Map();
for (const s of stasiunList) {
  const clean = s.name.toUpperCase().replace(/^STASIUN\s+/, "").trim();
  stationByName.set(clean, s);
  if (s.code && s.code !== "-") {
    stationByCode.set(s.code.toUpperCase(), s);
  }
}

function findStationMatch(rawText, daopHint = "") {
  if (!rawText) return null;
  const u = String(rawText).toUpperCase().replace(/^STASIUN\s+/, "").trim();
  if (stationByName.has(u)) return stationByName.get(u);
  if (stationByCode.has(u)) return stationByCode.get(u);
  // Partial match
  for (const s of stasiunList) {
    const clean = s.name.toUpperCase().replace(/^STASIUN\s+/, "").trim();
    if (clean.length >= 4 && (u.includes(clean) || clean.includes(u))) {
      if (!daopHint || s.daop === daopHint) return s;
    }
  }
  return null;
}

const tarahanStation =
  findStationMatch("TARAHAN") ||
  stasiunList.find((s) => s.name.toLowerCase().includes("tarahan")) ||
  stasiunList[0];

// =========================================================================
// 2. ASET JPL SUMMARY (from Data/ASET JPL JAWA-SUMATERA.xlsx)
// =========================================================================
console.log("2. Parsing ASET JPL JAWA-SUMATERA.xlsx summary...");
const wbAsetJpl = XLSX.readFile(path.join(DATA_DIR, "ASET JPL JAWA-SUMATERA.xlsx"));
const jplSummary = [];
const sheetSum = XLSX.utils.sheet_to_json(wbAsetJpl.Sheets[wbAsetJpl.SheetNames[0]], { header: 1 });
for (const row of sheetSum) {
  if (!row || !row[1]) continue;
  const label = String(row[1]).trim().toUpperCase();
  if ((label.startsWith("DAOP") || label.startsWith("DIVRE")) && !label.includes("JUMLAH")) {
    jplSummary.push({
      daop: normalizeDaop(label),
      dijagaJJ: Number(row[2]) || 0,
      dijagaOP: Number(row[3]) || 0,
      dijagaPihakLuar: Number(row[4]) || 0,
      tidakDijaga: Number(row[5]) || 0,
      totalResmi:
        (Number(row[2]) || 0) +
        (Number(row[3]) || 0) +
        (Number(row[4]) || 0) +
        (Number(row[5]) || 0),
      milikDJKA: Number(row[6]) || 0,
      milikKAI: Number(row[7]) || 0,
    });
  }
}
fs.writeFileSync(path.join(OUT_DIR, "jpl-summary.json"), JSON.stringify(jplSummary));

// =========================================================================
// 3. IBPR TARAHAN NOVEMBER 2026
// =========================================================================
console.log("3. Parsing 11. IBPR TARAHAN NOVEMBER  2026.xlsx...");
const wbIbpr = XLSX.readFile(path.join(DATA_DIR, "11. IBPR TARAHAN NOVEMBER  2026.xlsx"));
const ibprRows = XLSX.utils.sheet_to_json(wbIbpr.Sheets["DAFTAR RISIKO"], { header: 1 });
const ibprInitial = [];
for (let i = 13; i < ibprRows.length; i++) {
  const r = ibprRows[i];
  if (!r) continue;
  const idCode = String(r[1] ?? "").trim();
  const bahaya = String(r[2] ?? "").replace(/\s+/g, " ").trim();
  if (!idCode || !idCode.startsWith("R-") || !bahaya) continue;
  const kontrol = String(r[3] ?? "-").replace(/\r?\n/g, "; ").trim();
  const ref = String(r[4] ?? "").trim();
  const pengendalianExisting = ref ? `${kontrol} (Ref: ${ref})` : kontrol;
  const potensiRisiko = String(r[9] ?? "Risiko Operasional").replace(/\r?\n/g, ", ").trim();
  const likelihood = Math.min(5, Math.max(1, Number(r[10]) || 1));
  const severity = Math.min(5, Math.max(1, Number(r[11]) || 1));
  const riskScore = likelihood * severity;
  ibprInitial.push({
    id: idCode,
    assetId: tarahanStation.id,
    assetName: tarahanStation.name,
    assetType: "stasiun",
    lokasi: "Stasiun Tarahan (Emplasemen & Pelayanan Operasi)",
    daop: tarahanStation.daop,
    kategori: "Operasi / Langsir (UA/UC)",
    bahaya,
    potensiRisiko,
    dampak: potensiRisiko,
    pengendalianExisting,
    likelihood,
    severity,
    riskScore,
    tingkatRisiko: classifyIbprScore(riskScore),
    rencanaMitigasi: String(r[13] ?? "-").replace(/\r?\n/g, "; ").trim(),
    pic: String(r[15] ?? "Kadivre IV").trim(),
    deadline: String(r[16] ?? "31 Des 2026").trim(),
    status: "Open",
    source: "11. IBPR TARAHAN NOVEMBER 2026.xlsx",
    updatedBy: "Unit Operasi",
    updatedAt: "2026-11-20",
  });
}
fs.writeFileSync(path.join(OUT_DIR, "ibpr-initial.json"), JSON.stringify(ibprInitial));
console.log(`   -> ${ibprInitial.length} item IBPR Tarahan terhubung ke ${tarahanStation.id}.`);

// =========================================================================
// 4. TEMUAN STASIUN (Rampcheck & Cek Lintas Divre I, II, III, IV)
// =========================================================================
console.log("4. Parsing 4 file Temuan Stasiun (Rampcheck & Cek Lintas)...");
const temuanFiles = [
  "Link Pelaporan Tindak Lanjut Rampcheck Divre III Palembang.xlsx",
  "Link Pelaporan Tindak Lanjut Rampcheck Divre IV Tanjungkarang.xlsx",
  "Link Pelaporan Tindak Lanjut Temuan Cek Lintas Divre I Sumatera Utara.xlsx",
  "Link Pelaporan Tindak Lanjut Temuan Cek Lintas Divre II Sumatera Barat.xlsx",
];

const temuanList = [];
for (const fname of temuanFiles) {
  const fpath = path.join(DEPLOY_DIR, fname);
  if (!fs.existsSync(fpath)) continue;
  const wb = XLSX.readFile(fpath);
  for (const sName of wb.SheetNames) {
    if (sName.toLowerCase().startsWith("sheet")) continue;
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 });
    if (rows.length < 2) continue;
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      const temuanText = String(r[6] ?? "").replace(/\s+/g, " ").trim();
      if (!temuanText || temuanText.toUpperCase() === "TEMUAN") continue;
      const daop = normalizeDaop(r[1] || fname);
      const stRaw = String(r[3] || sName).trim();
      const matchedStation = findStationMatch(stRaw, daop) || findStationMatch(sName, daop);
      const statusRaw = String(r[10] ?? "OPEN").toUpperCase().trim();
      const status = statusRaw.includes("CLOSE") ? "CLOSE" : "OPEN";

      temuanList.push({
        id: `TMN-${temuanList.length + 1}`,
        no: String(r[0] ?? temuanList.length + 1),
        daop,
        qc: String(r[2] ?? "-").trim(),
        stasiunName: matchedStation ? matchedStation.name : stRaw,
        assetId: matchedStation ? matchedStation.id : "",
        tanggalTemuan: parseExcelDate(r[4]) || "-",
        kategori: String(r[5] ?? "Operasional").trim(),
        temuan: temuanText,
        tanggalTl: parseExcelDate(r[7]) || "-",
        detailTl: String(r[8] ?? "-").replace(/\s+/g, " ").trim(),
        linkDokumentasi: String(r[9] ?? "").trim(),
        status,
        source: fname,
      });
    }
  }
}
fs.writeFileSync(path.join(OUT_DIR, "temuan-stasiun.json"), JSON.stringify(temuanList));
console.log(`   -> ${temuanList.length} Temuan Stasiun diekstrak.`);

// =========================================================================
// 5. REAL PERSONNEL DATA: Nov 2026 + Oct 2026 Comparison + Training History
// =========================================================================
console.log("5. Parsing Data Pekerja OP_01.10.2026_opened.xlsx (Oktober) & OPN011126 (November)...");
const wbOct = XLSX.readFile(path.join(DEPLOY_DIR, "Data Pekerja OP_01.10.2026_opened.xlsx"));
const octRows = XLSX.utils.sheet_to_json(wbOct.Sheets["Data Pekerja"]);
const octByNipp = new Map();
for (const r of octRows) {
  const nipp = String(r.NIPP || "").trim();
  if (!nipp) continue;
  octByNipp.set(nipp, {
    posisi: String(r.POSISI || "").trim(),
    area: String(r["PERSONNEL AREA"] || "").trim(),
    kedudukan: String(r.KEDUDUKAN || "").trim(),
    korsa: String(r["KORSA TEXT"] || r["ABBR. KORSA"] || "").trim(),
    abbrOrg: String(r["ABBR. ORG"] || "").trim(),
  });
}

const wbNov = XLSX.readFile(path.join(DEPLOY_DIR, "Data Pekerja OP_OPN011126_opened.xlsx"));
const novRows = XLSX.utils.sheet_to_json(wbNov.Sheets["Data Pekerja"]);
const trainRows = XLSX.utils.sheet_to_json(wbNov.Sheets["Riwayat Pelatihan"]);

// Aggregate trainings per NIPP (Mandatory vs Non-Mandatory)
function isMandatoryTraining(jenis, namaPelatihan) {
  const txt = `${jenis || ""} ${namaPelatihan || ""}`.toUpperCase();
  return (
    txt.includes("WAJIB") ||
    txt.includes("MANDATORY") ||
    txt.includes("SERTIFIKA") ||
    txt.includes("DJKA") ||
    txt.includes("DIKSAR") ||
    txt.includes("PPKA") ||
    txt.includes("PJL") ||
    txt.includes("LANGSIR") ||
    txt.includes("KESELAMATAN") ||
    txt.includes("K3") ||
    txt.includes("PPGD") ||
    txt.includes("PRASARANA")
  );
}

const trainByNipp = new Map();
for (const t of trainRows) {
  const nipp = String(t.NIPP || "").trim();
  if (!nipp) continue;
  const namaPel = String(t["NAMA PELATIHAN"] || "").trim();
  const jenis = String(t.JENIS || "").trim();
  const validTo = parseExcelDate(t.VALID_TO);
  const tglSert = parseExcelDate(t.TGL_SERTIFIKAT);
  const noSert = String(t.NO_SERTIFIKAT || "").trim();
  const mandatory = isMandatoryTraining(jenis, namaPel);

  let entry = trainByNipp.get(nipp);
  if (!entry) {
    entry = {
      mandatoryCount: 0,
      nonMandatoryCount: 0,
      latestCertNo: "",
      latestCertValidTo: "",
      recentTrainings: [],
    };
    trainByNipp.set(nipp, entry);
  }
  if (mandatory) entry.mandatoryCount++;
  else entry.nonMandatoryCount++;

  if (validTo && (!entry.latestCertValidTo || validTo > entry.latestCertValidTo)) {
    entry.latestCertValidTo = validTo;
    entry.latestCertNo = noSert;
  } else if (!entry.latestCertNo && noSert && noSert !== "-") {
    entry.latestCertNo = noSert;
  }

  if (entry.recentTrainings.length < 5 && namaPel) {
    entry.recentTrainings.push({
      nama: namaPel,
      jenis: mandatory ? "Mandatory" : "Non-Mandatory",
      tanggal: tglSert || parseExcelDate(t["END DATE"]) || "-",
      noSertifikat: noSert || "-",
      validTo: validTo || "-",
    });
  }
}

function mapPosisiToJabatan(posisi) {
  const u = String(posisi || "").toUpperCase();
  if (u.includes("PPKA") || u.includes("PENGATUR PERJALANAN")) return "PPKA";
  if (u.includes("LANGSIR") || u.includes("PLR")) return "Petugas Langsir";
  if (u.includes("PJL") || u.includes("PENJAGA JALAN") || u.includes("PERLINTASAN")) return "PJL";
  return String(posisi || "Operasional").trim().slice(0, 32);
}

function findJplMatch(rawText, daopHint = "") {
  if (!rawText) return null;
  const u = String(rawText).toUpperCase().trim();
  const numMatch = u.match(/JPL\s*(?:NO\.?\s*)?(\d+[A-Z]?)/);
  if (numMatch) {
    const num = numMatch[1];
    const found =
      jplList.find(
        (j) =>
          (!daopHint || j.daop === daopHint) &&
          j.noJpl.toUpperCase().replace(/^JPL\s*/, "").trim() === num
      ) ||
      jplList.find((j) => j.noJpl.toUpperCase().replace(/^JPL\s*/, "").trim() === num);
    if (found) return found;
  }
  return null;
}

const personelRoster = [];
const novNipps = new Set();
let mutasiCount = 0;

for (const r of novRows) {
  const nipp = String(r.NIPP || "").trim();
  const nama = String(r.NAMA || "").trim();
  if (!nipp || !nama) continue;
  novNipps.add(nipp);

  const posisi = String(r.POSISI || "").trim();
  const personnelArea = String(r["PERSONNEL AREA"] || "").trim();
  const rawKedudukan = String(r.KEDUDUKAN || "").trim();
  const korsaText = String(r["KORSA TEXT"] || r["ABBR. KORSA"] || "").trim();
  const abbrOrg = String(r["ABBR. ORG"] || "").trim();
  const daop = normalizeDaop(personnelArea);

  // Match asset via KEDUDUKAN first, then fallback to POSISI / KORSA TEXT
  const matchedAsset =
    findJplMatch(rawKedudukan, daop) ||
    findStationMatch(rawKedudukan, daop) ||
    findStationMatch(rawKedudukan) ||
    findStationMatch(posisi, daop) ||
    findStationMatch(korsaText, daop);
  const lokasi = matchedAsset ? matchedAsset.name : rawKedudukan || personnelArea || korsaText || "-";
  const assetId = matchedAsset ? matchedAsset.id : "";

  const oct = octByNipp.get(nipp);
  let mutasiStatus = "Tetap";
  let mutasiKeterangan = "Tidak ada perubahan posisi/kedudukan/area sejak Okt 2026";
  if (!oct) {
    mutasiStatus = "Baru";
    mutasiKeterangan = "Pekerja baru terdaftar pada periode Nov 2026";
  } else if (
    oct.posisi !== posisi ||
    oct.area !== personnelArea ||
    (rawKedudukan && oct.kedudukan && oct.kedudukan !== rawKedudukan)
  ) {
    mutasiStatus = "Mutasi/Rotasi";
    mutasiCount++;
    const fromLabel = `${oct.posisi || "-"} | Kedudukan: ${oct.kedudukan || "-"} (${oct.area || "-"})`;
    const toLabel = `${posisi || "-"} | Kedudukan: ${rawKedudukan || "-"} (${personnelArea || "-"})`;
    mutasiKeterangan = `Okt 2026: ${fromLabel} -> Nov 2026: ${toLabel}`;
  }

  const tr = trainByNipp.get(nipp);
  const tmtPensiun = parseExcelDate(r["TMT PENSIUN"]);
  const empSub = String(r["EMP. SUBGROUP"] || "").trim();
  const statusKepegawaian = empSub.toLowerCase().includes("non") ? "Non Organik" : "Organik";

  personelRoster.push({
    id: `PER-${nipp}`,
    nipp,
    nama,
    jabatan: mapPosisiToJabatan(posisi),
    posisiAsli: posisi,
    personnelArea,
    abbrOrg,
    abbrKorsa: String(r["ABBR. KORSA"] || "").trim(),
    korsaText,
    pyGroup: String(r["PY GROUP"] ?? "").trim(),
    jobGroup: String(r["JOB GROUP"] || "").trim(),
    empSubgroup: empSub,
    tempatLahir: String(r["TEMPAT LAHIR"] || "").trim(),
    tanggalLahir: parseExcelDate(r["TANGGAL LAHIR"]),
    tmtBekerja: parseExcelDate(r["TMT KERJA"]),
    tmtOrganik: parseExcelDate(r["TMT ORGANIK"]),
    tmtJabatan: parseExcelDate(r["TMT JABATAN"]),
    tmtPensiun,
    tahunPensiun: tmtPensiun ? tmtPensiun.slice(0, 4) : "",
    ijazah: String(r["PEND. DIAKUI"] || "").trim(),
    jurusan: String(r.JURUSAN || "").trim(),
    tglLulus: parseExcelDate(r["TGL LULUS"]),
    sekolah: String(r["SEKOLAH/PT"] || "").trim(),
    noTelepon: String(r["NO TELEPON"] || "").trim(),
    alamat: String(r.ALAMAT || "").trim(),
    assetId,
    lokasi,
    kedudukan: rawKedudukan || personnelArea || "-",
    wilayah: daop,
    statusKepegawaian,
    noSertifikat: tr?.latestCertNo || "-",
    masaBerlakuSertifikat: tr?.latestCertValidTo || "",
    statusSertifikasi: "Valid",
    statusAktif: "Aktif",
    mutasiStatus,
    mutasiKeterangan,
    prevPosisi: oct?.posisi || "",
    prevArea: oct?.area || "",
    prevKedudukan: oct?.kedudukan || "",
    mandatoryCount: tr?.mandatoryCount || 0,
    nonMandatoryCount: tr?.nonMandatoryCount || 0,
    recentTrainings: tr?.recentTrainings || [],
  });
}

let keluarCount = 0;
for (const [nipp] of octByNipp) {
  if (!novNipps.has(nipp)) keluarCount++;
}

// =========================================================================
// 6. KEBUTUHAN SDM (Formula PJL & PPKA hanya untuk aset yang memiliki personel)
//    Petugas Langsir diinput manual per stasiun di halaman Personel & SDM
// =========================================================================
const assetLookup = new Map();
stasiunList.forEach((s) => assetLookup.set(s.id, s));
jplList.forEach((j) => assetLookup.set(j.id, j));

const existingGroups = new Map();
for (const p of personelRoster) {
  if (!p.assetId) continue;
  if (p.jabatan !== "PPKA" && p.jabatan !== "PJL") continue;
  const key = `${p.assetId}|${p.jabatan}`;
  let g = existingGroups.get(key);
  if (!g) {
    g = { assetId: p.assetId, jabatan: p.jabatan, organik: 0, nonOrganik: 0 };
    existingGroups.set(key, g);
  }
  if (p.statusKepegawaian === "Non Organik") g.nonOrganik++;
  else g.organik++;
}

const kebutuhanList = [];
for (const g of existingGroups.values()) {
  const asset = assetLookup.get(g.assetId);
  if (!asset) continue;
  const totalEx = g.organik + g.nonOrganik;
  if (totalEx === 0) continue; // Abaikan aset tanpa personel di kedudukan tersebut

  if (g.jabatan === "PPKA") {
    const isBesar =
      asset.type === "stasiun" &&
      (asset.kelas.includes("I") || asset.kelas.includes("A") || asset.kelas.includes("Besar"));
    const shift = isBesar ? 4 : 3;
    const koef = 1.228956;
    const idx = 1.041667;
    const hitungan = Number((1 * shift * 1 * koef * idx).toFixed(2));
    const ditetapkan = Math.round(hitungan);
    kebutuhanList.push({
      id: `SDM-${asset.id}-PPKA`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      daop: asset.daop,
      jabatan: "PPKA",
      team: "Operasi",
      tempatDilayani: 1,
      shiftPerHari: shift,
      orangPerShift: 1,
      koefisien: koef,
      indeks: idx,
      kebutuhanHitungan: hitungan,
      kebutuhanDitetapkan: ditetapkan,
      organik: g.organik,
      nonOrganik: g.nonOrganik,
      jumlahEksisting: totalEx,
      selisih: totalEx - ditetapkan,
      updatedAt: "2026-12-16",
    });
  } else if (g.jabatan === "PJL") {
    const koef = 1.212625;
    const idx = 1.04;
    const hitungan = Number((1 * 3 * 1 * koef * idx).toFixed(2));
    const ditetapkan = Math.round(hitungan); // 4
    const isJJ =
      asset.type === "jpl" && asset.guardStatus.toUpperCase().includes("JJ");
    kebutuhanList.push({
      id: `SDM-${asset.id}-PJL`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      daop: asset.daop,
      jabatan: "PJL",
      team: isJJ ? "JJ" : "Operasi",
      tempatDilayani: 1,
      shiftPerHari: 3,
      orangPerShift: 1,
      koefisien: koef,
      indeks: idx,
      kebutuhanHitungan: hitungan,
      kebutuhanDitetapkan: ditetapkan,
      organik: g.organik,
      nonOrganik: g.nonOrganik,
      jumlahEksisting: totalEx,
      selisih: totalEx - ditetapkan,
      updatedAt: "2026-12-16",
    });
  }
}

fs.writeFileSync(
  path.join(OUT_DIR, "sdm-initial.json"),
  JSON.stringify({
    kebutuhan: kebutuhanList,
    personel: personelRoster,
    meta: { mutasiCount, keluarCount, octCount: octByNipp.size, novCount: novNipps.size },
  })
);

console.log(
  `   -> ${personelRoster.length} pekerja riil OP (Nov 2026), ${mutasiCount} mutasi/rotasi, ${keluarCount} keluar/pindah vs Okt 2026, ${kebutuhanList.length} formasi SDM (PJL & PPKA).`
);
console.log("Selesai membangun seluruh dataset JSON di public/data/!");
