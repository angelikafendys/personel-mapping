"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  AnyAsset,
  AssetType,
  FacilityItem,
  IbprItem,
  JalurRel,
  JplAsset,
  JplSummaryRow,
  PersonnelNeed,
  PersonnelRecord,
  RumahIstirahatAsset,
  StationAsset,
  TemuanStasiunItem,
  TrainingScheduleItem,
  UserRole,
  UserSession,
} from "@/types/ibpr";
import { classifyIbprScore, computeCombinedRisk } from "@/lib/risk";

const LS_IBPR = "kai_ibpr_v1_items";
const LS_NEEDS = "kai_ibpr_v1_needs";
const LS_ROSTER = "kai_ibpr_v2_roster";
const LS_TEMUAN = "kai_ibpr_v1_temuan";
const LS_TRAINING = "kai_ibpr_v1_training";
const LS_FACILITIES = "kai_ibpr_v1_facilities";
const LS_STASIUN = "kai_ibpr_v2_stasiun";
const LS_JPL = "kai_ibpr_v2_jpl";
const LS_RUMAH = "kai_ibpr_v2_rumah";
const LS_SHEETS_URL = "kai_ibpr_v1_sheets_url";
const LS_SHEETS_EDIT_URL = "kai_ibpr_v1_sheets_edit_url";

function normalizeSheetDate(val: unknown): string {
  if (val === null || val === undefined) return "";
  const s = String(val).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return s;
}

function detectPersonnelMutation(
  prevRecord: PersonnelRecord | undefined,
  incoming: PersonnelRecord
): PersonnelRecord {
  const clean = (v?: string) => (v && v !== "-" ? v.trim() : "");
  if (!prevRecord) {
    if (incoming.mutasiStatus) return incoming;
    return {
      ...incoming,
      mutasiStatus: "Baru",
      mutasiKeterangan: incoming.mutasiKeterangan || "Personel baru ditambahkan (Real-Time)",
    };
  }

  const prevPos = clean(prevRecord.posisiAsli) || clean(prevRecord.jabatan);
  const nextPos = clean(incoming.posisiAsli) || clean(incoming.jabatan);
  const prevKed = clean(prevRecord.kedudukan) || clean(prevRecord.lokasi);
  const nextKed = clean(incoming.kedudukan) || clean(incoming.lokasi);
  const prevArea = clean(prevRecord.personnelArea) || clean(prevRecord.wilayah);
  const nextArea = clean(incoming.personnelArea) || clean(incoming.wilayah);

  const posChanged = Boolean(prevPos && nextPos && prevPos !== nextPos);
  const kedChanged = Boolean(prevKed && nextKed && prevKed !== nextKed);
  const areaChanged = Boolean(prevArea && nextArea && prevArea !== nextArea);

  if (posChanged || kedChanged || areaChanged) {
    const stamp = new Date().toLocaleDateString("id-ID");
    return {
      ...incoming,
      mutasiStatus: "Mutasi/Rotasi",
      prevPosisi: prevPos,
      prevArea,
      prevKedudukan: prevKed,
      mutasiKeterangan: `Update Real-Time (${stamp}): ${prevPos} (${prevKed || prevArea}) -> ${nextPos} (${nextKed || nextArea})`,
    };
  }

  return {
    ...incoming,
    mutasiStatus: incoming.mutasiStatus || prevRecord.mutasiStatus || "Tetap",
    mutasiKeterangan: incoming.mutasiKeterangan || prevRecord.mutasiKeterangan,
    prevPosisi: incoming.prevPosisi || prevRecord.prevPosisi,
    prevArea: incoming.prevArea || prevRecord.prevArea,
    prevKedudukan: incoming.prevKedudukan || prevRecord.prevKedudukan,
  };
}

export interface SdmMeta {
  mutasiCount: number;
  keluarCount: number;
  octCount: number;
  novCount: number;
}

