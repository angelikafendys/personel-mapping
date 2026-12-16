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
      if (!idCode || !hazardText || idCode === "(1)\nID" || idCode.startsWith("(")) continue;
      if (i === 12 && idCode.toUpperCase().includes("ID")) continue;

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

export async function parseIbprPdfFile(
  file: File,
  defaultAsset: AnyAsset,
  username?: string
): Promise<IbprItem[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;

  const fullLines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group items by Y coordinate into lines
    const byY = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round((item.transform?.[5] ?? 0) / 4) * 4;
      const x = item.transform?.[4] ?? 0;
      const arr = byY.get(y) || [];
      arr.push({ x, str: item.str });
      byY.set(y, arr);
    }
    const sortedYs = Array.from(byY.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const line = byY
        .get(y)!
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str.trim())
        .join(" ");
      if (line.trim()) fullLines.push(line.trim());
    }
  }

  const items: IbprItem[] = [];
  // Match lines starting with KAI Risk ID (e.g. R-DIV-OP-THN-001 or IBPR-...)
  const idRegex = /\b(R-[A-Z0-9-]+|IBPR-[A-Z0-9-]+)\b/i;

  let current: { id: string; chunks: string[] } | null = null;
  for (const line of fullLines) {
    const m = line.match(idRegex);
    if (m) {
      if (current) {
        items.push(buildItemFromPdfBlock(current.id, current.chunks.join(" "), defaultAsset, file.name, username));
      }
      current = { id: m[1].toUpperCase(), chunks: [line.replace(m[1], "").trim()] };
    } else if (current) {
      current.chunks.push(line);
    }
  }
  if (current) {
    items.push(buildItemFromPdfBlock(current.id, current.chunks.join(" "), defaultAsset, file.name, username));
  }

  // Fallback: if no R-... ID found, create items from substantial lines mentioning Potensi / Risiko / Bahaya
  if (items.length === 0) {
    const candidates = fullLines.filter(
      (l) => l.length > 30 && /potensi|bahaya|risiko|anjlok|tertemper|wesel|sinyal|jpl/i.test(l)
    );
    candidates.slice(0, 25).forEach((l, idx) => {
      items.push(
        buildItemFromPdfBlock(
          `IBPR-PDF-${Date.now()}-${idx + 1}`,
          l,
          defaultAsset,
          file.name,
          username
        )
      );
    });
  }

  return items;
}

