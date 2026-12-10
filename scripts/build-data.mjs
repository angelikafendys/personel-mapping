import fs from "fs";
import path from "path";
import XLSX from "xlsx";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "Data");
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
  if (u.includes("DAOP 1") || u.includes("DAOP I ") || u === "D1") return "DAOP 1 JAKARTA";
  if (u.includes("DAOP 2") || u.includes("DAOP II") || u === "D2") return "DAOP 2 BANDUNG";
  if (u.includes("DAOP 3") || u.includes("DAOP III") || u === "D3") return "DAOP 3 CIREBON";
  if (u.includes("DAOP 4") || u.includes("DAOP IV") || u === "D4") return "DAOP 4 SEMARANG";
  if (u.includes("DAOP 5") || u.includes("DAOP V") || u === "D5") return "DAOP 5 PURWOKERTO";
  if (u.includes("DAOP 6") || u.includes("DAOP VI") || u === "D6") return "DAOP 6 YOGYAKARTA";
  if (u.includes("DAOP 7") || u.includes("DAOP VII") || u === "D7") return "DAOP 7 MADIUN";
  if (u.includes("DAOP 8") || u.includes("DAOP VIII") || u === "D8") return "DAOP 8 SURABAYA";
  if (u.includes("DAOP 9") || u.includes("DAOP IX") || u === "D9") return "DAOP 9 JEMBER";
  if (u.includes("DIVRE 1") || u.includes("DIVRE I ") || u.endsWith("DIVRE I")) return "DIVRE I SUMATERA UTARA";
  if (u.includes("DIVRE 2") || u.includes("DIVRE II")) return "DIVRE II SUMATERA BARAT";
  if (u.includes("DIVRE 3") || u.includes("DIVRE III")) return "DIVRE III PALEMBANG";
  if (u.includes("DIVRE 4") || u.includes("DIVRE IV")) return "DIVRE IV TANJUNGKARANG";
  return u;
}

function parseCoordPair(str) {
  if (!str || typeof str !== "string") return null;
  if (str.includes("#REF") || str.includes("#VALUE")) return null;
  const parts = str.split(",").map((s) => Number(s.trim()));
  if (parts.length !== 2) return null;
  const [lat, lon] = parts;
  if (!isValidIndonesiaCoord(lat, lon)) return null;
  return { lat, lon };
}

function extractJplNum(text) {
  if (!text) return "";
  const m = String(text).toUpperCase().match(/JPL\s*(?:NO\.?\s*)?(\d+[A-Z]?)/);
  return m ? m[1] : "";
}

function classifyIbprScore(score) {
  if (score >= 16) return "Ekstrem";
  if (score >= 10) return "Tinggi";
  if (score >= 5) return "Sedang";
  return "Rendah";
}

// 1. JALUR REL
console.log("1. Parsing Data Jalur Rel.xlsx...");
const wbJalur = XLSX.readFile(path.join(DATA_DIR, "Data Jalur Rel.xlsx"));
const rawJalur = XLSX.utils.sheet_to_json(wbJalur.Sheets[wbJalur.SheetNames[0]]);
const jalurList = [];
for (const r of rawJalur) {
  const lat1 = toNum(r.lat_start);
  const lon1 = toNum(r.lon_start);
  const lat2 = toNum(r.lat_end);
  const lon2 = toNum(r.lon_end);
  if (isValidIndonesiaCoord(lat1, lon1) && isValidIndonesiaCoord(lat2, lon2)) {
    jalurList.push({
      id: `JR-${r.objectid || jalurList.length + 1}`,
      lintas: String(r.lintasid || r.namobj || "-").trim(),
      petak1: String(r.petak1 || "-").trim(),
      petak2: String(r.petak2 || "-").trim(),
      kmStart: String(r.km_start ?? "-").trim(),
      kmEnd: String(r.km_end ?? "-").trim(),
      daop: normalizeDaop(r.daopdivre || r.wilker),
      wilker: String(r.wilker || "-").trim(),
      status: String(r.stat_ops || r.remark || "Aktif").trim(),
      jmlRel: Number(r.jmlrel) || 1,
      tqi: String(r.tqi ?? "-").trim(),
      coords: [
        [Number(lat1.toFixed(6)), Number(lon1.toFixed(6))],
        [Number(lat2.toFixed(6)), Number(lon2.toFixed(6))],
      ],
    });
  }
}
fs.writeFileSync(path.join(OUT_DIR, "jalur.json"), JSON.stringify(jalurList));
console.log(`   -> ${jalurList.length} segmen jalur rel valid.`);

