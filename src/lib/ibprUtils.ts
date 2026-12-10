import * as XLSX from "xlsx";
import type { AnyAsset, IbprItem, IbprStatus } from "@/types/ibpr";
import { classifyIbprScore } from "@/lib/risk";

export async function parseIbprExcelFile(
  file: File,
  defaultAsset: AnyAsset,
  assetById: Map<string, AnyAsset>,
  username?: string
): Promise<IbprItem[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const items: IbprItem[] = [];

  // Case A: Standard KAI IBPR Workbook ("DAFTAR RISIKO" sheet)
  if (wb.SheetNames.includes("DAFTAR RISIKO")) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets["DAFTAR RISIKO"], {
      header: 1,
    });
    for (let i = 12; i < rows.length; i++) {
      const r = rows[i];
      if (!r) continue;
      const idCode = String(r[1] ?? "").trim();
      const hazardText = String(r[2] ?? "").replace(/\s+/g, " ").trim();
      if (!idCode || !idCode.startsWith("R-") || !hazardText) continue;

      const kontrol = String(r[3] ?? "-").replace(/\r?\n/g, "; ").trim();
      const ref = String(r[4] ?? "").trim();
      const l = Math.min(5, Math.max(1, Number(r[10]) || 1));
      const s = Math.min(5, Math.max(1, Number(r[11]) || 1));
      const score = l * s;
      const potRisiko = String(r[9] ?? "Risiko Operasional").replace(/\r?\n/g, ", ").trim();

      items.push({
        id: idCode,
        assetId: defaultAsset.id,
        assetName: defaultAsset.name,
        assetType: defaultAsset.type,
        lokasi: defaultAsset.name,
        daop: defaultAsset.daop,
        kategori: "UA / UC",
        bahaya: hazardText,
        potensiRisiko: potRisiko,
        dampak: potRisiko,
        pengendalianExisting: ref ? `${kontrol} (Ref: ${ref})` : kontrol,
        likelihood: l,
        severity: s,
        riskScore: score,
        tingkatRisiko: classifyIbprScore(score),
        rencanaMitigasi: String(r[13] ?? "-").replace(/\r?\n/g, "; ").trim(),
        pic: String(r[15] ?? "-").trim(),
        deadline: String(r[16] ?? "31 Des 2026").trim(),
        status: "Open",
        source: file.name,
        updatedBy: username,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    }
    return items;
  }

  // Case B: Simplified 13-column IBPR Excel Template
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  jsonRows.forEach((r, idx) => {
    const rowAssetId = String(r["ID Aset"] || r.assetId || defaultAsset.id).trim();
    const matched = assetById.get(rowAssetId) || defaultAsset;
    const bahayaVal = String(
      r["Unsafe Action/Unsafe Condition"] || r.Bahaya || r.bahaya || ""
    ).trim();
    if (!bahayaVal) return;

    const l = Math.min(5, Math.max(1, Number(r.Likelihood || r.likelihood) || 2));
    const s = Math.min(5, Math.max(1, Number(r.Severity || r.severity) || 2));
    const score = l * s;

    items.push({
      id: String(r["ID IBPR"] || r.id || `IBPR-${Date.now()}-${idx + 1}`).trim(),
      assetId: matched.id,
      assetName: matched.name,
      assetType: matched.type,
      lokasi: String(r.Lokasi || r.lokasi || matched.name).trim(),
      daop: matched.daop,
      kategori: "UA / UC",
      bahaya: bahayaVal,
      potensiRisiko: String(r["Potensi Risiko"] || r.potensiRisiko || "-").trim(),
      dampak: String(r.Dampak || r.dampak || "-").trim(),
      pengendalianExisting: String(
        r["Pengendalian Existing"] || r.pengendalianExisting || "-"
      ).trim(),
      likelihood: l,
      severity: s,
      riskScore: score,
      tingkatRisiko: classifyIbprScore(score),
      rencanaMitigasi: String(r["Rencana Mitigasi"] || r.rencanaMitigasi || "-").trim(),
      pic: String(r.PIC || r.pic || "-").trim(),
      deadline: String(r.Deadline || r.deadline || "2026-12-31").trim(),
      status: (String(r.Status || r.status || "Open") as IbprStatus) || "Open",
      source: file.name,
      updatedBy: username,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  });

  return items;
}

export function downloadIbprTemplateExcel(defaultAssetId = "ST-THN", defaultLokasi = "Stasiun TARAHAN") {
  const sample = [
    {
      "ID IBPR": "IBPR-CUSTOM-001",
      "ID Aset": defaultAssetId,
      Lokasi: defaultLokasi,
      "Unsafe Action/Unsafe Condition": "Contoh kondisi tidak aman di area wesel / perlintasan",
      "Potensi Risiko": "KA Anjlok / Gangguan Langsiran / Temperan",
      Dampak: "Keterlambatan KA & kerusakan prasarana",
      "Pengendalian Existing": "SOP Langsir / Pengawasan PJL & PPKA",
      Likelihood: 3,
      Severity: 4,
      "Tingkat Risiko": "Tinggi",
      "Rencana Mitigasi": "Perbaikan peralatan persinyalan & pembinaan petugas",
      PIC: "KUPT / KS",
      Deadline: "2026-12-31",
      Status: "Open",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Template_IBPR");
  XLSX.writeFile(wb, "Template_Input_IBPR.xlsx");
}

function escapeHtml(str: string) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function openIbprPdfPreview(
  items: IbprItem[],
  title: string,
  subtitle = "Identifikasi Bahaya, Penilaian, dan Pengendalian Risiko (IBPR)"
) {
  const win = window.open("", "_blank", "width=1180,height=820");
  if (!win) {
    alert("Popup diblokir browser. Izinkan popup untuk menampilkan / mencetak PDF IBPR.");
    return;
  }

  const countByLevel = {
    Ekstrem: items.filter((i) => i.tingkatRisiko === "Ekstrem").length,
    Tinggi: items.filter((i) => i.tingkatRisiko === "Tinggi").length,
    Sedang: items.filter((i) => i.tingkatRisiko === "Sedang").length,
    Rendah: items.filter((i) => i.tingkatRisiko === "Rendah").length,
  };

  const rowsHtml =
    items.length === 0
      ? `<tr><td colspan="10" style="text-align:center;padding:24px;color:#64748b;">Tidak ada poin IBPR pada pilihan aset/filter ini.</td></tr>`
      : items
          .map((item, idx) => {
            const badgeBg =
              item.tingkatRisiko === "Ekstrem"
                ? "#fee2e2;color:#b91c1c;border-color:#fca5a5"
                : item.tingkatRisiko === "Tinggi"
                ? "#ffedd5;color:#c2410c;border-color:#fdba74"
                : item.tingkatRisiko === "Sedang"
                ? "#fef3c7;color:#92400e;border-color:#fcd34d"
                : "#dcfce7;color:#15803d;border-color:#86efac";
            return `<tr>
              <td style="text-align:center">${idx + 1}</td>
              <td><b>${escapeHtml(item.id)}</b><br/><span style="color:#475569">${escapeHtml(item.assetName || item.lokasi)}</span><br/><span style="color:#64748b;font-size:10px">${escapeHtml(item.daop)}</span></td>
              <td>${escapeHtml(item.bahaya)}</td>
              <td><b>${escapeHtml(item.potensiRisiko)}</b><br/><span style="color:#475569">Dampak: ${escapeHtml(item.dampak)}</span></td>
              <td>${escapeHtml(item.pengendalianExisting)}</td>
              <td style="text-align:center">${item.likelihood} &times; ${item.severity} = <b>${item.riskScore}</b></td>
              <td style="text-align:center"><span style="display:inline-block;padding:2px 8px;border-radius:999px;border:1px solid;font-weight:700;font-size:10px;background:${badgeBg}">${escapeHtml(item.tingkatRisiko)}</span></td>
              <td>${escapeHtml(item.rencanaMitigasi)}</td>
              <td><b>${escapeHtml(item.pic)}</b><br/><span style="color:#64748b">${escapeHtml(item.deadline)}</span></td>
              <td style="text-align:center"><b>${escapeHtml(item.status)}</b></td>
            </tr>`;
          })
          .join("");

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} - Dokumen IBPR PDF</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #f8fafc; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; padding: 12px 18px; border-radius: 10px; margin-bottom: 16px; }
    .btn { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .btn:hover { background: #1d4ed8; }
    .sheet { background: #fff; padding: 20px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.06); }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .header h1 { margin: 0; font-size: 16px; }
    .header p { margin: 4px 0 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 11px; color: #334155; }
    .summary { display: flex; gap: 10px; margin-bottom: 14px; font-size: 11px; }
    .pill { border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 12px; background: #f8fafc; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 7px; vertical-align: top; }
    th { background: #f1f5f9; text-align: left; font-size: 10px; text-transform: uppercase; color: #334155; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet { box-shadow: none; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <b>Pratinjau Dokumen PDF IBPR</b> &mdash; Klik "Cetak / Simpan sebagai PDF" lalu pilih Destination: <i>Save as PDF</i>.
    </div>
    <button class="btn" onclick="window.print()">Cetak / Simpan PDF</button>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(subtitle)}</p>
      </div>
      <div class="meta">
        <div><b>Tanggal Cetak:</b> ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</div>
        <div><b>Total Poin Risiko:</b> ${items.length} item</div>
      </div>
    </div>
    <div class="summary">
      <div class="pill"><b>Ekstrem:</b> ${countByLevel.Ekstrem}</div>
      <div class="pill"><b>Tinggi:</b> ${countByLevel.Tinggi}</div>
      <div class="pill"><b>Sedang:</b> ${countByLevel.Sedang}</div>
      <div class="pill"><b>Rendah:</b> ${countByLevel.Rendah}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:28px;text-align:center">No</th>
          <th style="width:120px">ID &amp; Lokasi Aset</th>
          <th>Bahaya (Unsafe Action / Condition)</th>
          <th>Potensi Risiko &amp; Dampak</th>
          <th>Pengendalian Existing</th>
          <th style="width:65px;text-align:center">L &times; S</th>
          <th style="width:72px;text-align:center">Tingkat</th>
          <th>Rencana Mitigasi</th>
          <th style="width:95px">PIC &amp; Deadline</th>
          <th style="width:55px;text-align:center">Status</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