function buildItemFromPdfBlock(
  id: string,
  text: string,
  asset: AnyAsset,
  fileName: string,
  username?: string
): IbprItem {
  const cleaned = text.replace(/\s+/g, " ").trim();
  // Try extracting L x S = Score pattern (e.g. "4 × 4 = 16" or "3 x 4 12")
  const scoreMatch = cleaned.match(/\b([1-5])\s*[x×]\s*([1-5])(?:\s*=\s*(\d+))?/i);
  const likelihood = scoreMatch ? Number(scoreMatch[1]) : 3;
  const severity = scoreMatch ? Number(scoreMatch[2]) : 3;
  const riskScore = likelihood * severity;

  return {
    id,
    assetId: asset.id,
    assetName: asset.name,
    assetType: asset.type,
    lokasi: asset.name,
    daop: asset.daop,
    kategori: "Import PDF (UA/UC)",
    bahaya: cleaned.slice(0, 320),
    potensiRisiko: "Sesuai dokumen PDF IBPR",
    dampak: "Sesuai dokumen PDF IBPR",
    pengendalianExisting: "-",
    likelihood,
    severity,
    riskScore,
    tingkatRisiko: classifyIbprScore(riskScore),
    rencanaMitigasi: "-",
    pic: "-",
    deadline: "2026-12-31",
    status: "Open",
    source: fileName,
    updatedBy: username,
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

/**
 * Export & Download Template persis format KAI `11. IBPR TARAHAN NOVEMBER 2026.xlsx` (sheet `DAFTAR RISIKO`)
 */
export function exportIbprKaiTemplateExcel(
  items: IbprItem[],
  filename = "Export_IBPR_Format_KAI.xlsx",
  unitLabel = "OPERASIONAL",
  wilayahLabel = "DIVISI REGIONAL / DAOP",
  uptLabel = "STASIUN / JPL"
) {
  const aoa: (string | number | null)[][] = [
    [],
    ["", "", "IDENTIFIKASI BAHAYA, PENILAIAN, DAN PENGENDALIAN RISIKO", ...Array(12).fill(""), "NO. KODE DOKUMEN", "", ": F01/P02"],
    ["", ...Array(14).fill(""), "LEVEL DOKUMEN", "", ": 04"],
    ["", ...Array(14).fill(""), "REVISI KE", "", ": 02"],
    ["", ...Array(14).fill(""), "TGL MULAI BERLAKU", "", ": 24 Juni 2022"],
    ["", "WILAYAH", `: ${wilayahLabel}`, "", "Dibuat oleh", `: ${uptLabel}`],
    ["", "UNIT", `: ${unitLabel}`, "", "Diperiksa oleh", ": QC OP / JJ"],
    ["", "UPT", `: ${uptLabel}`, "", "Disetujui oleh", ": MANOP / MANJJ"],
    ["", "SUB UNIT", ": -", "", "Tanggal", `: ${new Date().toLocaleDateString("id-ID")}`],
    [],
    [
      "",
      "A. IDENTIFIKASI BAHAYA",
      "",
      "B. KONTROL YANG ADA",
      "",
      "",
      "",
      "",
      "",
      "C. PENILAIAN RISIKO",
      "",
      "",
      "",
      "D. RENCANA TINDAK LANJUT",
      "",
      "",
      "",
      "E. PENILAIAN RISIKO SETELAH TINDAK LANJUT",
      "",
      "",
    ],
    [
      "",
      "(1)\nID",
      "(2)\nBAHAYA\n( UA / UC )",
      "(1)\nPENJELASAN KONTROL",
      "(2)",
      "(3)\nEFEKTIVITAS",
      "",
      "",
      "(4)",
      "(1)\nPENJELASAN RISIKO",
      "(2)",
      "(3)",
      "(4)",
      "(1)\nPENJELASAN RENCANA TINDAK LANJUT",
      "(2)",
      "(3)",
      "(4)",
      "(1)",
      "(2)",
      "(3)",
    ],
    [
      "",
      "",
      "",
      "",
      "REFERENSI",
      "T",
      "S",
      "R",
      "POSISI PENANGGUNG JAWAB",
      "",
      "PROBABILITAS",
      "DAMPAK",
      "NILAI RISIKO\n(C2xC3)",
      "",
      "REFERENSI",
      "POSISI PENANGGUNG JAWAB",
      "TARGET",
      "PROBABILITAS",
      "DAMPAK",
      "NILAI RISIKO\n(E1xE2)",
    ],
  ];

  const sourceRows =
    items.length > 0
      ? items
      : [
          {
            id: "R-DIV-OP-001",
            assetId: "ST-THN-150",
            assetType: "stasiun" as const,
            lokasi: uptLabel,
            daop: wilayahLabel,
            bahaya: "Contoh bahaya UA / UC di lokasi kerja",
            potensiRisiko: "Tabrakan antar KA / KA Anjlok",
            dampak: "Kerusakan sarana & prasarana",
            pengendalianExisting: "SOP & pengawasan langsung",
            likelihood: 3,
            severity: 4,
            riskScore: 12,
            tingkatRisiko: "Tinggi" as const,
            rencanaMitigasi: "Perbaikan fasilitas & pembinaan petugas",
            pic: "Kadivre / KS",
            deadline: "31 Des 2026",
            status: "Open" as const,
          },
        ];

  sourceRows.forEach((item) => {
    const afterProb = Math.max(1, item.likelihood - 1);
    const afterSev = item.severity;
    aoa.push([
      "",
      item.id,
      item.bahaya,
      item.pengendalianExisting,
      "-",
      "",
      "",
      "V",
      item.pic,
      item.potensiRisiko,
      item.likelihood,
      item.severity,
      item.riskScore,
      item.rencanaMitigasi,
      "-",
      item.pic,
      item.deadline,
      afterProb,
      afterSev,
      afterProb * afterSev,
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [
    { s: { r: 10, c: 1 }, e: { r: 10, c: 2 } },
    { s: { r: 10, c: 3 }, e: { r: 10, c: 8 } },
    { s: { r: 10, c: 9 }, e: { r: 10, c: 12 } },
    { s: { r: 10, c: 13 }, e: { r: 10, c: 16 } },
    { s: { r: 10, c: 17 }, e: { r: 10, c: 19 } },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "DAFTAR RISIKO");
  XLSX.writeFile(wb, filename);
}

export function downloadIbprTemplateExcel(
  defaultAssetId = "ST-THN-150",
  defaultLokasi = "Stasiun TARAHAN"
) {
  exportIbprKaiTemplateExcel([], "Template_IBPR_Format_KAI.xlsx", "OPERASIONAL", defaultAssetId, defaultLokasi);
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
