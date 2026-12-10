"use client";

import React, { useState } from "react";
import * as XLSX from "xlsx";
import { CheckCircle2, Download, FileSpreadsheet, FileUp, Link2, X } from "lucide-react";
import type { PersonnelRecord } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { exportTemplateSdmWorkbook, parseTemplateSdmRows } from "@/lib/certification";

export function GoogleSheetImportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { allAssets, bulkImportPersonnel, pullFromSheets, pushAllToSheets, sheetsUrl } =
    useAppData();

  const [tab, setTab] = useState<"gsheet" | "excel">("gsheet");
  const [sheetLink, setSheetLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PersonnelRecord[]>([]);

  if (!open) return null;

  const handleFetchGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setPreview([]);
    setLoading(true);
    try {
      const res = await fetch("/api/sheets/import-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: sheetLink }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal membaca Google Spreadsheet.");
        return;
      }
      const parsed = parseTemplateSdmRows(data.rows || [], allAssets);
      if (parsed.length === 0) {
        setError(
          "Spreadsheet berhasil dibaca, tetapi tidak ditemukan baris personel dengan kolom NAMA/NIPP sesuai Template SDM JJ."
        );
      } else {
        setPreview(parsed);
        setNotice(
          `Berhasil membaca ${parsed.length} data personel dari Google Spreadsheet. Periksa pratinjau lalu klik Konfirmasi Impor.`
        );
      }
    } catch (err) {
      setError(`Kesalahan jaringan: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const parsed = parseTemplateSdmRows(rows, allAssets);
      if (parsed.length === 0) {
        setError("Tidak ada data personel terbaca. Pastikan memakai format Template SDM JJ.");
      } else {
        setPreview(parsed);
        setNotice(`Berhasil membaca ${parsed.length} personel dari ${file.name}.`);
      }
    } catch (err) {
      setError(`Gagal membaca file Excel: ${String(err)}`);
    }
    e.target.value = "";
  };

  const handleConfirm = async () => {
    if (preview.length === 0) return;
    setLoading(true);
    try {
      await bulkImportPersonnel(preview);
      setNotice(`${preview.length} data personel berhasil disimpan & disinkronkan!`);
      setPreview([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Input Data Personel via Google Spreadsheet / Excel (Template SDM JJ)
              </h2>
              <p className="text-xs text-slate-500">
                Mendukung impor langsung dari link Google Spreadsheet maupun file <code>Template SDM JJ.xlsx</code>.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* Tabs + Download template */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                onClick={() => setTab("gsheet")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                  tab === "gsheet"
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Link Google Spreadsheet
              </button>
              <button
                onClick={() => setTab("excel")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                  tab === "excel"
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <FileUp className="h-3.5 w-3.5" />
                Upload Excel (.xlsx)
              </button>
            </div>

            <button
              type="button"
              onClick={() => exportTemplateSdmWorkbook([], "Template_SDM_JJ_Kosong.xlsx")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template SDM JJ
            </button>
          </div>

          {tab === "gsheet" && (
            <form onSubmit={handleFetchGoogleSheet} className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <p className="font-semibold text-emerald-950">
                Tempel Link Google Spreadsheet (dengan format kolom <code>Template SDM JJ</code>)
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  required
                  value={sheetLink}
                  onChange={(e) => setSheetLink(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1abc.../edit#gid=0"
                  className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {loading ? "Membaca..." : "Baca Google Sheet"}
                </button>
              </div>
              <p className="text-[11px] text-emerald-800">
                Pastikan akses Google Spreadsheet diset <b>Anyone with the link (Viewer)</b>. Kolom yang otomatis dibaca:{" "}
                <code>NIPP</code>, <code>NAMA</code>, <code>JABATAN</code>, <code>KEDUDUKAN</code>, <code>WILAYAH</code>,{" "}
                <code>PY GROUP</code>, <code>NO SERTIFIKAT</code>, <code>MASA BERLAKU</code>, <code>STATUS</code>, dan sertifikasi Pemeriksa/Perawat/ASP.
              </p>

              {sheetsUrl && (
                <div className="flex flex-wrap items-center gap-2 border-t border-emerald-200 pt-2.5">
                  <span className="text-[11px] text-emerald-900">
                    Webhook 2-Arah aktif:
                  </span>
                  <button
                    type="button"
                    onClick={pullFromSheets}
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Pull dari Webhook
                  </button>
                  <button
                    type="button"
                    onClick={pushAllToSheets}
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Push Semua ke Webhook
                  </button>
                </div>
              )}
            </form>
          )}

          {tab === "excel" && (
            <div className="rounded-xl border border-dashed border-blue-300 bg-blue-50/40 p-6 text-center">
              <p className="font-bold text-slate-800">
                Upload file Excel <code>Template SDM JJ.xlsx</code>
              </p>
              <p className="mt-1 text-slate-500">
                Sistem akan membaca kolom sesuai Template SDM JJ dan mendeteksi masa berlaku sertifikat otomatis.
              </p>
              <label className="mt-3 inline-block cursor-pointer rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700">
                Pilih File Excel (.xlsx)
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFile}
                  className="hidden"
                />
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-medium text-red-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-900">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {notice}
              </span>
              {preview.length > 0 && (
                <button
                  onClick={handleConfirm}
                  disabled={loading}
                  className="rounded-xl bg-emerald-600 px-4 py-1.5 font-bold text-white hover:bg-emerald-700"
                >
                  Konfirmasi Impor ({preview.length} Personel)
                </button>
              )}
            </div>
          )}

          {preview.length > 0 && (
            <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2">NIPP</th>
                    <th className="px-2.5 py-2">Nama</th>
                    <th className="px-2.5 py-2">Jabatan</th>
                    <th className="px-2.5 py-2">Kedudukan</th>
                    <th className="px-2.5 py-2">No. Sertifikat</th>
                    <th className="px-2.5 py-2">Masa Berlaku</th>
                    <th className="px-2.5 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.slice(0, 50).map((p) => (
                    <tr key={p.id}>
                      <td className="px-2.5 py-1.5 font-mono">{p.nipp}</td>
                      <td className="px-2.5 py-1.5 font-semibold">{p.nama}</td>
                      <td className="px-2.5 py-1.5">{p.jabatan}</td>
                      <td className="px-2.5 py-1.5">{p.lokasi}</td>
                      <td className="px-2.5 py-1.5">{p.noSertifikat}</td>
                      <td className="px-2.5 py-1.5">{p.masaBerlakuSertifikat || "-"}</td>
                      <td className="px-2.5 py-1.5 font-bold">{p.statusSertifikasi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