interface AppDataContextValue {
  loading: boolean;
  user: UserSession | null;
  refreshUser: () => Promise<void>;
  jalurList: JalurRel[];
  stasiunList: StationAsset[];
  jplList: JplAsset[];
  jplSummary: JplSummaryRow[];
  rumahList: RumahIstirahatAsset[];
  allAssets: AnyAsset[];
  daopList: string[];
  ibprItems: IbprItem[];
  personnelNeeds: PersonnelNeed[];
  personnelRoster: PersonnelRecord[];
  sdmMeta: SdmMeta;
  temuanStasiun: TemuanStasiunItem[];
  trainingSchedules: TrainingScheduleItem[];
  facilities: FacilityItem[];
  sheetsUrl: string;
  setSheetsUrl: (url: string) => void;
  sheetsEditUrl: string;
  setSheetsEditUrl: (url: string) => void;
  syncStatus: "idle" | "syncing" | "ok" | "error";
  syncMessage: string;
  lastSyncedAt: string | null;
  pullFromSheets: (urlOverride?: string, opts?: { silent?: boolean }) => Promise<void>;
  pushAllToSheets: () => Promise<void>;
  addOrUpdateIbpr: (item: IbprItem) => Promise<void>;
  bulkImportIbpr: (items: IbprItem[]) => Promise<void>;
  deleteIbpr: (id: string) => Promise<void>;
  upsertPersonnelNeed: (need: PersonnelNeed) => Promise<void>;
  bulkImportPersonnelNeeds: (needs: PersonnelNeed[]) => Promise<void>;
  addOrUpdatePersonnel: (person: PersonnelRecord) => Promise<void>;
  bulkImportPersonnel: (people: PersonnelRecord[]) => Promise<void>;
  deletePersonnel: (id: string) => Promise<void>;
  addOrUpdateTemuan: (item: TemuanStasiunItem) => Promise<void>;
  bulkImportTemuan: (items: TemuanStasiunItem[]) => Promise<void>;
  deleteTemuan: (id: string) => Promise<void>;
  addOrUpdateTraining: (item: TrainingScheduleItem) => Promise<void>;
  deleteTraining: (id: string) => Promise<void>;
  addOrUpdateFacility: (item: FacilityItem) => Promise<void>;
  deleteFacility: (id: string) => Promise<void>;
  upsertStations: (items: StationAsset[]) => void;
  upsertJpls: (items: JplAsset[]) => void;
  upsertRumah: (items: RumahIstirahatAsset[]) => void;
  canEditContext: (assetType?: AssetType, guardStatus?: string) => boolean;
  getAssetRisk: (asset: AnyAsset) => ReturnType<typeof computeCombinedRisk>;
  resetLocalDemoData: () => void;
}

const DEFAULT_FACILITIES: FacilityItem[] = [
  {
    id: "FAC-KOM-1",
    kategori: "Alat Komunikasi",
    nama: "Radio Lokomotif & HT Operasional PPKA",
    assetId: "ST-THN-150",
    lokasi: "Stasiun TARAHAN",
    daop: "DIVRE IV TANJUNGKARANG",
    jumlah: 6,
    kondisi: "Baik",
    keterangan: "Frekuensi VHF Operasional Stasiun & Langsiran",
  },
  {
    id: "FAC-SAF-1",
    kategori: "Safety",
    nama: "APD Rompi Reflektif, Senter Semboyan & Stop Blok",
    assetId: "ST-THN-150",
    lokasi: "Stasiun TARAHAN",
    daop: "DIVRE IV TANJUNGKARANG",
    jumlah: 12,
    kondisi: "Baik",
    keterangan: "Perlengkapan keselamatan petugas langsir & PPKA",
  },
];

