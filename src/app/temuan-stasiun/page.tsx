"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  MapPin,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { TemuanStasiunItem } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import {
  exportTemuanStasiunWorkbook,
  parseTemuanStasiunRows,
} from "@/lib/opWorkerUtils";

export default function TemuanStasiunPage() {
  const {
    stasiunList,
    allAssets,
    daopList,
    temuanStasiun,
    addOrUpdateTemuan,
    bulkImportTemuan,
    deleteTemuan,
  } = useAppData();

  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [assetId, setAssetId] = useState(stasiunList[0]?.id || "ST-THN-150");
  const [qc, setQc] = useState("");
  const [tanggalTemuan, setTanggalTemuan] = useState("2026-12-16");
  const [kategori, setKategori] = useState("Administratif");
  const [temuan, setTemuan] = useState("");
  const [tanggalTl, setTanggalTl] = useState("");
  const [detailTl, setDetailTl] = useState("");
  const [linkDokumentasi, setLinkDokumentasi] = useState("");
  const [status, setStatus] = useState<"OPEN" | "CLOSE">("OPEN");

  // Google Sheet import inline
  const [showSheetBox, setShowSheetBox] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const stasiunMap = useMemo(() => new Map(stasiunList.map((s) => [s.id, s])), [stasiunList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return temuanStasiun.filter((t) => {
      if (daopFilter !== "ALL" && t.daop !== daopFilter) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (
        q &&
        !`${t.stasiunName} ${t.temuan} ${t.detailTl} ${t.kategori} ${t.qc} ${t.daop}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [temuanStasiun, daopFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const openCount = useMemo(
    () => temuanStasiun.filter((t) => t.status === "OPEN").length,
    [temuanStasiun]
  );
  const closeCount = temuanStasiun.length - openCount;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = stasiunMap.get(assetId) || stasiunList[0];
    const item: TemuanStasiunItem = {
      id: editId || `TMN-${Date.now()}`,
      no: String(temuanStasiun.length + 1),
      daop: st?.daop || "LAINNYA",
      qc: qc || "-",
      stasiunName: st?.name || "-",
      assetId: st?.id || "",
      tanggalTemuan,
      kategori,
      temuan,
      tanggalTl: tanggalTl || "-",
      detailTl: detailTl || "-",
      linkDokumentasi,
      status,
      source: "Input Web",
    };
    await addOrUpdateTemuan(item);
    setShowForm(false);
    setEditId(null);
    setTemuan("");
    setDetailTl("");
    setLinkDokumentasi("");
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice("");
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      let allParsed: TemuanStasiunItem[] = [];
      for (const sName of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sName]);
        allParsed = allParsed.concat(parseTemuanStasiunRows(rows, allAssets, file.name));
      }
      if (allParsed.length === 0) {
        setNotice("Tidak ada baris Temuan Stasiun terbaca. Pastikan kolom mengikuti template.");
      } else {
        await bulkImportTemuan(allParsed);
        setNotice(`Berhasil mengimpor ${allParsed.length} Temuan Stasiun dari ${file.name}.`);
      }
    } catch (err) {
      setNotice(`Gagal membaca file: ${String(err)}`);
    }
    e.target.value = "";
  };

  const handleImportGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/sheets/import-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sheetUrl }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setNotice(data.error || "Gagal membaca Google Spreadsheet.");
        return;
      }
      const parsed = parseTemuanStasiunRows(data.rows || [], allAssets, "Google Spreadsheet");
      if (parsed.length === 0) {
        setNotice("Tidak ditemukan kolom TEMUAN / STASIUN pada spreadsheet tersebut.");
      } else {
        await bulkImportTemuan(parsed);
        setNotice(`Berhasil mengimpor ${parsed.length} Temuan Stasiun dari Google Spreadsheet.`);
        setShowSheetBox(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">
              Temuan Stasiun (Rampcheck &amp; Cek Lintas)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Total <b>{temuanStasiun.length}</b> temuan (Open: <b className="text-red-600">{openCount}</b> &middot; Close:{" "}
            <b className="text-emerald-600">{closeCount}</b>). Terhubung ke peta stasiun, Excel, dan Google Spreadsheet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportTemuanStasiunWorkbook([], "Template_Temuan_Stasiun.xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Template
          </button>
          <button
            onClick={() => exportTemuanStasiunWorkbook(filtered, "Export_Temuan_Stasiun.xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
            <FileUp className="h-4 w-4" />
            Import Excel
            <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
          </label>
          <button
            onClick={() => setShowSheetBox(!showSheetBox)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Import Google Sheet
          </button>
          <button
            onClick={() => {
              setEditId(null);
              setShowForm(!showForm);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Temuan
          </button>
        </div>
      </div>

      {showSheetBox && (
        <form
          onSubmit={handleImportGoogleSheet}
          className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs sm:flex-row sm:items-center"
        >
          <input
            type="url"
            required
            value={sheetUrl}
            onChange={(e) => setSheetUrl(e.target.value)}
            placeholder="Tempel link Google Spreadsheet Temuan Stasiun (kolom: NO, DAOP/DIVRE, QC, STASIUN, TEMUAN, STATUS...)"
            className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? "Membaca..." : "Impor dari Spreadsheet"}
          </button>
        </form>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm text-xs space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900">
            {editId ? "Edit Temuan Stasiun" : "Input Temuan Stasiun Baru"}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Stasiun</span>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              >
                {stasiunList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.daop})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="font-semibold text-slate-700">QC / Tim Pemeriksa</span>
              <input
                value={qc}
                onChange={(e) => setQc(e.target.value)}
                placeholder="Mis. QC OP IV.A"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label>
              <span className="font-semibold text-slate-700">Kategori</span>
              <input
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="Administratif / Teknis"
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label>
              <span className="font-semibold text-slate-700">Tanggal Temuan</span>
              <input
                type="date"
                value={tanggalTemuan}
                onChange={(e) => setTanggalTemuan(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label>
              <span className="font-semibold text-slate-700">Tanggal Tindak Lanjut</span>
              <input
                type="date"
                value={tanggalTl}
                onChange={(e) => setTanggalTl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label>
              <span className="font-semibold text-slate-700">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "OPEN" | "CLOSE")}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              >
                <option value="OPEN">OPEN</option>
                <option value="CLOSE">CLOSE</option>
              </select>
            </label>
            <label>
              <span className="font-semibold text-slate-700">Link Dokumentasi</span>
              <input
                value={linkDokumentasi}
                onChange={(e) => setLinkDokumentasi(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Uraian Temuan *</span>
              <textarea
                required
                rows={2}
                value={temuan}
                onChange={(e) => setTemuan(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Detail Tindak Lanjut</span>
              <textarea
                rows={2}
                value={detailTl}
                onChange={(e) => setDetailTl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700"
            >
              Simpan &amp; Sync
            </button>
          </div>
        </form>
      )}

      {/* Filter & Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs">
          <div className="relative min-w-[240px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama stasiun, temuan, tindak lanjut, QC..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={daopFilter}
              onChange={(e) => {
                setDaopFilter(e.target.value);
                setPage(1);
              }}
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
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 font-medium"
            >
              <option value="ALL">Semua Status</option>
              <option value="OPEN">OPEN</option>
              <option value="CLOSE">CLOSE</option>
            </select>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Stasiun &amp; Wilayah</th>
                <th className="px-3 py-2.5">Tgl / Kategori</th>
                <th className="px-3 py-2.5">Temuan</th>
                <th className="px-3 py-2.5">Tindak Lanjut</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((t) => (
                <tr key={t.id} className="align-top hover:bg-slate-50">
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {t.assetId ? (
                      <Link
                        href={`/map?asset=${encodeURIComponent(t.assetId)}`}
                        className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                      >
                        <MapPin className="h-3 w-3" />
                        {t.stasiunName}
                      </Link>
                    ) : (
                      <span className="font-bold text-slate-800">{t.stasiunName}</span>
                    )}
                    <div className="text-[10px] text-slate-400">
                      {t.daop} &middot; QC: {t.qc}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="font-medium text-slate-700">{t.tanggalTemuan}</div>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {t.kategori}
                    </span>
                  </td>
                  <td className="max-w-xs px-3 py-2.5 text-slate-800">{t.temuan}</td>
                  <td className="max-w-xs px-3 py-2.5 text-slate-600">
                    <p className="line-clamp-2">{t.detailTl}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                      <span>Tgl TL: {t.tanggalTl}</span>
                      {t.linkDokumentasi && t.linkDokumentasi.startsWith("http") && (
                        <a
                          href={t.linkDokumentasi}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-semibold text-blue-600 hover:underline"
                        >
                          Bukti <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        t.status === "CLOSE"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => {
                          setEditId(t.id);
                          setAssetId(t.assetId || stasiunList[0]?.id || "");
                          setQc(t.qc);
                          setTanggalTemuan(t.tanggalTemuan);
                          setKategori(t.kategori);
                          setTemuan(t.temuan);
                          setTanggalTl(t.tanggalTl);
                          setDetailTl(t.detailTl);
                          setLinkDokumentasi(t.linkDokumentasi);
                          setStatus(t.status);
                          setShowForm(true);
                        }}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteTemuan(t.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>
            Menampilkan {paged.length} dari {filtered.length} temuan (Hal {page}/{totalPages})
          </span>
          <div className="flex gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
