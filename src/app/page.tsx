"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Award,
  Building2,
  CalendarClock,
  Download,
  Edit3,
  FileSpreadsheet,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  TrainFront,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type { PersonnelRecord } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import {
  exportTemplateSdmWorkbook,
  getRetirementStatus,
  getSoonestCertExpiry,
} from "@/lib/certification";
import { exportDataPekerjaOpWorkbook } from "@/lib/opWorkerUtils";
import { PersonnelFormModal } from "@/components/PersonnelFormModal";
import { GoogleSheetImportModal } from "@/components/GoogleSheetImportModal";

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
    sdmMeta,
    temuanStasiun,
    syncStatus,
    lastSyncedAt,
    pullFromSheets,
    deletePersonnel,
    getAssetRisk,
  } = useAppData();

  const [selectedDaop, setSelectedDaop] = useState<string>("ALL");
  const [jabatanFilter, setJabatanFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mutasiSearch, setMutasiSearch] = useState<string>("");
  const [mutasiStatusFilter, setMutasiStatusFilter] = useState<"ALL" | "Mutasi/Rotasi" | "Baru">("ALL");

  // Kelola Manajemen Personel state
  const [mgmtTab, setMgmtTab] = useState<"daftar" | "kebutuhan">("daftar");
  const [certFilter, setCertFilter] = useState<string>("ALL");
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonnelRecord | null>(null);
  const [sheetImportOpen, setSheetImportOpen] = useState(false);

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

  const rosterWithExpiry = useMemo(() => {
    return personnelRoster.map((p) => ({
      person: p,
      cert: getSoonestCertExpiry(p),
      retire: getRetirementStatus(p),
    }));
  }, [personnelRoster]);

  const expiringPersonnel = useMemo(() => {
    return rosterWithExpiry
      .filter(({ person, cert }) => {
        if (selectedDaop !== "ALL" && person.wilayah !== selectedDaop) return false;
        return cert.urgency === "expired" || cert.urgency === "critical" || cert.urgency === "warning";
      })
      .sort((a, b) => (a.cert.daysLeft ?? 9999) - (b.cert.daysLeft ?? 9999));
  }, [rosterWithExpiry, selectedDaop]);

  const retiringPersonnel = useMemo(() => {
    return rosterWithExpiry
      .filter(({ person, retire }) => {
        if (selectedDaop !== "ALL" && person.wilayah !== selectedDaop) return false;
        return (
          retire.urgency === "retired" ||
          retire.urgency === "critical" ||
          retire.urgency === "warning"
        );
      })
      .sort((a, b) => (a.retire.daysLeft ?? 9999) - (b.retire.daysLeft ?? 9999));
  }, [rosterWithExpiry, selectedDaop]);

  const rosterSummary = useMemo(() => {
    const scoped =
      selectedDaop === "ALL"
        ? personnelRoster
        : personnelRoster.filter((p) => p.wilayah === selectedDaop);
    return {
      total: scoped.length,
      pjl: scoped.filter((p) => p.jabatan === "PJL").length,
      ppka: scoped.filter((p) => p.jabatan === "PPKA").length,
      langsir: scoped.filter((p) => p.jabatan === "Petugas Langsir").length,
      mutasi: scoped.filter((p) => p.mutasiStatus === "Mutasi/Rotasi").length,
      mandatory: scoped.reduce((s, p) => s + (p.mandatoryCount || 0), 0),
      nonMandatory: scoped.reduce((s, p) => s + (p.nonMandatoryCount || 0), 0),
    };
  }, [personnelRoster, selectedDaop]);

  const temuanSummary = useMemo(() => {
    const scoped =
      selectedDaop === "ALL"
        ? temuanStasiun
        : temuanStasiun.filter((t) => t.daop === selectedDaop);
    const open = scoped.filter((t) => t.status === "OPEN").length;
    return { total: scoped.length, open, close: scoped.length - open, recent: scoped.slice(0, 5) };
  }, [temuanStasiun, selectedDaop]);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rosterWithExpiry.filter(({ person, cert }) => {
      if (selectedDaop !== "ALL" && person.wilayah !== selectedDaop) return false;
      if (jabatanFilter !== "ALL" && person.jabatan !== jabatanFilter) return false;
      if (certFilter === "EXPIRING" && !["expired", "critical", "warning"].includes(cert.urgency)) {
        return false;
      }
      if (certFilter === "EXPIRED" && cert.urgency !== "expired") return false;
      if (certFilter === "VALID" && cert.urgency !== "valid") return false;
      if (
        q &&
        !`${person.nama} ${person.nipp} ${person.lokasi} ${person.wilayah} ${person.jabatan} ${person.noSertifikat}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rosterWithExpiry, selectedDaop, jabatanFilter, certFilter, searchQuery]);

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

  const teamSdmSummary = useMemo(() => {
    const sum = {
      Operasi: { ditetapkan: 0, eksisting: 0, kurang: 0, count: 0 },
      JJ: { ditetapkan: 0, eksisting: 0, kurang: 0, count: 0 },
    };
    filteredNeeds.forEach((n) => {
      const t = n.team || (n.jabatan === "PJL" && n.assetType === "jpl" ? "JJ" : "Operasi");
      sum[t].count += 1;
      sum[t].ditetapkan += n.kebutuhanDitetapkan || 0;
      sum[t].eksisting += n.jumlahEksisting || 0;
      if (n.selisih < 0) sum[t].kurang += Math.abs(n.selisih);
    });
    return sum;
  }, [filteredNeeds]);

  const mutasiRecap = useMemo(() => {
    const scoped =
      selectedDaop === "ALL"
        ? personnelRoster
        : personnelRoster.filter((p) => p.wilayah === selectedDaop);
    const mutasiList = scoped.filter((p) => p.mutasiStatus === "Mutasi/Rotasi");
    const baruList = scoped.filter((p) => p.mutasiStatus === "Baru");
    const tetapCount = scoped.filter((p) => !p.mutasiStatus || p.mutasiStatus === "Tetap").length;
    const q = mutasiSearch.trim().toLowerCase();
    const baseList =
      mutasiStatusFilter === "Mutasi/Rotasi"
        ? mutasiList
        : mutasiStatusFilter === "Baru"
        ? baruList
        : [...mutasiList, ...baruList];
    const preview = baseList.filter((p) => {
      if (!q) return true;
      return `${p.nama} ${p.nipp} ${p.kedudukan || ""} ${p.prevKedudukan || ""} ${p.posisiAsli || ""} ${p.prevPosisi || ""} ${p.mutasiKeterangan || ""}`
        .toLowerCase()
        .includes(q);
    });
    return {
      mutasi: mutasiList.length,
      baru: baruList.length,
      tetap: tetapCount,
      keluar: sdmMeta.keluarCount,
      preview: preview.slice(0, 25),
      totalMatched: preview.length,
    };
  }, [personnelRoster, selectedDaop, mutasiSearch, mutasiStatusFilter, sdmMeta.keluarCount]);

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
            Dashboard Monitoring Aset, IBPR &amp; Manajemen Personel
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Selamat datang, <b>{user?.displayName || "Pengguna"}</b>. Pantau sebaran JPL, Stasiun,
            Rumah Istirahat, masa berlaku sertifikasi personel, dan indeks risiko gabungan.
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
            <span className="text-xs font-semibold text-amber-800">Kekurangan &amp; Sertifikasi</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">-{totalKekurangan}</p>
          <p className="mt-1 text-[11px] text-amber-800">
            Sertifikat hampir habis/exp: <b>{expiringPersonnel.length}</b> org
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

      {/* Rangkuman Personel (Sertifikasi & Usia Pensiun) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-slate-900">Rangkuman Personel &amp; Kesiapan SDM</h2>
            <p className="text-xs text-slate-500">
              Rekapitulasi jumlah pekerja berdasarkan jabatan, masa berlaku sertifikasi, dan batas usia pensiun.
            </p>
          </div>
          <Link href="/personel" className="text-xs font-bold text-blue-600 hover:underline">
            Buka Modul SDM Lengkap &rarr;
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <span className="text-[11px] font-semibold text-slate-500">Total Personel Terdata</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">{rosterSummary.total} org</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              PJL: <b>{rosterSummary.pjl}</b> &middot; PPKA: <b>{rosterSummary.ppka}</b> &middot; Langsir:{" "}
              <b>{rosterSummary.langsir}</b> &middot; Rotasi/Mutasi:{" "}
              <b className="text-amber-700">{rosterSummary.mutasi}</b>
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <span className="text-[11px] font-semibold text-amber-800">
              Mendekati Sertifikasi Habis / Exp
            </span>
            <p className="mt-1 text-2xl font-bold text-amber-900">{expiringPersonnel.length} org</p>
            <p className="mt-0.5 text-[11px] text-amber-700">
              Batas pantau &le; 90 hari ke depan
            </p>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
            <span className="text-[11px] font-semibold text-indigo-800">
              Mendekati Usia Pensiun
            </span>
            <p className="mt-1 text-2xl font-bold text-indigo-900">{retiringPersonnel.length} org</p>
            <p className="mt-0.5 text-[11px] text-indigo-700">
              TMT Pensiun &le; 12 bulan ke depan
            </p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
            <span className="text-[11px] font-semibold text-red-800">
              Kekurangan SDM (Operasi vs JJ)
            </span>
            <p className="mt-1 text-2xl font-bold text-red-900">-{totalKekurangan} org</p>
            <p className="mt-0.5 text-[11px] text-red-700">
              Tim Operasi: <b>-{teamSdmSummary.Operasi.kurang}</b> &middot; Tim JJ:{" "}
              <b>-{teamSdmSummary.JJ.kurang}</b>
            </p>
          </div>
        </div>
      </div>

      {/* Monitoring Rotasi & Mutasi Personel (Real-Time) */}
      <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Personel Rotasi &amp; Mutasi (Real-Time)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Auto-Sync Aktif {lastSyncedAt ? `(${lastSyncedAt})` : ""}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Terintegrasi langsung dengan perubahan dari Google Spreadsheet, impor Excel, dan edit data personel kapanpun.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => pullFromSheets()}
              disabled={syncStatus === "syncing"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
              Tarik Perubahan
            </button>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              Mutasi/Rotasi: {mutasiRecap.mutasi.toLocaleString("id-ID")}
            </span>
            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              Baru: {mutasiRecap.baru.toLocaleString("id-ID")}
            </span>
            <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
              Keluar/Pindah: {mutasiRecap.keluar.toLocaleString("id-ID")}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              Tetap: {mutasiRecap.tetap.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64 sm:w-80">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={mutasiSearch}
                onChange={(e) => setMutasiSearch(e.target.value)}
                placeholder="Cari nama, NIPP, atau kedudukan mutasi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={mutasiStatusFilter}
              onChange={(e) =>
                setMutasiStatusFilter(e.target.value as "ALL" | "Mutasi/Rotasi" | "Baru")
              }
              className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900"
            >
              <option value="ALL">Semua Perubahan ({mutasiRecap.mutasi + mutasiRecap.baru})</option>
              <option value="Mutasi/Rotasi">Hanya Mutasi/Rotasi ({mutasiRecap.mutasi})</option>
              <option value="Baru">Hanya Personel Baru ({mutasiRecap.baru})</option>
            </select>
          </div>
          <Link href="/personel?tab=mutasi" className="text-xs font-bold text-blue-600 hover:underline">
            Lihat Semua Daftar Rotasi/Mutasi ({mutasiRecap.totalMatched.toLocaleString("id-ID")}) &rarr;
          </Link>
        </div>

        <div className="mt-3 max-h-[400px] overflow-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">NIPP / Nama</th>
                <th className="px-3 py-2">Posisi / Kedudukan Sebelumnya</th>
                <th className="px-3 py-2">Posisi / Kedudukan Terkini</th>
                <th className="px-3 py-2">Keterangan Perubahan</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mutasiRecap.preview.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                    Tidak ada data rotasi/mutasi yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                mutasiRecap.preview.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{p.nama}</div>
                      <div className="font-mono text-[10px] text-slate-500">NIPP: {p.nipp}</div>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-600">
                      {p.mutasiStatus === "Baru" ? (
                        <span className="italic text-slate-400">Personel baru masuk</span>
                      ) : (
                        <>
                          <div className="font-medium text-slate-700">{p.prevPosisi || "-"}</div>
                          <div className="text-[10px] text-slate-500">
                            Kedudukan: {p.prevKedudukan || p.prevArea || "-"}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-800">
                      <div className="font-semibold">{p.posisiAsli || p.jabatan}</div>
                      <div className="text-[10px] text-blue-700">
                        Kedudukan: {p.kedudukan || p.personnelArea || "-"}
                      </div>
                    </td>
                    <td className="max-w-xs px-3 py-2 text-[10px] text-slate-600">
                      {p.mutasiKeterangan || "-"}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.mutasiStatus === "Mutasi/Rotasi"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {p.mutasiStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Peringatan Masa Sertifikasi & Usia Pensiun */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-amber-100 pb-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Sertifikasi Hampir Habis (&le; 90 Hari &amp; Expired)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Deteksi otomatis sertifikat DJKA / Pemeriksa / Perawat / ASP.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              {expiringPersonnel.length} Pekerja
            </span>
          </div>

          {expiringPersonnel.length === 0 ? (
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              Seluruh personel pada filter wilayah ini memiliki sertifikasi aktif (&gt; 90 hari).
            </p>
          ) : (
            <div className="mt-3 max-h-[300px] space-y-2.5 overflow-auto">
              {expiringPersonnel.slice(0, 20).map(({ person, cert }) => {
                const isExpired = cert.urgency === "expired";
                const isCritical = cert.urgency === "critical";
                return (
                  <div
                    key={person.id}
                    className={`flex flex-col justify-between rounded-xl border p-3 text-xs ${
                      isExpired
                        ? "border-red-200 bg-red-50/70"
                        : isCritical
                        ? "border-orange-200 bg-orange-50/70"
                        : "border-amber-200 bg-amber-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">{person.nama}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          ({person.nipp})
                        </span>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-700">
                          {person.jabatan} &middot; {person.lokasi}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white ${
                          isExpired
                            ? "bg-red-600"
                            : isCritical
                            ? "bg-orange-600"
                            : "bg-amber-600"
                        }`}
                      >
                        {isExpired
                          ? `Expired (${Math.abs(cert.daysLeft ?? 0)} hr lalu)`
                          : `${cert.daysLeft} hari lagi`}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-700">
                      <span>
                        <b>{cert.label}:</b> {cert.noSertifikat} &middot; s/d <b>{cert.expiryDate}</b>
                      </span>
                      <button
                        onClick={() => {
                          setEditingPerson(person);
                          setPersonModalOpen(true);
                        }}
                        className="shrink-0 font-bold text-blue-700 hover:underline"
                      >
                        Perbarui &rarr;
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Peringatan Mendekati Usia Pensiun */}
        <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-indigo-100 pb-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Personel Mendekati Usia Pensiun (&le; 12 Bulan)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Persiapan kaderisasi &amp; rekrutmen pengganti sebelum TMT Pensiun tiba.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900">
              {retiringPersonnel.length} Pekerja
            </span>
          </div>

          {retiringPersonnel.length === 0 ? (
            <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              Belum ada personel yang memasuki usia pensiun dalam 12 bulan ke depan.
            </p>
          ) : (
            <div className="mt-3 max-h-[300px] space-y-2.5 overflow-auto">
              {retiringPersonnel.slice(0, 20).map(({ person, retire }) => {
                const isRetired = retire.urgency === "retired";
                const isCritical = retire.urgency === "critical";
                return (
                  <div
                    key={person.id}
                    className={`flex flex-col justify-between rounded-xl border p-3 text-xs ${
                      isRetired
                        ? "border-red-200 bg-red-50/70"
                        : isCritical
                        ? "border-orange-200 bg-orange-50/70"
                        : "border-indigo-200 bg-indigo-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">{person.nama}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          ({person.nipp})
                        </span>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-700">
                          {person.jabatan} &middot; {person.lokasi}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white ${
                          isRetired
                            ? "bg-red-600"
                            : isCritical
                            ? "bg-orange-600"
                            : "bg-indigo-600"
                        }`}
                      >
                        {isRetired
                          ? "Memasuki Pensiun"
                          : `${retire.monthsLeft} bln (${retire.daysLeft} hr)`}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-700">
                      <span>
                        <b>TMT Pensiun:</b> {retire.retirementDate} &middot; {person.wilayah}
                      </span>
                      <button
                        onClick={() => {
                          setEditingPerson(person);
                          setPersonModalOpen(true);
                        }}
                        className="shrink-0 font-bold text-blue-700 hover:underline"
                      >
                        Detail SDM &rarr;
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Grid: Kelola Manajemen Personel + Prioritas & Rekap */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Kelola Manajemen Personel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kelola Manajemen Personel (Daftar Personel &amp; Kebutuhan SDM)
                </h2>
                <p className="text-xs text-slate-500">
                  Kelola roster personel (Template SDM JJ), formasi kebutuhan PJL/PPKA/Langsir, atau input langsung dari Google Spreadsheet.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setEditingPerson(null);
                    setPersonModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <UserPlus className="h-4 w-4" />
                  Input Data Personel
                </button>
                <button
                  onClick={() => setSheetImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Input via Google Sheet / Template SDM JJ
                </button>
                <button
                  onClick={() =>
                    exportDataPekerjaOpWorkbook(
                      filteredRoster.map((x) => x.person),
                      "Data_Pekerja_OP_Export.xlsx"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  title="Download Excel sesuai format Data Pekerja OP"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export OP
                </button>
              </div>
            </div>

            {/* Sub-tabs & Filter bar */}
            <div className="flex flex-col justify-between gap-2 pt-1 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMgmtTab("daftar")}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    mgmtTab === "daftar"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Daftar Personel ({filteredRoster.length})
                </button>
                <button
                  onClick={() => setMgmtTab("kebutuhan")}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    mgmtTab === "kebutuhan"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Kebutuhan SDM Tiap Aset ({filteredNeeds.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, NIPP, stasiun, JPL..."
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
                {mgmtTab === "daftar" && (
                  <select
                    value={certFilter}
                    onChange={(e) => setCertFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">Semua Sertifikat</option>
                    <option value="EXPIRING">Hampir Habis / Expired</option>
                    <option value="EXPIRED">Expired Saja</option>
                    <option value="VALID">Valid (&gt;90 hr)</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {mgmtTab === "daftar" ? (
            <div className="mt-3 max-h-[430px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">NIPP / Nama</th>
                    <th className="px-3 py-2.5">Jabatan</th>
                    <th className="px-3 py-2.5">Kedudukan &amp; Wilayah</th>
                    <th className="px-3 py-2.5">Kepegawaian</th>
                    <th className="px-3 py-2.5">Sertifikasi &amp; Berlaku</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRoster.slice(0, 30).map(({ person, cert }) => (
                    <tr key={person.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{person.nama}</div>
                        <span className="font-mono text-[11px] text-slate-400">
                          NIPP: {person.nipp}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {person.jabatan}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/map?asset=${encodeURIComponent(person.assetId)}`}
                          className="font-semibold text-blue-600 hover:underline"
                        >
                          {person.lokasi}
                        </Link>
                        <div className="text-[10px] text-slate-400">{person.wilayah}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{person.statusKepegawaian}</div>
                        <span className="text-[10px] text-slate-400">{person.statusAktif}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-800">{person.noSertifikat || "-"}</div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-500">
                            s/d {cert.expiryDate || "-"}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              cert.urgency === "expired"
                                ? "bg-red-100 text-red-700"
                                : cert.urgency === "critical"
                                ? "bg-orange-100 text-orange-700"
                                : cert.urgency === "warning"
                                ? "bg-amber-100 text-amber-800"
                                : cert.urgency === "valid"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {cert.urgency === "expired"
                              ? "Expired"
                              : cert.urgency === "critical" || cert.urgency === "warning"
                              ? `${cert.daysLeft} hr lagi`
                              : cert.urgency === "valid"
                              ? "Valid"
                              : "Belum Ada"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingPerson(person);
                              setPersonModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => deletePersonnel(person.id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredRoster.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Tidak ada personel sesuai filter. Klik <b>Input Data Personel</b> atau{" "}
                        <b>Input via Google Sheet</b>.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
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
          )}
        </div>

        {/* Right Panel: Critical Assets & JPL Ownership Summary */}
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

          {/* Temuan Stasiun Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Temuan Stasiun (Rampcheck &amp; Cek Lintas)
              </h2>
              <Link
                href="/temuan-stasiun"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Kelola ({temuanSummary.total}) &rarr;
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-2.5">
                <span className="block text-[10px] font-semibold text-red-700">OPEN</span>
                <b className="text-lg text-red-900">{temuanSummary.open}</b>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                <span className="block text-[10px] font-semibold text-emerald-700">CLOSE</span>
                <b className="text-lg text-emerald-900">{temuanSummary.close}</b>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {temuanSummary.recent.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-200 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{t.stasiunName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        t.status === "CLOSE"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-slate-600">{t.temuan}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <PersonnelFormModal
        open={personModalOpen}
        initialPerson={editingPerson}
        onClose={() => setPersonModalOpen(false)}
      />
      <GoogleSheetImportModal
        open={sheetImportOpen}
        onClose={() => setSheetImportOpen(false)}
      />
    </div>
  );
}