const DEFAULT_TRAININGS: TrainingScheduleItem[] = [
  {
    id: "TRN-1",
    nipp: "54321",
    nama: "Ahmad Fauzi",
    jabatan: "PPKA",
    wilayah: "DIVRE IV TANJUNGKARANG",
    namaPelatihan: "Diklat Refreshment & Sertifikasi PPKA Besar DJKA",
    kategori: "Mandatory",
    jadwalTanggal: "2027-01-20",
    penyelenggara: "Pusdiklat Ir. H. Juanda / DJKA",
    prioritas: "Tinggi",
    status: "Terjadwal",
    catatan: "Wajib untuk perpanjangan kecakapan PPKA",
  },
  {
    id: "TRN-2",
    nipp: "58910",
    nama: "Budi Santoso",
    jabatan: "Petugas Langsir",
    wilayah: "DIVRE IV TANJUNGKARANG",
    namaPelatihan: "Workshop Komunikasi Efektif & Pelayanan Prima",
    kategori: "Non-Mandatory",
    jadwalTanggal: "2027-02-12",
    penyelenggara: "Unit SDM Divre IV",
    prioritas: "Normal",
    status: "Direncanakan",
    catatan: "Pengembangan soft-skill operasional",
  },
];

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserSession | null>(null);
  const [jalurList, setJalurList] = useState<JalurRel[]>([]);
  const [stasiunList, setStasiunList] = useState<StationAsset[]>([]);
  const [jplList, setJplList] = useState<JplAsset[]>([]);
  const [jplSummary, setJplSummary] = useState<JplSummaryRow[]>([]);
  const [rumahList, setRumahList] = useState<RumahIstirahatAsset[]>([]);
  const [ibprItems, setIbprItems] = useState<IbprItem[]>([]);
  const [personnelNeeds, setPersonnelNeeds] = useState<PersonnelNeed[]>([]);
  const [personnelRoster, setPersonnelRoster] = useState<PersonnelRecord[]>([]);
  const [sdmMeta, setSdmMeta] = useState<SdmMeta>({
    mutasiCount: 0,
    keluarCount: 0,
    octCount: 0,
    novCount: 0,
  });
  const [temuanStasiun, setTemuanStasiun] = useState<TemuanStasiunItem[]>([]);
  const [trainingSchedules, setTrainingSchedules] = useState<TrainingScheduleItem[]>([]);
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);

  const [initialIbpr, setInitialIbpr] = useState<IbprItem[]>([]);
  const [initialNeeds, setInitialNeeds] = useState<PersonnelNeed[]>([]);
  const [initialRoster, setInitialRoster] = useState<PersonnelRecord[]>([]);
  const [initialTemuan, setInitialTemuan] = useState<TemuanStasiunItem[]>([]);

  const [sheetsUrl, setSheetsUrlState] = useState<string>("");
  const [sheetsEditUrl, setSheetsEditUrlState] = useState<string>("");
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "ok" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string>("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, []);

  const setSheetsUrl = useCallback((url: string) => {
    const clean = url.trim();
    setSheetsUrlState(clean);
    if (typeof window !== "undefined") {
      localStorage.setItem(LS_SHEETS_URL, clean);
    }
  }, []);

  const setSheetsEditUrl = useCallback((url: string) => {
    const clean = url.trim();
    setSheetsEditUrlState(clean);
    if (typeof window !== "undefined") {
      localStorage.setItem(LS_SHEETS_EDIT_URL, clean);
    }
  }, []);

  const pushToSheets = useCallback(
    async (payload: Record<string, unknown>, urlOverride?: string) => {
      const targetUrl = urlOverride ?? sheetsUrl;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (targetUrl) headers["x-sheets-url"] = targetUrl;

      try {
        setSyncStatus("syncing");
        const res = await fetch("/api/sheets", {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.configured === false) {
          setSyncStatus("idle");
          return;
        }
        if (data.ok) {
          setSyncStatus("ok");
          setLastSyncedAt(new Date().toLocaleTimeString("id-ID"));
          setSyncMessage("Tersinkron ke Google Sheets");
        } else {
          setSyncStatus("error");
          setSyncMessage(data.error || "Gagal sync ke Google Sheets");
        }
      } catch (err) {
        setSyncStatus("error");
        setSyncMessage(String(err));
      }
    },
    [sheetsUrl]
  );

  const pullFromSheets = useCallback(
    async (urlOverride?: string, opts?: { silent?: boolean }) => {
      const targetUrl = urlOverride ?? sheetsUrl;
      const headers: Record<string, string> = {};
      if (targetUrl) headers["x-sheets-url"] = targetUrl;
      if (!opts?.silent) {
        setSyncStatus("syncing");
        setSyncMessage("Mengambil data terbaru dari Google Sheets...");
      }
      try {
        const res = await fetch("/api/sheets", { headers, cache: "no-store" });
        if (res.status === 401) {
          if (!opts?.silent) setSyncStatus("idle");
          return;
        }
        const data = await res.json();
        if (!data.configured) {
          if (!opts?.silent) {
            setSyncStatus("idle");
            setSyncMessage("URL Google Apps Script belum diatur.");
          }
          return;
        }
        if (!data.ok) {
          if (!opts?.silent) {
            setSyncStatus("error");
            setSyncMessage(data.error || "Gagal menarik data dari Google Sheets.");
          }
          return;
        }
        if (Array.isArray(data.IBPR) && data.IBPR.length > 0) {
          const normalized: IbprItem[] = data.IBPR.map((r: Record<string, unknown>) => {
            const l = Number(r.likelihood) || 1;
            const s = Number(r.severity) || 1;
            const score = Number(r.riskScore) || l * s;
            return {
              ...(r as unknown as IbprItem),
              id: String(r.id || ""),
              assetId: String(r.assetId || ""),
              assetName: String(r.assetName || r.lokasi || ""),
              lokasi: String(r.lokasi || r.assetName || ""),
              daop: String(r.daop || ""),
              likelihood: l,
              severity: s,
              riskScore: score,
              tingkatRisiko:
                (r.tingkatRisiko as IbprItem["tingkatRisiko"]) || classifyIbprScore(score),
              deadline: normalizeSheetDate(r.deadline) || String(r.deadline || ""),
              updatedAt: normalizeSheetDate(r.updatedAt) || String(r.updatedAt || ""),
            };
          }).filter((i: IbprItem) => i.id);
          setIbprItems(normalized);
          localStorage.setItem(LS_IBPR, JSON.stringify(normalized));
        }
        if (Array.isArray(data.Kebutuhan_SDM) && data.Kebutuhan_SDM.length > 0) {
          const normalizedNeeds: PersonnelNeed[] = data.Kebutuhan_SDM.map(
            (r: Record<string, unknown>) => {
              const ditetapkan = Number(r.kebutuhanDitetapkan) || 0;
              const eksisting = Number(r.jumlahEksisting) || 0;
              const selisih =
                r.selisih !== undefined && r.selisih !== ""
                  ? Number(r.selisih)
                  : eksisting - ditetapkan;
              return {
                ...(r as unknown as PersonnelNeed),
                id: String(r.id || ""),
                assetId: String(r.assetId || ""),
                assetName: String(r.assetName || ""),
                daop: String(r.daop || ""),
                team:
                  r.team === "Operasi" || r.team === "JJ"
                    ? r.team
                    : String(r.jabatan || "") === "PJL" && String(r.assetType || "") === "jpl"
                    ? "JJ"
                    : "Operasi",
                tempatDilayani: Number(r.tempatDilayani) || 1,
                shiftPerHari: Number(r.shiftPerHari) || 3,
                orangPerShift: Number(r.orangPerShift) || 1,
                koefisien: Number(r.koefisien) || 1.21,
                indeks: Number(r.indeks) || 1.04,
                kebutuhanHitungan: Number(r.kebutuhanHitungan) || 0,
                kebutuhanDitetapkan: ditetapkan,
                organik: Number(r.organik) || 0,
                nonOrganik: Number(r.nonOrganik) || 0,
                jumlahEksisting: eksisting,
                selisih,
                updatedAt: normalizeSheetDate(r.updatedAt) || String(r.updatedAt || ""),
              };
            }
          ).filter((n: PersonnelNeed) => n.id);
          setPersonnelNeeds(normalizedNeeds);
          localStorage.setItem(LS_NEEDS, JSON.stringify(normalizedNeeds));
        }
        if (Array.isArray(data.Personel) && data.Personel.length > 0) {
          const normalizedRoster: PersonnelRecord[] = data.Personel.map(
            (r: Record<string, unknown>) => ({
              ...(r as unknown as PersonnelRecord),
              id: String(r.id || `PER-${r.nipp || ""}`),
              nipp: String(r.nipp || ""),
              nama: String(r.nama || ""),
              kedudukan: String(r.kedudukan || r.lokasi || "-"),
              tanggalLahir: normalizeSheetDate(r.tanggalLahir),
              tmtBekerja: normalizeSheetDate(r.tmtBekerja),
              tmtOrganik: normalizeSheetDate(r.tmtOrganik),
              tmtJabatan: normalizeSheetDate(r.tmtJabatan),
              tmtPensiun: normalizeSheetDate(r.tmtPensiun),
              masaBerlakuSertifikat: normalizeSheetDate(r.masaBerlakuSertifikat),
              mandatoryCount: Number(r.mandatoryCount) || 0,
              nonMandatoryCount: Number(r.nonMandatoryCount) || 0,
            })
          ).filter((p: PersonnelRecord) => p.nipp || p.nama);
          setPersonnelRoster((prev) => {
            const prevByKey = new Map<string, PersonnelRecord>();
            prev.forEach((p) => {
              if (p.id) prevByKey.set(p.id, p);
              if (p.nipp) prevByKey.set(p.nipp, p);
            });
            const merged = normalizedRoster.map((inc) =>
              detectPersonnelMutation(prevByKey.get(inc.id) || prevByKey.get(inc.nipp), inc)
            );
            try {
              localStorage.setItem(LS_ROSTER, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
        if (Array.isArray(data.Temuan_Stasiun) && data.Temuan_Stasiun.length > 0) {
          const normalizedTemuan: TemuanStasiunItem[] = data.Temuan_Stasiun.map(
            (r: Record<string, unknown>, idx: number) => ({
              ...(r as unknown as TemuanStasiunItem),
              id: String(r.id || `TMN-${idx + 1}`),
              no: Number(r.no) || idx + 1,
              tanggalTemuan: normalizeSheetDate(r.tanggalTemuan) || String(r.tanggalTemuan || ""),
              tanggalTl: normalizeSheetDate(r.tanggalTl) || String(r.tanggalTl || ""),
              status: String(r.status || "OPEN").toUpperCase() === "CLOSE" ? "CLOSE" : "OPEN",
            })
          ).filter((t: TemuanStasiunItem) => t.id);
          setTemuanStasiun(normalizedTemuan);
          localStorage.setItem(LS_TEMUAN, JSON.stringify(normalizedTemuan));
        }
        if (Array.isArray(data.Pelatihan_Jadwal) && data.Pelatihan_Jadwal.length > 0) {
          const normalizedTrain: TrainingScheduleItem[] = data.Pelatihan_Jadwal.map(
            (r: Record<string, unknown>) => ({
              ...(r as unknown as TrainingScheduleItem),
              id: String(r.id || ""),
              nipp: String(r.nipp || ""),
              jadwalTanggal: normalizeSheetDate(r.jadwalTanggal) || String(r.jadwalTanggal || ""),
            })
          ).filter((t: TrainingScheduleItem) => t.id);
          setTrainingSchedules(normalizedTrain);
          localStorage.setItem(LS_TRAINING, JSON.stringify(normalizedTrain));
        }
        if (Array.isArray(data.Fasilitas) && data.Fasilitas.length > 0) {
          const normalizedFac: FacilityItem[] = data.Fasilitas.map(
            (r: Record<string, unknown>) => ({
              ...(r as unknown as FacilityItem),
              id: String(r.id || ""),
              jumlah: Number(r.jumlah) || 0,
            })
          ).filter((f: FacilityItem) => f.id);
          setFacilities(normalizedFac);
          localStorage.setItem(LS_FACILITIES, JSON.stringify(normalizedFac));
        }
        setSyncStatus("ok");
        setLastSyncedAt(new Date().toLocaleTimeString("id-ID"));
        setSyncMessage("Berhasil sinkron dari Google Sheets.");
      } catch (err) {
        if (!opts?.silent) {
          setSyncStatus("error");
          setSyncMessage(String(err));
        }
      }
    },
    [sheetsUrl]
  );

  const pushAllToSheets = useCallback(async () => {
    await pushToSheets({
      action: "sync_all",
      sheet: "IBPR",
      data: {
        IBPR: ibprItems,
        Kebutuhan_SDM: personnelNeeds,
        Personel: personnelRoster.slice(0, 500),
        Temuan_Stasiun: temuanStasiun,
        Pelatihan_Jadwal: trainingSchedules,
        Fasilitas: facilities,
      },
    });
  }, [
    ibprItems,
    personnelNeeds,
    personnelRoster,
    temuanStasiun,
    trainingSchedules,
    facilities,
    pushToSheets,
  ]);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      try {
        await refreshUser();
        const savedUrl =
          typeof window !== "undefined" ? localStorage.getItem(LS_SHEETS_URL) || "" : "";
        const savedEditUrl =
          typeof window !== "undefined" ? localStorage.getItem(LS_SHEETS_EDIT_URL) || "" : "";
        if (active && savedUrl) setSheetsUrlState(savedUrl);
        if (active && savedEditUrl) setSheetsEditUrlState(savedEditUrl);

        const [jalurR, staR, jplR, jplSumR, rumahR, ibprR, sdmR, temuanR] = await Promise.all([
          fetch("/data/jalur.json").then((r) => r.json()),
          fetch("/data/stasiun.json").then((r) => r.json()),
          fetch("/data/jpl.json").then((r) => r.json()),
          fetch("/data/jpl-summary.json").then((r) => r.json()),
          fetch("/data/rumah-istirahat.json").then((r) => r.json()),
          fetch("/data/ibpr-initial.json").then((r) => r.json()),
          fetch("/data/sdm-initial.json").then((r) => r.json()),
          fetch("/data/temuan-stasiun.json").then((r) => r.json()).catch(() => []),
        ]);

        if (!active) return;
        setJalurList(jalurR);

        const lsSta = localStorage.getItem(LS_STASIUN);
        const lsJpl = localStorage.getItem(LS_JPL);
        const lsRumah = localStorage.getItem(LS_RUMAH);

        setStasiunList(lsSta ? JSON.parse(lsSta) : staR);
        setJplList(lsJpl ? JSON.parse(lsJpl) : jplR);
        setJplSummary(jplSumR);
        setRumahList(lsRumah ? JSON.parse(lsRumah) : rumahR);

        setInitialIbpr(ibprR);
        setInitialNeeds(sdmR.kebutuhan || []);
        setInitialRoster(sdmR.personel || []);
        if (sdmR.meta) setSdmMeta(sdmR.meta);
        setInitialTemuan(temuanR || []);

        const lsIbpr = localStorage.getItem(LS_IBPR);
        const lsNeeds = localStorage.getItem(LS_NEEDS);
        const lsRoster = localStorage.getItem(LS_ROSTER);
        const lsTemuan = localStorage.getItem(LS_TEMUAN);
        const lsTraining = localStorage.getItem(LS_TRAINING);
        const lsFacilities = localStorage.getItem(LS_FACILITIES);

        setIbprItems(lsIbpr ? JSON.parse(lsIbpr) : ibprR);
        setPersonnelNeeds(lsNeeds ? JSON.parse(lsNeeds) : sdmR.kebutuhan || []);
        setPersonnelRoster(lsRoster ? JSON.parse(lsRoster) : sdmR.personel || []);
        setTemuanStasiun(lsTemuan ? JSON.parse(lsTemuan) : temuanR || []);
        setTrainingSchedules(lsTraining ? JSON.parse(lsTraining) : DEFAULT_TRAININGS);
        setFacilities(lsFacilities ? JSON.parse(lsFacilities) : DEFAULT_FACILITIES);

        // Auto-pull latest data from connected Google Sheets on initial load
        void pullFromSheets(savedUrl, { silent: true });
      } catch (err) {
        console.error("Failed loading initial data", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadAll();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshUser]);

  // Auto-sync when returning to tab (after editing in Google Spreadsheet) or every 30s
  useEffect(() => {
    if (!user) return;
    let lastPull = Date.now();
    const triggerAutoPull = () => {
      const now = Date.now();
      if (now - lastPull < 3000) return;
      lastPull = now;
      void pullFromSheets(undefined, { silent: true });
    };
    const onFocus = () => triggerAutoPull();
    const onVis = () => {
      if (document.visibilityState === "visible") triggerAutoPull();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") triggerAutoPull();
    }, 15000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(timer);
    };
  }, [user, pullFromSheets]);

  const allAssets = useMemo<AnyAsset[]>(
    () => [...stasiunList, ...jplList, ...rumahList],
    [stasiunList, jplList, rumahList]
  );

  const daopList = useMemo(() => {
    const set = new Set<string>();
    allAssets.forEach((a) => {
      if (a.daop) set.add(a.daop);
    });
    return Array.from(set).sort();
  }, [allAssets]);

  const addOrUpdateIbpr = useCallback(
    async (item: IbprItem) => {
      setIbprItems((prev) => {
        const idx = prev.findIndex((p) => p.id === item.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
        localStorage.setItem(LS_IBPR, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "IBPR", item });
    },
    [pushToSheets]
  );

  const bulkImportIbpr = useCallback(
    async (items: IbprItem[]) => {
      setIbprItems((prev) => {
        const map = new Map(prev.map((i) => [i.id, i]));
        items.forEach((it) => map.set(it.id, it));
        const next = Array.from(map.values());
        localStorage.setItem(LS_IBPR, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "bulk_upsert", sheet: "IBPR", items });
    },
    [pushToSheets]
  );

  const deleteIbpr = useCallback(
    async (id: string) => {
      setIbprItems((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LS_IBPR, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "IBPR", id });
    },
    [pushToSheets]
  );

  const upsertPersonnelNeed = useCallback(
    async (need: PersonnelNeed) => {
      setPersonnelNeeds((prev) => {
        const idx = prev.findIndex((p) => p.id === need.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === need.id ? need : p)) : [need, ...prev];
        localStorage.setItem(LS_NEEDS, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Kebutuhan_SDM", item: need });
    },
    [pushToSheets]
  );

  const bulkImportPersonnelNeeds = useCallback(
    async (needs: PersonnelNeed[]) => {
      setPersonnelNeeds((prev) => {
        const map = new Map(prev.map((n) => [n.id, n]));
        needs.forEach((n) => map.set(n.id, n));
        const next = Array.from(map.values());
        localStorage.setItem(LS_NEEDS, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "bulk_upsert", sheet: "Kebutuhan_SDM", items: needs });
    },
    [pushToSheets]
  );

  const addOrUpdatePersonnel = useCallback(
    async (person: PersonnelRecord) => {
      let enriched = person;
      setPersonnelRoster((prev) => {
        const existing = prev.find((p) => p.id === person.id || p.nipp === person.nipp);
        enriched = detectPersonnelMutation(existing, person);
        const idx = prev.findIndex((p) => p.id === person.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === person.id ? enriched : p)) : [enriched, ...prev];
        try {
          localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        } catch {}
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Personel", item: enriched });
    },
    [pushToSheets]
  );

  const bulkImportPersonnel = useCallback(
    async (people: PersonnelRecord[]) => {
      let enrichedPeople = people;
      setPersonnelRoster((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]));
        enrichedPeople = people.map((p) => detectPersonnelMutation(map.get(p.id), p));
        enrichedPeople.forEach((p) => map.set(p.id, p));
        const next = Array.from(map.values());
        try {
          localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        } catch {}
        return next;
      });
      await pushToSheets({
        action: "bulk_upsert",
        sheet: "Personel",
        items: enrichedPeople.slice(0, 500),
      });
    },
    [pushToSheets]
  );

  const deletePersonnel = useCallback(
    async (id: string) => {
      setPersonnelRoster((prev) => {
        const next = prev.filter((p) => p.id !== id);
        try {
          localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        } catch {}
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "Personel", id });
    },
    [pushToSheets]
  );

  const addOrUpdateTemuan = useCallback(
    async (item: TemuanStasiunItem) => {
      setTemuanStasiun((prev) => {
        const idx = prev.findIndex((p) => p.id === item.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
        localStorage.setItem(LS_TEMUAN, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Temuan_Stasiun", item });
    },
    [pushToSheets]
  );

  const bulkImportTemuan = useCallback(
    async (items: TemuanStasiunItem[]) => {
      setTemuanStasiun((prev) => {
        const map = new Map(prev.map((i) => [i.id, i]));
        items.forEach((it) => map.set(it.id, it));
        const next = Array.from(map.values());
        localStorage.setItem(LS_TEMUAN, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "bulk_upsert", sheet: "Temuan_Stasiun", items });
    },
    [pushToSheets]
  );

  const deleteTemuan = useCallback(
    async (id: string) => {
      setTemuanStasiun((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LS_TEMUAN, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "Temuan_Stasiun", id });
    },
    [pushToSheets]
  );

  const addOrUpdateTraining = useCallback(
    async (item: TrainingScheduleItem) => {
      setTrainingSchedules((prev) => {
        const idx = prev.findIndex((p) => p.id === item.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
        localStorage.setItem(LS_TRAINING, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Pelatihan_Jadwal", item });
    },
    [pushToSheets]
  );

  const deleteTraining = useCallback(
    async (id: string) => {
      setTrainingSchedules((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LS_TRAINING, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "Pelatihan_Jadwal", id });
    },
    [pushToSheets]
  );

  const addOrUpdateFacility = useCallback(
    async (item: FacilityItem) => {
      setFacilities((prev) => {
        const idx = prev.findIndex((p) => p.id === item.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
        localStorage.setItem(LS_FACILITIES, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Fasilitas", item });
    },
    [pushToSheets]
  );

  const deleteFacility = useCallback(
    async (id: string) => {
      setFacilities((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LS_FACILITIES, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "Fasilitas", id });
    },
    [pushToSheets]
  );

  const upsertStations = useCallback((items: StationAsset[]) => {
    setStasiunList((prev) => {
      const map = new Map(prev.map((s) => [s.id, s]));
      items.forEach((it) => map.set(it.id, it));
      const next = Array.from(map.values());
      try {
        localStorage.setItem(LS_STASIUN, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const upsertJpls = useCallback((items: JplAsset[]) => {
    setJplList((prev) => {
      const map = new Map(prev.map((j) => [j.id, j]));
      items.forEach((it) => map.set(it.id, it));
      const next = Array.from(map.values());
      try {
        localStorage.setItem(LS_JPL, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const upsertRumah = useCallback((items: RumahIstirahatAsset[]) => {
    setRumahList((prev) => {
      const map = new Map(prev.map((r) => [r.id, r]));
      items.forEach((it) => map.set(it.id, it));
      const next = Array.from(map.values());
      try {
        localStorage.setItem(LS_RUMAH, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const canEditContext = useCallback(
    (assetType?: AssetType, guardStatus?: string) => {
      if (!user) return false;
      const role: UserRole = user.role;
      if (role === "management") return true;
      if (role === "operasi") {
        if (!assetType || assetType === "stasiun") return true;
        if (assetType === "jpl") {
          return !guardStatus || !guardStatus.toUpperCase().includes("JJ");
        }
        return false;
      }
      if (role === "jj") {
        if (!assetType || assetType === "rumah_istirahat") return true;
        if (assetType === "jpl") {
          return !guardStatus || !guardStatus.toUpperCase().includes("OP");
        }
        return false;
      }
      return false;
    },
    [user]
  );

  const ibprByAsset = useMemo(() => {
    const map = new Map<string, IbprItem[]>();
    for (const item of ibprItems) {
      const list = map.get(item.assetId) || [];
      list.push(item);
      map.set(item.assetId, list);
    }
    return map;
  }, [ibprItems]);

  const needsByAsset = useMemo(() => {
    const map = new Map<string, PersonnelNeed[]>();
    for (const n of personnelNeeds) {
      const list = map.get(n.assetId) || [];
      list.push(n);
      map.set(n.assetId, list);
    }
    return map;
  }, [personnelNeeds]);

  const getAssetRisk = useCallback(
    (asset: AnyAsset) => {
      return computeCombinedRisk(
        asset,
        ibprByAsset.get(asset.id) || [],
        needsByAsset.get(asset.id) || []
      );
    },
    [ibprByAsset, needsByAsset]
  );

  const resetLocalDemoData = useCallback(() => {
    [
      LS_IBPR,
      LS_NEEDS,
      LS_ROSTER,
      LS_TEMUAN,
      LS_TRAINING,
      LS_FACILITIES,
      LS_STASIUN,
      LS_JPL,
      LS_RUMAH,
    ].forEach((k) => localStorage.removeItem(k));
    setIbprItems(initialIbpr);
    setPersonnelNeeds(initialNeeds);
    setPersonnelRoster(initialRoster);
    setTemuanStasiun(initialTemuan);
    setTrainingSchedules(DEFAULT_TRAININGS);
    setFacilities(DEFAULT_FACILITIES);
  }, [initialIbpr, initialNeeds, initialRoster, initialTemuan]);

  return (
    <AppDataContext.Provider
      value={{
        loading,
        user,
        refreshUser,
        jalurList,
        stasiunList,
        jplList,
        jplSummary,
        rumahList,
        allAssets,
        daopList,
        ibprItems,
        personnelNeeds,
        personnelRoster,
        sdmMeta,
        temuanStasiun,
        trainingSchedules,
        facilities,
        sheetsUrl,
        setSheetsUrl,
        sheetsEditUrl,
        setSheetsEditUrl,
        syncStatus,
        syncMessage,
        lastSyncedAt,
        pullFromSheets,
        pushAllToSheets,
        addOrUpdateIbpr,
        bulkImportIbpr,
        deleteIbpr,
        upsertPersonnelNeed,
        bulkImportPersonnelNeeds,
        addOrUpdatePersonnel,
        bulkImportPersonnel,
        deletePersonnel,
        addOrUpdateTemuan,
        bulkImportTemuan,
        deleteTemuan,
        addOrUpdateTraining,
        deleteTraining,
        addOrUpdateFacility,
        deleteFacility,
        upsertStations,
        upsertJpls,
        upsertRumah,
        canEditContext,
        getAssetRisk,
        resetLocalDemoData,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData must be used inside AppDataProvider");
  }
  return ctx;
}
