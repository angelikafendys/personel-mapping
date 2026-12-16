import fs from "fs";
import path from "path";
import XLSX from "xlsx";

const ROOT = process.cwd();
const OLAH_DIR = path.join(ROOT, "Data", "Olah");

// ============================================================================
// 1. HELPER FUNCTIONS
// ============================================================================

function cleanText(val) {
  if (val === null || val === undefined) return "";
  const s = String(val)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s === "-" || s === "999" || s === "#REF!" || s === "#VALUE!" || s === "#N/A") return "";
  return s;
}

function normalizeDaop(raw) {
  if (raw === null || raw === undefined) return "";
  const u = String(raw).toUpperCase().replace(/\s+/g, " ").trim();
  if (!u || u === "-" || u === "0" || u === "999") return "";
  if (u.includes("DAOP 1") || u.includes("DAOP I ") || u === "D1" || u === "1" || u.includes("JKT-BANTEN")) return "DAOP 1 JAKARTA";
  if (u.includes("DAOP 2") || u.includes("DAOP II") || u === "D2" || u === "2") return "DAOP 2 BANDUNG";
  if (u.includes("DAOP 3") || u.includes("JPL 3") || u.includes("DAOP III") || u === "D3" || u === "3") return "DAOP 3 CIREBON";
  if (u.includes("DAOP 4") || u.includes("DAOP IV") || u === "D4" || u === "4") return "DAOP 4 SEMARANG";
  if (u.includes("DAOP 5") || u.includes("DAOP V") || u === "D5" || u === "5") return "DAOP 5 PURWOKERTO";
  if (u.includes("DAOP 6") || u.includes("DAOP VI") || u === "D6" || u === "6") return "DAOP 6 YOGYAKARTA";
  if (u.includes("DAOP 7") || u.includes("DAOP VII") || u === "D7" || u === "7") return "DAOP 7 MADIUN";
  if (u.includes("DAOP 8") || u.includes("DAOP VIII") || u === "D8" || u === "8") return "DAOP 8 SURABAYA";
  if (u.includes("DAOP 9") || u.includes("DAOP IX") || u === "D9" || u === "9") return "DAOP 9 JEMBER";
  if (u.includes("DIVRE 1") || u.includes("DIVRE I ") || u.endsWith("DIVRE I") || u === "11" || u.includes("SUMBAGUT")) return "DIVRE I SUMATERA UTARA";
  if (u.includes("DIVRE 2") || u.includes("DIVRE II") || u === "12" || u.includes("SUMBAGBAR")) return "DIVRE II SUMATERA BARAT";
  if (u.includes("DIVRE 3") || u.includes("DIVRE III") || u === "13") return "DIVRE III PALEMBANG";
  if (u.includes("DIVRE 4") || u.includes("DIVRE IV") || u === "14") return "DIVRE IV TANJUNGKARANG";
  return u;
}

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

function parsePatokLon(raw) {
  const s = String(raw || "").trim().replace(/,/g, ".");
  if (!s || s === "0") return NaN;
  const digits = s.replace(/[^0-9]/g, "");
  if (!digits) return NaN;
  if (digits.startsWith("9")) return parseFloat(digits.slice(0, 2) + "." + digits.slice(2));
  if (digits.startsWith("1")) return parseFloat(digits.slice(0, 3) + "." + digits.slice(3));
  return NaN;
}

function parsePatokLat(raw, daopCode) {
  const s = String(raw || "").trim().replace(/,/g, ".");
  if (!s || s === "0") return NaN;
  const neg = s.startsWith("-");
  if (/^-?0\./.test(s) && s.split(".").length === 2) return parseFloat(s);
  const digits = s.replace(/[^0-9]/g, "");
  if (!digits) return NaN;
  let val = parseFloat((neg ? "-" : "") + digits.slice(0, 1) + "." + digits.slice(1));
  if (String(daopCode).trim() === "12" && val < -1.2) {
    val = parseFloat((neg ? "-" : "") + "0." + digits);
  }
  return val;
}

function parseKmFromText(s) {
  if (s === null || s === undefined) return NaN;
  const str = String(s).toUpperCase();
  let m = str.match(/(?:KM|HM|\b)\s*(\d+)\s*\+\s*(\d{1,4})/);
  if (m) {
    const kmPart = parseInt(m[1], 10);
    const mPartStr = m[2];
    const mPart = parseInt(mPartStr, 10);
    const divisor = mPartStr.length <= 2 ? 100 : 1000;
    return kmPart + mPart / divisor;
  }
  m = str.match(/KM\.?\s*(\d+(?:[\.,]\d+)?)/);
  if (m) return parseFloat(m[1].replace(",", "."));
  return NaN;
}

function formatKmText(kmFloat) {
  if (!Number.isFinite(kmFloat) || kmFloat < 0) return "";
  const whole = Math.floor(kmFloat + 1e-6);
  const meters = Math.round((kmFloat - whole) * 1000);
  return `KM ${whole}+${String(meters).padStart(3, "0")}`;
}

function extractJplNo(s) {
  if (!s) return "";
  const str = String(s).toUpperCase();
  // Avoid matching "JPL DV1 1" or "JPL DV3 2" as JPL 1/2 when it's a placeholder DV code
  if (/JPL\s+DV\d+\s+\d+/.test(str)) return "";
  const m = str.match(/JPL[\s\.]*(?:NO\.?\s*)?\(?\s*0*(\d+[A-Z]?)\s*\)?/);
  return m ? m[1] : "";
}