// 2. STASIUN
console.log("2. Parsing Data Stasiun.xlsx...");
const wbStasiun = XLSX.readFile(path.join(DATA_DIR, "Data Stasiun.xlsx"));
const rawStasiun = XLSX.utils.sheet_to_json(wbStasiun.Sheets[wbStasiun.SheetNames[0]]);
const stasiunList = [];
for (const r of rawStasiun) {
  const lat = toNum(r.lat);
  const lon = toNum(r.lon);
  if (!isValidIndonesiaCoord(lat, lon)) continue;
  const code = String(r.kodkod || "").trim();
  const name = String(r.namobj || "Stasiun").trim();
  const opStr = String(r.operator || "").toUpperCase();
  const ownership = opStr.includes("DJKA") || opStr.includes("KEMENHUB") ? "DJKA (BMN)" : "KAI";
  const jmlPpkaRaw = Number(r.jml_ppka);
  stasiunList.push({
    id: `ST-${code && code !== "-" ? code : r.objectid || stasiunList.length + 1}`,
    type: "stasiun",
    code: code && code !== "-" ? code : "-",
    name: name.toLowerCase().startsWith("stasiun") ? name : `Stasiun ${name}`,
    daop: normalizeDaop(r.daop_divre || r.wil_op || r.wilker),
    kelas: String(r.kelas || r.kls_sta || "-").trim(),
    status: String(r.status_operasi || r.stat_ops || "Aktif").trim(),
    persinyalan: String(r.persinyalan || "-").trim(),
    kabkot: String(r.kabkot || "-").trim(),
    provinsi: String(r.provinsi || "-").trim(),
    jmlPpkaExisting: Number.isFinite(jmlPpkaRaw) && jmlPpkaRaw > 0 ? jmlPpkaRaw : 0,
    ownership,
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
  });
}
fs.writeFileSync(path.join(OUT_DIR, "stasiun.json"), JSON.stringify(stasiunList));
console.log(`   -> ${stasiunList.length} stasiun valid.`);

const tarahanStation =
  stasiunList.find((s) => s.name.toLowerCase().includes("tarahan") || s.code === "THN") ||
  stasiunList[0];
console.log(`   -> Stasiun Tarahan matched: ${tarahanStation?.id} (${tarahanStation?.name})`);

// 3. ASET JPL JAWA-SUMATERA (Ownership & Guard Status lookup + Summary)
console.log("3. Parsing ASET JPL JAWA-SUMATERA.xlsx...");
const wbAsetJpl = XLSX.readFile(path.join(DATA_DIR, "ASET JPL JAWA-SUMATERA.xlsx"));
const jplOwnershipLookup = new Map(); // key: "DAOP|JPL_NUM" -> { ownership, guardStatus, noKai }
const jplSummary = [];

