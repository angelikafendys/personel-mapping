"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  CheckCircle2,
  Download,
  FileUp,
  Layers,
  MapPin,
  Search,
} from "lucide-react";
import type { JplAsset, OwnershipType, RumahIstirahatAsset, StationAsset } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { normalizeDaop } from "@/lib/risk";

type AssetTab = "stasiun" | "jpl" | "griya_karya" | "rumah_singgah";

const ASSET_TEMPLATE_HEADERS = [
  "ID_ASET",
  "KATEGORI",
  "NAMA_ASET",
  "KODE_ATAU_NO_JPL",
  "DAOP_DIVRE",
  "KELAS_ATAU_PENJAGAAN",
  "STATUS_OPERASI",
  "KEPEMILIKAN",
  "LOKASI_ATAU_KM",
  "KAB_KOTA",
  "PROVINSI",
  "LATITUDE",
  "LONGITUDE",
];

export default function AsetPage() {
  const {
    stasiunList,
    jplList,
    rumahList,
    daopList,
    upsertStations,
    upsertJpls,
    upsertRumah,
  } = useAppData();

  const [tab, setTab] = useState<AssetTab>("stasiun");
  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");
  const [ownershipFilter, setOwnershipFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const PAGE_SIZE = 50;

  const griyaKaryaList = useMemo(
    () => rumahList.filter((r) => r.category === "Griya Karya"),
    [rumahList]
  );
  const rumahSinggahList = useMemo(
    () => rumahList.filter((r) => r.category === "Rumah Singgah"),
    [rumahList]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchCommon = (
      id: string,
      name: string,
      daop: string,
      ownership: string,
      extra = ""
    ) => {
      if (daopFilter !== "ALL" && daop !== daopFilter) return false;
      if (ownershipFilter !== "ALL" && !ownership.includes(ownershipFilter)) return false;
      if (q && !`${id} ${name} ${daop} ${extra}`.toLowerCase().includes(q)) return false;
      return true;
    };

    if (tab === "stasiun") {
      return stasiunList.filter((s) =>
        matchCommon(s.id, s.name, s.daop, s.ownership, `${s.code} ${s.kabkot}`)
      );
    }
    if (tab === "jpl") {
      return jplList.filter((j) =>
        matchCommon(j.id, j.name, j.daop, j.ownership, `${j.noJpl} ${j.guardStatus} ${j.km}`)
      );
    }
    if (tab === "griya_karya") {
      return griyaKaryaList.filter((r) =>
        matchCommon(r.id, r.name, r.daop, r.ownership, `${r.lokasi} ${r.alamat}`)
      );
    }
    return rumahSinggahList.filter((r) =>
      matchCommon(r.id, r.name, r.daop, r.ownership, `${r.lokasi} ${r.alamat}`)
    );
  }, [
    tab,
    stasiunList,
    jplList,
    griyaKaryaList,
    rumahSinggahList,
    daopFilter,
    ownershipFilter,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(
    () => filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredRows, page]
  );

  const downloadTemplate = () => {
    const sample = [
      {
        ID_ASET: "ST-THN-150",
        KATEGORI: "Stasiun",
        NAMA_ASET: "Stasiun TARAHAN",
        KODE_ATAU_NO_JPL: "THN",
        DAOP_DIVRE: "DIVRE IV TANJUNGKARANG",
        KELAS_ATAU_PENJAGAAN: "Kelas Besar",
        STATUS_OPERASI: "Aktif",
        KEPEMILIKAN: "KAI",
        LOKASI_ATAU_KM: "Lintas Panjang - Tarahan",
        KAB_KOTA: "KOTA BANDAR LAMPUNG",
        PROVINSI: "LAMPUNG",
        LATITUDE: -5.5091,
        LONGITUDE: 105.3316,
      },
      {
        ID_ASET: "JPL-NEW-001",
        KATEGORI: "JPL",
        NAMA_ASET: "JPL NO. 10 Contoh",
        KODE_ATAU_NO_JPL: "JPL 10",
        DAOP_DIVRE: "DAOP 1 JAKARTA",
        KELAS_ATAU_PENJAGAAN: "Dijaga OP",
        STATUS_OPERASI: "Aktif",
        KEPEMILIKAN: "DJKA (BMN)",
        LOKASI_ATAU_KM: "KM 12+300",
        KAB_KOTA: "JAKARTA TIMUR",
        PROVINSI: "DKI JAKARTA",
        LATITUDE: -6.215,
        LONGITUDE: 106.875,
      },
      {
        ID_ASET: "RI-GK-NEW-001",
        KATEGORI: "Griya Karya",
        NAMA_ASET: "Griya Karya Contoh",
        KODE_ATAU_NO_JPL: "-",
        DAOP_DIVRE: "DIVRE I SUMATERA UTARA",
        KELAS_ATAU_PENJAGAAN: "Operasional",
        STATUS_OPERASI: "Aktif",
        KEPEMILIKAN: "KAI",
        LOKASI_ATAU_KM: "Stasiun Medan",
        KAB_KOTA: "KOTA MEDAN",
        PROVINSI: "SUMATERA UTARA",
        LATITUDE: 3.5908,
        LONGITUDE: 98.6797,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample, { header: ASSET_TEMPLATE_HEADERS });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template_Aset");
    XLSX.writeFile(wb, "Template_Update_Aset_KAI.xlsx");
  };

  const exportCurrentTab = () => {
    const rows = filteredRows.map((a) => {
      if (a.type === "stasiun") {
        return {
          ID_ASET: a.id,
          KATEGORI: "Stasiun",
          NAMA_ASET: a.name,
          KODE_ATAU_NO_JPL: a.code,
          DAOP_DIVRE: a.daop,
          KELAS_ATAU_PENJAGAAN: a.kelas,
          STATUS_OPERASI: a.status,
          KEPEMILIKAN: a.ownership,
          LOKASI_ATAU_KM: a.persinyalan,
          KAB_KOTA: a.kabkot,
          PROVINSI: a.provinsi,
          LATITUDE: a.lat,
          LONGITUDE: a.lon,
        };
      }
      if (a.type === "jpl") {
        return {
          ID_ASET: a.id,
          KATEGORI: "JPL",
          NAMA_ASET: a.name,
          KODE_ATAU_NO_JPL: a.noJpl,
          DAOP_DIVRE: a.daop,
          KELAS_ATAU_PENJAGAAN: a.guardStatus,
          STATUS_OPERASI: a.remark,
          KEPEMILIKAN: a.ownership,
          LOKASI_ATAU_KM: a.km,
          KAB_KOTA: a.kabkot,
          PROVINSI: a.provinsi,
          LATITUDE: a.lat,
          LONGITUDE: a.lon,
        };
      }
      return {
        ID_ASET: a.id,
        KATEGORI: a.category,
        NAMA_ASET: a.name,
        KODE_ATAU_NO_JPL: "-",
        DAOP_DIVRE: a.daop,
        KELAS_ATAU_PENJAGAAN: a.category,
        STATUS_OPERASI: "Aktif",
        KEPEMILIKAN: a.ownership,
        LOKASI_ATAU_KM: a.lokasi,
        KAB_KOTA: "-",
        PROVINSI: "-",
        LATITUDE: a.lat,
        LONGITUDE: a.lon,
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows, { header: ASSET_TEMPLATE_HEADERS });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Export_${tab}`);
    XLSX.writeFile(wb, `Export_Aset_${tab}.xlsx`);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice("");

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);

      const newStations: StationAsset[] = [];
      const newJpls: JplAsset[] = [];
      const newRumah: RumahIstirahatAsset[] = [];

      rows.forEach((r, idx) => {
        const kat = String(r.KATEGORI || r.kategori_aset || "").toLowerCase();
        const name = String(r.NAMA_ASET || r.nama_aset || "").trim();
        const lat = Number(r.LATITUDE ?? r.latitude);
        const lon = Number(r.LONGITUDE ?? r.longitude);
        if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return;

        const id = String(r.ID_ASET || r.id_aset || `IMP-${Date.now()}-${idx}`).trim();
        const daop = normalizeDaop(String(r.DAOP_DIVRE || r.daop_divre || ""));
        const ownRaw = String(r.KEPEMILIKAN || r.kepemilikan || "KAI").toUpperCase();
        const ownership: OwnershipType = ownRaw.includes("DJKA")
          ? "DJKA (BMN)"
          : ownRaw.includes("LUAR")
          ? "Pihak Luar"
          : "KAI";

        if (kat.includes("stasiun")) {
          newStations.push({
            id,
            type: "stasiun",
            code: String(r.KODE_ATAU_NO_JPL || r.kode_aset || "-").trim(),
            name,
            daop,
            kelas: String(r.KELAS_ATAU_PENJAGAAN || "-").trim(),
            status: String(r.STATUS_OPERASI || "Aktif").trim(),
            persinyalan: String(r.LOKASI_ATAU_KM || "-").trim(),
            kabkot: String(r.KAB_KOTA || "-").trim(),
            provinsi: String(r.PROVINSI || "-").trim(),
            jmlPpkaExisting: 0,
            ownership,
            lat,
            lon,
          });
        } else if (kat.includes("jpl")) {
          newJpls.push({
            id,
            type: "jpl",
            noJpl: String(r.KODE_ATAU_NO_JPL || name).trim(),
            name,
            daop,
            remark: String(r.STATUS_OPERASI || "-").trim(),
            kabkot: String(r.KAB_KOTA || "-").trim(),
            provinsi: String(r.PROVINSI || "-").trim(),
            ownership,
            guardStatus: String(r.KELAS_ATAU_PENJAGAAN || "Dijaga JJ").trim(),
            km: String(r.LOKASI_ATAU_KM || "-").trim(),
            petak: "-",
            lat,
            lon,
          });
        } else if (kat.includes("griya") || kat.includes("singgah") || kat.includes("istirahat")) {
          newRumah.push({
            id,
            type: "rumah_istirahat",
            name,
            category: kat.includes("griya") ? "Griya Karya" : "Rumah Singgah",
            lokasi: String(r.LOKASI_ATAU_KM || "-").trim(),
            alamat: `${r.KAB_KOTA || ""} ${r.PROVINSI || ""}`.trim() || "-",
            daop,
            ownership,
            lat,
            lon,
          });
        }
      });

      if (newStations.length > 0) upsertStations(newStations);
      if (newJpls.length > 0) upsertJpls(newJpls);
      if (newRumah.length > 0) upsertRumah(newRumah);

      const total = newStations.length + newJpls.length + newRumah.length;
      setNotice(
        total > 0
          ? `Berhasil memperbarui ${total} aset (${newStations.length} Stasiun, ${newJpls.length} JPL, ${newRumah.length} Griya Karya/Rumah Singgah). Data peta & dashboard langsung diperbarui!`
          : "Tidak ada baris aset valid ditemukan. Pastikan kolom mengikuti Template Update Aset."
      );
    } catch (err) {
      setNotice(`Gagal mengimpor file: ${String(err)}`);
    }
    e.target.value = "";
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">
              Manajemen Master Aset (Stasiun, JPL, Griya Karya &amp; Rumah Singgah)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Data bersumber dari <code>data_gabungan_carto.csv</code>. Gunakan Import/Export Excel
            untuk memperbarui titik aset secara otomatis di Peta &amp; Dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Template Excel Aset
          </button>
          <button
            onClick={exportCurrentTab}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700">
            <FileUp className="h-4 w-4" />
            Import Update Aset (.xlsx)
            <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
          </label>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tabs + Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              onClick={() => {
                setTab("stasiun");
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-2 font-bold ${
                tab === "stasiun" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              Stasiun ({stasiunList.length})
            </button>
            <button
              onClick={() => {
                setTab("jpl");
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-2 font-bold ${
                tab === "jpl" ? "bg-amber-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              JPL ({jplList.length})
            </button>
            <button
              onClick={() => {
                setTab("griya_karya");
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-2 font-bold ${
                tab === "griya_karya" ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              Griya Karya ({griyaKaryaList.length})
            </button>
            <button
              onClick={() => {
                setTab("rumah_singgah");
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-2 font-bold ${
                tab === "rumah_singgah" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              Rumah Singgah ({rumahSinggahList.length})
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari ID, nama, kode, KM..."
                className="rounded-xl border border-slate-200 py-2 pl-8 pr-3"
              />
            </div>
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
              value={ownershipFilter}
              onChange={(e) => {
                setOwnershipFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 font-medium"
            >
              <option value="ALL">Semua Kepemilikan</option>
              <option value="KAI">KAI</option>
              <option value="DJKA">DJKA (BMN)</option>
              <option value="Pihak Luar">Pihak Luar</option>
            </select>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">ID Aset</th>
                <th className="px-3 py-2.5">Nama Aset</th>
                <th className="px-3 py-2.5">Wilayah</th>
                <th className="px-3 py-2.5">Detail / Status</th>
                <th className="px-3 py-2.5">Kepemilikan</th>
                <th className="px-3 py-2.5">Koordinat</th>
                <th className="px-3 py-2.5 text-right">Peta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedRows.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-600">
                    {a.id}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{a.name}</td>
                  <td className="px-3 py-2.5 text-slate-600">{a.daop}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {a.type === "stasiun"
                      ? `Kode: ${a.code} · ${a.kelas} · ${a.status}`
                      : a.type === "jpl"
                      ? `${a.guardStatus} · ${a.km}`
                      : `${a.category} · ${a.lokasi}`}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold">
                      {a.ownership}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                    {a.lat}, {a.lon}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Link
                      href={`/map?asset=${encodeURIComponent(a.id)}`}
                      className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Lihat
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span>
            Menampilkan {pagedRows.length} dari {filteredRows.length} aset (Halaman {page}/{totalPages})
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