function normalizeKab(s) {
  return String(s || "")
    .toUpperCase()
    .replace(/\b(KAB\.?|KABUPATEN|KOTA|ADM\.?|ADMINISTRASI)\b/g, "")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatCoord(n) {
  return Number.isFinite(n) ? Number(n).toFixed(6) : "";
}

function csvEscape(val) {
  if (val === null || val === undefined) return "";
  const s = String(val).replace(/[\r\n]+/g, " ").trim();
  if (s.includes(",") || s.includes('"') || s.includes(";")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// ============================================================================
// 2. LOAD DATA STASIUN (795 Stations -> Master Spatial & Petak Reference)
// ============================================================================
console.log("1. Memuat Data Stasiun.xlsx...");
const wbSta = XLSX.readFile(path.join(OLAH_DIR, "Data Stasiun.xlsx"));
const rawSta = XLSX.utils.sheet_to_json(wbSta.Sheets[wbSta.SheetNames[0]]);

const stations = [];
const staByCode = new Map();
const staByDaop = new Map();

// South Sumatra kab/kota belonging to Divre III Palembang vs Divre IV Tanjungkarang
const DIVRE3_KAB = ["PALEMBANG", "OGAN ILIR", "PRABUMULIH", "MUARA ENIM", "LAHAT", "EMPAT LAWANG", "LUBUK LINGGAU", "LUBUKLINGGAU", "MUSI RAWAS", "REJANG LEBONG"];

for (const r of rawSta) {
  const lat = parseFloat(String(r.lat ?? "").replace(",", "."));
  const lon = parseFloat(String(r.lon ?? "").replace(",", "."));
  if (!isValidIndonesiaCoord(lat, lon)) continue;

  const code = cleanText(r.kodkod).toUpperCase();
  const rawName = cleanText(r.namobj) || "Stasiun";
  const kabkot = cleanText(r.kabkot);
  const provinsi = cleanText(r.provinsi);
  let daop = normalizeDaop(r.daop_divre || r.wil_op || r.wilker);

  // Refine older Divre 4 labels in northern South Sumatra into Divre III Palembang where appropriate
  const kabUpper = kabkot.toUpperCase();
  if (daop === "DIVRE IV TANJUNGKARANG" && DIVRE3_KAB.some((k) => kabUpper.includes(k)) && lat > -3.95) {
    daop = "DIVRE III PALEMBANG";
  }

  const kmVal = parseFloat(String(r.kmtsta ?? "").replace(",", "."));
  const kmNum = Number.isFinite(kmVal) && kmVal >= 0 ? kmVal : NaN;
  const opStr = cleanText(r.operator).toUpperCase();
  const kepemilikan = opStr.includes("DJKA") || opStr.includes("KEMENHUB") ? "DJKA (BMN)" : "KAI";
  const statusOp = cleanText(r.status_operasi) || (String(r.stat_ops) === "2" ? "Non Aktif" : "Aktif");
  const kelas = cleanText(r.kelas || r.kls_sta);
  const persinyalan = cleanText(r.persinyalan);
  const elevasi = cleanText(r.elevasi);
  const jmlPpka = cleanText(r.jml_ppka);

  const stObj = {
    objectid: r.objectid,
    id: `ST-${code ? `${code}-${r.objectid}` : r.objectid}`,
    code,
    rawName,
    displayName: rawName.toUpperCase().startsWith("STASIUN") ? rawName : `Stasiun ${rawName}`,
    daop,
    kabkot,
    kabNorm: normalizeKab(kabkot),
    provinsi,
    lintas: cleanText(r.linsta),
    kmNum,
    kmText: Number.isFinite(kmNum) ? formatKmText(kmNum) : cleanText(r.kmtsta),
    statusOp,
    kepemilikan,
    kelas,
    persinyalan,
    elevasi,
    jmlPpka,
    lat,
    lon,
  };

  stations.push(stObj);
  if (code) {
    if (!staByCode.has(code)) staByCode.set(code, []);
    staByCode.get(code).push(stObj);
  }
  if (!staByDaop.has(daop)) staByDaop.set(daop, []);
  staByDaop.get(daop).push(stObj);
}
console.log(`   -> ${stations.length} stasiun berhasil dimuat.`);

const CODE_ALIASES = {
  CIT: ["TB", "CKR"],
  TLM: ["TB", "CKR"],
  SDT: ["SB", "SGU"],
  SBE: ["SB", "SBI"],
  BAA: ["SB", "WO"],
  MLJ: ["ML", "MLK"],
  DPP: ["ML", "MLK"],
  DPPERT: ["ML", "MLK"],
  GRK: ["KRM", "KRG"],
  BAP: ["BDK", "MDN"],
  DSU: ["TBI", "KIS"],
  HL: ["KIS", "RAP"],
  TGD: ["BDT"],
  LAG: ["BDT"],
  KTJ: ["BDT"],
  KAJ: ["BKP", "PLI"],
  PBR: ["PBM"],
  X5: ["PBM"],
};

function resolveStationByCode(code, preferredDaop) {
  if (!code) return [];
  let list = staByCode.get(code) || [];
  if (!list.length && CODE_ALIASES[code]) {
    for (const alt of CODE_ALIASES[code]) {
      list = list.concat(staByCode.get(alt) || []);
    }
  }
  if (!list.length) return [];
  if (preferredDaop) {
    const inDaop = list.filter((s) => s.daop === preferredDaop);
    if (inDaop.length) return inDaop;
  }
  return list;
}

function findNearestStation(lat, lon, maxDeg = 999) {
  let best = null;
  let bestD = maxDeg;
  for (const s of stations) {
    const d = Math.hypot(lat - s.lat, lon - s.lon);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return { station: best, distDeg: bestD };
}

// ============================================================================
// 3. LOAD & REPAIR PATOK KM/HM (patok_kmhm.csv -> 56,600+ Mileposts)
// ============================================================================
console.log("2. Memuat dan memperbaiki koordinat patok_kmhm.csv...");
const patokRawLines = fs.readFileSync(path.join(OLAH_DIR, "patok_kmhm.csv"), "utf8").trim().split(/\r?\n/);
const patokList = [];
const patokByDaop = new Map();
const seenPatokKey = new Set();

for (let i = 1; i < patokRawLines.length; i++) {
  const c = patokRawLines[i].split(";");
  let kmLabel = cleanText(c[0]);
  let petakNote = cleanText(c[1]);
  let xStr = c[2];
  let yStr = c[3];
  let dStr = (c[4] || "").trim();
  let werks = cleanText(c[5]);

  // Handle rows shifted by an extra semicolon in kd_petak
  if (dStr.startsWith("-") || dStr.length > 3) {
    petakNote = cleanText(`${c[1] || ""} ${c[2] || ""}`);
    xStr = c[3];
    yStr = c[4];
    dStr = (c[5] || "").trim();
    werks = cleanText(c[6]);
  }

  const lon = parsePatokLon(xStr);
  const lat = parsePatokLat(yStr, dStr);
  if (!isValidIndonesiaCoord(lat, lon)) continue;

  const kmNum = parseKmFromText(kmLabel);
  let daop = normalizeDaop(dStr);
  const nearest = findNearestStation(lat, lon);
  if (!daop && nearest.station) daop = nearest.station.daop;

  const dedupKey = `${daop}|${kmLabel}|${lat.toFixed(5)}|${lon.toFixed(5)}`;
  if (seenPatokKey.has(dedupKey)) continue;
  seenPatokKey.add(dedupKey);

  const pObj = {
    id: `PK-${String(patokList.length + 1).padStart(5, "0")}`,
    kmLabel: kmLabel.toUpperCase().startsWith("KM") ? kmLabel : `KM ${kmLabel}`,
    kmNum,
    petakNote,
    werks,
    daop,
    lat,
    lon,
    nearestSta: nearest.station,
  };
  patokList.push(pObj);

  if (Number.isFinite(kmNum)) {
    if (!patokByDaop.has(daop)) patokByDaop.set(daop, []);
    patokByDaop.get(daop).push(pObj);
  }
}
console.log(`   -> ${patokList.length} titik Patok KM/HM valid berhasil diperbaiki.`);

// Spatial-KM Interpolation Helper
function pointToRefDist(lat, lon, refPoints) {
  if (!refPoints || !refPoints.length) return 0;
  if (refPoints.length === 1) {
    return Math.hypot(lat - refPoints[0].lat, lon - refPoints[0].lon);
  }
  const A = refPoints[0];
  const B = refPoints[1];
  const vx = B.lon - A.lon;
  const vy = B.lat - A.lat;
  const wx = lon - A.lon;
  const wy = lat - A.lat;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(lat - A.lat, lon - A.lon);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(lat - B.lat, lon - B.lon);
  const t = c1 / c2;
  return Math.hypot(lat - (A.lat + t * vy), lon - (A.lon + t * vx));
}

function geocodeByKmAndRefs(daop, km, refPoints, allowCrossDaop = false) {
  let pool = patokByDaop.get(daop) || [];
  if (allowCrossDaop || (!pool.length && refPoints?.length)) {
    // Include neighboring daop patoks near refPoints
    pool = patokList.filter((p) => Number.isFinite(p.kmNum));
  }

  if (Number.isFinite(km) && pool.length) {
    for (const tol of [0.25, 0.6, 2.0, 5.0]) {
      const cands = pool.filter((p) => Math.abs(p.kmNum - km) <= tol);
      if (!cands.length) continue;

      if (refPoints && refPoints.length) {
        cands.sort((a, b) => {
          const da = pointToRefDist(a.lat, a.lon, refPoints) + Math.abs(a.kmNum - km) * 0.02;
          const db = pointToRefDist(b.lat, b.lon, refPoints) + Math.abs(b.kmNum - km) * 0.02;
          return da - db;
        });
        const best = cands[0];
        const distToRef = pointToRefDist(best.lat, best.lon, refPoints);
        if (distToRef < 0.65) {
          const local = cands.filter((p) => Math.hypot(p.lat - best.lat, p.lon - best.lon) < 0.03);
          const lower = local.filter((p) => p.kmNum <= km).sort((a, b) => b.kmNum - a.kmNum)[0];
          const upper = local.filter((p) => p.kmNum >= km).sort((a, b) => a.kmNum - b.kmNum)[0];
          if (lower && upper && upper.kmNum > lower.kmNum && upper.kmNum - lower.kmNum <= 1.2) {
            const t = (km - lower.kmNum) / (upper.kmNum - lower.kmNum);
            return {
              lat: lower.lat + t * (upper.lat - lower.lat),
              lon: lower.lon + t * (upper.lon - lower.lon),
              source: "Interpolasi Patok KM/HM + Petak Stasiun",
            };
          }
          return {
            lat: best.lat,
            lon: best.lon,
            source: "Referensi Patok KM/HM + Petak Stasiun",
          };
        }
      } else {
        cands.sort((a, b) => Math.abs(a.kmNum - km) - Math.abs(b.kmNum - km));
        return {
          lat: cands[0].lat,
          lon: cands[0].lon,
          source: "Referensi Patok KM/HM Wilayah",
        };
      }
    }
  }

  if (refPoints && refPoints.length >= 2) {
    return {
      lat: (refPoints[0].lat + refPoints[1].lat) / 2,
      lon: (refPoints[0].lon + refPoints[1].lon) / 2,
      source: "Interpolasi Titik Tengah Petak Stasiun",
    };
  }
  if (refPoints && refPoints.length === 1) {
    return {
      lat: refPoints[0].lat,
      lon: refPoints[0].lon,
      source: "Referensi Stasiun Terdekat",
    };
  }
  return null;
}

// ============================================================================
// 4. PARSE ASET JPL JAWA-SUMATERA.xlsx (2,770 Official SAP Crossing Records)
// ============================================================================
console.log("3. Memuat ASET JPL JAWA-SUMATERA.xlsx...");
const wbAset = XLSX.readFile(path.join(OLAH_DIR, "ASET JPL JAWA-SUMATERA.xlsx"));
const asetJpls = [];
const seenAsetFl = new Set();

function mapSapGuardClass(clsRaw) {
  const c = String(clsRaw || "").toUpperCase().trim();
  if (c === "HAGAA") return "Dijaga JJ";
  if (c === "HAGAB") return "Dijaga OP";
  if (c === "HAGAC") return "Dijaga Pihak Luar";
  if (c === "HAGAD") return "Tidak Dijaga";
  return "JPL Resmi Lainnya";
}

function extractSapStationRefs(r, daop) {
  const desc = String(r.Description || "").toUpperCase();
  const nokai = String(r["No. K A I"] || "").toUpperCase();
  const sup = String(r["Superior FuncLoc"] || "").toUpperCase();
  const rawCodes = [];

  let m = desc.match(/ANTARA\s+([A-Z0-9]{2,6})\s*[-–\/]\s*([A-Z0-9]{2,6})/);
  if (m) rawCodes.push(m[1], m[2]);

  if (!rawCodes.length) {
    m = nokai.match(/\.([A-Z0-9]{2,6})\s*[-–]\s*([A-Z0-9]{2,6})$/);
    if (m) rawCodes.push(m[1], m[2]);
  }
  if (!rawCodes.length) {
    const parts = sup.split("-");
    if (parts[2]) {
      const p2 = parts[2];
      if (p2.startsWith("ST_")) rawCodes.push(p2.slice(3).replace(/_/g, ""));
      else if (p2.includes("_")) {
        for (const x of p2.split("_").filter(Boolean)) rawCodes.push(x);
      } else if (p2.length === 6 && /^[A-Z]{6}$/.test(p2)) {
        rawCodes.push(p2.slice(0, 3), p2.slice(3, 6));
      }
    }
  }
  if (!rawCodes.length) {
    m = nokai.match(/\.([A-Z0-9]{2,6})$/);
    if (m) rawCodes.push(m[1]);
  }
  if (!rawCodes.length) {
    for (const t of desc.split(/[\s\.\-\(\)\/]+/).filter(Boolean)) {
      if (!["JPL", "NO", "ANTARA", "POS", "KM", "ST", "DI", "BARU", "LAMA"].includes(t)) {
        if (resolveStationByCode(t, daop).length) rawCodes.push(t);
      }
    }
  }

  const pts = [];
  for (const c of rawCodes) {
    const resolved = resolveStationByCode(c, daop);
    if (resolved.length && !pts.some((p) => p.code === resolved[0].code)) {
      pts.push(resolved[0]);
    }
  }
  return { rawCodes: rawCodes.slice(0, 2), stations: pts.slice(0, 2) };
}

for (let i = 1; i < wbAset.SheetNames.length; i++) {
  const sName = wbAset.SheetNames[i];
  const daop = normalizeDaop(sName);
  const rows = XLSX.utils.sheet_to_json(wbAset.Sheets[sName]);
  for (const r of rows) {
    const fl = cleanText(r["Function Location"]);
    if (fl && seenAsetFl.has(fl)) continue;
    if (fl) seenAsetFl.add(fl);
    const desc = cleanText(r.Description);
    const nokai = cleanText(r["No. K A I"]);
    const sp = parseFloat(String(r["Start Point"] ?? "").replace(",", "."));
    const ep = parseFloat(String(r["End Point"] ?? "").replace(",", "."));
    const kmNum = Number.isFinite(sp) && sp > 0 ? sp : Number.isFinite(ep) ? ep : sp;
    const jplNo = extractJplNo(desc) || extractJplNo(nokai);
    const { rawCodes, stations: refStas } = extractSapStationRefs(r, daop);

    // Special handling for COT PUUK in Aceh (Krueng Mane - Krueng Geukueh)
    let geo = geocodeByKmAndRefs(daop, kmNum, refStas);
    if (!geo && desc.toUpperCase().includes("COT PUUK")) {
      const krm = resolveStationByCode("KRM", daop);
      if (krm.length) geo = { lat: krm[0].lat, lon: krm[0].lon, source: "Referensi Stasiun Terdekat" };
    }

    const extStatus = cleanText(r["Status Extern"]).toUpperCase();
    const kepemilikan = extStatus.includes("KAI") && !extStatus.includes("BMN") ? "KAI" : "DJKA (BMN)";
    const guardStatus = mapSapGuardClass(r.Class);
    const surface = cleanText(r.Manufacturer);
    const lebar = cleanText(r.Kapasitas);
    const supFl = cleanText(r["Superior FuncLoc"]);
    const lintasCode = supFl ? supFl.split(/[_-]/)[0] : "";

    const petakName =
      refStas.length === 2
        ? `${refStas[0].rawName} (${refStas[0].code}) - ${refStas[1].rawName} (${refStas[1].code})`
        : refStas.length === 1
        ? `${refStas[0].rawName} (${refStas[0].code})`
        : rawCodes.join(" - ");

    const nearSta = geo ? findNearestStation(geo.lat, geo.lon).station : refStas[0] || null;

    asetJpls.push({
      fl,
      daop,
      jplNo,
      kmNum,
      kmText: formatKmText(kmNum),
      desc,
      nokai,
      kepemilikan,
      guardStatus,
      surface,
      lebar,
      lintasCode,
      petakName,
      refStas,
      nearSta,
      geo,
      claimedByBg: false,
    });
  }
}
console.log(`   -> ${asetJpls.length} data ASET JPL SAP dimuat (${asetJpls.filter((a) => a.geo).length} tergeokode).`);

// ============================================================================
// 5. PARSE DATA JPL.xlsx (Sheet1 + Sheet2 = 1,244 Building Records) & LINK!
// ============================================================================
console.log("4. Memuat Data JPL.xlsx dan menghubungkan dengan ASET JPL + Patok KM/HM + Stasiun...");
const wbDataJpl = XLSX.readFile(path.join(OLAH_DIR, "Data JPL.xlsx"));
const djSheet1 = XLSX.utils.sheet_to_json(wbDataJpl.Sheets["Sheet1"]);
const djSheet2 = XLSX.utils.sheet_to_json(wbDataJpl.Sheets["Sheet2"]);

const dataJplMap = new Map();
// Preserve Sheet2 sequential order (sorted by Daop & ID BG along tracks!)
for (const r of [...djSheet2, ...djSheet1]) {
  const idBg = cleanText(r["ID BG"]);
  if (!idBg) continue;
  if (!dataJplMap.has(idBg)) {
    dataJplMap.set(idBg, { ...r });
  } else {
    const cur = dataJplMap.get(idBg);
    const kCur = cleanText(cur.Koordinat);
    const kNew = cleanText(r.Koordinat);
    if (!kCur && kNew) cur.Koordinat = r.Koordinat;
    if (!cleanText(cur.Remark) && cleanText(r.Remark)) cur.Remark = r.Remark;
  }
}

const dataJplRows = [...dataJplMap.values()];

// First pass: parse explicit GPS, KM, JPL No, and link to ASET JPL
const parsedDataJpl = dataJplRows.map((r, idx) => {
  const idBg = cleanText(r["ID BG"]);
  const bangunan = cleanText(r.Bangunan);
  const remark = cleanText(r.Remark);
  const daop = normalizeDaop(r.Wilayah);
  const jenisAtap = cleanText(r["Jenis Atap"]);
  const kabkot = cleanText(r["Kab Kota"]);
  const kabNorm = normalizeKab(kabkot);
  const provinsi = cleanText(r.Provinsi);
  const luas = parseFloat(r["Luas\r\n(M2)"] ?? r["Luas (M2)"] ?? r["Luas Total"] ?? "");

  // Explicit GPS coordinate check
  let gpsLat = NaN;
  let gpsLon = NaN;
  const kStr = cleanText(r.Koordinat);
  if (kStr && kStr.includes(",")) {
    const parts = kStr.split(",").map((x) => parseFloat(x.trim()));
    if (parts.length === 2 && isValidIndonesiaCoord(parts[0], parts[1])) {
      gpsLat = parts[0];
      gpsLon = parts[1];
    }
  }

  const jplNo = extractJplNo(remark) || extractJplNo(bangunan);
  let kmNum = parseKmFromText(remark);
  if (!Number.isFinite(kmNum)) kmNum = parseKmFromText(bangunan);

  // Match to ASET JPL (same Daop first; if none, check same Kab/Kota across neighboring Daop e.g. Mojokerto Daop 7/8)
  let cands = jplNo ? asetJpls.filter((a) => a.daop === daop && a.jplNo === jplNo) : [];
  if (!cands.length && jplNo && kabNorm) {
    cands = asetJpls.filter(
      (a) =>
        a.jplNo === jplNo &&
        a.nearSta &&
        (a.nearSta.kabNorm.includes(kabNorm) || kabNorm.includes(a.nearSta.kabNorm))
    );
  }

  let linkedAset = null;
  if (cands.length === 1) {
    linkedAset = cands[0];
  } else if (cands.length > 1) {
    if (Number.isFinite(gpsLat)) {
      cands.sort((a, b) => {
        const da = a.geo ? Math.hypot(a.geo.lat - gpsLat, a.geo.lon - gpsLon) : 999;
        const db = b.geo ? Math.hypot(b.geo.lat - gpsLat, b.geo.lon - gpsLon) : 999;
        return da - db;
      });
      linkedAset = cands[0];
    } else if (Number.isFinite(kmNum)) {
      cands.sort((a, b) => Math.abs(a.kmNum - kmNum) - Math.abs(b.kmNum - kmNum));
      if (Math.abs(cands[0].kmNum - kmNum) <= 6) linkedAset = cands[0];
    }
    if (!linkedAset && kabNorm) {
      const kabStas = stations.filter((s) => s.kabNorm && (s.kabNorm.includes(kabNorm) || kabNorm.includes(s.kabNorm)));
      if (kabStas.length) {
        cands.sort((a, b) => {
          const da = a.geo ? Math.min(...kabStas.map((s) => Math.hypot(a.geo.lat - s.lat, a.geo.lon - s.lon))) : 999;
          const db = b.geo ? Math.min(...kabStas.map((s) => Math.hypot(b.geo.lat - s.lat, b.geo.lon - s.lon))) : 999;
          return da - db;
        });
        linkedAset = cands[0];
      }
    }
    if (!linkedAset) linkedAset = cands[0];
  }

  if (linkedAset) {
    linkedAset.claimedByBg = true;
    if (!Number.isFinite(kmNum) && Number.isFinite(linkedAset.kmNum)) {
      kmNum = linkedAset.kmNum;
    }
  }

  return {
    idx,
    idBg,
    bangunan,
    remark,
    daop,
    jenisAtap,
    kabkot,
    kabNorm,
    provinsi,
    luas: Number.isFinite(luas) ? Number(luas.toFixed(2)) : "",
    gpsLat,
    gpsLon,
    jplNo,
    kmNum,
    linkedAset,
  };
});

// Second pass: for any row STILL lacking kmNum & gpsLat (the ~44 unnumbered guardhouses),
// check: (a) station name mentioned in Bangunan/Remark (e.g. "Terowongan Ijo", "Sukoharjo"),
// or (b) interpolate KM from adjacent ID BG neighbors in the same Wilayah & Kab/Kota!
for (let i = 0; i < parsedDataJpl.length; i++) {
  const item = parsedDataJpl[i];
  if (Number.isFinite(item.gpsLat) || Number.isFinite(item.kmNum)) continue;

  const textUpper = `${item.bangunan} ${item.remark}`.toUpperCase();
  // Try matching a station name in the same Daop or Kab/Kota
  const candidateStas = stations.filter(
    (s) =>
      s.rawName.length >= 3 &&
      (s.daop === item.daop || (item.kabNorm && s.kabNorm.includes(item.kabNorm))) &&
      textUpper.includes(s.rawName.toUpperCase())
  );
  if (candidateStas.length) {
    candidateStas.sort((a, b) => b.rawName.length - a.rawName.length);
    item.matchedStationByName = candidateStas[0];
    continue;
  }

  // Try interpolating KM from nearest preceding & succeeding neighbors in same Wilayah (+ Kab/Kota)
  let prevKm = NaN;
  let nextKm = NaN;
  for (let p = i - 1; p >= Math.max(0, i - 8); p--) {
    if (parsedDataJpl[p].daop === item.daop && parsedDataJpl[p].kabNorm === item.kabNorm && Number.isFinite(parsedDataJpl[p].kmNum)) {
      prevKm = parsedDataJpl[p].kmNum;
      break;
    }
  }
  for (let n = i + 1; n <= Math.min(parsedDataJpl.length - 1, i + 8); n++) {
    if (parsedDataJpl[n].daop === item.daop && parsedDataJpl[n].kabNorm === item.kabNorm && Number.isFinite(parsedDataJpl[n].kmNum)) {
      nextKm = parsedDataJpl[n].kmNum;
      break;
    }
  }
  if (Number.isFinite(prevKm) && Number.isFinite(nextKm) && Math.abs(prevKm - nextKm) < 45) {
    item.kmNum = (prevKm + nextKm) / 2;
    item.kmInterpolatedFromNeighbors = true;
  } else if (Number.isFinite(prevKm)) {
    item.kmNum = prevKm;
    item.kmInterpolatedFromNeighbors = true;
  } else if (Number.isFinite(nextKm)) {
    item.kmNum = nextKm;
    item.kmInterpolatedFromNeighbors = true;
  }
}

// Third pass: finalize coordinates for all 1,244 Data JPL rows!
const unifiedJplRecords = [];

for (const item of parsedDataJpl) {
  let lat = item.gpsLat;
  let lon = item.gpsLon;
  let coordSource = "Koordinat Asli GPS (Data JPL)";

  if (!isValidIndonesiaCoord(lat, lon)) {
    if (item.matchedStationByName) {
      lat = item.matchedStationByName.lat;
      lon = item.matchedStationByName.lon;
      coordSource = `Referensi Nama Stasiun/Lokasi (${item.matchedStationByName.rawName})`;
    } else {
      // Build reference points: linkedAset stations first, else stations in same Kab/Kota!
      let refPts = item.linkedAset?.refStas?.length ? item.linkedAset.refStas : [];
      if (!refPts.length && item.kabNorm) {
        let kabStas = stations.filter(
          (s) => s.daop === item.daop && s.kabNorm && (s.kabNorm.includes(item.kabNorm) || item.kabNorm.includes(s.kabNorm))
        );
        if (!kabStas.length) {
          kabStas = stations.filter((s) => s.kabNorm && (s.kabNorm.includes(item.kabNorm) || item.kabNorm.includes(s.kabNorm)));
        }
        if (kabStas.length) {
          refPts = [
            {
              lat: kabStas.reduce((acc, s) => acc + s.lat, 0) / kabStas.length,
              lon: kabStas.reduce((acc, s) => acc + s.lon, 0) / kabStas.length,
            },
          ];
        }
      }

      const geo = geocodeByKmAndRefs(item.daop, item.kmNum, refPts, !refPts.length);
      if (geo) {
        lat = geo.lat;
        lon = geo.lon;
        coordSource = item.kmInterpolatedFromNeighbors
          ? "Interpolasi Urutan ID Bangunan + Patok KM/HM"
          : geo.source;
      } else if (item.linkedAset?.geo) {
        lat = item.linkedAset.geo.lat;
        lon = item.linkedAset.geo.lon;
        coordSource = item.linkedAset.geo.source;
      } else {
        // Ultimate fallback: nearest station in same Daop
        const daopStas = staByDaop.get(item.daop) || stations;
        lat = daopStas[0].lat;
        lon = daopStas[0].lon;
        coordSource = "Estimasi Stasiun Wilayah Daop/Divre";
      }
    }
  }

  const la = item.linkedAset;
  const nearSta = findNearestStation(lat, lon).station;
  const noJplLabel = item.jplNo ? `JPL ${item.jplNo}` : la?.jplNo ? `JPL ${la.jplNo}` : "";
  const kmText = Number.isFinite(item.kmNum) ? formatKmText(item.kmNum) : la?.kmText || "";
  const petak = la?.petakName || (nearSta ? `Sekitar ${nearSta.rawName} (${nearSta.code})` : "");
  const namaAset = noJplLabel
    ? `${noJplLabel}${la?.petakName ? ` (${la.petakName})` : item.bangunan ? ` - ${item.bangunan}` : ""}`
    : item.bangunan || item.remark || `JPL ${item.idBg}`;

  const techParts = [];
  if (item.jenisAtap) techParts.push(`Atap: ${item.jenisAtap}`);
  if (item.luas) techParts.push(`Luas Pos: ${item.luas} m2`);
  if (la?.surface) techParts.push(`Perkerasan: ${la.surface}`);
  if (la?.lebar) techParts.push(`Lebar: ${la.lebar} m`);
  if (item.remark) techParts.push(`Ket: ${item.remark}`);

  unifiedJplRecords.push({
    id_aset: `JPL-${item.idBg}`,
    kategori_aset: "JPL",
    sub_kategori: la ? `JPL ${la.guardStatus}` : "Pos/Bangunan JPL",
    kode_aset: la?.fl || item.idBg,
    id_bangunan: item.idBg,
    no_jpl: noJplLabel,
    no_kai: la?.nokai || "",
    nama_aset: namaAset,
    daop_divre: item.daop || la?.daop || nearSta?.daop || "",
    lintas: la?.lintasCode || nearSta?.lintas || "",
    petak_jalan: petak,
    stasiun_terdekat: nearSta ? `${nearSta.rawName}${nearSta.code ? ` (${nearSta.code})` : ""}` : "",
    km_lokasi: kmText,
    km_angka: Number.isFinite(item.kmNum) ? Number(item.kmNum.toFixed(3)) : "",
    status_operasi: item.bangunan.toLowerCase().includes("tidak digunakan") || item.bangunan.toLowerCase().includes("blm aktif") ? "Non Aktif" : "Aktif",
    kepemilikan: la?.kepemilikan || (item.bangunan.toUpperCase().includes("DJKA") ? "DJKA (BMN)" : "KAI"),
    status_penjagaan: la?.guardStatus || "Dijaga JJ",
    detail_teknis: techParts.join(" | "),
    kab_kota: item.kabkot || nearSta?.kabkot || "",
    provinsi: item.provinsi || nearSta?.provinsi || "",
    sumber_data: la ? "Data JPL.xlsx + ASET JPL JAWA-SUMATERA.xlsx" : "Data JPL.xlsx",
    sumber_koordinat: coordSource,
    geom_type: "POINT",
    latitude: formatCoord(lat),
    longitude: formatCoord(lon),
    lat_start: "",
    lon_start: "",
    lat_end: "",
    lon_end: "",
    geom: `POINT(${formatCoord(lon)} ${formatCoord(lat)})`,
  });
}

// Add all unclaimed official SAP JPL records from ASET JPL JAWA-SUMATERA.xlsx
for (const a of asetJpls) {
  if (a.claimedByBg || !a.geo) continue;
  const lat = a.geo.lat;
  const lon = a.geo.lon;
  const nearSta = a.nearSta || findNearestStation(lat, lon).station;
  const noJplLabel = a.jplNo ? `JPL ${a.jplNo}` : "";

  const techParts = [];
  if (a.surface) techParts.push(`Perkerasan: ${a.surface}`);
  if (a.lebar) techParts.push(`Lebar: ${a.lebar} m`);
  if (a.desc) techParts.push(`SAP: ${a.desc}`);

  unifiedJplRecords.push({
    id_aset: `JPL-${a.fl}`,
    kategori_aset: "JPL",
    sub_kategori: `JPL ${a.guardStatus}`,
    kode_aset: a.fl,
    id_bangunan: "",
    no_jpl: noJplLabel,
    no_kai: a.nokai,
    nama_aset: a.desc || (noJplLabel ? `${noJplLabel} (${a.petakName})` : `JPL ${a.fl}`),
    daop_divre: a.daop,
    lintas: a.lintasCode || nearSta?.lintas || "",
    petak_jalan: a.petakName,
    stasiun_terdekat: nearSta ? `${nearSta.rawName}${nearSta.code ? ` (${nearSta.code})` : ""}` : "",
    km_lokasi: a.kmText,
    km_angka: Number.isFinite(a.kmNum) ? Number(a.kmNum.toFixed(3)) : "",
    status_operasi: "Aktif",
    kepemilikan: a.kepemilikan,
    status_penjagaan: a.guardStatus,
    detail_teknis: techParts.join(" | "),
    kab_kota: nearSta?.kabkot || "",
    provinsi: nearSta?.provinsi || "",
    sumber_data: "ASET JPL JAWA-SUMATERA.xlsx",
    sumber_koordinat: a.geo.source,
    geom_type: "POINT",
    latitude: formatCoord(lat),
    longitude: formatCoord(lon),
    lat_start: "",
    lon_start: "",
    lat_end: "",
    lon_end: "",
    geom: `POINT(${formatCoord(lon)} ${formatCoord(lat)})`,
  });
}
console.log(`   -> Total ${unifiedJplRecords.length} aset JPL tergabung & 100% memiliki koordinat.`);

// ============================================================================
// 6. BUILD STASIUN RECORDS
// ============================================================================
const stasiunRecords = stations.map((s) => {
  const techParts = [];
  if (s.kelas) techParts.push(`Kelas: ${s.kelas}`);
  if (s.persinyalan) techParts.push(`Persinyalan: ${s.persinyalan}`);
  if (s.elevasi) techParts.push(`Elevasi: ${s.elevasi} m`);
  if (s.jmlPpka) techParts.push(`PPKA: ${s.jmlPpka}`);

  return {
    id_aset: s.id,
    kategori_aset: "Stasiun",
    sub_kategori: s.kelas ? `Stasiun Kelas ${s.kelas}` : "Stasiun Kereta Api",
    kode_aset: s.code,
    id_bangunan: "",
    no_jpl: "",
    no_kai: s.code,
    nama_aset: s.code ? `${s.displayName} (${s.code})` : s.displayName,
    daop_divre: s.daop,
    lintas: s.lintas,
    petak_jalan: s.code ? `Emplasemen ${s.rawName} (${s.code})` : s.rawName,
    stasiun_terdekat: s.code ? `${s.rawName} (${s.code})` : s.rawName,
    km_lokasi: s.kmText,
    km_angka: Number.isFinite(s.kmNum) ? Number(s.kmNum.toFixed(3)) : "",
    status_operasi: s.statusOp,
    kepemilikan: s.kepemilikan,
    status_penjagaan: "",
    detail_teknis: techParts.join(" | "),
    kab_kota: s.kabkot,
    provinsi: s.provinsi,
    sumber_data: "Data Stasiun.xlsx",
    sumber_koordinat: "Koordinat Asli GPS (Data Stasiun)",
    geom_type: "POINT",
    latitude: formatCoord(s.lat),
    longitude: formatCoord(s.lon),
    lat_start: "",
    lon_start: "",
    lat_end: "",
    lon_end: "",
    geom: `POINT(${formatCoord(s.lon)} ${formatCoord(s.lat)})`,
  };
});

// ============================================================================
// 7. PARSE & CLEAN DATA JALUR REL (LINESTRING + Spatial Station Snapping)
// ============================================================================
console.log("5. Memuat dan merapikan Data Jalur Rel.xlsx...");
const wbRel = XLSX.readFile(path.join(OLAH_DIR, "Data Jalur Rel.xlsx"));
const rawRel = XLSX.utils.sheet_to_json(wbRel.Sheets[wbRel.SheetNames[0]]);
const jalurRecords = [];
const seenRelGeom = new Set();

for (const r of rawRel) {
  const lat1 = parseFloat(String(r.lat_start ?? "").replace(",", "."));
  const lon1 = parseFloat(String(r.lon_start ?? "").replace(",", "."));
  const lat2 = parseFloat(String(r.lat_end ?? "").replace(",", "."));
  const lon2 = parseFloat(String(r.lon_end ?? "").replace(",", "."));
  if (!isValidIndonesiaCoord(lat1, lon1) || !isValidIndonesiaCoord(lat2, lon2)) continue;

  // Skip degenerate zero-length segments (invalid WKT LINESTRING in Carto/PostGIS/BigQuery)
  if (Math.abs(lat1 - lat2) < 1e-8 && Math.abs(lon1 - lon2) < 1e-8) continue;

  const geomKey = `${lat1.toFixed(6)},${lon1.toFixed(6)}->${lat2.toFixed(6)},${lon2.toFixed(6)}`;
  if (seenRelGeom.has(geomKey)) continue;
  seenRelGeom.add(geomKey);

  const midLat = (lat1 + lat2) / 2;
  const midLon = (lon1 + lon2) / 2;

  // Spatially verify endpoints against Data Stasiun so misaligned/blank Java rows get accurate Daop & Petak!
  const n1 = findNearestStation(lat1, lon1);
  const n2 = findNearestStation(lat2, lon2);
  const isSulawesi = lon1 > 118.5;

  let daop = "";
  let petakJalan = "";
  let lintas = cleanText(r.lintasid);
  let kabkot = "";
  let provinsi = "";
  let nearStaLabel = "";

  if (isSulawesi) {
    daop = "SULAWESI SELATAN";
    petakJalan = "Makassar - Parepare";
    lintas = "Trans Sulawesi (Makassar - Parepare)";
    kabkot = "KAB. MAROS / BARRU";
    provinsi = "SULAWESI SELATAN";
  } else {
    const origP1 = cleanText(r.petak1);
    const origP2 = cleanText(r.petak2);
    // Check if original petak1 actually matches lat1/lon1 within ~0.2 deg (true for Sumatra rows 654+)
    const origMatches =
      origP1 &&
      n1.station &&
      (n1.station.rawName.toUpperCase().includes(origP1.toUpperCase()) ||
        origP1.toUpperCase().includes(n1.station.rawName.toUpperCase()) ||
        r.objectid >= 654);

    daop = n1.station ? n1.station.daop : normalizeDaop(r.daopdivre || r.wilker || r.bt);
    kabkot = n1.station?.kabkot || "";
    provinsi = n1.station?.provinsi || "";
    nearStaLabel = n1.station ? `${n1.station.rawName}${n1.station.code ? ` (${n1.station.code})` : ""}` : "";

    if (origMatches && (origP1 || origP2)) {
      petakJalan = [origP1, origP2].filter(Boolean).join(" - ");
    } else if (n1.station && n2.station) {
      petakJalan =
        n1.station.id === n2.station.id
          ? `Sekitar ${n1.station.rawName}`
          : `${n1.station.rawName} - ${n2.station.rawName}`;
      // Clear mismatched lintasid on scrambled Java rows
      lintas = n1.station.lintas || "";
    }
  }

  const namobj = cleanText(r.namobj) || "Track Raya";
  const statusOp =
    cleanText(r.remark) ||
    (String(r.stat_ops) === "2" ? "Non Aktif" : "Aktif");
  const jmlRelNum = parseInt(r.jmlrel, 10);
  const jmlRel = Number.isFinite(jmlRelNum) && jmlRelNum > 0 && jmlRelNum < 10 ? jmlRelNum : "";
  const idWo = r.objectid >= 654 ? cleanText(r.id_wo) : "";
  const kmStart = r.objectid >= 654 ? cleanText(r.km_start) : "";
  const kmEnd = r.objectid >= 654 ? cleanText(r.km_end) : "";
  const kmText = kmStart && kmEnd ? `KM ${kmStart} - KM ${kmEnd}` : kmStart ? `KM ${kmStart}` : "";

  const techParts = [`Tipe: ${namobj}`];
  if (jmlRel) techParts.push(`Jumlah Jalur: ${jmlRel}`);

  jalurRecords.push({
    id_aset: `JR-${String(r.objectid).padStart(4, "0")}`,
    kategori_aset: "Jalur Rel",
    sub_kategori: namobj.toLowerCase().includes("emplacement") ? "Jalur Emplasemen" : "Jalur Raya",
    kode_aset: idWo || `REL-${r.objectid}`,
    id_bangunan: "",
    no_jpl: "",
    no_kai: idWo,
    nama_aset: petakJalan ? `Jalur Rel ${petakJalan}` : `Jalur Rel Segmen ${r.objectid}`,
    daop_divre: daop,
    lintas,
    petak_jalan: petakJalan,
    stasiun_terdekat: nearStaLabel,
    km_lokasi: kmText,
    km_angka: kmStart && Number.isFinite(Number(kmStart)) ? Number(kmStart) : "",
    status_operasi: statusOp,
    kepemilikan: "DJKA (BMN)",
    status_penjagaan: "",
    detail_teknis: techParts.join(" | "),
    kab_kota: kabkot,
    provinsi,
    sumber_data: "Data Jalur Rel.xlsx",
    sumber_koordinat: "Koordinat Segmen Garis Asli (WKT LineString)",
    geom_type: "LINESTRING",
    latitude: formatCoord(midLat),
    longitude: formatCoord(midLon),
    lat_start: formatCoord(lat1),
    lon_start: formatCoord(lon1),
    lat_end: formatCoord(lat2),
    lon_end: formatCoord(lon2),
    geom: `LINESTRING(${formatCoord(lon1)} ${formatCoord(lat1)}, ${formatCoord(lon2)} ${formatCoord(lat2)})`,
  });
}
console.log(`   -> ${jalurRecords.length} segmen Jalur Rel valid (tanpa duplikat/zero-length).`);

// ============================================================================
// 8. PARSE RUMAH DINAS PERISTIRAHATAN (Griya Karya & Rumah Singgah)
// ============================================================================
console.log("6. Memuat rumah_dinas_peristriahatan_koordinat.xlsx...");
const wbRumah = XLSX.readFile(path.join(OLAH_DIR, "rumah_dinas_peristriahatan_koordinat.xlsx"));
const rumahRecords = [];

for (const sName of wbRumah.SheetNames) {
  const isSinggah = sName.toLowerCase().includes("singgah");
  const kategori = isSinggah ? "Rumah Singgah" : "Griya Karya";
  const prefix = isSinggah ? "RS" : "GK";
  const rows = XLSX.utils.sheet_to_json(wbRumah.Sheets[sName], { header: 1 });

  let currentDaop = "DIVRE I SUMATERA UTARA";
  let seq = 0;

  for (const row of rows) {
    if (!row || !row.length) continue;
    const c0 = cleanText(row[0]);
    if (/^(I|II|III|IV|V)\.\s*/i.test(c0) || c0.toUpperCase().includes("DIVRE") || c0.toUpperCase().includes("DAOP")) {
      currentDaop = normalizeDaop(c0) || currentDaop;
      continue;
    }

    let rawName = cleanText(row[1]).replace(/RUM,AH/gi, "RUMAH");
    if (!rawName || rawName.toLowerCase().startsWith("nama ")) continue;

    const lat = parseFloat(String(row[4] ?? "").replace(",", "."));
    const lon = parseFloat(String(row[5] ?? "").replace(",", "."));
    if (!isValidIndonesiaCoord(lat, lon)) continue;

    seq++;
    const lokasi = cleanText(row[2]).replace(/Gelembung/gi, "Gelumbang").replace(/Lubuklinggai/gi, "Lubuklinggau");
    const alamat = cleanText(row[3]);
    const nearSta = findNearestStation(lat, lon).station;

    // Extract Kab/Kota & Provinsi from alamat or nearest station
    let kabkot = nearSta?.kabkot || "";
    let provinsi = nearSta?.provinsi || "";
    const addrParts = alamat.split(",").map((x) => x.trim()).filter(Boolean);
    const kabMatch = addrParts.find((p) => /^(Kab\.|Kota\s)/i.test(p));
    if (kabMatch) kabkot = kabMatch;
    if (addrParts.length >= 2) {
      const provCandidate = addrParts[addrParts.length - 1].replace(/\s*\d{5}$/, "").trim();
      if (provCandidate) provinsi = provCandidate;
    }

    rumahRecords.push({
      id_aset: `${prefix}-${String(seq).padStart(3, "0")}`,
      kategori_aset: kategori,
      sub_kategori: "Rumah Dinas Peristirahatan",
      kode_aset: `${prefix}-${String(seq).padStart(3, "0")}`,
      id_bangunan: "",
      no_jpl: "",
      no_kai: "",
      nama_aset: rawName,
      daop_divre: currentDaop,
      lintas: nearSta?.lintas || "",
      petak_jalan: lokasi,
      stasiun_terdekat: nearSta ? `${nearSta.rawName}${nearSta.code ? ` (${nearSta.code})` : ""}` : lokasi,
      km_lokasi: nearSta?.kmText || "",
      km_angka: Number.isFinite(nearSta?.kmNum) ? Number(nearSta.kmNum.toFixed(3)) : "",
      status_operasi: "Aktif",
      kepemilikan: "KAI",
      status_penjagaan: "",
      detail_teknis: alamat ? `Lokasi: ${lokasi} | Alamat: ${alamat}` : `Lokasi: ${lokasi}`,
      kab_kota: kabkot,
      provinsi,
      sumber_data: "rumah_dinas_peristriahatan_koordinat.xlsx",
      sumber_koordinat: "Koordinat Asli GPS (Rumah Dinas)",
      geom_type: "POINT",
      latitude: formatCoord(lat),
      longitude: formatCoord(lon),
      lat_start: "",
      lon_start: "",
      lat_end: "",
      lon_end: "",
      geom: `POINT(${formatCoord(lon)} ${formatCoord(lat)})`,
    });
  }
}
console.log(`   -> ${rumahRecords.length} aset Griya Karya & Rumah Singgah berhasil dimuat.`);

// ============================================================================
// 9. BUILD PATOK KM/HM RECORDS
// ============================================================================
const patokRecords = patokList.map((p) => {
  const ns = p.nearestSta;
  const techParts = [];
  if (p.werks) techParts.push(`Plant: ${p.werks}`);
  if (p.petakNote) techParts.push(`Catatan: ${p.petakNote}`);

  return {
    id_aset: p.id,
    kategori_aset: "Patok KM/HM",
    sub_kategori: "Patok Kilometer / Hektometer",
    kode_aset: p.kmLabel,
    id_bangunan: "",
    no_jpl: "",
    no_kai: "",
    nama_aset: `Patok ${p.kmLabel}${p.daop ? ` (${p.daop})` : ""}`,
    daop_divre: p.daop,
    lintas: ns?.lintas || "",
    petak_jalan: p.petakNote || (ns ? `Sekitar ${ns.rawName}` : ""),
    stasiun_terdekat: ns ? `${ns.rawName}${ns.code ? ` (${ns.code})` : ""}` : "",
    km_lokasi: Number.isFinite(p.kmNum) ? formatKmText(p.kmNum) : p.kmLabel,
    km_angka: Number.isFinite(p.kmNum) ? Number(p.kmNum.toFixed(3)) : "",
    status_operasi: "Aktif",
    kepemilikan: "DJKA (BMN)",
    status_penjagaan: "",
    detail_teknis: techParts.join(" | "),
    kab_kota: ns?.kabkot || "",
    provinsi: ns?.provinsi || "",
    sumber_data: "patok_kmhm.csv",
    sumber_koordinat: "Perbaikan Format Desimal Patok KM/HM",
    geom_type: "POINT",
    latitude: formatCoord(p.lat),
    longitude: formatCoord(p.lon),
    lat_start: "",
    lon_start: "",
    lat_end: "",
    lon_end: "",
    geom: `POINT(${formatCoord(p.lon)} ${formatCoord(p.lat)})`,
  };
});

// ============================================================================
// 10. EXPORT CSV FILES FOR CARTO
// ============================================================================
const COLUMNS = [
  "id_aset",
  "kategori_aset",
  "sub_kategori",
  "kode_aset",
  "id_bangunan",
  "no_jpl",
  "no_kai",
  "nama_aset",
  "daop_divre",
  "lintas",
  "petak_jalan",
  "stasiun_terdekat",
  "km_lokasi",
  "km_angka",
  "status_operasi",
  "kepemilikan",
  "status_penjagaan",
  "detail_teknis",
  "kab_kota",
  "provinsi",
  "sumber_data",
  "sumber_koordinat",
  "geom_type",
  "latitude",
  "longitude",
  "lat_start",
  "lon_start",
  "lat_end",
  "lon_end",
  "geom",
];

function writeCartoCsv(filePath, records) {
  try {
    const lines = [COLUMNS.join(",")];
    for (const rec of records) {
      lines.push(COLUMNS.map((col) => csvEscape(rec[col])).join(","));
    }
    fs.writeFileSync(filePath, lines.join("\n") + "\n", "utf8");
  } catch (err) {
    if (err.code === "EBUSY") {
      console.warn(`   [Peringatan] Lewati tulis ulang ${path.basename(filePath)} karena sedang dibuka di aplikasi lain.`);
    } else {
      throw err;
    }
  }
}

const griyaRecords = rumahRecords.filter((r) => r.kategori_aset === "Griya Karya");
const singgahRecords = rumahRecords.filter((r) => r.kategori_aset === "Rumah Singgah");

const coreAssets = [
  ...jalurRecords,
  ...stasiunRecords,
  ...unifiedJplRecords,
  ...rumahRecords,
];

const allAssetsWithPatok = [
  ...coreAssets,
  ...patokRecords,
];

const outFull = path.join(OLAH_DIR, "data_gabungan_carto.csv");
const outCore = path.join(OLAH_DIR, "data_gabungan_carto_aset_utama.csv");
const outXlsx = path.join(OLAH_DIR, "data_gabungan_carto.xlsx");

writeCartoCsv(outFull, allAssetsWithPatok);
writeCartoCsv(outCore, coreAssets);

// ============================================================================
// 11. EXPORT MULTI-SHEET EXCEL WORKBOOK (.XLSX) PER KATEGORI ASET
// ============================================================================
console.log("7. Menyusun workbook Excel multi-sheet (data_gabungan_carto.xlsx)...");

const NUMERIC_COLS = new Set([
  "km_angka",
  "latitude",
  "longitude",
  "lat_start",
  "lon_start",
  "lat_end",
  "lon_end",
]);

const COL_WIDTHS = [
  { wch: 16 }, // id_aset
  { wch: 16 }, // kategori_aset
  { wch: 24 }, // sub_kategori
  { wch: 15 }, // kode_aset
  { wch: 14 }, // id_bangunan
  { wch: 12 }, // no_jpl
  { wch: 18 }, // no_kai
  { wch: 36 }, // nama_aset
  { wch: 24 }, // daop_divre
  { wch: 24 }, // lintas
  { wch: 32 }, // petak_jalan
  { wch: 26 }, // stasiun_terdekat
  { wch: 15 }, // km_lokasi
  { wch: 12 }, // km_angka
  { wch: 14 }, // status_operasi
  { wch: 14 }, // kepemilikan
  { wch: 20 }, // status_penjagaan
  { wch: 45 }, // detail_teknis
  { wch: 24 }, // kab_kota
  { wch: 20 }, // provinsi
  { wch: 36 }, // sumber_data
  { wch: 38 }, // sumber_koordinat
  { wch: 13 }, // geom_type
  { wch: 13 }, // latitude
  { wch: 13 }, // longitude
  { wch: 13 }, // lat_start
  { wch: 13 }, // lon_start
  { wch: 13 }, // lat_end
  { wch: 13 }, // lon_end
  { wch: 48 }, // geom
];

function buildAssetSheet(records) {
  const aoa = [COLUMNS];
  for (const rec of records) {
    const row = COLUMNS.map((col) => {
      const val = rec[col];
      if (val === "" || val === null || val === undefined) return "";
      if (NUMERIC_COLS.has(col)) {
        const n = Number(val);
        return Number.isFinite(n) ? n : val;
      }
      return val;
    });
    aoa.push(row);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = COL_WIDTHS;
  if (records.length > 0) {
    const endColLetter = XLSX.utils.encode_col(COLUMNS.length - 1);
    ws["!autofilter"] = { ref: `A1:${endColLetter}${records.length + 1}` };
  }
  return ws;
}

const wbOut = XLSX.utils.book_new();

const summaryAoa = [
  ["Nama Sheet", "Kategori Aset", "Jumlah Baris", "Tipe Geometri (WKT)", "Kelengkapan Koordinat", "Sumber Data Utama"],
  ["Jalur Rel", "Jalur Rel", jalurRecords.length, "LINESTRING", "100%", "Data Jalur Rel.xlsx (diselaraskan dengan Stasiun)"],
  ["Stasiun", "Stasiun", stasiunRecords.length, "POINT", "100%", "Data Stasiun.xlsx"],
  ["JPL", "JPL (Perlintasan Sebidang)", unifiedJplRecords.length, "POINT", "100%", "Data JPL.xlsx + ASET JPL JAWA-SUMATERA.xlsx + Interpolasi KM Patok/Stasiun"],
  ["Griya Karya", "Griya Karya", griyaRecords.length, "POINT", "100%", "rumah_dinas_peristriahatan_koordinat.xlsx (Sheet Griya Karya)"],
  ["Rumah Singgah", "Rumah Singgah", singgahRecords.length, "POINT", "100%", "rumah_dinas_peristriahatan_koordinat.xlsx (Sheet Rumah Singgah)"],
  ["Patok KM-HM", "Patok KM/HM", patokRecords.length, "POINT", "100%", "patok_kmhm.csv (perbaikan format desimal koordinat)"],
  ["TOTAL", "Seluruh Aset", allAssetsWithPatok.length, "POINT & LINESTRING", "100%", "6 File di Data/Olah"],
];
const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
wsSummary["!cols"] = [
  { wch: 18 },
  { wch: 26 },
  { wch: 15 },
  { wch: 22 },
  { wch: 22 },
  { wch: 68 },
];

XLSX.utils.book_append_sheet(wbOut, wsSummary, "Ringkasan");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(jalurRecords), "Jalur Rel");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(stasiunRecords), "Stasiun");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(unifiedJplRecords), "JPL");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(griyaRecords), "Griya Karya");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(singgahRecords), "Rumah Singgah");
XLSX.utils.book_append_sheet(wbOut, buildAssetSheet(patokRecords), "Patok KM-HM");

XLSX.writeFile(wbOut, outXlsx, { compression: true });

console.log("\n=== RINGKASAN EKSPOR CARTO (CSV & XLSX) ===");
console.log(`1. Jalur Rel          : ${jalurRecords.length} baris (LINESTRING)`);
console.log(`2. Stasiun            : ${stasiunRecords.length} baris (POINT)`);
console.log(`3. JPL (Tergabung)    : ${unifiedJplRecords.length} baris (POINT)`);
console.log(`4. Griya Karya        : ${griyaRecords.length} baris (POINT)`);
console.log(`5. Rumah Singgah      : ${singgahRecords.length} baris (POINT)`);
console.log(`6. Patok KM/HM        : ${patokRecords.length} baris (POINT)`);
console.log(`-----------------------------------------`);
console.log(`-> File XLSX Multi-Sheet       : ${outXlsx}`);
console.log(`-> File CSV Lengkap            : ${outFull} (${allAssetsWithPatok.length} baris)`);
console.log(`-> File CSV Aset Utama         : ${outCore} (${coreAssets.length} baris)`);
