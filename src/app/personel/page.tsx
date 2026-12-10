"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { Download, FileUp, Plus, Search, Trash2, Users } from "lucide-react";
import type { PersonnelJabatan, PersonnelNeed, PersonnelRecord } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { calcPersonnelNeed, DEFAULT_SDM_PARAMS } from "@/lib/risk";

export default function PersonelPage() {
  const {
    allAssets,
    daopList,
    personnelNeeds,
    personnelRoster,
    upsertPersonnelNeed,
    bulkImportPersonnelNeeds,
    addOrUpdatePersonnel,
    bulkImportPersonnel,
    deletePersonnel,
  } = useAppData();

  const [tab, setTab] = useState<"kebutuhan" | "roster">("kebutuhan");
  const [search, setSearch] = useState("");
  const [daopFilter, setDaopFilter] = useState("ALL");
  const [jabatanFilter, setJabatanFilter] = useState("ALL");

  // Form Kebutuhan SDM
  const [showNeedForm, setShowNeedForm] = useState(false);
  const [needAssetId, setNeedAssetId] = useState("ST-THN");
  const [needJabatan, setNeedJabatan] = useState<PersonnelJabatan>("PJL");
  const [tempatDilayani, setTempatDilayani] = useState(1);
  const [shiftPerHari, setShiftPerHari] = useState(3);
  const [orangPerShift, setOrangPerShift] = useState(1);
  const [koefisien, setKoefisien] = useState(1.212625);
  const [indeks, setIndeks] = useState(1.04);
  const [organik, setOrganik] = useState(2);
  const [nonOrganik, setNonOrganik] = useState(1);

  // Form Roster SDM
  const [showRosterForm, setShowRosterForm] = useState(false);
  const [nipp, setNipp] = useState("");
  const [nama, setNama] = useState("");
  const [rosterJabatan, setRosterJabatan] = useState<PersonnelJabatan>("PJL");
  const [rosterAssetId, setRosterAssetId] = useState("ST-THN");
  const [statusKepeg, setStatusKepeg] = useState<"Organik" | "Non Organik">("Organik");
  const [noSertifikat, setNoSertifikat] = useState("");
  const [masaBerlaku, setMasaBerlaku] = useState("2027-12-31");

  const assetMap = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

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

  const filteredNeeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnelNeeds
      .filter((n) => {
        if (daopFilter !== "ALL" && n.daop !== daopFilter) return false;
        if (jabatanFilter !== "ALL" && n.jabatan !== jabatanFilter) return false;
        if (q && !`${n.assetName} ${n.daop} ${n.jabatan}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.selisih - b.selisih);
  }, [personnelNeeds, daopFilter, jabatanFilter, search]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnelRoster.filter((p) => {
      if (daopFilter !== "ALL" && p.wilayah !== daopFilter) return false;
      if (jabatanFilter !== "ALL" && p.jabatan !== jabatanFilter) return false;
      if (q && !`${p.nama} ${p.nipp} ${p.lokasi} ${p.jabatan}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [personnelRoster, daopFilter, jabatanFilter, search]);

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

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assetMap.get(rosterAssetId) || allAssets[0];
    const person: PersonnelRecord = {
      id: `PER-${Date.now()}`,
      nipp,
      nama,
      jabatan: rosterJabatan,
      assetId: asset.id,
      lokasi: asset.name,
      wilayah: asset.daop,
      statusKepegawaian: statusKepeg,
      noSertifikat: noSertifikat || "-",
      masaBerlakuSertifikat: masaBerlaku,
      statusSertifikasi: noSertifikat ? "Valid" : "Belum Ada",
      statusAktif: "Aktif",
    };
    await addOrUpdatePersonnel(person);
    setNipp("");
    setNama("");
    setNoSertifikat("");
    setShowRosterForm(false);
  };

  const handleImportRosterExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]);
    const imported: PersonnelRecord[] = [];
    rows.forEach((r, idx) => {
      const nm = String(r.NAMA || r.Nama || r.nama || "").trim();
      if (!nm) return;
      const jabRaw = String(r.JABATAN || r.Jabatan || r.jabatan || "PJL").toUpperCase();
      const jabatan: PersonnelJabatan = jabRaw.includes("PPKA")
        ? "PPKA"
        : jabRaw.includes("LANGSIR")
        ? "Petugas Langsir"
        : "PJL";
      const kedudukan = String(r.KEDUDUKAN || r.Lokasi || r.lokasi || "").trim();
      const matched = allAssets.find((a) =>
        a.name.toLowerCase().includes(kedudukan.toLowerCase())
      );

      imported.push({
        id: `PER-${Date.now()}-${idx}`,
        nipp: String(r.NIPP || r.nipp || "-").trim(),
        nama: nm,
        jabatan,
        assetId: matched?.id || "ST-THN",
        lokasi: matched?.name || kedudukan || "-",
        wilayah: String(r.WILAYAH || r.wilayah || matched?.daop || "-").trim(),
        statusKepegawaian: String(r["PY GROUP"] || r.Status || "").toLowerCase().includes("non")
          ? "Non Organik"
          : "Organik",
        noSertifikat: String(r["NO SERTIFIKAT"] || r.noSertifikat || "-").trim(),
        masaBerlakuSertifikat: String(r["MASA BERLAKU"] || r.masaBerlakuSertifikat || "-").trim(),
        statusSertifikasi: String(r["STATUS SERTIFIKASI"] || "").toLowerCase().includes("exp")
          ? "Expired"
          : "Valid",
        statusAktif: "Aktif",
      });
    });
    if (imported.length > 0) {
      await bulkImportPersonnel(imported);
    }
    e.target.value = "";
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
              Manajemen Personel &amp; Kebutuhan SDM (PJL, PPKA, Petugas Langsir)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Menggunakan rumus <code>Model kebutuhan personel SDM.xlsx</code> (Tempat &times; Shift &times;
            Orang &times; Koefisien &times; Indeks) serta struktur <code>Template SDM JJ.xlsx</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTab("kebutuhan")}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              tab === "kebutuhan"
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Kebutuhan SDM ({personnelNeeds.length})
          </button>
          <button
            onClick={() => setTab("roster")}
            className={`rounded-xl px-4 py-2 text-xs font-bold ${
              tab === "roster"
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Roster Personel ({personnelRoster.length})
          </button>
        </div>
      </div>

      {tab === "kebutuhan" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari aset / wilayah..."
                  className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={daopFilter}
                onChange={(e) => setDaopFilter(e.target.value)}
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
                onChange={(e) => setJabatanFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="ALL">Semua Jabatan</option>
                <option value="PJL">PJL</option>
                <option value="PPKA">PPKA</option>
                <option value="Petugas Langsir">Petugas Langsir</option>
              </select>
            </div>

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
                      const p = DEFAULT_SDM_PARAMS[j];
                      setShiftPerHari(p.shiftPerHari);
                      setOrangPerShift(p.orangPerShift);
                      setKoefisien(p.koefisien);
                      setIndeks(p.indeks);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  >
                    <option value="PJL">PJL</option>
                    <option value="PPKA">PPKA</option>
                    <option value="Petugas Langsir">Petugas Langsir</option>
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
                  <span className="font-semibold text-slate-700">Koefisien</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={koefisien}
                    onChange={(e) => setKoefisien(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                  />
                </label>
                <label>
                  <span className="font-semibold text-slate-700">Indeks</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={indeks}
                    onChange={(e) => setIndeks(Number(e.target.value))}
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
                  <th className="px-3 py-2.5">Jabatan</th>
                  <th className="px-3 py-2.5 text-right">Shift</th>
                  <th className="px-3 py-2.5 text-right">Hitungan</th>
                  <th className="px-3 py-2.5 text-right">Ditetapkan</th>
                  <th className="px-3 py-2.5 text-right">Organik</th>
                  <th className="px-3 py-2.5 text-right">Non-Org</th>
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
                    <td className="px-3 py-2.5">{n.jabatan}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.shiftPerHari}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.kebutuhanHitungan}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold">
                      {n.kebutuhanDitetapkan}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.organik}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{n.nonOrganik}</td>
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

      {tab === "roster" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NIPP, nama, sertifikat..."
                className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <FileUp className="h-4 w-4" />
                Impor Template SDM JJ (.xlsx)
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleImportRosterExcel}
                  className="hidden"
                />
              </label>
              <button
                onClick={() => setShowRosterForm(!showRosterForm)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Tambah Personel
              </button>
            </div>
          </div>

          {showRosterForm && (
            <form
              onSubmit={handleSaveRoster}
              className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm text-xs"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  value={nipp}
                  onChange={(e) => setNipp(e.target.value)}
                  placeholder="NIPP"
                  className="rounded-xl border border-slate-300 p-2"
                />
                <input
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama Lengkap"
                  className="rounded-xl border border-slate-300 p-2"
                />
                <select
                  value={rosterJabatan}
                  onChange={(e) => setRosterJabatan(e.target.value as PersonnelJabatan)}
                  className="rounded-xl border border-slate-300 p-2"
                >
                  <option value="PJL">PJL</option>
                  <option value="PPKA">PPKA</option>
                  <option value="Petugas Langsir">Petugas Langsir</option>
                </select>
                <select
                  value={rosterAssetId}
                  onChange={(e) => setRosterAssetId(e.target.value)}
                  className="rounded-xl border border-slate-300 p-2"
                >
                  {allAssets.slice(0, 400).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.id})
                    </option>
                  ))}
                </select>
                <select
                  value={statusKepeg}
                  onChange={(e) =>
                    setStatusKepeg(e.target.value as "Organik" | "Non Organik")
                  }
                  className="rounded-xl border border-slate-300 p-2"
                >
                  <option value="Organik">Organik</option>
                  <option value="Non Organik">Non Organik</option>
                </select>
                <input
                  value={noSertifikat}
                  onChange={(e) => setNoSertifikat(e.target.value)}
                  placeholder="No Sertifikat DJKA / Kecakapan"
                  className="rounded-xl border border-slate-300 p-2"
                />
                <input
                  type="date"
                  value={masaBerlaku}
                  onChange={(e) => setMasaBerlaku(e.target.value)}
                  className="rounded-xl border border-slate-300 p-2"
                />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRosterForm(false)}
                  className="rounded-xl px-4 py-2 font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white"
                >
                  Simpan Personel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">NIPP</th>
                  <th className="px-3 py-2.5">Nama</th>
                  <th className="px-3 py-2.5">Jabatan</th>
                  <th className="px-3 py-2.5">Kedudukan / Aset</th>
                  <th className="px-3 py-2.5">Wilayah</th>
                  <th className="px-3 py-2.5">Kepegawaian</th>
                  <th className="px-3 py-2.5">Sertifikat</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRoster.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-700">{p.nipp}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{p.nama}</td>
                    <td className="px-3 py-2.5">{p.jabatan}</td>
                    <td className="px-3 py-2.5">{p.lokasi}</td>
                    <td className="px-3 py-2.5 text-slate-600">{p.wilayah}</td>
                    <td className="px-3 py-2.5">{p.statusKepegawaian}</td>
                    <td className="px-3 py-2.5">
                      <div>{p.noSertifikat}</div>
                      <span className="text-[10px] text-slate-400">
                        Exp: {p.masaBerlakuSertifikat}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => deletePersonnel(p.id)}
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
    </div>
  );
}
