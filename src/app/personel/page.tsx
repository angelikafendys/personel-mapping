"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  ArrowRightLeft,
  CalendarPlus,
  Download,
  Edit3,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  PersonnelJabatan,
  PersonnelNeed,
  PersonnelRecord,
  TrainingScheduleItem,
} from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { calcPersonnelNeed, DEFAULT_SDM_PARAMS } from "@/lib/risk";
import { getSoonestCertExpiry } from "@/lib/certification";
import { exportDataPekerjaOpWorkbook } from "@/lib/opWorkerUtils";
import { PersonnelFormModal } from "@/components/PersonnelFormModal";
import { GoogleSheetImportModal } from "@/components/GoogleSheetImportModal";

export default function PersonelPage() {
  const {
    allAssets,
    daopList,
    personnelNeeds,
    personnelRoster,
    trainingSchedules,
    syncStatus,
    lastSyncedAt,
    pullFromSheets,
    upsertPersonnelNeed,
    bulkImportPersonnelNeeds,
    deletePersonnel,
    addOrUpdateTraining,
    deleteTraining,
  } = useAppData();

  const [tab, setTab] = useState<"roster" | "mutasi" | "pelatihan" | "kebutuhan">("roster");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "mutasi" || t === "pelatihan" || t === "kebutuhan" || t === "roster") {
      setTab(t);
    }
  }, []);
  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");
  const [jabatanFilter, setJabatanFilter] = useState("ALL");
  const [teamFilter, setTeamFilter] = useState<"ALL" | "Operasi" | "JJ">("ALL");
  const [mutasiFilter, setMutasiFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  // Form Kebutuhan SDM
  const [showNeedForm, setShowNeedForm] = useState(false);
  const [needAssetId, setNeedAssetId] = useState("ST-THN-150");
  const [needJabatan, setNeedJabatan] = useState<PersonnelJabatan>("Petugas Langsir");
  const [needTeam, setNeedTeam] = useState<"Operasi" | "JJ">("Operasi");
  const [tempatDilayani, setTempatDilayani] = useState(1);
  const [shiftPerHari, setShiftPerHari] = useState(3);
  const [orangPerShift, setOrangPerShift] = useState(1);
  const [koefisien, setKoefisien] = useState(1.212625);
  const [indeks, setIndeks] = useState(1.04);
  const [organik, setOrganik] = useState(2);
  const [nonOrganik, setNonOrganik] = useState(1);

  // Form Jadwal Pelatihan Mandatory / Non-Mandatory
  const [showTrainForm, setShowTrainForm] = useState(false);
  const [trainNipp, setTrainNipp] = useState("");
  const [trainNamaPelatihan, setTrainNamaPelatihan] = useState("");
  const [trainKategori, setTrainKategori] = useState<"Mandatory" | "Non-Mandatory">("Mandatory");
  const [trainTanggal, setTrainTanggal] = useState("2027-02-01");
  const [trainPenyelenggara, setTrainPenyelenggara] = useState("Pusdiklat KAI / DJKA");
  const [trainPrioritas, setTrainPrioritas] = useState<"Tinggi" | "Sedang" | "Normal">("Tinggi");
  const [trainStatus, setTrainStatus] = useState<"Direncanakan" | "Terjadwal" | "Selesai">("Terjadwal");

  // Modals
  const [personModalOpen, setPersonModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<PersonnelRecord | null>(null);
  const [sheetImportOpen, setSheetImportOpen] = useState(false);

  const assetMap = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

  const mutasiSummary = useMemo(() => {
    const mutasi = personnelRoster.filter((p) => p.mutasiStatus === "Mutasi/Rotasi").length;
    const baru = personnelRoster.filter((p) => p.mutasiStatus === "Baru").length;
    return { mutasi, baru };
  }, [personnelRoster]);

  const previewCalc = useMemo(
    () =>
      calcPersonnelNeed({
        tempatDilayani,
        shiftPerHari,
        orangPerShift,
        koefisien,
        indeks,
        organik,
        nonOrganik,
      }),
    [tempatDilayani, shiftPerHari, orangPerShift, koefisien, indeks, organik, nonOrganik]
  );

  const getNeedTeam = (n: PersonnelNeed): "Operasi" | "JJ" => {
    if (n.team === "Operasi" || n.team === "JJ") return n.team;
    if (n.jabatan === "PJL" && n.assetType === "jpl") return "JJ";
    return "Operasi";
  };

  const teamSummary = useMemo(() => {
    const sum = {
      Operasi: { ditetapkan: 0, eksisting: 0, kurang: 0, count: 0 },
      JJ: { ditetapkan: 0, eksisting: 0, kurang: 0, count: 0 },
    };
    personnelNeeds.forEach((n) => {
      const t = n.team || (n.jabatan === "PJL" && n.assetType === "jpl" ? "JJ" : "Operasi");
      sum[t].count += 1;
      sum[t].ditetapkan += n.kebutuhanDitetapkan;
      sum[t].eksisting += n.jumlahEksisting;
      if (n.selisih < 0) sum[t].kurang += Math.abs(n.selisih);
    });
    return sum;
  }, [personnelNeeds]);

  const filteredNeeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnelNeeds
      .filter((n) => {
        if (daopFilter !== "ALL" && n.daop !== daopFilter) return false;
        if (jabatanFilter !== "ALL" && n.jabatan !== jabatanFilter) return false;
        const t = n.team || (n.jabatan === "PJL" && n.assetType === "jpl" ? "JJ" : "Operasi");
        if (teamFilter !== "ALL" && t !== teamFilter) return false;
        if (q && !`${n.assetName} ${n.daop} ${n.jabatan}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.selisih - b.selisih);
  }, [personnelNeeds, daopFilter, jabatanFilter, teamFilter, search]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnelRoster.filter((p) => {
      if (daopFilter !== "ALL" && p.wilayah !== daopFilter) return false;
      if (jabatanFilter !== "ALL" && p.jabatan !== jabatanFilter) return false;
      if (mutasiFilter !== "ALL" && p.mutasiStatus !== mutasiFilter) return false;
      if (
        q &&
        !`${p.nama} ${p.nipp} ${p.lokasi} ${p.kedudukan || ""} ${p.posisiAsli || ""} ${p.jabatan} ${p.personnelArea || ""} ${p.mutasiKeterangan || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [personnelRoster, daopFilter, jabatanFilter, mutasiFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / PAGE_SIZE));
  const pagedRoster = useMemo(
    () =>
      filteredRoster
        .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
        .map((p) => ({ person: p, cert: getSoonestCertExpiry(p) })),
    [filteredRoster, page]
  );

  const mutasiRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnelRoster.filter((p) => {
      if (p.mutasiStatus !== "Mutasi/Rotasi" && p.mutasiStatus !== "Baru") return false;
      if (daopFilter !== "ALL" && p.wilayah !== daopFilter) return false;
      if (jabatanFilter !== "ALL" && p.jabatan !== jabatanFilter) return false;
      if (mutasiFilter !== "ALL" && p.mutasiStatus !== mutasiFilter) return false;
      if (
        q &&
        !`${p.nama} ${p.nipp} ${p.lokasi} ${p.kedudukan || ""} ${p.prevKedudukan || ""} ${p.posisiAsli || ""} ${p.prevPosisi || ""} ${p.mutasiKeterangan || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [personnelRoster, daopFilter, jabatanFilter, mutasiFilter, search]);

  const trainingTotals = useMemo(() => {
    let mand = 0;
    let nonMand = 0;
    personnelRoster.forEach((p) => {
      mand += p.mandatoryCount || 0;
      nonMand += p.nonMandatoryCount || 0;
    });
    return { mand, nonMand };
  }, [personnelRoster]);

  const handleSaveNeed = async (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assetMap.get(needAssetId) || allAssets[0];
    const need: PersonnelNeed = {
      id: `SDM-${asset.id}-${needJabatan.replace(/\s+/g, "").toUpperCase()}`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      daop: asset.daop,
      jabatan: needJabatan,
      team: needTeam,
      tempatDilayani,
      shiftPerHari,
      orangPerShift,
      koefisien,
      indeks,
      ...previewCalc,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await upsertPersonnelNeed(need);
    setShowNeedForm(false);
  };

  const handleSaveTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    const matched = personnelRoster.find(
      (p) => p.nipp === trainNipp.trim() || p.nama.toLowerCase().includes(trainNipp.toLowerCase())
    );
    const item: TrainingScheduleItem = {
      id: `TRN-${Date.now()}`,
      nipp: matched?.nipp || trainNipp.trim(),
      nama: matched?.nama || trainNipp.trim(),
      jabatan: matched?.jabatan || "-",
      wilayah: matched?.wilayah || "-",
      namaPelatihan: trainNamaPelatihan,
      kategori: trainKategori,
      jadwalTanggal: trainTanggal,
      penyelenggara: trainPenyelenggara,
      prioritas: trainPrioritas,
      status: trainStatus,
    };
    await addOrUpdateTraining(item);
    setTrainNamaPelatihan("");
    setShowTrainForm(false);
  };

  const handleImportNeedsExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
    const imported: PersonnelNeed[] = [];
    rows.forEach((r) => {
      const aId = String(r["ID Aset"] || r.assetId || "").trim();
      const aName = String(r["Nama Aset"] || r.assetName || "").trim();
      const matched =
        assetMap.get(aId) ||
        allAssets.find((a) => a.name.toLowerCase() === aName.toLowerCase());
      if (!matched) return;
      const jab = (String(r.Jabatan || r.jabatan || "PJL") as PersonnelJabatan) || "PJL";
      const params = DEFAULT_SDM_PARAMS[jab] || DEFAULT_SDM_PARAMS.PJL;
      const calc = calcPersonnelNeed({
        tempatDilayani: Number(r["Tempat Dilayani"] || 1),
        shiftPerHari: Number(r["Shift/Hari"] || params.shiftPerHari),
        orangPerShift: Number(r["Orang/Shift"] || 1),
        koefisien: Number(r.Koefisien || params.koefisien),
        indeks: Number(r.Indeks || params.indeks),
        kebutuhanDitetapkan: Number(r.Ditetapkan) || undefined,
        organik: Number(r.Organik || 0),
        nonOrganik: Number(r["Non Organik"] || 0),
      });
      imported.push({
        id: `SDM-${matched.id}-${jab.replace(/\s+/g, "").toUpperCase()}`,
        assetId: matched.id,
        assetName: matched.name,
        assetType: matched.type,
        daop: matched.daop,
        jabatan: jab,
        tempatDilayani: Number(r["Tempat Dilayani"] || 1),
        shiftPerHari: Number(r["Shift/Hari"] || params.shiftPerHari),
        orangPerShift: Number(r["Orang/Shift"] || 1),
        koefisien: Number(r.Koefisien || params.koefisien),
        indeks: Number(r.Indeks || params.indeks),
        ...calc,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    });
    if (imported.length > 0) {
      await bulkImportPersonnelNeeds(imported);
    }
    e.target.value = "";
  };

  const exportNeedsExcel = () => {
    const rows = filteredNeeds.map((n) => ({
      "ID Aset": n.assetId,
      "Nama Aset": n.assetName,
      Wilayah: n.daop,
      Jabatan: n.jabatan,
      "Tempat Dilayani": n.tempatDilayani,
      "Shift/Hari": n.shiftPerHari,
      "Orang/Shift": n.orangPerShift,
      Koefisien: n.koefisien,
      Indeks: n.indeks,
      "Kebutuhan Hitungan": n.kebutuhanHitungan,
      Ditetapkan: n.kebutuhanDitetapkan,
      Organik: n.organik,
      "Non Organik": n.nonOrganik,
      "Jumlah Eksisting": n.jumlahEksisting,
      "Selisih (+/-)": n.selisih,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Model_Kebutuhan_SDM");
    XLSX.writeFile(wb, "Model_Kebutuhan_SDM_Export.xlsx");
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900">
              Personel &amp; SDM (Data Riil OP, Mutasi/Rotasi, Pelatihan &amp; Kebutuhan SDM)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Data pekerja <b>{personnelRoster.length.toLocaleString("id-ID")}</b> pegawai terintegrasi real-time dengan Google Spreadsheet &amp; pelacakan rotasi/mutasi otomatis (<b>{mutasiSummary.mutasi} mutasi/rotasi</b>, <b>{mutasiSummary.baru} baru</b>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTab("roster")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === "roster"
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Roster Pekerja ({personnelRoster.length})
          </button>
          <button
            onClick={() => {
              setTab("mutasi");
              setPage(1);
            }}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === "mutasi"
                ? "bg-amber-600 text-white"
                : "border border-amber-200 bg-amber-50/70 text-amber-900"
            }`}
          >
            Rotasi &amp; Mutasi ({mutasiSummary.mutasi + mutasiSummary.baru})
          </button>
          <button
            onClick={() => setTab("pelatihan")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === "pelatihan"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Pelatihan &amp; Jadwal ({trainingSchedules.length})
          </button>
          <button
            onClick={() => setTab("kebutuhan")}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
              tab === "kebutuhan"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Model Kebutuhan SDM ({personnelNeeds.length})
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, NIPP, posisi, stasiun..."
              className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={daopFilter}
            onChange={(e) => {
              setDaopFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Wilayah</option>
            {daopList.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={jabatanFilter}
            onChange={(e) => {
              setJabatanFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">Semua Jabatan</option>
            <option value="PJL">PJL</option>
            <option value="PPKA">PPKA</option>
            <option value="Petugas Langsir">Petugas Langsir</option>
          </select>
          {tab === "kebutuhan" && (
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as "ALL" | "Operasi" | "JJ")}
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-900"
            >
              <option value="ALL">Semua Tim (Operasi &amp; JJ)</option>
              <option value="Operasi">Tim Operasi ({teamSummary.Operasi.count})</option>
              <option value="JJ">Tim JJ ({teamSummary.JJ.count})</option>
            </select>
          )}
          {tab === "roster" && (
            <select
              value={mutasiFilter}
              onChange={(e) => {
                setMutasiFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-900"
            >
              <option value="ALL">Semua Status Mutasi</option>
              <option value="Mutasi/Rotasi">Mutasi / Rotasi ({mutasiSummary.mutasi})</option>
              <option value="Baru">Pekerja Baru ({mutasiSummary.baru})</option>
              <option value="Tetap">Tetap</option>
            </select>
          )}
        </div>

        {tab === "roster" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSheetImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Impor Google Sheet / Excel OP
            </button>
            <button
              onClick={() =>
                exportDataPekerjaOpWorkbook(filteredRoster, "Data_Pekerja_OP_Export.xlsx")
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export Data Pekerja OP
            </button>
            <button
              onClick={() => {
                setEditingPerson(null);
                setPersonModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <UserPlus className="h-4 w-4" />
              Input Data Personel
            </button>
          </div>
        )}

        {tab === "pelatihan" && (
          <button
            onClick={() => setShowTrainForm(!showTrainForm)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <CalendarPlus className="h-4 w-4" />
            Jadwalkan Pelatihan
          </button>
        )}

        {tab === "kebutuhan" && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <FileUp className="h-4 w-4" />
              Impor Excel SDM
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportNeedsExcel}
                className="hidden"
              />
            </label>
            <button
              onClick={exportNeedsExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </button>
            <button
              onClick={() => setShowNeedForm(!showNeedForm)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Input / Hitung Formasi
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: ROSTER PEKERJA RIIL OP */}
      {tab === "roster" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">NIPP / Nama</th>
                  <th className="px-3 py-2.5">Posisi &amp; Area</th>
                  <th className="px-3 py-2.5">Rotasi / Mutasi (Real-Time)</th>
                  <th className="px-3 py-2.5">Pelatihan (Mand / Non)</th>
                  <th className="px-3 py-2.5">Sertifikasi &amp; Pensiun</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRoster.map(({ person, cert }) => (
                  <tr key={person.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{person.nama}</div>
                      <span className="font-mono text-[11px] text-slate-500">
                        NIPP: {person.nipp}
                      </span>
                      <div className="text-[10px] text-slate-400">
                        {person.empSubgroup || person.statusKepegawaian}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">
                        {person.posisiAsli || person.jabatan}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {person.personnelArea || person.wilayah}
                        {person.kedudukan && person.kedudukan !== "-"
                          ? ` · Kedudukan: ${person.kedudukan}`
                          : ""}
                      </div>
                      {person.assetId && (
                        <Link
                          href={`/map?asset=${encodeURIComponent(person.assetId)}`}
                          className="text-[10px] font-semibold text-blue-600 hover:underline"
                        >
                          Lokasi: {person.lokasi} &rarr;
                        </Link>
                      )}
                    </td>
                    <td className="max-w-xs px-3 py-2.5">
                      {person.mutasiStatus === "Mutasi/Rotasi" ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <ArrowRightLeft className="h-3 w-3" />
                            Mutasi / Rotasi
                          </span>
                          <p className="mt-1 text-[10px] text-slate-600">
                            {person.mutasiKeterangan}
                          </p>
                        </div>
                      ) : person.mutasiStatus === "Baru" ? (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          Pekerja Baru (Nov)
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Tetap
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                          Mand: {person.mandatoryCount || 0}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          Non: {person.nonMandatoryCount || 0}
                        </span>
                      </div>
                      {person.recentTrainings && person.recentTrainings[0] && (
                        <p className="mt-1 max-w-[190px] truncate text-[10px] text-slate-500">
                          Terakhir: {person.recentTrainings[0].nama}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="text-[11px] font-medium text-slate-700">
                        Sert: {person.noSertifikat || "-"}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Exp: {cert.expiryDate || "-"} &middot; Pensiun: {person.tmtPensiun || "-"}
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
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Menampilkan {pagedRoster.length} dari {filteredRoster.length.toLocaleString("id-ID")}{" "}
              pekerja (Hal {page}/{totalPages})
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
      )}

      {/* TAB 1B: DAFTAR PERSONEL ROTASI & MUTASI (REAL-TIME) */}
      {tab === "mutasi" && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daftar Personel Mengalami Rotasi &amp; Mutasi (Real-Time)
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan seluruh personel yang mengalami perubahan posisi, area kerja, atau kedudukan dari Google Spreadsheet, impor Excel, maupun edit langsung.
                {lastSyncedAt ? ` Terakhir sinkron: ${lastSyncedAt}.` : ""}
              </p>
            </div>
            <button
              onClick={() => pullFromSheets()}
              disabled={syncStatus === "syncing"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
              Tarik Perubahan Spreadsheet
            </button>
          </div>

          <div className="max-h-[600px] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">NIPP / Nama</th>
                  <th className="px-3 py-2.5">Posisi / Kedudukan Sebelumnya</th>
                  <th className="px-3 py-2.5">Posisi / Kedudukan Terkini</th>
                  <th className="px-3 py-2.5">Keterangan Perubahan</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mutasiRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                      Tidak ada personel yang mengalami rotasi/mutasi pada filter ini.
                    </td>
                  </tr>
                ) : (
                  mutasiRecords.slice(0, 200).map((person) => (
                    <tr key={person.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{person.nama}</div>
                        <div className="font-mono text-[10px] text-slate-500">NIPP: {person.nipp}</div>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-600">
                        {person.mutasiStatus === "Baru" ? (
                          <span className="italic text-slate-400">Personel baru masuk</span>
                        ) : (
                          <>
                            <div className="font-medium text-slate-700">{person.prevPosisi || "-"}</div>
                            <div className="text-[10px] text-slate-500">
                              Kedudukan: {person.prevKedudukan || person.prevArea || "-"}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-800">
                        <div className="font-semibold">{person.posisiAsli || person.jabatan}</div>
                        <div className="text-[10px] text-blue-700">
                          Kedudukan: {person.kedudukan || person.personnelArea || "-"}
                        </div>
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-[11px] text-slate-600">
                        {person.mutasiKeterangan || "-"}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            person.mutasiStatus === "Mutasi/Rotasi"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {person.mutasiStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {mutasiRecords.length > 200 && (
            <p className="text-[11px] text-slate-500">
              Menampilkan 200 dari {mutasiRecords.length.toLocaleString("id-ID")} personel. Gunakan kotak pencarian di atas untuk menyaring nama, NIPP, atau kedudukan tertentu.
            </p>
          )}
        </div>
      )}

      {/* TAB 2: PELATIHAN MANDATORY & NON-MANDATORY + PENJADWALAN */}
      {tab === "pelatihan" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
              <span className="text-xs font-semibold text-indigo-800">
                Total Riwayat Pelatihan Mandatory
              </span>
              <p className="mt-1 text-2xl font-bold text-indigo-950">
                {trainingTotals.mand.toLocaleString("id-ID")}
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-700">
                Sertifikasi DJKA, Diklat PPKA/PJL/Langsir, K3, Diksar
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <span className="text-xs font-semibold text-slate-500">
                Total Riwayat Pelatihan Non-Mandatory
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {trainingTotals.nonMand.toLocaleString("id-ID")}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Pengembangan kompetensi, workshop &amp; soft-skill
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <span className="text-xs font-semibold text-emerald-800">
                Rencana &amp; Jadwal Pelatihan Aktif
              </span>
              <p className="mt-1 text-2xl font-bold text-emerald-950">
                {trainingSchedules.length} agenda
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                Tersinkron ke sheet <code>Pelatihan_Jadwal</code>
              </p>
            </div>
          </div>

          {showTrainForm && (
            <form
              onSubmit={handleSaveTraining}
              className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm text-xs space-y-3"
            >
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <GraduationCap className="h-4 w-4 text-indigo-600" />
                Susun Kebutuhan &amp; Jadwal Pelatihan Personel
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label>
                  <span className="font-semibold text-slate-700">NIPP atau Nama Pekerja *</span>
                  <input
                    required
                    value={trainNipp}
                    onChange={(e) => setTrainNipp(e.target.value)}
                    placeholder="Ketik NIPP atau nama..."
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="font-semibold text-slate-700">Nama Pelatihan / Diklat *</span>
                  <input
                    required
                    value={trainNamaPelatihan}
                    onChange={(e) => setTrainNamaPelatihan(e.target.value)}
                    placeholder="Mis. Diklat Refreshment PPKA / Sertifikasi PJL"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Kategori Pelatihan</span>
                  <select
                    value={trainKategori}
                    onChange={(e) =>
                      setTrainKategori(e.target.value as "Mandatory" | "Non-Mandatory")
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="Mandatory">Mandatory (Wajib)</option>
                    <option value="Non-Mandatory">Non-Mandatory</option>
                  </select>
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Jadwal Tanggal</span>
                  <input
                    type="date"
                    value={trainTanggal}
                    onChange={(e) => setTrainTanggal(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Penyelenggara</span>
                  <input
                    value={trainPenyelenggara}
                    onChange={(e) => setTrainPenyelenggara(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Prioritas</span>
                  <select
                    value={trainPrioritas}
                    onChange={(e) =>
                      setTrainPrioritas(e.target.value as TrainingScheduleItem["prioritas"])
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="Tinggi">Tinggi</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Normal">Normal</option>
                  </select>
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Status</span>
                  <select
                    value={trainStatus}
                    onChange={(e) =>
                      setTrainStatus(e.target.value as TrainingScheduleItem["status"])
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="Direncanakan">Direncanakan</option>
                    <option value="Terjadwal">Terjadwal</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTrainForm(false)}
                  className="rounded-xl px-4 py-2 font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white"
                >
                  Simpan Jadwal
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">NIPP / Nama</th>
                  <th className="px-3 py-2.5">Nama Pelatihan</th>
                  <th className="px-3 py-2.5">Kategori</th>
                  <th className="px-3 py-2.5">Jadwal</th>
                  <th className="px-3 py-2.5">Penyelenggara</th>
                  <th className="px-3 py-2.5">Prioritas</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trainingSchedules.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{tr.nama}</div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {tr.nipp} &middot; {tr.jabatan}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800">{tr.namaPelatihan}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          tr.kategori === "Mandatory"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {tr.kategori}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono">{tr.jadwalTanggal}</td>
                    <td className="px-3 py-2.5 text-slate-600">{tr.penyelenggara}</td>
                    <td className="px-3 py-2.5 font-semibold">{tr.prioritas}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                        {tr.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => deleteTraining(tr.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MODEL KEBUTUHAN SDM */}
      {tab === "kebutuhan" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900">
                  Rekap Kebutuhan SDM — Tim Operasi (PPKA, Langsir, PJL OP)
                </span>
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                  {teamSummary.Operasi.count} formasi
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-4">
                <div>
                  <p className="text-[10px] text-slate-500">Kekurangan</p>
                  <p className="text-2xl font-bold text-red-600">
                    {teamSummary.Operasi.kurang}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Ditetapkan / Eksisting</p>
                  <p className="text-sm font-bold text-slate-900">
                    {teamSummary.Operasi.ditetapkan} / {teamSummary.Operasi.eksisting}
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900">
                  Rekap Kebutuhan SDM — Tim JJ (PJL Dijaga JJ)
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  {teamSummary.JJ.count} formasi
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-4">
                <div>
                  <p className="text-[10px] text-slate-500">Kekurangan</p>
                  <p className="text-2xl font-bold text-red-600">{teamSummary.JJ.kurang}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Ditetapkan / Eksisting</p>
                  <p className="text-sm font-bold text-slate-900">
                    {teamSummary.JJ.ditetapkan} / {teamSummary.JJ.eksisting}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
            Catatan: Formasi <b>PJL &amp; PPKA</b> dihitung otomatis berdasarkan formula pada aset yang memiliki personel bertugas (aset kosong/JPL tanpa personel diabaikan). Untuk <b>Petugas Langsir</b>, silakan input manual per stasiun melalui tombol <b>Input Kebutuhan SDM</b> di atas.
          </div>

          {showNeedForm && (
            <form
              onSubmit={handleSaveNeed}
              className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm text-xs"
            >
              <h2 className="text-sm font-bold text-slate-900">
                Kalkulator Kebutuhan Personel (Model SDM)
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="col-span-2">
                  <span className="font-semibold text-slate-700">Aset (Stasiun / JPL)</span>
                  <select
                    value={needAssetId}
                    onChange={(e) => setNeedAssetId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    {allAssets.slice(0, 500).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Jabatan</span>
                  <select
                    value={needJabatan}
                    onChange={(e) => {
                      const j = e.target.value as PersonnelJabatan;
                      setNeedJabatan(j);
                      setNeedTeam(j === "PJL" ? "JJ" : "Operasi");
                      const p = DEFAULT_SDM_PARAMS[j] || DEFAULT_SDM_PARAMS.PJL;
                      setShiftPerHari(p.shiftPerHari);
                      setOrangPerShift(p.orangPerShift);
                      setKoefisien(p.koefisien);
                      setIndeks(p.indeks);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="Petugas Langsir">Petugas Langsir (Manual Stasiun)</option>
                    <option value="PPKA">PPKA</option>
                    <option value="PJL">PJL</option>
                  </select>
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Tim Pembina</span>
                  <select
                    value={needTeam}
                    onChange={(e) => setNeedTeam(e.target.value as "Operasi" | "JJ")}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="Operasi">Tim Operasi</option>
                    <option value="JJ">Tim JJ</option>
                  </select>
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Tempat Dilayani</span>
                  <input
                    type="number"
                    min={1}
                    value={tempatDilayani}
                    onChange={(e) => setTempatDilayani(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Shift / Hari</span>
                  <input
                    type="number"
                    min={1}
                    value={shiftPerHari}
                    onChange={(e) => setShiftPerHari(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Orang / Shift</span>
                  <input
                    type="number"
                    min={1}
                    value={orangPerShift}
                    onChange={(e) => setOrangPerShift(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Eksisting Organik</span>
                  <input
                    type="number"
                    min={0}
                    value={organik}
                    onChange={(e) => setOrganik(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Eksisting Non-Organik</span>
                  <input
                    type="number"
                    min={0}
                    value={nonOrganik}
                    onChange={(e) => setNonOrganik(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <div className="col-span-2 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2">
                  <div>
                    <span className="text-slate-500">Hitungan:</span>{" "}
                    <b>{previewCalc.kebutuhanHitungan}</b> &rarr; Ditetapkan:{" "}
                    <b>{previewCalc.kebutuhanDitetapkan}</b>
                  </div>
                  <div
                    className={`font-bold ${
                      previewCalc.selisih < 0 ? "text-red-600" : "text-emerald-600"
                    }`}
                  >
                    Selisih: {previewCalc.selisih}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNeedForm(false)}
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

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Aset / Lokasi</th>
                  <th className="px-3 py-2.5">Wilayah</th>
                  <th className="px-3 py-2.5">Tim</th>
                  <th className="px-3 py-2.5">Jabatan</th>
                  <th className="px-3 py-2.5 text-right">Shift</th>
                  <th className="px-3 py-2.5 text-right">Hitungan</th>
                  <th className="px-3 py-2.5 text-right">Ditetapkan</th>
                  <th className="px-3 py-2.5 text-right">Eksisting</th>
                  <th className="px-3 py-2.5 text-right">Selisih</th>
                  <th className="px-3 py-2.5 text-right">Peta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredNeeds.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{n.assetName}</td>
                    <td className="px-3 py-2.5 text-slate-600">{n.daop}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          getNeedTeam(n) === "Operasi"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {getNeedTeam(n)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">{n.jabatan}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.shiftPerHari}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.kebutuhanHitungan}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">
                      {n.kebutuhanDitetapkan}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.jumlahEksisting}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono font-bold ${
                        n.selisih < 0 ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {n.selisih > 0 ? `+${n.selisih}` : n.selisih}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href={`/map?asset=${encodeURIComponent(n.assetId)}`}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        Lihat &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
