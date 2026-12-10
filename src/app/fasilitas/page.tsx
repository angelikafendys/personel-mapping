"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Info, MapPin, Search } from "lucide-react";
import { useAppData } from "@/context/AppDataContext";

export default function FasilitasPage() {
  const { rumahList } = useAppData();
  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");

  const daops = useMemo(() => {
    const s = new Set(rumahList.map((r) => r.daop));
    return Array.from(s).sort();
  }, [rumahList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rumahList.filter((r) => {
      if (daopFilter !== "ALL" && r.daop !== daopFilter) return false;
      if (q && !`${r.name} ${r.lokasi} ${r.alamat} ${r.daop}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rumahList, daopFilter, search]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-teal-600" />
              <h1 className="text-xl font-bold text-slate-900">
                Fasilitas Personel — Rumah Istirahat (Griya Karya &amp; Rumah Singgah)
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Data valid bersumber dari <code>rumah_dinas_peristriahatan_koordinat.xlsx</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Griya Karya / Stasiun..."
                className="rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
              />
            </div>
            <select
              value={daopFilter}
              onChange={(e) => setDaopFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
            >
              <option value="ALL">Semua Wilayah ({rumahList.length})</option>
              {daops.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div>
            <b>Catatan Pengembangan:</b> Format input data <b>Fasilitas Personel</b> (seperti kondisi
            pos jaga JPL, palang pintu, HT, APD) &amp; <b>Kebutuhan Lainnya</b> akan menyusul pada tahap
            berikutnya. Saat ini modul menampilkan daftar <b>Rumah Istirahat</b> yang tersedia beserta
            koordinatnya di peta.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((r) => (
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
    </div>
  );
}