// Sheet 0: TOTAL JPL SUMATERA DAN JAWA
const sheetSum = XLSX.utils.sheet_to_json(wbAsetJpl.Sheets[wbAsetJpl.SheetNames[0]], { header: 1 });
for (const row of sheetSum) {
  if (!row || !row[1]) continue;
  const label = String(row[1]).trim().toUpperCase();
  if (
    (label.startsWith("DAOP") || label.startsWith("DIVRE")) &&
    !label.includes("JUMLAH")
  ) {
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

for (let i = 1; i < wbAsetJpl.SheetNames.length; i++) {
  const sName = wbAsetJpl.SheetNames[i];
  const daop = normalizeDaop(sName);
  const rows = XLSX.utils.sheet_to_json(wbAsetJpl.Sheets[sName]);
  for (const r of rows) {
    const desc = String(r.Description || r["No. K A I"] || "").trim();
    const num = extractJplNum(desc);
    if (!num) continue;
    const ext = String(r["Status Extern"] || "").toUpperCase();
    const ownership = ext.includes("KAI") && !ext.includes("BMN") ? "KAI" : "DJKA (BMN)";
    const cls = String(r.Class || r["Status Intern"] || "").toUpperCase();
    let guardStatus = "Dijaga JJ";
    if (cls.includes("TDK") || cls.includes("TIDAK")) guardStatus = "Tidak Dijaga";
    else if (cls.includes("OP")) guardStatus = "Dijaga OP";
    else if (cls.includes("LUAR") || cls.includes("PEMDA") || cls.includes("SWASTA"))
      guardStatus = "Dijaga Pihak Luar";
    else if (cls.includes("JJ")) guardStatus = "Dijaga JJ";
    jplOwnershipLookup.set(`${daop}|${num}`, {
      ownership,
      guardStatus,
      noKai: String(r["No. K A I"] || "").trim(),
      desc,
    });
  }
}

// 4. JPL COORDINATES from Data JPL.xlsx (root) & Data Stasiun dan JPL.xlsx (root)
console.log("4. Parsing JPL coordinates from Data JPL.xlsx & Data Stasiun dan JPL.xlsx...");
const jplMap = new Map();

function ingestJplWorkbook(filePath) {
  if (!fs.existsSync(filePath)) return;
  const wb = XLSX.readFile(filePath);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
  for (const r of rows) {
    const kat = String(r["Kategori Aset"] || "").toUpperCase();
    const bgn = String(r.Bangunan || r.Remark || "").toUpperCase();
    if (!kat.includes("JPL") && !bgn.includes("JPL")) continue;
    const coord = parseCoordPair(String(r.Koordinat || ""));
    if (!coord) continue;
    const idBg = String(r["ID BG"] || "").trim();
    const remark = String(r.Remark || r.Bangunan || "").trim();
    const daop = normalizeDaop(r.Wilayah);
    const num = extractJplNum(remark || r.Bangunan);
    const key = idBg || `${daop}|${num}|${coord.lat.toFixed(4)}`;
    const lookup = num ? jplOwnershipLookup.get(`${daop}|${num}`) : null;

    // Extract KM if present in Remark
    const kmMatch = remark.match(/KM\s*[\d+\.]+/i);
    if (!jplMap.has(key)) {
      jplMap.set(key, {
        id: idBg ? `JPL-${idBg}` : `JPL-${jplMap.size + 1}`,
        type: "jpl",
        noJpl: num ? `JPL ${num}` : remark.slice(0, 24),
        name: String(r.Bangunan || remark || `JPL ${num}`).replace(/\s+/g, " ").trim(),
        daop,
        remark,
        kabkot: String(r["Kab Kota"] || "-").trim(),
        provinsi: String(r.Provinsi || "-").trim(),
        ownership: lookup?.ownership || "DJKA (BMN)",
        guardStatus: lookup?.guardStatus || "Dijaga JJ",
        km: kmMatch ? kmMatch[0].toUpperCase() : "-",
        petak: lookup?.noKai || "-",
        lat: Number(coord.lat.toFixed(6)),
        lon: Number(coord.lon.toFixed(6)),
      });
    }
  }
}

ingestJplWorkbook(path.join(ROOT, "Data JPL.xlsx"));
ingestJplWorkbook(path.join(ROOT, "Data Stasiun dan JPL.xlsx"));
ingestJplWorkbook(path.join(DATA_DIR, "Data JPL.xlsx"));

const jplList = Array.from(jplMap.values());
fs.writeFileSync(path.join(OUT_DIR, "jpl.json"), JSON.stringify(jplList));
console.log(`   -> ${jplList.length} titik JPL valid dengan koordinat.`);

// 5. RUMAH ISTIRAHAT (Griya Karya & Rumah Singgah)
console.log("5. Parsing rumah_dinas_peristriahatan_koordinat.xlsx...");
const wbRumah = XLSX.readFile(path.join(DATA_DIR, "rumah_dinas_peristriahatan_koordinat.xlsx"));
const rumahList = [];
for (const sName of wbRumah.SheetNames) {
  const category = sName.toLowerCase().includes("singgah") ? "Rumah Singgah" : "Griya Karya";
  const rows = XLSX.utils.sheet_to_json(wbRumah.Sheets[sName], { header: 1 });
  let currentDaop = "DIVRE I SUMATERA UTARA";
  for (const row of rows) {
    if (!row || row.length === 0) continue;
    const c0 = String(row[0] ?? "").trim();
    if (/^(I|II|III|IV|V)\.\s*/i.test(c0) || c0.toUpperCase().includes("DIVRE") || c0.toUpperCase().includes("DAOP")) {
      currentDaop = normalizeDaop(c0);
      continue;
    }
    const name = String(row[1] ?? "").trim();
    const lat = toNum(row[4]);
    const lon = toNum(row[5]);
    if (!name || name === "-" || name.toLowerCase().includes("nama ")) continue;
    if (!isValidIndonesiaCoord(lat, lon)) continue;
    rumahList.push({
      id: `RI-${rumahList.length + 1}`,
      type: "rumah_istirahat",
      name,
      category,
      lokasi: String(row[2] ?? "-").trim(),
      alamat: String(row[3] ?? "-").trim(),
      daop: currentDaop,
      ownership: "KAI",
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
    });
  }
}
fs.writeFileSync(path.join(OUT_DIR, "rumah-istirahat.json"), JSON.stringify(rumahList));
console.log(`   -> ${rumahList.length} Rumah Istirahat valid.`);

// 6. IBPR TARAHAN NOVEMBER 2026
console.log("6. Parsing 11. IBPR TARAHAN NOVEMBER  2026.xlsx...");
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
  const rencanaMitigasi = String(r[13] ?? "-").replace(/\r?\n/g, "; ").trim();
  const pic = String(r[15] ?? "Kadivre IV").trim();
  const deadline = String(r[16] ?? "31 Des 2026").trim();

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
    rencanaMitigasi,
    pic,
    deadline,
    status: "Open",
    source: "11. IBPR TARAHAN NOVEMBER 2026.xlsx",
    updatedBy: "Unit Operasi",
    updatedAt: "2026-11-20",
  });
}
fs.writeFileSync(path.join(OUT_DIR, "ibpr-initial.json"), JSON.stringify(ibprInitial));
console.log(`   -> ${ibprInitial.length} item IBPR Tarahan terhubung ke ${tarahanStation.id}.`);

