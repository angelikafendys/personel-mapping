"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  MapPin,
  Search,
  ShieldAlert,
  TrainFront,
  Users,
} from "lucide-react";
import { useAppData } from "@/context/AppDataContext";

export default function DashboardPage() {
  const {
    loading,
    user,
    stasiunList,
    jplList,
    jplSummary,
    rumahList,
    jalurList,
    daopList,
    ibprItems,
    personnelNeeds,
    personnelRoster,
    getAssetRisk,
  } = useAppData();

  const [selectedDaop, setSelectedDaop] = useState<string>("ALL");
  const [jabatanFilter, setJabatanFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const filteredStasiun = useMemo(
    () => (selectedDaop === "ALL" ? stasiunList : stasiunList.filter((s) => s.daop === selectedDaop)),
    [stasiunList, selectedDaop]
  );

  const filteredJpl = useMemo(
    () => (selectedDaop === "ALL" ? jplList : jplList.filter((j) => j.daop === selectedDaop)),
    [jplList, selectedDaop]
  );

  const filteredRumah = useMemo(
    () => (selectedDaop === "ALL" ? rumahList : rumahList.filter((r) => r.daop === selectedDaop)),
    [rumahList, selectedDaop]
  );

  const filteredNeeds = useMemo(() => {
    return personnelNeeds.filter((n) => {
      if (selectedDaop !== "ALL" && n.daop !== selectedDaop) return false;
      if (jabatanFilter !== "ALL" && n.jabatan !== jabatanFilter) return false;
      if (
        searchQuery &&
        !n.assetName.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !n.daop.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [personnelNeeds, selectedDaop, jabatanFilter, searchQuery]);

  const totalKebutuhan = useMemo(
    () => filteredNeeds.reduce((s, n) => s + (n.kebutuhanDitetapkan || 0), 0),
    [filteredNeeds]
  );

  const totalEksisting = useMemo(
    () => filteredNeeds.reduce((s, n) => s + (n.jumlahEksisting || 0), 0),
    [filteredNeeds]
  );

  const totalKekurangan = useMemo(
    () => filteredNeeds.reduce((s, n) => s + (n.selisih < 0 ? Math.abs(n.selisih) : 0), 0),
    [filteredNeeds]
  );

  const assetMap = useMemo(() => {
    const m = new Map<string, (typeof stasiunList)[0] | (typeof jplList)[0] | (typeof rumahList)[0]>();
    stasiunList.forEach((s) => m.set(s.id, s));
    jplList.forEach((j) => m.set(j.id, j));
    rumahList.forEach((r) => m.set(r.id, r));
    return m;
  }, [stasiunList, jplList, rumahList]);

  const criticalAssets = useMemo(() => {
    const assets = [...filteredStasiun, ...filteredJpl, ...filteredRumah];
    return assets
      .map((a) => ({ asset: a, risk: getAssetRisk(a) }))
      .filter((x) => x.risk.level === "KRITIS" || x.risk.level === "TINGGI");
  }, [filteredStasiun, filteredJpl, filteredRumah, getAssetRisk]);

  const jplOwnershipStats = useMemo(() => {
    const kai = filteredJpl.filter((j) => j.ownership === "KAI").length;
    const djka = filteredJpl.filter((j) => j.ownership.includes("DJKA")).length;
    return { kai, djka };
  }, [filteredJpl]);

  const sortedShortageNeeds = useMemo(() => {
    return [...filteredNeeds].sort((a, b) => a.selisih - b.selisih);
  }, [filteredNeeds]);

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-600">Memuat dataset aset &amp; IBPR...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      {/* Header + Filter */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Dashboard Monitoring Aset, IBPR &amp; Kebutuhan Personel
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Selamat datang, <b>{user?.displayName || "Pengguna"}</b>. Pantau sebaran JPL, Stasiun,
            Rumah Istirahat, formasi PJL/PPKA/Petugas Langsir, dan indeks risiko gabungan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDaop}
            onChange={(e) => setSelectedDaop(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Semua Wilayah ({daopList.length} Daop/Divre)</option>
            {daopList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <Link
            href="/map"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
          >
            Buka Peta Interaktif
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total JPL Terpetakan</span>
            <MapPin className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {filteredJpl.length.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            DJKA/BMN: <b>{jplOwnershipStats.djka}</b> &middot; KAI: <b>{jplOwnershipStats.kai}</b>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Stasiun</span>
            <TrainFront className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {filteredStasiun.length.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Jalur Rel: <b>{jalurList.length}</b> segmen aktif
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Rumah Istirahat</span>
            <Building2 className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {filteredRumah.length.toLocaleString("id-ID")}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Griya Karya &amp; Rumah Singgah valid</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Personel Eksisting / Butuh</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {totalEksisting} <span className="text-sm font-medium text-slate-400">/ {totalKebutuhan}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Roster SDM terdata: <b>{personnelRoster.length}</b> orang
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Kekurangan Personel</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">-{totalKekurangan}</p>
          <p className="mt-1 text-[11px] text-amber-700">
            Pada {filteredNeeds.filter((n) => n.selisih < 0).length} formasi aset
          </p>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50/80 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-red-800">Aset Kritis / Tinggi</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-900">{criticalAssets.length}</p>
          <p className="mt-1 text-[11px] text-red-700">
            Total temuan IBPR: <b>{ibprItems.length}</b> poin
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Kekurangan Personel Tiap Aset */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monitoring Kebutuhan &amp; Kekurangan Personel Tiap Aset
              </h2>
              <p className="text-xs text-slate-500">
                Perhitungan Model SDM (PJL, PPKA, Petugas Langsir) diurutkan dari defisit terbesar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari stasiun / JPL..."
                  className="rounded-xl border border-slate-200 py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <select
                value={jabatanFilter}
                onChange={(e) => setJabatanFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Jabatan</option>
                <option value="PJL">PJL</option>
                <option value="PPKA">PPKA</option>
                <option value="Petugas Langsir">Petugas Langsir</option>
              </select>
            </div>
          </div>

          <div className="mt-3 max-h-[430px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Aset / Lokasi</th>
                  <th className="px-3 py-2.5">Wilayah</th>
                  <th className="px-3 py-2.5">Jabatan</th>
                  <th className="px-3 py-2.5 text-right">Butuh</th>
                  <th className="px-3 py-2.5 text-right">Eksisting</th>
                  <th className="px-3 py-2.5 text-right">Selisih</th>
                  <th className="px-3 py-2.5">Indeks Gabungan</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedShortageNeeds.slice(0, 60).map((n) => {
                  const asset = assetMap.get(n.assetId);
                  const risk = asset ? getAssetRisk(asset) : null;
                  return (
                    <tr key={n.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 font-semibold text-slate-900">
                        <div>{n.assetName}</div>
                        <span className="text-[10px] font-normal uppercase text-slate-400">
                          {n.assetType} &middot; {asset?.ownership || "-"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{n.daop}</td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {n.jabatan}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{n.kebutuhanDitetapkan}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{n.jumlahEksisting}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-bold ${
                          n.selisih < 0 ? "text-red-600" : "text-emerald-600"
                        }`}
                      >
                        {n.selisih > 0 ? `+${n.selisih}` : n.selisih}
                      </td>
                      <td className="px-3 py-2.5">
                        {risk ? (
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${risk.bgClass} ${risk.textClass} ${risk.borderClass}`}
                          >
                            {risk.level}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Link
                          href={`/map?asset=${encodeURIComponent(n.assetId)}`}
                          className="font-semibold text-blue-600 hover:underline"
                        >
                          Peta &rarr;
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Panel: Critical Assets & IBPR Tarahan Highlight */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Prioritas Indeks Gabungan
              </h2>
              <Link href="/ibpr" className="text-xs font-semibold text-blue-600 hover:underline">
                Lihat IBPR &rarr;
              </Link>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Lokasi dengan IBPR Tinggi/Ekstrem dan kekurangan personel ditandai otomatis <b>KRITIS (Merah)</b>.
            </p>

            <div className="mt-3 max-h-[240px] space-y-2.5 overflow-auto">
              {criticalAssets.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                  Tidak ada aset berstatus Kritis/Tinggi pada filter wilayah ini.
                </p>
              ) : (
                criticalAssets.slice(0, 10).map(({ asset, risk }) => (
                  <Link
                    key={asset.id}
                    href={`/map?asset=${encodeURIComponent(asset.id)}`}
                    className={`block rounded-xl border p-3 transition hover:shadow-sm ${risk.bgClass} ${risk.borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{asset.name}</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: risk.color }}
                      >
                        {risk.level}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-700">{risk.reason}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {asset.daop} &middot; Kepemilikan: {asset.ownership}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Rekap Resmi Aset JPL (Jawa &amp; Sumatera)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Sumber: <code>ASET JPL JAWA-SUMATERA.xlsx</code> (Kepemilikan DJKA/BMN vs KAI).
            </p>
            <div className="mt-3 max-h-[210px] overflow-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Wilayah</th>
                    <th className="px-2 py-1.5 text-right">JJ</th>
                    <th className="px-2 py-1.5 text-right">OP</th>
                    <th className="px-2 py-1.5 text-right">Luar</th>
                    <th className="px-2 py-1.5 text-right">Tdk Jaga</th>
                    <th className="px-2 py-1.5 text-right">KAI</th>
                    <th className="px-2 py-1.5 text-right">DJKA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {jplSummary.map((row) => (
                    <tr key={row.daop} className="hover:bg-slate-50">
                      <td className="px-2 py-1.5 font-semibold text-slate-800">{row.daop}</td>
                      <td className="px-2 py-1.5 text-right">{row.dijagaJJ}</td>
                      <td className="px-2 py-1.5 text-right">{row.dijagaOP}</td>
                      <td className="px-2 py-1.5 text-right">{row.dijagaPihakLuar}</td>
                      <td className="px-2 py-1.5 text-right text-amber-700">{row.tidakDijaga}</td>
                      <td className="px-2 py-1.5 text-right font-semibold text-blue-700">
                        {row.milikKAI}
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold text-slate-700">
                        {row.milikDJKA}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
