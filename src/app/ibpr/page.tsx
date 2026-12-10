"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  Download,
  FileUp,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { IbprItem, IbprStatus } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { classifyIbprScore } from "@/lib/risk";

function IbprPageContent() {
  const searchParams = useSearchParams();
  const initialAssetParam = searchParams.get("asset") || "";

  const {
    user,
    allAssets,
    daopList,
    ibprItems,
    addOrUpdateIbpr,
    bulkImportIbpr,
    deleteIbpr,
    canEditContext,
  } = useAppData();

  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Form modal/panel
  const [showForm, setShowForm] = useState(Boolean(initialAssetParam));
  const [editId, setEditId] = useState<string | null>(null);
  const [assetId, setAssetId] = useState(initialAssetParam || "ST-THN");
  const [lokasi, setLokasi] = useState("");
  const [bahaya, setBahaya] = useState("");
  const [potensiRisiko, setPotensiRisiko] = useState("");
  const [dampak, setDampak] = useState("");
  const [pengendalianExisting, setPengendalianExisting] = useState("");
  const [likelihood, setLikelihood] = useState(3);
  const [severity, setSeverity] = useState(4);
  const [rencanaMitigasi, setRencanaMitigasi] = useState("");
  const [pic, setPic] = useState("");
  const [deadline, setDeadline] = useState("2026-12-31");
  const [status, setStatus] = useState<IbprStatus>("Open");

  // Excel upload state
  const [uploadTargetAssetId, setUploadTargetAssetId] = useState(initialAssetParam || "ST-THN");
  const [parsedPreview, setParsedPreview] = useState<IbprItem[]>([]);
  const [uploadNotice, setUploadNotice] = useState("");

  const assetById = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ibprItems.filter((item) => {
      if (daopFilter !== "ALL" && item.daop !== daopFilter) return false;
      if (riskFilter !== "ALL" && item.tingkatRisiko !== riskFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (initialAssetParam && !search && item.assetId !== initialAssetParam) return false;
      if (q) {
        const hay = `${item.id} ${item.assetName} ${item.lokasi} ${item.bahaya} ${item.potensiRisiko} ${item.pic}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ibprItems, daopFilter, riskFilter, statusFilter, search, initialAssetParam]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice("");

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });

      // Detect target asset automatically if filename mentions Tarahan or station/JPL
      let targetAsset = assetById.get(uploadTargetAssetId) || allAssets[0];
      if (file.name.toLowerCase().includes("tarahan")) {
        const thn = allAssets.find((a) => a.id === "ST-THN" || a.name.toLowerCase().includes("tarahan"));
        if (thn) {
          targetAsset = thn;
          setUploadTargetAssetId(thn.id);
        }
      }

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
            assetId: targetAsset.id,
            assetName: targetAsset.name,
            assetType: targetAsset.type,
            lokasi: targetAsset.name,
            daop: targetAsset.daop,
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
            updatedBy: user?.username,
            updatedAt: new Date().toISOString().slice(0, 10),
          });
        }
      } else {
        // Case B: Simplified 13-column IBPR Excel Template
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
        jsonRows.forEach((r, idx) => {
          const rowAssetId = String(r["ID Aset"] || r.assetId || targetAsset.id).trim();
          const matched = assetById.get(rowAssetId) || targetAsset;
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
            updatedBy: user?.username,
            updatedAt: new Date().toISOString().slice(0, 10),
          });
        });
      }

      if (items.length === 0) {
        setUploadNotice(
          "Tidak ditemukan baris IBPR yang terbaca. Pastikan file memakai format KAI (sheet DAFTAR RISIKO) atau Template 13 kolom."
        );
      } else {
        setParsedPreview(items);
        setUploadNotice(
          `Berhasil membaca ${items.length} poin IBPR dari ${file.name}. Klik "Konfirmasi Impor" untuk menyimpan & sinkron ke Google Sheets.`
        );
      }
    } catch (err) {
      setUploadNotice(`Gagal membaca file Excel: ${String(err)}`);
    }
    e.target.value = "";
  };

  const confirmImport = async () => {
    if (parsedPreview.length === 0) return;
    await bulkImportIbpr(parsedPreview);
    setUploadNotice(`${parsedPreview.length} poin IBPR berhasil diimpor & disimpan.`);
    setParsedPreview([]);
  };

  const downloadTemplate = () => {
    const sample = [
      {
        "ID IBPR": "IBPR-CUSTOM-001",
        "ID Aset": "ST-THN",
        Lokasi: "Stasiun TARAHAN",
        "Unsafe Action/Unsafe Condition": "Contoh kondisi tidak aman di area wesel",
        "Potensi Risiko": "KA Anjlok / Gangguan Langsiran",
        Dampak: "Keterlambatan KA & kerusakan prasarana",
        "Pengendalian Existing": "SOP Langsir & pengawasan PPKA",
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
  };

  const exportAllIbpr = () => {
    const rows = filteredItems.map((i) => ({
      "ID IBPR": i.id,
      "ID Aset": i.assetId,
      Lokasi: i.lokasi,
      Wilayah: i.daop,
      "Unsafe Action/Unsafe Condition": i.bahaya,
      "Potensi Risiko": i.potensiRisiko,
      Dampak: i.dampak,
      "Pengendalian Existing": i.pengendalianExisting,
      Likelihood: i.likelihood,
      Severity: i.severity,
      "Skor Risiko": i.riskScore,
      "Tingkat Risiko": i.tingkatRisiko,
      "Rencana Mitigasi": i.rencanaMitigasi,
      PIC: i.pic,
      Deadline: i.deadline,
      Status: i.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "IBPR_Export");
    XLSX.writeFile(wb, "Export_Data_IBPR.xlsx");
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = assetById.get(assetId) || allAssets[0];
    const score = likelihood * severity;
    const item: IbprItem = {
      id: editId || `IBPR-${Date.now()}`,
      assetId: target.id,
      assetName: target.name,
      assetType: target.type,
      lokasi: lokasi || target.name,
      daop: target.daop,
      kategori: "UA / UC",
      bahaya,
      potensiRisiko,
      dampak: dampak || potensiRisiko,
      pengendalianExisting: pengendalianExisting || "-",
      likelihood,
      severity,
      riskScore: score,
      tingkatRisiko: classifyIbprScore(score),
      rencanaMitigasi: rencanaMitigasi || "-",
      pic: pic || user?.displayName || "-",
      deadline,
      status,
      source: "Input Web",
      updatedBy: user?.username,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await addOrUpdateIbpr(item);
    setShowForm(false);
    setEditId(null);
    setBahaya("");
    setPotensiRisiko("");
    setDampak("");
    setPengendalianExisting("");
    setRencanaMitigasi("");
  };

  const startEdit = (item: IbprItem) => {
    setEditId(item.id);
    setAssetId(item.assetId);
    setLokasi(item.lokasi);
    setBahaya(item.bahaya);
    setPotensiRisiko(item.potensiRisiko);
    setDampak(item.dampak);
    setPengendalianExisting(item.pengendalianExisting);
    setLikelihood(item.likelihood);
    setSeverity(item.severity);
    setRencanaMitigasi(item.rencanaMitigasi);
    setPic(item.pic);
    setDeadline(item.deadline);
    setStatus(item.status);
    setShowForm(true);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-600" />
            <h1 className="text-xl font-bold text-slate-900">
              Manajemen Data IBPR (Identifikasi Bahaya &amp; Penilaian Risiko)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mendukung input manual, upload langsung file Excel format KAI (seperti{" "}
            <i>11. IBPR TARAHAN NOVEMBER 2026.xlsx</i>) atau template 13 kolom, dan sinkronisasi 2-arah ke Google Sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Template Excel
          </button>
          <button
            onClick={exportAllIbpr}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
          <button
            onClick={() => {
              setEditId(null);
              setShowForm(!showForm);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Input Poin IBPR
          </button>
        </div>
      </div>

      {/* Upload Excel IBPR Box */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-indigo-950">
              <FileUp className="h-4 w-4 text-indigo-600" />
              Upload Langsung File Excel IBPR (.xlsx)
            </h2>
            <p className="mt-1 text-xs text-indigo-800/80">
              Pilih aset tujuan (mis. Stasiun Tarahan / JPL), lalu upload file IBPR Excel Anda.
              Sistem otomatis membaca sheet <code>DAFTAR RISIKO</code> maupun format template standar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={uploadTargetAssetId}
              onChange={(e) => setUploadTargetAssetId(e.target.value)}
              className="max-w-xs rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              {allAssets.slice(0, 400).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.id})
                </option>
              ))}
            </select>
            <label className="cursor-pointer rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700">
              Pilih File .xlsx
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {uploadNotice && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-xs text-slate-800">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {uploadNotice}
            </span>
            {parsedPreview.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setParsedPreview([])}
                  className="rounded-lg px-3 py-1.5 font-semibold text-slate-500 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  onClick={confirmImport}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                >
                  Konfirmasi Impor ({parsedPreview.length} baris)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleFormSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editId ? `Edit Poin IBPR (${editId})` : "Input Poin IBPR Baru"}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="font-semibold text-slate-700">ID Aset</span>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              >
                {allAssets.slice(0, 500).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} [{a.id}]
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="font-semibold text-slate-700">Lokasi Spesifik</span>
              <input
                value={lokasi}
                onChange={(e) => setLokasi(e.target.value)}
                placeholder="Mis. Emplasemen / Wesel 21 / Pos JPL"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">PIC</span>
              <input
                required
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Kadivre / KS / KUPT"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">Deadline</span>
              <input
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                placeholder="31 Des 2026"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">
                Unsafe Action / Unsafe Condition
              </span>
              <textarea
                required
                rows={2}
                value={bahaya}
                onChange={(e) => setBahaya(e.target.value)}
                placeholder="Deskripsi bahaya..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">Potensi Risiko</span>
              <textarea
                required
                rows={2}
                value={potensiRisiko}
                onChange={(e) => setPotensiRisiko(e.target.value)}
                placeholder="Mis. Tabrakan antar KA, KA Anjlok"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">Dampak</span>
              <textarea
                rows={2}
                value={dampak}
                onChange={(e) => setDampak(e.target.value)}
                placeholder="Dampak keselamatan / operasional..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Pengendalian Existing</span>
              <textarea
                rows={2}
                value={pengendalianExisting}
                onChange={(e) => setPengendalianExisting(e.target.value)}
                placeholder="SOP, CCTV, Pembinaan, dll."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Rencana Mitigasi</span>
              <textarea
                rows={2}
                value={rencanaMitigasi}
                onChange={(e) => setRencanaMitigasi(e.target.value)}
                placeholder="Tindak lanjut perbaikan..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">Likelihood (1-5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={likelihood}
                onChange={(e) => setLikelihood(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <label>
              <span className="font-semibold text-slate-700">Severity (1-5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>

            <div>
              <span className="font-semibold text-slate-700">Tingkat Risiko (Otomatis)</span>
              <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 p-2 font-bold">
                Skor {likelihood * severity} &rarr; {classifyIbprScore(likelihood * severity)}
              </div>
            </div>

            <label>
              <span className="font-semibold text-slate-700">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as IbprStatus)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                {user?.role === "management" && <option value="Closed">Closed (Approved)</option>}
              </select>
            </label>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              Simpan &amp; Sync
            </button>
          </div>
        </form>
      )}

      {/* Filter & Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID IBPR, lokasi, bahaya, PIC..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={daopFilter}
              onChange={(e) => setDaopFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 font-medium"
            >
              <option value="ALL">Semua Wilayah</option>
              {daopList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 font-medium"
            >
              <option value="ALL">Semua Tingkat Risiko</option>
              <option value="Ekstrem">Ekstrem</option>
              <option value="Tinggi">Tinggi</option>
              <option value="Sedang">Sedang</option>
              <option value="Rendah">Rendah</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 font-medium"
            >
              <option value="ALL">Semua Status</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">ID / Aset</th>
                <th className="px-3 py-2.5">Unsafe Action / Condition</th>
                <th className="px-3 py-2.5">Potensi Risiko &amp; Kontrol</th>
                <th className="px-3 py-2.5 text-center">L × S</th>
                <th className="px-3 py-2.5">Mitigasi &amp; PIC</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const allowed = canEditContext(item.assetType);
                return (
                  <tr key={item.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="font-mono text-[11px] font-bold text-slate-800">
                        {item.id}
                      </div>
                      <Link
                        href={`/map?asset=${encodeURIComponent(item.assetId)}`}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        {item.assetName || item.lokasi}
                      </Link>
                      <div className="text-[10px] text-slate-400">{item.daop}</div>
                    </td>
                    <td className="max-w-xs px-3 py-3 text-slate-800">{item.bahaya}</td>
                    <td className="max-w-xs px-3 py-3 text-slate-600">
                      <p className="font-semibold text-slate-800">{item.potensiRisiko}</p>
                      <p className="mt-1 line-clamp-2 text-[11px]">{item.pengendalianExisting}</p>
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          item.tingkatRisiko === "Ekstrem"
                            ? "bg-red-100 text-red-700"
                            : item.tingkatRisiko === "Tinggi"
                            ? "bg-orange-100 text-orange-700"
                            : item.tingkatRisiko === "Sedang"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {item.likelihood}×{item.severity}={item.riskScore} ({item.tingkatRisiko})
                      </span>
                    </td>
                    <td className="max-w-xs px-3 py-3 text-slate-600">
                      <p className="line-clamp-2">{item.rencanaMitigasi}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        PIC: <b>{item.pic}</b> &middot; {item.deadline}
                      </p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {item.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {allowed && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => startEdit(item)}
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteIbpr(item.id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function IbprPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Memuat modul IBPR...</div>}>
      <IbprPageContent />
    </Suspense>
  );
}
