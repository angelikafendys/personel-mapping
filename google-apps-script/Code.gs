/**
 * Google Apps Script untuk Sinkronisasi 2-Arah (Live Sync) Aplikasi Mapping IBPR & Personel KAI
 *
 * Cara Pasang:
 * 1. Buat Google Spreadsheet baru di Google Drive.
 * 2. Buka menu Extensions > Apps Script.
 * 3. Hapus kode default, paste seluruh script ini, lalu Save.
 * 4. Klik Deploy > New deployment > Type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone (atau Anyone within your Google Workspace organization)
 * 5. Copy URL Web App (.../exec) dan masukkan ke menu "Sync Google Sheets" di website (atau env GOOGLE_SHEETS_WEBHOOK_URL di Vercel).
 */

const SHEET_SCHEMAS = {
  IBPR: [
    "id",
    "assetId",
    "assetName",
    "assetType",
    "lokasi",
    "daop",
    "kategori",
    "bahaya",
    "potensiRisiko",
    "dampak",
    "pengendalianExisting",
    "likelihood",
    "severity",
    "riskScore",
    "tingkatRisiko",
    "rencanaMitigasi",
    "pic",
    "deadline",
    "status",
    "source",
    "updatedBy",
    "updatedAt",
  ],
  Kebutuhan_SDM: [
    "id",
    "assetId",
    "assetName",
    "assetType",
    "daop",
    "team",
    "jabatan",
    "tempatDilayani",
    "shiftPerHari",
    "orangPerShift",
    "koefisien",
    "indeks",
    "kebutuhanHitungan",
    "kebutuhanDitetapkan",
    "organik",
    "nonOrganik",
    "jumlahEksisting",
    "selisih",
    "updatedAt",
  ],
  Personel: [
    "id",
    "nipp",
    "nama",
    "jabatan",
    "posisiAsli",
    "personnelArea",
    "abbrOrg",
    "abbrKorsa",
    "korsaText",
    "pyGroup",
    "jobGroup",
    "empSubgroup",
    "assetId",
    "lokasi",
    "kedudukan",
    "wilayah",
    "statusKepegawaian",
    "tanggalLahir",
    "tmtBekerja",
    "tmtOrganik",
    "tmtJabatan",
    "tmtPensiun",
    "tahunPensiun",
    "ijazah",
    "jurusan",
    "noTelepon",
    "noSertifikat",
    "masaBerlakuSertifikat",
    "statusSertifikasi",
    "statusAktif",
    "mutasiStatus",
    "mutasiKeterangan",
    "prevPosisi",
    "prevArea",
    "prevKedudukan",
    "mandatoryCount",
    "nonMandatoryCount",
  ],
  Temuan_Stasiun: [
    "id",
    "no",
    "daop",
    "qc",
    "stasiunName",
    "assetId",
    "tanggalTemuan",
    "kategori",
    "temuan",
    "tanggalTl",
    "detailTl",
    "linkDokumentasi",
    "status",
    "source",
  ],
  Pelatihan_Jadwal: [
    "id",
    "nipp",
    "nama",
    "jabatan",
    "wilayah",
    "namaPelatihan",
    "kategori",
    "jadwalTanggal",
    "penyelenggara",
    "prioritas",
    "status",
    "catatan",
  ],
  Fasilitas: [
    "id",
    "kategori",
    "nama",
    "assetId",
    "lokasi",
    "daop",
    "jumlah",
    "kondisi",
    "keterangan",
  ],
};

function getOrCreateSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  const headers = SHEET_SCHEMAS[name];
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
  } else if (sheet.getLastRow() === 0 && headers) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function formatCellValue(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return val;
}

function readSheetObjects(name) {
  const sheet = getOrCreateSheet(name);
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), (SHEET_SCHEMAS[name] || []).length);
  if (lastRow <= 1 || lastCol === 0) return [];
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || "").trim());
  const fallbackHeaders = SHEET_SCHEMAS[name] || [];
  const headers = headerRow.some(Boolean) ? headerRow : fallbackHeaders;
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter((row) => row.some((cell) => String(cell || "").trim() !== ""))
    .map((row) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (!h) return;
        obj[h] = formatCellValue(row[idx]);
      });
      return obj;
    });
}

function upsertRows(sheetName, items) {
  const sheet = getOrCreateSheet(sheetName);
  const headers = SHEET_SCHEMAS[sheetName];
  if (!headers || !items || !items.length) return 0;

  const lastRow = sheet.getLastRow();
  const existingIds = new Map();
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    ids.forEach((r, idx) => {
      const key = String(r[0] || "").trim();
      if (key) existingIds.set(key, idx + 2);
    });
  }

  let count = 0;
  items.forEach((item) => {
    const rowValues = headers.map((h) => (item[h] !== undefined && item[h] !== null ? item[h] : ""));
    const id = String(item.id || "").trim();
    if (!id) return;
    if (existingIds.has(id)) {
      const rowNum = existingIds.get(id);
      sheet.getRange(rowNum, 1, 1, headers.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
      existingIds.set(id, sheet.getLastRow());
    }
    count++;
  });
  return count;
}

function deleteRowById(sheetName, id) {
  const sheet = getOrCreateSheet(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return false;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0] || "").trim() === String(id).trim()) {
      sheet.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function doGet() {
  const data = {
    ok: true,
    timestamp: new Date().toISOString(),
    IBPR: readSheetObjects("IBPR"),
    Kebutuhan_SDM: readSheetObjects("Kebutuhan_SDM"),
    Personel: readSheetObjects("Personel"),
    Temuan_Stasiun: readSheetObjects("Temuan_Stasiun"),
    Pelatihan_Jadwal: readSheetObjects("Pelatihan_Jadwal"),
    Fasilitas: readSheetObjects("Fasilitas"),
  };
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    const action = payload.action || "upsert";
    const sheetName = payload.sheet || "IBPR";

    if (!SHEET_SCHEMAS[sheetName]) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Sheet tidak dikenal: " + sheetName })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "upsert" && payload.item) {
      const n = upsertRows(sheetName, [payload.item]);
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, updated: n })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "bulk_upsert" && Array.isArray(payload.items)) {
      const n = upsertRows(sheetName, payload.items);
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, updated: n })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "delete" && payload.id) {
      const deleted = deleteRowById(sheetName, payload.id);
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, deleted })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "sync_all" && payload.data) {
      const ibprCount = upsertRows("IBPR", payload.data.IBPR || []);
      const sdmCount = upsertRows("Kebutuhan_SDM", payload.data.Kebutuhan_SDM || []);
      const perCount = upsertRows("Personel", payload.data.Personel || []);
      const temuanCount = upsertRows("Temuan_Stasiun", payload.data.Temuan_Stasiun || []);
      const trainCount = upsertRows("Pelatihan_Jadwal", payload.data.Pelatihan_Jadwal || []);
      const fasCount = upsertRows("Fasilitas", payload.data.Fasilitas || []);
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, ibprCount, sdmCount, perCount, temuanCount, trainCount, fasCount })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: "Action tidak valid" })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
