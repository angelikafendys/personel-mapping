"use client";

import React, { useState } from "react";
import { CheckCircle2, CloudDownload, CloudUpload, ExternalLink, FileSpreadsheet, X } from "lucide-react";
import { useAppData } from "@/context/AppDataContext";

export function SheetsSyncModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    sheetsUrl,
    setSheetsUrl,
    sheetsEditUrl,
    setSheetsEditUrl,
    syncStatus,
    syncMessage,
    lastSyncedAt,
    pullFromSheets,
    pushAllToSheets,
    ibprItems,
    personnelNeeds,
    personnelRoster,
    resetLocalDemoData,
  } = useAppData();

  const [draftUrl, setDraftUrl] = useState(sheetsUrl);
  const [draftEditUrl, setDraftEditUrl] = useState(sheetsEditUrl);

  if (!open) return null;

  const handleSave = () => {
    setSheetsUrl(draftUrl);
    setSheetsEditUrl(draftEditUrl);
    if (draftUrl.trim()) {
      void pullFromSheets(draftUrl.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Integrasi Live Sync 2-Arah Google Sheets
              </h2>
              <p className="text-xs text-slate-500">
                Sinkronisasi otomatis data IBPR, Kebutuhan SDM, dan Personel dengan Google Spreadsheet.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              URL Google Spreadsheet (untuk Edit Langsung)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="url"
                value={draftEditUrl}
                onChange={(e) => setDraftEditUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
              <button
                onClick={handleSave}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Simpan
              </button>
              {draftEditUrl && (
                <a
                  href={draftEditUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka
                </a>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tempel link Google Spreadsheet agar tombol <b>Edit di Spreadsheet</b> di setiap halaman langsung membuka file kerja Anda.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              URL Web App Google Apps Script (…/exec)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
              <button
                onClick={handleSave}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Simpan URL
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Jika sudah diset di environment variable Vercel (<code>GOOGLE_SHEETS_WEBHOOK_URL</code>), kolom ini boleh dikosongkan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              onClick={() => pullFromSheets()}
              disabled={syncStatus === "syncing"}
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <CloudDownload className="h-4 w-4" />
              Tarik Data dari Google Sheets
            </button>
            <button
              onClick={pushAllToSheets}
              disabled={syncStatus === "syncing"}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CloudUpload className="h-4 w-4" />
              Kirim Semua Data ke Sheets ({ibprItems.length + personnelNeeds.length + personnelRoster.length} baris)
            </button>
          </div>

          {(syncMessage || lastSyncedAt) && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                syncStatus === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {syncMessage} {lastSyncedAt ? `(Terakhir: ${lastSyncedAt})` : ""}
              </span>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">Panduan Setup Google Sheets (3 Langkah):</p>
            <ol className="mt-1.5 list-inside list-decimal space-y-1">
              <li>Buka Google Spreadsheet baru &rarr; menu <b>Extensions &gt; Apps Script</b>.</li>
              <li>Copy-paste kode dari file <code>google-apps-script/Code.gs</code> di repository ini.</li>
              <li>
                Klik <b>Deploy &gt; New deployment &gt; Web app</b> (Execute as: <i>Me</i>, Access: <i>Anyone</i>), lalu tempel URL-nya di atas.
              </li>
            </ol>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <button
              onClick={() => {
                resetLocalDemoData();
              }}
              className="text-xs font-medium text-slate-500 underline hover:text-red-600"
            >
              Reset data lokal ke data awal Excel
            </button>
            <button
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