// 7. SDM INITIAL (berdasarkan Model kebutuhan personel SDM.xlsx + aset Stasiun & JPL)
console.log("7. Generating SDM initial requirements & sample roster...");
const kebutuhanList = [];

// Add Stasiun Tarahan PPKA & Petugas Langsir (showing shortage to demonstrate Combined Risk Index)
kebutuhanList.push({
  id: `SDM-${tarahanStation.id}-PPKA`,
  assetId: tarahanStation.id,
  assetName: tarahanStation.name,
  assetType: "stasiun",
  daop: tarahanStation.daop,
  jabatan: "PPKA",
  tempatDilayani: 1,
  shiftPerHari: 4,
  orangPerShift: 1,
  koefisien: 1.228956,
  indeks: 1.041667,
  kebutuhanHitungan: 5.12,
  kebutuhanDitetapkan: 5,
  organik: 4,
  nonOrganik: 0,
  jumlahEksisting: 4,
  selisih: -1,
  updatedAt: "2026-12-01",
});

kebutuhanList.push({
  id: `SDM-${tarahanStation.id}-LANGSIR`,
  assetId: tarahanStation.id,
  assetName: tarahanStation.name,
  assetType: "stasiun",
  daop: tarahanStation.daop,
  jabatan: "Petugas Langsir",
  tempatDilayani: 1,
  shiftPerHari: 3,
  orangPerShift: 2,
  koefisien: 1.212625,
  indeks: 1.04,
  kebutuhanHitungan: 7.57,
  kebutuhanDitetapkan: 8,
  organik: 5,
  nonOrganik: 1,
  jumlahEksisting: 6,
  selisih: -2,
  updatedAt: "2026-12-01",
});

