"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, UserPlus, X } from "lucide-react";
import type { PersonnelJabatan, PersonnelRecord } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { deriveCertStatus, getSoonestCertExpiry } from "@/lib/certification";

export function PersonnelFormModal({
  open,
  initialPerson,
  defaultAssetId,
  onClose,
}: {
  open: boolean;
  initialPerson?: PersonnelRecord | null;
  defaultAssetId?: string;
  onClose: () => void;
}) {
  const { allAssets, addOrUpdatePersonnel } = useAppData();

  const [nipp, setNipp] = useState("");
  const [nama, setNama] = useState("");
  const [jabatan, setJabatan] = useState<PersonnelJabatan>("PJL");
  const [assetId, setAssetId] = useState("ST-THN");
  const [kedudukan, setKedudukan] = useState("");
  const [wilayah, setWilayah] = useState("");
  const [statusKepegawaian, setStatusKepegawaian] = useState<"Organik" | "Non Organik">("Organik");
  const [unitCode, setUnitCode] = useState("");
  const [tmtBekerja, setTmtBekerja] = useState("");
  const [tmtJabatan, setTmtJabatan] = useState("");
  const [tmtPensiun, setTmtPensiun] = useState("");
  const [ijazah, setIjazah] = useState("");

  const [noSertifikat, setNoSertifikat] = useState("");
  const [masaBerlakuSertifikat, setMasaBerlakuSertifikat] = useState("2027-12-31");
  const [sertifikasiDimiliki, setSertifikasiDimiliki] = useState("");
  const [sertifikasiStandar, setSertifikasiStandar] = useState("");
  const [kesesuaianSertifikasi, setKesesuaianSertifikasi] = useState("Sesuai");
  const [pengajuanSelanjutnya, setPengajuanSelanjutnya] = useState("");

  const [noSertifikatPemeriksa, setNoSertifikatPemeriksa] = useState("");
  const [masaBerlakuPemeriksa, setMasaBerlakuPemeriksa] = useState("");
  const [noSertifikatPerawat, setNoSertifikatPerawat] = useState("");
  const [masaBerlakuPerawat, setMasaBerlakuPerawat] = useState("");
  const [noSertifikatAsp, setNoSertifikatAsp] = useState("");
  const [masaBerlakuAsp, setMasaBerlakuAsp] = useState("");

  const [statusAktif, setStatusAktif] = useState<PersonnelRecord["statusAktif"]>("Aktif");
  const [saving, setSaving] = useState(false);

  const assetMap = useMemo(() => new Map(allAssets.map((a) => [a.id, a])), [allAssets]);

  useEffect(() => {
    if (!open) return;
    if (initialPerson) {
      setNipp(initialPerson.nipp || "");
      setNama(initialPerson.nama || "");
      setJabatan(initialPerson.jabatan || "PJL");
      setAssetId(initialPerson.assetId || "ST-THN");
      setKedudukan(initialPerson.kedudukan || initialPerson.lokasi || "");
      setWilayah(initialPerson.wilayah || "");
      setStatusKepegawaian(initialPerson.statusKepegawaian || "Organik");
      setUnitCode(initialPerson.unitCode || "");
      setTmtBekerja(initialPerson.tmtBekerja || "");
      setTmtJabatan(initialPerson.tmtJabatan || "");
      setTmtPensiun(initialPerson.tmtPensiun || "");
      setIjazah(initialPerson.ijazah || "");
      setNoSertifikat(initialPerson.noSertifikat || "");
      setMasaBerlakuSertifikat(initialPerson.masaBerlakuSertifikat || "");
      setSertifikasiDimiliki(initialPerson.sertifikasiDimiliki || "");
      setSertifikasiStandar(initialPerson.sertifikasiStandar || "");
      setKesesuaianSertifikasi(initialPerson.kesesuaianSertifikasi || "Sesuai");
      setPengajuanSelanjutnya(initialPerson.pengajuanSelanjutnya || "");
      setNoSertifikatPemeriksa(initialPerson.noSertifikatPemeriksa || "");
      setMasaBerlakuPemeriksa(initialPerson.masaBerlakuPemeriksa || "");
      setNoSertifikatPerawat(initialPerson.noSertifikatPerawat || "");
      setMasaBerlakuPerawat(initialPerson.masaBerlakuPerawat || "");
      setNoSertifikatAsp(initialPerson.noSertifikatAsp || "");
      setMasaBerlakuAsp(initialPerson.masaBerlakuAsp || "");
      setStatusAktif(initialPerson.statusAktif || "Aktif");
    } else {
      const def = (defaultAssetId && assetMap.get(defaultAssetId)) || assetMap.get("ST-THN") || allAssets[0];
      setNipp("");
      setNama("");
      setJabatan(def?.type === "jpl" ? "PJL" : "PPKA");
      setAssetId(def?.id || "ST-THN");
      setKedudukan(def?.name || "");
      setWilayah(def?.daop || "");
      setStatusKepegawaian("Organik");
      setUnitCode("");
      setTmtBekerja("");
      setTmtJabatan("");
      setTmtPensiun("");
      setIjazah("");
      setNoSertifikat("");
      setMasaBerlakuSertifikat("");
      setSertifikasiDimiliki("");
      setSertifikasiStandar("");
      setKesesuaianSertifikasi("Sesuai");
      setPengajuanSelanjutnya("");
      setNoSertifikatPemeriksa("");
      setMasaBerlakuPemeriksa("");
      setNoSertifikatPerawat("");
      setMasaBerlakuPerawat("");
      setNoSertifikatAsp("");
      setMasaBerlakuAsp("");
      setStatusAktif("Aktif");
    }
  }, [open, initialPerson, allAssets, assetMap]);

  if (!open) return null;

  const handleAssetChange = (id: string) => {
    setAssetId(id);
    const a = assetMap.get(id);
    if (a) {
      setKedudukan(a.name);
      setWilayah(a.daop);
    }
  };

  const draftRecord: PersonnelRecord = {
    id: initialPerson?.id || `PER-${nipp.trim() || Date.now()}`,
    nipp: nipp.trim(),
    nama: nama.trim(),
    jabatan,
    assetId,
    lokasi: kedudukan || assetMap.get(assetId)?.name || "-",
    kedudukan: kedudukan || assetMap.get(assetId)?.name || "-",
    wilayah: wilayah || assetMap.get(assetId)?.daop || "-",
    pyGroup: statusKepegawaian,
    unitCode,
    statusKepegawaian,
    tmtBekerja,
    tmtJabatan,
    tmtPensiun,
    ijazah,
    noSertifikat: noSertifikat || "-",
    masaBerlakuSertifikat,
    sertifikasiDimiliki,
    sertifikasiStandar,
    kesesuaianSertifikasi,
    statusSertifikasi: "Valid",
    pengajuanSelanjutnya,
    noSertifikatPemeriksa,
    masaBerlakuPemeriksa,
    noSertifikatPerawat,
    masaBerlakuPerawat,
    noSertifikatAsp,
    masaBerlakuAsp,
    statusAktif,
  };
  draftRecord.statusSertifikasi = deriveCertStatus(draftRecord);
  const expiryPreview = getSoonestCertExpiry(draftRecord);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addOrUpdatePersonnel(draftRecord);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {initialPerson ? `Edit Data Personel (${initialPerson.nama})` : "Input Data Personel Baru (Template SDM JJ)"}
              </h2>
              <p className="text-xs text-slate-500">
                Otomatis tersimpan &amp; tersinkron 2-arah ke Google Sheets jika terhubung.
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 text-xs space-y-5">
          {/* Section 1: Identitas & Kedudukan */}
          <div>
            <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Identitas &amp; Kedudukan Aset
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label>
                <span className="font-semibold text-slate-700">NIPP *</span>
                <input
                  required
                  value={nipp}
                  onChange={(e) => setNipp(e.target.value)}
                  placeholder="Mis. 54321"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="font-semibold text-slate-700">Nama Lengkap *</span>
                <input
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama lengkap personel"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Jabatan Fungsional *</span>
                <select
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value as PersonnelJabatan)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  <option value="PJL">PJL</option>
                  <option value="PPKA">PPKA</option>
                  <option value="Petugas Langsir">Petugas Langsir</option>
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="font-semibold text-slate-700">Aset / Kedudukan *</span>
                <select
                  value={assetId}
                  onChange={(e) => handleAssetChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  {allAssets.slice(0, 600).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.id}) - {a.daop}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="font-semibold text-slate-700">Wilayah (Daop/Divre)</span>
                <input
                  value={wilayah}
                  onChange={(e) => setWilayah(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">PY Group / Kepegawaian</span>
                <select
                  value={statusKepegawaian}
                  onChange={(e) => setStatusKepegawaian(e.target.value as "Organik" | "Non Organik")}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  <option value="Organik">Organik</option>
                  <option value="Non Organik">Non Organik</option>
                </select>
              </label>
              <label>
                <span className="font-semibold text-slate-700">Status Aktif</span>
                <select
                  value={statusAktif}
                  onChange={(e) => setStatusAktif(e.target.value as PersonnelRecord["statusAktif"])}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Diklat">Diklat</option>
                  <option value="Non Aktif">Non Aktif</option>
                </select>
              </label>
            </div>
          </div>

          {/* Section 2: Riwayat Kepegawaian */}
          <div>
            <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. TMT, Pendidikan &amp; Unit Code (Template SDM JJ)
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <label>
                <span className="font-semibold text-slate-700">Unit Code</span>
                <input
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  placeholder="OP / JJ"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">TMT Bekerja</span>
                <input
                  type="date"
                  value={tmtBekerja}
                  onChange={(e) => setTmtBekerja(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">TMT Jabatan</span>
                <input
                  type="date"
                  value={tmtJabatan}
                  onChange={(e) => setTmtJabatan(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">TMT Pensiun</span>
                <input
                  type="date"
                  value={tmtPensiun}
                  onChange={(e) => setTmtPensiun(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Ijazah</span>
                <input
                  value={ijazah}
                  onChange={(e) => setIjazah(e.target.value)}
                  placeholder="SLTA / D3 / S1"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
            </div>
          </div>

          {/* Section 3: Sertifikasi Utama & Tambahan */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Award className="h-3.5 w-3.5 text-amber-600" />
                3. Sertifikasi DJKA &amp; Masa Berlaku
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  expiryPreview.urgency === "expired"
                    ? "bg-red-100 text-red-700"
                    : expiryPreview.urgency === "critical"
                    ? "bg-orange-100 text-orange-700"
                    : expiryPreview.urgency === "warning"
                    ? "bg-amber-100 text-amber-800"
                    : expiryPreview.urgency === "valid"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                Status: {draftRecord.statusSertifikasi}
                {expiryPreview.daysLeft !== null
                  ? ` (${expiryPreview.daysLeft < 0 ? `Lewat ${Math.abs(expiryPreview.daysLeft)} hr` : `${expiryPreview.daysLeft} hari lagi`})`
                  : ""}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label>
                <span className="font-semibold text-slate-700">No. Sertifikat Utama</span>
                <input
                  value={noSertifikat}
                  onChange={(e) => setNoSertifikat(e.target.value)}
                  placeholder="DJKA-..."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Masa Berlaku Utama</span>
                <input
                  type="date"
                  value={masaBerlakuSertifikat}
                  onChange={(e) => setMasaBerlakuSertifikat(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Pengajuan Selanjutnya</span>
                <input
                  value={pengajuanSelanjutnya}
                  onChange={(e) => setPengajuanSelanjutnya(e.target.value)}
                  placeholder="Mis. Januari 2027"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Sertifikasi Dimiliki</span>
                <input
                  value={sertifikasiDimiliki}
                  onChange={(e) => setSertifikasiDimiliki(e.target.value)}
                  placeholder="PJL Muda / PPKA Besar"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Sertifikasi Standar Jabatan</span>
                <input
                  value={sertifikasiStandar}
                  onChange={(e) => setSertifikasiStandar(e.target.value)}
                  placeholder="Sesuai SK Jabatan"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                />
              </label>
              <label>
                <span className="font-semibold text-slate-700">Kesesuaian Sertifikasi</span>
                <select
                  value={kesesuaianSertifikasi}
                  onChange={(e) => setKesesuaianSertifikasi(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2"
                >
                  <option value="Sesuai">Sesuai</option>
                  <option value="Perlu Perpanjangan">Perlu Perpanjangan</option>
                  <option value="Tidak Sesuai">Tidak Sesuai</option>
                </select>
              </label>
            </div>

            {/* Optional JJ specific certificates */}
            <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3">
              <div>
                <span className="block font-semibold text-slate-600">Sertifikat Pemeriksa</span>
                <input
                  value={noSertifikatPemeriksa}
                  onChange={(e) => setNoSertifikatPemeriksa(e.target.value)}
                  placeholder="No. Sertifikat"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
                <input
                  type="date"
                  value={masaBerlakuPemeriksa}
                  onChange={(e) => setMasaBerlakuPemeriksa(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
              </div>
              <div>
                <span className="block font-semibold text-slate-600">Sertifikat Perawat</span>
                <input
                  value={noSertifikatPerawat}
                  onChange={(e) => setNoSertifikatPerawat(e.target.value)}
                  placeholder="No. Sertifikat"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
                <input
                  type="date"
                  value={masaBerlakuPerawat}
                  onChange={(e) => setMasaBerlakuPerawat(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
              </div>
              <div>
                <span className="block font-semibold text-slate-600">Sertifikat ASP</span>
                <input
                  value={noSertifikatAsp}
                  onChange={(e) => setNoSertifikatAsp(e.target.value)}
                  placeholder="No. Sertifikat"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
                <input
                  type="date"
                  value={masaBerlakuAsp}
                  onChange={(e) => setMasaBerlakuAsp(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-1.5"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Data Personel"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
