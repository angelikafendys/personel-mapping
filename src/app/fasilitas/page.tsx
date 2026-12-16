"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Home,
  MapPin,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { FacilityCategory, FacilityItem } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";

export default function FasilitasPage() {
  const { rumahList, facilities, allAssets, addOrUpdateFacility, deleteFacility } = useAppData();
  const [activeCat, setActiveCat] = useState<FacilityCategory>("Griya Karya");
  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");

  // Add form for Alat Komunikasi / Safety
  const [showAdd, setShowAdd] = useState(false);
  const [nama, setNama] = useState("");
  const [assetId, setAssetId] = useState("ST-THN-150");
  const [jumlah, setJumlah] = useState(1);
  const [kondisi, setKondisi] = useState<FacilityItem["kondisi"]>("Baik");
  const [keterangan, setKeterangan] = useState("");

  const assetMap = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

  const daops = useMemo(() => {
    const s = new Set<string>();
    rumahList.forEach((r) => s.add(r.daop));
    facilities.forEach((f) => s.add(f.daop));
    return Array.from(s).sort();
  }, [rumahList, facilities]);

  const griyaCount = useMemo(
    () => rumahList.filter((r) => r.category === "Griya Karya").length,
    [rumahList]
  );
  const singgahCount = useMemo(
    () => rumahList.filter((r) => r.category === "Rumah Singgah").length,
    [rumahList]
  );
  const komCount = useMemo(
    () => facilities.filter((f) => f.kategori === "Alat Komunikasi").length,
    [facilities]
  );
  const safetyCount = useMemo(
    () => facilities.filter((f) => f.kategori === "Safety").length,
    [facilities]
  );

  const filteredRumah = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rumahList.filter((r) => {
      if (r.category !== activeCat) return false;
      if (daopFilter !== "ALL" && r.daop !== daopFilter) return false;
      if (q && !`${r.name} ${r.lokasi} ${r.alamat} ${r.daop}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rumahList, activeCat, daopFilter, search]);

  const filteredFacilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter((f) => {
      if (f.kategori !== activeCat) return false;
      if (daopFilter !== "ALL" && f.daop !== daopFilter) return false;
      if (q && !`${f.nama} ${f.lokasi} ${f.daop} ${f.keterangan}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [facilities, activeCat, daopFilter, search]);

  const handleAddFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = assetMap.get(assetId);
    const item: FacilityItem = {
      id: `FAC-${Date.now()}`,
      kategori: activeCat,
      nama,
      assetId: a?.id,
      lokasi: a?.name || "-",
      daop: a?.daop || "LAINNYA",
      jumlah,
      kondisi,
      keterangan: keterangan || "-",
    };
    await addOrUpdateFacility(item);
    setNama("");
    setKeterangan("");
    setShowAdd(false);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-teal-600" />
              <h1 className="text-xl font-bold text-slate-900">
                Fasilitas Personel (Griya Karya, Rumah Singgah, Alat Komunikasi &amp; Safety)
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Monitoring fasilitas istirahat dan perlengkapan operasional &amp; keselamatan personel di setiap lokasi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari fasilitas / lokasi..."
                className="rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={daopFilter}
              onChange={(e) => setDaopFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">Semua Wilayah</option>
              {daops.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Category Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              onClick={() => setActiveCat("Griya Karya")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                activeCat === "Griya Karya"
                  ? "bg-teal-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Griya Karya ({griyaCount})
            </button>
            <button
              onClick={() => setActiveCat("Rumah Singgah")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                activeCat === "Rumah Singgah"
                  ? "bg-teal-700 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              Rumah Singgah / Istirahat ({singgahCount})
            </button>
            <button
              onClick={() => setActiveCat("Alat Komunikasi")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                activeCat === "Alat Komunikasi"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Alat Komunikasi ({komCount})
            </button>
            <button
              onClick={() => setActiveCat("Safety")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold ${
                activeCat === "Safety"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Safety ({safetyCount})
            </button>
          </div>

          {(activeCat === "Alat Komunikasi" || activeCat === "Safety") && (
            <button
              onClick={() => setShowAdd(!showAdd)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Tambah {activeCat}
            </button>
          )}
        </div>
      </div>

      {showAdd && (activeCat === "Alat Komunikasi" || activeCat === "Safety") && (
        <form
          onSubmit={handleAddFacility}
          className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm text-xs space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900">Input Data {activeCat}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="sm:col-span-2">
              <span className="font-semibold text-slate-700">Nama Perangkat / Fasilitas *</span>
              <input
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder={
                  activeCat === "Alat Komunikasi"
                    ? "Mis. HT Motorola / Radio Lokomotif / Telepon Pos"
                    : "Mis. APD Rompi / APAR / Stop Blok / Bendera Semboyan"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
            <label>
              <span className="font-semibold text-slate-700">Lokasi Aset</span>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              >
                {allAssets.slice(0, 400).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.id})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="font-semibold text-slate-700">Jumlah</span>
                <input
                  type="number"
                  min={1}
                  value={jumlah}
                  onChange={(e) => setJumlah(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Kondisi</span>
                <select
                  value={kondisi}
                  onChange={(e) => setKondisi(e.target.value as FacilityItem["kondisi"])}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  <option value="Baik">Baik</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                  <option value="Kurang">Kurang</option>
                </select>
              </label>
            </div>
            <label className="sm:col-span-4">
              <span className="font-semibold text-slate-700">Keterangan</span>
              <input
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Catatan kondisi atau kebutuhan pengadaan..."
                className="mt-1 w-full rounded-xl border border-slate-300 p-2"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-xl px-4 py-2 font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white"
            >
              Simpan &amp; Sync
            </button>
          </div>
        </form>
      )}

      {(activeCat === "Griya Karya" || activeCat === "Rumah Singgah") ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredRumah.map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-800">
                    {r.category}
                  </span>
                  <span className="rounded border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Milik: {r.ownership}
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-bold text-slate-900">{r.name}</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-700">
                  {r.lokasi} &middot; {r.daop}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">{r.alamat}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-mono text-[11px] text-slate-400">
                  {r.lat}, {r.lon}
                </span>
                <Link
                  href={`/map?asset=${encodeURIComponent(r.id)}`}
                  className="inline-flex items-center gap-1 font-bold text-teal-700 hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Lihat di Peta
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredFacilities.map((f) => (
            <div
              key={f.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      f.kategori === "Alat Komunikasi"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {f.kategori}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      f.kondisi === "Baik"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {f.kondisi} &middot; {f.jumlah} unit
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-bold text-slate-900">{f.nama}</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-700">
                  {f.lokasi} &middot; {f.daop}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">{f.keterangan}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                {f.assetId ? (
                  <Link
                    href={`/map?asset=${encodeURIComponent(f.assetId)}`}
                    className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Lihat Aset di Peta
                  </Link>
                ) : (
                  <span />
                )}
                <button
                  onClick={() => deleteFacility(f.id)}
                  className="text-slate-400 hover:text-red-600"
                  title="Hapus"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
