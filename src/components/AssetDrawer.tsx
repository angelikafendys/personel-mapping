"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import type { AnyAsset, IbprItem, PersonnelJabatan, PersonnelNeed } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { calcPersonnelNeed, classifyIbprScore, DEFAULT_SDM_PARAMS } from "@/lib/risk";

export type DrawerTab = "ibpr" | "personel" | "fasilitas";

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
    ibprItems,
    personnelNeeds,
    personnelRoster,
    rumahList,
    getAssetRisk,
    addOrUpdateIbpr,
    upsertPersonnelNeed,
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

  // Quick SDM form
  const [showSdmForm, setShowSdmForm] = useState(false);
  const [sdmJabatan, setSdmJabatan] = useState<PersonnelJabatan>("PJL");
  const [sdmTempat, setSdmTempat] = useState(1);
  const [sdmShift, setSdmShift] = useState(3);
  const [sdmOrang, setSdmOrang] = useState(1);
  const [sdmOrganik, setSdmOrganik] = useState(2);
  const [sdmNonOrganik, setSdmNonOrganik] = useState(1);

  const assetIbpr = useMemo(
    () => (asset ? ibprItems.filter((i) => i.assetId === asset.id) : []),
    [asset, ibprItems]
  );

  const assetNeeds = useMemo(
    () => (asset ? personnelNeeds.filter((n) => n.assetId === asset.id) : []),
    [asset, personnelNeeds]
  );

  const assetRoster = useMemo(
    () => (asset ? personnelRoster.filter((p) => p.assetId === asset.id) : []),
    [asset, personnelRoster]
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

  const handleSaveSdm = async (e: React.FormEvent) => {
    e.preventDefault();
    const params = DEFAULT_SDM_PARAMS[sdmJabatan];
    const calc = calcPersonnelNeed({
      tempatDilayani: sdmTempat,
      shiftPerHari: sdmShift,
      orangPerShift: sdmOrang,
      koefisien: params.koefisien,
      indeks: params.indeks,
      organik: sdmOrganik,
      nonOrganik: sdmNonOrganik,
    });
    const need: PersonnelNeed = {
      id: `SDM-${asset.id}-${sdmJabatan.replace(/\s+/g, "").toUpperCase()}`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      daop: asset.daop,
      jabatan: sdmJabatan,
      tempatDilayani: sdmTempat,
      shiftPerHari: sdmShift,
      orangPerShift: sdmOrang,
      koefisien: params.koefisien,
      indeks: params.indeks,
      ...calc,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await upsertPersonnelNeed(need);
    setShowSdmForm(false);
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
          <b>Analisis Gabungan:</b> {risk.reason}
        </div>

        {/* 3 Action Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button
            onClick={() => onTabChange("ibpr")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              activeTab === "ibpr"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            IBPR ({assetIbpr.length})
          </button>
          <button
            onClick={() => onTabChange("personel")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              activeTab === "personel"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Users className="h-4 w-4" />
            Personel ({assetNeeds.length})
          </button>
          <button
            onClick={() => onTabChange("fasilitas")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              activeTab === "fasilitas"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Building2 className="h-4 w-4" />
            Fasilitas
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {activeTab === "ibpr" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Daftar Poin IBPR Lokasi Ini</h3>
              <div className="flex items-center gap-2">
                <Link
                  href={`/ibpr?asset=${encodeURIComponent(asset.id)}`}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Upload Excel IBPR
                </Link>
                {editable && (
                  <button
                    onClick={() => setShowAddIbpr(!showAddIbpr)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah IBPR
                  </button>
                )}
              </div>
            </div>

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
                Belum ada data IBPR untuk titik aset ini. Klik <b>Tambah IBPR</b> atau{" "}
                <b>Upload Excel IBPR</b>.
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
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Kebutuhan &amp; Formasi Personel (Model SDM)
              </h3>
              {editable && (
                <button
                  onClick={() => {
                    setSdmJabatan(asset.type === "jpl" ? "PJL" : "PPKA");
                    setShowSdmForm(!showSdmForm);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Atur Kebutuhan SDM
                </button>
              )}
            </div>

            {showSdmForm && editable && (
              <form
                onSubmit={handleSaveSdm}
                className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-xs"
              >
                <p className="font-bold text-blue-900">Hitung Formasi SDM ({asset.name})</p>
                <div className="grid grid-cols-2 gap-2">
                  <label>
                    <span className="text-[11px] font-semibold">Jabatan</span>
                    <select
                      value={sdmJabatan}
                      onChange={(e) => {
                        const j = e.target.value as PersonnelJabatan;
                        setSdmJabatan(j);
                        setSdmShift(DEFAULT_SDM_PARAMS[j].shiftPerHari);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    >
                      <option value="PJL">PJL</option>
                      <option value="PPKA">PPKA</option>
                      <option value="Petugas Langsir">Petugas Langsir</option>
                    </select>
                  </label>
                  <label>
                    <span className="text-[11px] font-semibold">Tempat Dilayani</span>
                    <input
                      type="number"
                      min={1}
                      value={sdmTempat}
                      onChange={(e) => setSdmTempat(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <label>
                    <span className="text-[11px] font-semibold">Shift / Hari</span>
                    <input
                      type="number"
                      min={1}
                      value={sdmShift}
                      onChange={(e) => setSdmShift(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <label>
                    <span className="text-[11px] font-semibold">Orang / Shift</span>
                    <input
                      type="number"
                      min={1}
                      value={sdmOrang}
                      onChange={(e) => setSdmOrang(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <label>
                    <span className="text-[11px] font-semibold">Eksisting Organik</span>
                    <input
                      type="number"
                      min={0}
                      value={sdmOrganik}
                      onChange={(e) => setSdmOrganik(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                  <label>
                    <span className="text-[11px] font-semibold">Eksisting Non-Organik</span>
                    <input
                      type="number"
                      min={0}
                      value={sdmNonOrganik}
                      onChange={(e) => setSdmNonOrganik(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSdmForm(false)}
                    className="rounded-lg px-3 py-1.5 font-semibold text-slate-600"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white"
                  >
                    Simpan Formasi
                  </button>
                </div>
              </form>
            )}

            {assetNeeds.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                Belum ada formasi SDM tercatat untuk aset ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {assetNeeds.map((n) => (
                  <div key={n.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{n.jabatan}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          n.selisih < 0
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        Selisih: {n.selisih > 0 ? `+${n.selisih}` : n.selisih}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center">
                      <div>
                        <span className="block text-[10px] text-slate-500">Kebutuhan</span>
                        <b className="text-sm text-slate-900">{n.kebutuhanDitetapkan}</b>
                        <span className="block text-[10px] text-slate-400">
                          (hitung {n.kebutuhanHitungan})
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Organik / Non</span>
                        <b className="text-sm text-slate-900">
                          {n.organik} / {n.nonOrganik}
                        </b>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Total Eksisting</span>
                        <b className="text-sm text-slate-900">{n.jumlahEksisting}</b>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Personel Bertugas di Lokasi ({assetRoster.length})
                </h4>
                <Link
                  href="/personel"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Kelola Roster &rarr;
                </Link>
              </div>
              {assetRoster.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Belum ada data nama personel terdaftar pada aset ini.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {assetRoster.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {p.nama} <span className="font-mono text-slate-400">({p.nipp})</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {p.jabatan} &middot; {p.statusKepegawaian} &middot; Sertifikat: {p.noSertifikat || "-"}
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {p.statusAktif}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "fasilitas" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
              <b>Info Modul Fasilitas:</b> Saat ini menampilkan data <b>Rumah Istirahat</b>{" "}
              (Griya Karya &amp; Rumah Singgah) yang tersedia. Format input detail Fasilitas Personel
              &amp; Kebutuhan Lainnya akan menyusul pada pembaruan berikutnya.
            </div>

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
                <h3 className="text-sm font-bold text-slate-900">
                  Rumah Istirahat Terdekat dari {asset.name}
                </h3>
                <div className="mt-2.5 space-y-2.5">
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
      </div>
    </div>
  );
}
