"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  LocateFixed,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

export interface CartoLayerConfig {
  id: string;
  name: string;
  type: "table" | "query";
  source: string;
  connection: string;
  color: string;
  visible: boolean;
  featureCount?: number;
}

export interface CartoLayerData extends CartoLayerConfig {
  geojson?: GeoJSON.FeatureCollection;
}

export function CartoLayerModal({
  open,
  layers,
  apiBaseUrl,
  accessToken,
  onSaveCredentials,
  onAddLayer,
  onToggleLayer,
  onReloadLayer,
  onDeleteLayer,
  onZoomToLayer,
  onClose,
}: {
  open: boolean;
  layers: CartoLayerData[];
  apiBaseUrl: string;
  accessToken: string;
  onSaveCredentials: (baseUrl: string, token: string) => void;
  onAddLayer: (layer: CartoLayerConfig) => Promise<{ ok: boolean; error?: string }>;
  onToggleLayer: (id: string) => void;
  onReloadLayer: (layer: CartoLayerConfig) => Promise<{ ok: boolean; error?: string }>;
  onDeleteLayer: (id: string) => void;
  onZoomToLayer: (id: string) => void;
  onClose: () => void;
}) {
  const [envStatus, setEnvStatus] = useState<{
    configured: boolean;
    hasEnvToken: boolean;
    envBaseUrl: string;
    defaultConnection: string;
  } | null>(null);

  const [draftBaseUrl, setDraftBaseUrl] = useState(apiBaseUrl);
  const [draftToken, setDraftToken] = useState(accessToken);

  const [name, setName] = useState("");
  const [type, setType] = useState<"table" | "query">("table");
  const [source, setSource] = useState("");
  const [connection, setConnection] = useState("carto_dw");
  const [color, setColor] = useState("#7c3aed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    setDraftBaseUrl(apiBaseUrl);
    setDraftToken(accessToken);
    fetch("/api/carto", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) {
          setEnvStatus(d);
          if (d.defaultConnection) setConnection(d.defaultConnection);
        }
      })
      .catch(() => {});
  }, [open, apiBaseUrl, accessToken]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const cfg: CartoLayerConfig = {
        id: `CARTO-${Date.now()}`,
        name: name.trim() || source.trim(),
        type,
        source: source.trim(),
        connection: connection.trim() || "carto_dw",
        color,
        visible: true,
      };
      const res = await onAddLayer(cfg);
      if (!res.ok) {
        setError(res.error || "Gagal memuat layer CARTO 3.");
      } else {
        setNotice(`Layer "${cfg.name}" berhasil dimuat dari CARTO 3.`);
        setName("");
        setSource("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                CARTO 3 Cloud Native Layers (Maps API v3)
              </h2>
              <p className="text-xs text-slate-500">
                Tarik tabel atau SQL query GeoJSON langsung dari workspace CARTO 3 Anda ke peta.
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Env Status & Credentials Override */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800">Konfigurasi Kredensial CARTO 3</span>
              {envStatus?.configured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Env Server Aktif ({envStatus.envBaseUrl})
                </span>
              ) : (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  Belum diset di .env / Vercel — isi di bawah atau via Environment Variables
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label>
                <span className="text-[11px] font-semibold text-slate-600">
                  CARTO API Base URL
                </span>
                <input
                  type="url"
                  value={draftBaseUrl}
                  onChange={(e) => setDraftBaseUrl(e.target.value)}
                  placeholder={envStatus?.envBaseUrl || "https://gcp-asia-northeast1.api.carto.com"}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-600">
                  Access Token / API Key {envStatus?.hasEnvToken ? "(Opsional - sudah di env)" : ""}
                </span>
                <input
                  type="password"
                  value={draftToken}
                  onChange={(e) => setDraftToken(e.target.value)}
                  placeholder="Tempel token CARTO 3 (disimpan lokal di browser)"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Untuk deployment produksi Vercel, disarankan set <code>CARTO_API_BASE_URL</code> &amp;{" "}
                <code>CARTO_ACCESS_TOKEN</code> di Environment Variables Vercel agar token tidak disimpan di browser.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSaveCredentials(draftBaseUrl, draftToken);
                  setNotice("Konfigurasi kredensial CARTO 3 disimpan.");
                }}
                className="rounded-xl bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-slate-800"
              >
                Simpan Kredensial
              </button>
            </div>
          </div>

          {/* Add Layer Form */}
          <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
            <h3 className="font-bold text-violet-950">Tambah Layer Dataset / Query CARTO 3</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label>
                <span className="text-[11px] font-semibold text-slate-700">Nama Layer</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mis. Area Rawan Banjir"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-slate-700">Tipe Sumber</span>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as "table" | "query")}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                >
                  <option value="table">Table Name</option>
                  <option value="query">SQL Query</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="text-[11px] font-semibold text-slate-700">Connection</span>
                  <input
                    value={connection}
                    onChange={(e) => setConnection(e.target.value)}
                    placeholder="carto_dw"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </label>
                <label>
                  <span className="text-[11px] font-semibold text-slate-700">Warna</span>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="mt-1 h-8 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                  />
                </label>
              </div>
            </div>

            <label className="block">
              <span className="text-[11px] font-semibold text-slate-700">
                {type === "table" ? "Fully Qualified Table Name *" : "SQL Query (harus memuat kolom geom) *"}
              </span>
              <input
                required
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder={
                  type === "table"
                    ? "carto-dw-ac-xxxx.shared.nama_tabel"
                    : "SELECT * FROM `carto-dw-ac-xxxx.shared.nama_tabel` LIMIT 500"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px]"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2 font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {busy ? "Memuat dari CARTO..." : "Tarik & Tampilkan di Peta"}
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-medium text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 font-medium text-emerald-800">
              {notice}
            </div>
          )}

          {/* Active Layers List */}
          <div>
            <h3 className="mb-2 font-bold text-slate-800">
              Daftar Layer CARTO 3 Terpasang ({layers.length})
            </h3>
            {layers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-slate-400">
                Belum ada layer CARTO 3 ditambahkan.
              </div>
            ) : (
              <div className="space-y-2">
                {layers.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white shadow"
                        style={{ backgroundColor: l.color }}
                      />
                      <div>
                        <p className="font-bold text-slate-900">
                          {l.name}{" "}
                          <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {l.geojson ? `${l.geojson.features.length} fitur` : l.type}
                          </span>
                        </p>
                        <p className="max-w-md truncate font-mono text-[10px] text-slate-500">
                          [{l.connection}] {l.source}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onZoomToLayer(l.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Zoom ke Layer"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setError("");
                          const r = await onReloadLayer(l);
                          if (!r.ok && r.error) setError(r.error);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Muat Ulang Data CARTO"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleLayer(l.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                          l.visible
                            ? "border-violet-200 bg-violet-50 text-violet-700"
                            : "border-slate-200 text-slate-400"
                        }`}
                      >
                        {l.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLayer(l.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Hapus Layer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