// Add PPKA needs for active stations that have jmlPpkaExisting or Kelas Besar/1/2
const activeStations = stasiunList.filter((s) => s.status.toLowerCase().includes("aktif") && s.id !== tarahanStation.id);
for (let i = 0; i < Math.min(40, activeStations.length); i++) {
  const st = activeStations[i];
  const target = st.kelas.includes("Besar") ? 5 : 4;
  const existing = st.jmlPpkaExisting > 0 ? st.jmlPpkaExisting : i % 4 === 0 ? target - 1 : target;
  kebutuhanList.push({
    id: `SDM-${st.id}-PPKA`,
    assetId: st.id,
    assetName: st.name,
    assetType: "stasiun",
    daop: st.daop,
    jabatan: "PPKA",
    tempatDilayani: 1,
    shiftPerHari: target === 5 ? 4 : 3,
    orangPerShift: 1,
    koefisien: 1.228956,
    indeks: 1.041667,
    kebutuhanHitungan: target === 5 ? 5.12 : 3.84,
    kebutuhanDitetapkan: target,
    organik: existing,
    nonOrganik: 0,
    jumlahEksisting: existing,
    selisih: existing - target,
    updatedAt: "2026-12-01",
  });
}

// Add PJL needs for guarded JPLs (sample across daops so shortages show on map & dashboard)
const guardedJpls = jplList.filter((j) => !j.guardStatus.toLowerCase().includes("tidak dijaga"));
for (let i = 0; i < Math.min(80, guardedJpls.length); i++) {
  const jpl = guardedJpls[i];
  const existing = i % 5 === 0 ? 3 : 4; // 20% sample shortage of 1 PJL
  kebutuhanList.push({
    id: `SDM-${jpl.id}-PJL`,
    assetId: jpl.id,
    assetName: jpl.name,
    assetType: "jpl",
    daop: jpl.daop,
    jabatan: "PJL",
    tempatDilayani: 1,
    shiftPerHari: 3,
    orangPerShift: 1,
    koefisien: 1.212625,
    indeks: 1.04,
    kebutuhanHitungan: 3.78,
    kebutuhanDitetapkan: 4,
    organik: existing >= 4 ? 2 : 1,
    nonOrganik: existing >= 4 ? 2 : 2,
    jumlahEksisting: existing,
    selisih: existing - 4,
    updatedAt: "2026-12-01",
  });
}

