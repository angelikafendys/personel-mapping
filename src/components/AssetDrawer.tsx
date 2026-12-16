"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Plus,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { AnyAsset, IbprItem } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { classifyIbprScore } from "@/lib/risk";
import {
  downloadIbprTemplateExcel,
  openIbprPdfPreview,
  parseIbprExcelFile,
  parseIbprPdfFile,
} from "@/lib/ibprUtils";
import { getRetirementStatus, getSoonestCertExpiry } from "@/lib/certification";
import { PersonnelFormModal } from "@/components/PersonnelFormModal";

export type DrawerTab = "ibpr" | "personel" | "fasilitas" | "temuan";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function AssetDrawer({
  asset,
  activeTab,
  onTabChange,
  onClose,
}: {
  asset: AnyAsset | null;
  activeTab: DrawerTab;
  onTabChange: (t: DrawerTab) => void;
  onClose: () => void;
}) {
  const {
    user,
    allAssets,
    ibprItems,
    personnelNeeds,
    personnelRoster,
    rumahList,
    temuanStasiun,
    facilities,
    getAssetRisk,
    addOrUpdateIbpr,
    bulkImportIbpr,
    canEditContext,
  } = useAppData();

  const [showAddIbpr, setShowAddIbpr] = useState(false);
  const [bahaya, setBahaya] = useState("");
  const [potensiRisiko, setPotensiRisiko] = useState("");
  const [dampak, setDampak] = useState("");
  const [pengendalian, setPengendalian] = useState("");
  const [likelihood, setLikelihood] = useState(3);
  const [severity, setSeverity] = useState(3);
  const [rencanaMitigasi, setRencanaMitigasi] = useState("");
  const [pic, setPic] = useState("");
  const [deadline, setDeadline] = useState("2026-12-31");
  const [ibprImportNotice, setIbprImportNotice] = useState("");

  const [addSdmOpen, setAddSdmOpen] = useState(false);

  const assetById = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

  const assetIbpr = useMemo(
    () => (asset ? ibprItems.filter((i) => i.assetId === asset.id) : []),
    [asset, ibprItems]
  );

  const assetNeeds = useMemo(
    () => (asset ? personnelNeeds.filter((n) => n.assetId === asset.id) : []),
    [asset, personnelNeeds]
  );

  const shortageNeeds = useMemo(
    () => assetNeeds.filter((n) => n.selisih < 0),
    [assetNeeds]
  );

  const assetRoster = useMemo(
    () => (asset ? personnelRoster.filter((p) => p.assetId === asset.id) : []),
    [asset, personnelRoster]
  );

  const assetTemuan = useMemo(() => {
    if (!asset || asset.type !== "stasiun") return [];
    const cleanName = asset.name.toLowerCase().replace(/^stasiun\s+/, "").trim();
    return temuanStasiun.filter(
      (t) =>
        t.assetId === asset.id ||
        t.stasiunName.toLowerCase().includes(cleanName)
    );
  }, [asset, temuanStasiun]);

  const assetFacilities = useMemo(
    () => (asset ? facilities.filter((f) => f.assetId === asset.id) : []),
    [asset, facilities]
  );

  const nearestRumah = useMemo(() => {
    if (!asset) return [];
    return [...rumahList]
      .map((r) => ({ ...r, distKm: haversineKm(asset.lat, asset.lon, r.lat, r.lon) }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 4);
  }, [asset, rumahList]);

  if (!asset) return null;

  const risk = getAssetRisk(asset);
  const guardStatus = asset.type === "jpl" ? asset.guardStatus : undefined;
  const editable = canEditContext(asset.type, guardStatus);

  const handleSaveIbpr = async (e: React.FormEvent) => {
    e.preventDefault();
    const score = likelihood * severity;
    const item: IbprItem = {
      id: `IBPR-${Date.now()}`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      lokasi: asset.name,
      daop: asset.daop,
      kategori: "UA / UC",
      bahaya,
      potensiRisiko,
      dampak: dampak || potensiRisiko,
      pengendalianExisting: pengendalian || "-",
      likelihood,
      severity,
      riskScore: score,
      tingkatRisiko: classifyIbprScore(score),
      rencanaMitigasi: rencanaMitigasi || "-",
      pic: pic || user?.displayName || "-",
      deadline,
      status: "Open",
      source: "Input Peta Web",
      updatedBy: user?.username,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await addOrUpdateIbpr(item);
    setBahaya("");
    setPotensiRisiko("");
    setDampak("");
    setPengendalian("");
    setRencanaMitigasi("");
    setShowAddIbpr(false);
  };

  const handleImportIbprFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIbprImportNotice("");
    try {
      const isPdf = file.name.toLowerCase().endsWith(".pdf");
      const parsed = isPdf
        ? await parseIbprPdfFile(file, asset, user?.username)
        : await parseIbprExcelFile(file, asset, assetById, user?.username);
      if (parsed.length === 0) {
        setIbprImportNotice(
          isPdf
            ? "Tidak ditemukan baris IBPR yang terbaca pada PDF tersebut."
            : "Tidak ditemukan baris IBPR yang sesuai template pada file tersebut."
        );
      } else {
        // Ensure imported points attach to this clicked asset if they came from generic template
        const normalized = parsed.map((it) => ({
          ...it,
          assetId: asset.id,
          assetName: asset.name,
          assetType: asset.type,
          daop: asset.daop,
        }));
        await bulkImportIbpr(normalized);
        setIbprImportNotice(
          `Berhasil mengimpor ${normalized.length} poin IBPR dari ${file.name} ke ${asset.name}.`
        );
      }
    } catch (err) {
      setIbprImportNotice(`Gagal membaca file: ${String(err)}`);
    }
    e.target.value = "";
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl">
      {/* Header */}
      <div className="border-b border-slate-200 bg-slate-50/80 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                {asset.type === "jpl"
                  ? "JPL"
                  : asset.type === "stasiun"
                  ? "Stasiun"
                  : asset.category}
              </span>
              <span className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                Milik: {asset.ownership}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
                style={{ backgroundColor: risk.color }}
              >
                {risk.level}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">{asset.name}</h2>
            <p className="text-xs text-slate-500">
              ID: <code>{asset.id}</code> &middot; {asset.daop} &middot; ({asset.lat}, {asset.lon})
            </p>
            {asset.type === "jpl" && (
              <p className="mt-1 text-xs font-medium text-slate-700">
                Status Penjagaan: <b>{asset.guardStatus}</b> &middot; {asset.remark}
              </p>
            )}
            {asset.type === "stasiun" && (
              <p className="mt-1 text-xs font-medium text-slate-700">
                Kelas: <b>{asset.kelas}</b> &middot; Status: <b>{asset.status}</b> &middot; Persinyalan: {asset.persinyalan}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className={`mt-3 rounded-xl border px-3 py-2 text-xs ${risk.bgClass} ${risk.borderClass} ${risk.textClass}`}>
          <b>Status Monitoring:</b> {risk.reason}
        </div>

        {/* 4 Action Tabs */}
        <div className="mt-4 grid grid-cols-4 gap-1.5">
          <button
            onClick={() => onTabChange("ibpr")}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
              activeTab === "ibpr"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            IBPR ({assetIbpr.length})
          </button>
          <button
            onClick={() => onTabChange("personel")}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
              activeTab === "personel"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            SDM ({assetRoster.length})
          </button>
          <button
            onClick={() => onTabChange("fasilitas")}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
              activeTab === "fasilitas"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Fasilitas
          </button>
          <button
            onClick={() => onTabChange("temuan")}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
              activeTab === "temuan"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Temuan ({assetTemuan.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {activeTab === "ibpr" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Daftar Poin IBPR Lokasi Ini</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadIbprTemplateExcel(asset.id, asset.name)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  title="Download Template Excel IBPR"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template
                </button>
                {editable && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
                    <FileUp className="h-3.5 w-3.5" />
                    Import Excel/PDF
                    <input
                      type="file"
                      accept=".xlsx,.xls,.pdf"
                      onChange={handleImportIbprFile}
                      className="hidden"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openIbprPdfPreview(
                      assetIbpr,
                      `Laporan IBPR - ${asset.name} (${asset.id})`,
                      `${asset.daop} · Kepemilikan: ${asset.ownership}`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Tampilkan PDF
                </button>
                {editable && (
                  <button
                    onClick={() => setShowAddIbpr(!showAddIbpr)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </button>
                )}
              </div>
            </div>

            {ibprImportNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{ibprImportNotice}</span>
              </div>
            )}

            {!editable && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Role Anda (<b>{user?.role.toUpperCase()}</b>) hanya memiliki akses baca pada tipe aset ini.
              </div>
            )}

            {showAddIbpr && editable && (
              <form
                onSubmit={handleSaveIbpr}
                className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs"
              >
                <p className="font-bold text-blue-900">Input Poin IBPR Baru ({asset.name})</p>
                <textarea
                  required
                  value={bahaya}
                  onChange={(e) => setBahaya(e.target.value)}
                  placeholder="Unsafe Action / Unsafe Condition (Bahaya)"
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={potensiRisiko}
                    onChange={(e) => setPotensiRisiko(e.target.value)}
                    placeholder="Potensi Risiko"
                    className="rounded-lg border border-slate-300 bg-white p-2"
                  />
                  <input
                    value={dampak}
                    onChange={(e) => setDampak(e.target.value)}
                    placeholder="Dampak"
                    className="rounded-lg border border-slate-300 bg-white p-2"
                  />
                </div>
                <input
                  value={pengendalian}
                  onChange={(e) => setPengendalian(e.target.value)}
                  placeholder="Pengendalian Existing"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2"
                />
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Likelihood (1-5)</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={likelihood}
                      onChange={(e) => setLikelihood(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600">Severity (1-5)</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={severity}
                      onChange={(e) => setSeverity(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <div className="flex flex-col justify-end pb-1">
                    <span className="text-[11px] text-slate-500">Tingkat Risiko:</span>
                    <b className="text-slate-900">
                      {likelihood * severity} ({classifyIbprScore(likelihood * severity)})
                    </b>
                  </div>
                </div>
                <input
                  value={rencanaMitigasi}
                  onChange={(e) => setRencanaMitigasi(e.target.value)}
                  placeholder="Rencana Mitigasi"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={pic}
                    onChange={(e) => setPic(e.target.value)}
                    placeholder="PIC"
                    className="rounded-lg border border-slate-300 bg-white p-2"
                  />
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white p-2"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddIbpr(false)}
                    className="rounded-lg px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white hover:bg-blue-700"
                  >
                    Simpan IBPR
                  </button>
                </div>
              </form>
            )}

            {assetIbpr.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                Belum ada data IBPR untuk titik aset ini. Klik <b>Tambah</b> atau{" "}
                <b>Import Excel</b> sesuai template.
              </div>
            ) : (
              <div className="space-y-3">
                {assetIbpr.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-500">
                        {item.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.tingkatRisiko === "Ekstrem"
                              ? "bg-red-100 text-red-700"
                              : item.tingkatRisiko === "Tinggi"
                              ? "bg-orange-100 text-orange-700"
                              : item.tingkatRisiko === "Sedang"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {item.tingkatRisiko} ({item.likelihood}×{item.severity}={item.riskScore})
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {item.status}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs font-semibold text-slate-900">{item.bahaya}</p>
                    <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                      <p>
                        <b>Potensi Risiko / Dampak:</b> {item.potensiRisiko}
                      </p>
                      <p>
                        <b>Pengendalian Existing:</b> {item.pengendalianExisting}
                      </p>
                      <p>
                        <b>Rencana Mitigasi:</b> {item.rencanaMitigasi}
                      </p>
                      <p className="text-slate-500">
                        <b>PIC:</b> {item.pic} &middot; <b>Deadline:</b> {item.deadline}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "personel" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Personel Bertugas &amp; Status Kecukupan
              </h3>
              {editable && (
                <button
                  onClick={() => setAddSdmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah SDM
                </button>
              )}
            </div>

            {/* Notifikasi Kekurangan Personel Saja (Model SDM tetap di backoffice) */}
            {shortageNeeds.length > 0 ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div>
                    <p className="font-bold">Notifikasi Kekurangan Personel!</p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px]">
                      {shortageNeeds.map((n) => (
                        <li key={n.id}>
                          <b>{n.jabatan}:</b> Kekurangan <b>{Math.abs(n.selisih)}</b> personel
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1.5 text-[10px] text-red-700">
                      Tambahkan personel melalui tombol <b>Tambah SDM</b> di atas atau kelola acuan model di menu Personel &amp; SDM.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Tidak ada notifikasi kekurangan personel pada lokasi aset ini.</span>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Daftar Personel di Lokasi ({assetRoster.length})
                </h4>
                <Link
                  href="/personel"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Kelola Roster Lengkap &rarr;
                </Link>
              </div>
              {assetRoster.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                  Belum ada data personel terdaftar pada aset ini. Klik <b>Tambah SDM</b> untuk menambahkan.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {assetRoster.map((p) => {
                    const cert = getSoonestCertExpiry(p);
                    const ret = getRetirementStatus(p);
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">
                              {p.nama} <span className="font-mono text-slate-400">({p.nipp})</span>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {p.jabatan}
                              {p.kedudukan ? ` · Kedudukan: ${p.kedudukan}` : ""} &middot;{" "}
                              {p.statusKepegawaian} &middot; Sertifikat: {p.noSertifikat || "-"}
                            </p>
                          </div>
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            {p.statusAktif}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                          {(cert.urgency === "expired" ||
                            cert.urgency === "critical" ||
                            cert.urgency === "warning") && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                              Sertifikat: {cert.urgency === "expired" ? "Expired" : `${cert.daysLeft} hr lagi`}
                            </span>
                          )}
                          {(ret.urgency === "retired" ||
                            ret.urgency === "critical" ||
                            ret.urgency === "warning") && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-bold text-indigo-800">
                              Pensiun: {ret.monthsLeft} bln lagi ({ret.retirementDate})
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "fasilitas" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Fasilitas Personel (Alat Komunikasi, Safety &amp; Rumah Istirahat)
              </h3>
              <Link href="/fasilitas" className="text-xs font-semibold text-blue-600 hover:underline">
                Kelola Fasilitas &rarr;
              </Link>
            </div>

            {assetFacilities.length > 0 && (
              <div className="space-y-2">
                {assetFacilities.map((f) => (
                  <div key={f.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                        {f.kategori}
                      </span>
                      <span className="font-bold text-emerald-700">
                        {f.kondisi} &middot; {f.jumlah} unit
                      </span>
                    </div>
                    <p className="mt-1.5 font-bold text-slate-900">{f.nama}</p>
                    <p className="text-[11px] text-slate-500">{f.keterangan}</p>
                  </div>
                ))}
              </div>
            )}

            {asset.type === "rumah_istirahat" ? (
              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <p className="text-sm font-bold text-slate-900">{asset.name}</p>
                <p>
                  <b>Kategori:</b> {asset.category}
                </p>
                <p>
                  <b>Lokasi Terkait:</b> {asset.lokasi}
                </p>
                <p>
                  <b>Alamat:</b> {asset.alamat}
                </p>
                <p>
                  <b>Wilayah:</b> {asset.daop}
                </p>
                <p>
                  <b>Kepemilikan:</b> {asset.ownership}
                </p>
              </div>
            ) : (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Griya Karya &amp; Rumah Singgah Terdekat
                </h4>
                <div className="mt-2 space-y-2">
                  {nearestRumah.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{r.name}</span>
                        <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          {r.distKm.toFixed(1)} km
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {r.category} &middot; {r.lokasi} &middot; {r.daop}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{r.alamat}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "temuan" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Temuan Stasiun (Rampcheck &amp; Cek Lintas)
              </h3>
              <Link
                href="/temuan-stasiun"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Kelola &amp; Import/Export &rarr;
              </Link>
            </div>

            {asset.type !== "stasiun" ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                Temuan Stasiun hanya tersedia untuk aset bertipe <b>Stasiun</b>.
              </div>
            ) : assetTemuan.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                Belum ada catatan Temuan Stasiun untuk {asset.name}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {assetTemuan.map((t) => (
                  <div key={t.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {t.kategori} &middot; {t.tanggalTemuan}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.status === "CLOSE"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold text-slate-900">{t.temuan}</p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      <b>Tindak Lanjut ({t.tanggalTl}):</b> {t.detailTl}
                    </p>
                    {t.linkDokumentasi && t.linkDokumentasi.startsWith("http") && (
                      <a
                        href={t.linkDokumentasi}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                      >
                        Lihat Dokumentasi <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Tambah SDM langsung dari Peta */}
      <PersonnelFormModal
        open={addSdmOpen}
        defaultAssetId={asset.id}
        onClose={() => setAddSdmOpen(false)}
      />
    </div>
  );
}