const personelRoster = [
  {
    id: "PER-001",
    nipp: "54321",
    nama: "Ahmad Fauzi",
    jabatan: "PPKA",
    assetId: tarahanStation.id,
    lokasi: tarahanStation.name,
    kedudukan: tarahanStation.name,
    wilayah: tarahanStation.daop,
    statusKepegawaian: "Organik",
    pyGroup: "Organik",
    unitCode: tarahanStation.id,
    tmtPensiun: "2027-03-01",
    tahunPensiun: "2027",
    noSertifikat: "DJKA-PPKA-2024-011",
    masaBerlakuSertifikat: "2026-12-26",
    sertifikasiDimiliki: "PPKA Besar",
    sertifikasiStandar: "PPKA Besar",
    kesesuaianSertifikasi: "Sesuai",
    statusSertifikasi: "Hampir Habis",
    pengajuanSelanjutnya: "Desember 2026",
    statusAktif: "Aktif",
  },
  {
    id: "PER-002",
    nipp: "58910",
    nama: "Budi Santoso",
    jabatan: "Petugas Langsir",
    assetId: tarahanStation.id,
    lokasi: tarahanStation.name,
    kedudukan: tarahanStation.name,
    wilayah: tarahanStation.daop,
    statusKepegawaian: "Organik",
    pyGroup: "Organik",
    unitCode: tarahanStation.id,
    tmtPensiun: "2027-08-01",
    tahunPensiun: "2027",
    noSertifikat: "DJKA-PL-2023-204",
    masaBerlakuSertifikat: "2027-01-18",
    sertifikasiDimiliki: "Petugas Langsir",
    sertifikasiStandar: "Petugas Langsir",
    kesesuaianSertifikasi: "Sesuai",
    statusSertifikasi: "Hampir Habis",
    pengajuanSelanjutnya: "Januari 2027",
    statusAktif: "Aktif",
  },
  {
    id: "PER-004",
    nipp: "59211",
    nama: "Dedi Kurniawan",
    jabatan: "PPKA",
    assetId: tarahanStation.id,
    lokasi: tarahanStation.name,
    kedudukan: tarahanStation.name,
    wilayah: tarahanStation.daop,
    statusKepegawaian: "Organik",
    pyGroup: "Organik",
    unitCode: tarahanStation.id,
    tmtPensiun: "2031-05-01",
    tahunPensiun: "2031",
    noSertifikat: "DJKA-PPKA-2022-089",
    masaBerlakuSertifikat: "2026-11-28",
    sertifikasiDimiliki: "PPKA Madya",
    sertifikasiStandar: "PPKA Besar",
    kesesuaianSertifikasi: "Perlu Perpanjangan",
    statusSertifikasi: "Expired",
    pengajuanSelanjutnya: "Segera",
    statusAktif: "Aktif",
  },
  {
    id: "PER-005",
    nipp: "60145",
    nama: "Hendra Wijaya",
    jabatan: "Petugas Langsir",
    assetId: tarahanStation.id,
    lokasi: tarahanStation.name,
    kedudukan: tarahanStation.name,
    wilayah: tarahanStation.daop,
    statusKepegawaian: "Non Organik",
    pyGroup: "Non Organik",
    unitCode: tarahanStation.id,
    tmtPensiun: "2034-10-01",
    tahunPensiun: "2034",
    noSertifikat: "DJKA-PL-2024-512",
    masaBerlakuSertifikat: "2027-09-10",
    sertifikasiDimiliki: "Petugas Langsir",
    sertifikasiStandar: "Petugas Langsir",
    kesesuaianSertifikasi: "Sesuai",
    statusSertifikasi: "Valid",
    statusAktif: "Aktif",
  },
  ...(jplList[0]
    ? [
        {
          id: "PER-003",
          nipp: "61204",
          nama: "Slamet Riyadi",
          jabatan: "PJL",
          assetId: jplList[0].id,
          lokasi: jplList[0].name,
          kedudukan: jplList[0].name,
          wilayah: jplList[0].daop,
          statusKepegawaian: "Non Organik",
          pyGroup: "Non Organik",
          unitCode: jplList[0].id,
          tmtPensiun: "2027-05-15",
          tahunPensiun: "2027",
          noSertifikat: "DJKA-PJL-2024-882",
          masaBerlakuSertifikat: "2027-02-14",
          sertifikasiDimiliki: "PJL Muda",
          sertifikasiStandar: "PJL Muda",
          kesesuaianSertifikasi: "Sesuai",
          statusSertifikasi: "Hampir Habis",
          pengajuanSelanjutnya: "Januari 2027",
          statusAktif: "Aktif",
        },
      ]
    : []),
  ...(jplList[1]
    ? [
        {
          id: "PER-006",
          nipp: "61890",
          nama: "Agus Pratama",
          jabatan: "PJL",
          assetId: jplList[1].id,
          lokasi: jplList[1].name,
          kedudukan: jplList[1].name,
          wilayah: jplList[1].daop,
          statusKepegawaian: "Organik",
          pyGroup: "Organik",
          unitCode: jplList[1].id,
          tmtPensiun: "2035-02-01",
          tahunPensiun: "2035",
          noSertifikat: "DJKA-PJL-2025-120",
          masaBerlakuSertifikat: "2028-04-20",
          sertifikasiDimiliki: "PJL Madya",
          sertifikasiStandar: "PJL Madya",
          kesesuaianSertifikasi: "Sesuai",
          statusSertifikasi: "Valid",
          statusAktif: "Aktif",
        },
      ]
    : []),
];

fs.writeFileSync(
  path.join(OUT_DIR, "sdm-initial.json"),
  JSON.stringify({ kebutuhan: kebutuhanList, personel: personelRoster })
);
console.log(`   -> ${kebutuhanList.length} record kebutuhan SDM & ${personelRoster.length} personel awal.`);
console.log("Selesai membangun seluruh dataset JSON di public/data/!");
