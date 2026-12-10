"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  AnyAsset,
  AssetType,
  IbprItem,
  JalurRel,
  JplAsset,
  JplSummaryRow,
  PersonnelNeed,
  PersonnelRecord,
  RumahIstirahatAsset,
  StationAsset,
  UserRole,
  UserSession,
} from "@/types/ibpr";
import { classifyIbprScore, computeCombinedRisk } from "@/lib/risk";

const LS_IBPR = "kai_ibpr_v1_items";
const LS_NEEDS = "kai_ibpr_v1_needs";
const LS_ROSTER = "kai_ibpr_v1_roster";
const LS_SHEETS_URL = "kai_ibpr_v1_sheets_url";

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
  sheetsUrl: string;
  setSheetsUrl: (url: string) => void;
  syncStatus: "idle" | "syncing" | "ok" | "error";
  syncMessage: string;
  lastSyncedAt: string | null;
  pullFromSheets: () => Promise<void>;
  pushAllToSheets: () => Promise<void>;
  addOrUpdateIbpr: (item: IbprItem) => Promise<void>;
  bulkImportIbpr: (items: IbprItem[]) => Promise<void>;
  deleteIbpr: (id: string) => Promise<void>;
  upsertPersonnelNeed: (need: PersonnelNeed) => Promise<void>;
  bulkImportPersonnelNeeds: (needs: PersonnelNeed[]) => Promise<void>;
  addOrUpdatePersonnel: (person: PersonnelRecord) => Promise<void>;
  bulkImportPersonnel: (people: PersonnelRecord[]) => Promise<void>;
  deletePersonnel: (id: string) => Promise<void>;
  canEditContext: (assetType?: AssetType, guardStatus?: string) => boolean;
  getAssetRisk: (asset: AnyAsset) => ReturnType<typeof computeCombinedRisk>;
  resetLocalDemoData: () => void;
}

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
  const [initialIbpr, setInitialIbpr] = useState<IbprItem[]>([]);
  const [initialNeeds, setInitialNeeds] = useState<PersonnelNeed[]>([]);
  const [initialRoster, setInitialRoster] = useState<PersonnelRecord[]>([]);

  const [sheetsUrl, setSheetsUrlState] = useState<string>("");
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

  const pullFromSheets = useCallback(async () => {
    const headers: Record<string, string> = {};
    if (sheetsUrl) headers["x-sheets-url"] = sheetsUrl;
    setSyncStatus("syncing");
    setSyncMessage("Mengambil data terbaru dari Google Sheets...");
    try {
      const res = await fetch("/api/sheets", { headers, cache: "no-store" });
      const data = await res.json();
      if (!data.configured) {
        setSyncStatus("idle");
        setSyncMessage("URL Google Apps Script belum diatur.");
        return;
      }
      if (!data.ok) {
        setSyncStatus("error");
        setSyncMessage(data.error || "Gagal menarik data dari Google Sheets.");
        return;
      }
      if (Array.isArray(data.IBPR) && data.IBPR.length > 0) {
        const normalized: IbprItem[] = data.IBPR.map((r: Record<string, unknown>) => {
          const l = Number(r.likelihood) || 1;
          const s = Number(r.severity) || 1;
          const score = Number(r.riskScore) || l * s;
          return {
            ...(r as unknown as IbprItem),
            likelihood: l,
            severity: s,
            riskScore: score,
            tingkatRisiko: (r.tingkatRisiko as IbprItem["tingkatRisiko"]) || classifyIbprScore(score),
          };
        });
        setIbprItems(normalized);
        localStorage.setItem(LS_IBPR, JSON.stringify(normalized));
      }
      if (Array.isArray(data.Kebutuhan_SDM) && data.Kebutuhan_SDM.length > 0) {
        const normalizedNeeds: PersonnelNeed[] = data.Kebutuhan_SDM.map(
          (r: Record<string, unknown>) => ({
            ...(r as unknown as PersonnelNeed),
            tempatDilayani: Number(r.tempatDilayani) || 1,
            shiftPerHari: Number(r.shiftPerHari) || 3,
            orangPerShift: Number(r.orangPerShift) || 1,
            koefisien: Number(r.koefisien) || 1.21,
            indeks: Number(r.indeks) || 1.04,
            kebutuhanHitungan: Number(r.kebutuhanHitungan) || 0,
            kebutuhanDitetapkan: Number(r.kebutuhanDitetapkan) || 0,
            organik: Number(r.organik) || 0,
            nonOrganik: Number(r.nonOrganik) || 0,
            jumlahEksisting: Number(r.jumlahEksisting) || 0,
            selisih: Number(r.selisih) || 0,
          })
        );
        setPersonnelNeeds(normalizedNeeds);
        localStorage.setItem(LS_NEEDS, JSON.stringify(normalizedNeeds));
      }
      if (Array.isArray(data.Personel) && data.Personel.length > 0) {
        setPersonnelRoster(data.Personel as PersonnelRecord[]);
        localStorage.setItem(LS_ROSTER, JSON.stringify(data.Personel));
      }
      setSyncStatus("ok");
      setLastSyncedAt(new Date().toLocaleTimeString("id-ID"));
      setSyncMessage("Berhasil sinkron dari Google Sheets.");
    } catch (err) {
      setSyncStatus("error");
      setSyncMessage(String(err));
    }
  }, [sheetsUrl]);

  const pushAllToSheets = useCallback(async () => {
    await pushToSheets({
      action: "sync_all",
      sheet: "IBPR",
      data: {
        IBPR: ibprItems,
        Kebutuhan_SDM: personnelNeeds,
        Personel: personnelRoster,
      },
    });
  }, [ibprItems, personnelNeeds, personnelRoster, pushToSheets]);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      try {
        await refreshUser();
        const savedUrl =
          typeof window !== "undefined" ? localStorage.getItem(LS_SHEETS_URL) || "" : "";
        if (active && savedUrl) setSheetsUrlState(savedUrl);

        const [jalurR, staR, jplR, jplSumR, rumahR, ibprR, sdmR] = await Promise.all([
          fetch("/data/jalur.json").then((r) => r.json()),
          fetch("/data/stasiun.json").then((r) => r.json()),
          fetch("/data/jpl.json").then((r) => r.json()),
          fetch("/data/jpl-summary.json").then((r) => r.json()),
          fetch("/data/rumah-istirahat.json").then((r) => r.json()),
          fetch("/data/ibpr-initial.json").then((r) => r.json()),
          fetch("/data/sdm-initial.json").then((r) => r.json()),
        ]);

        if (!active) return;
        setJalurList(jalurR);
        setStasiunList(staR);
        setJplList(jplR);
        setJplSummary(jplSumR);
        setRumahList(rumahR);

        setInitialIbpr(ibprR);
        setInitialNeeds(sdmR.kebutuhan || []);
        setInitialRoster(sdmR.personel || []);

        const lsIbpr = localStorage.getItem(LS_IBPR);
        const lsNeeds = localStorage.getItem(LS_NEEDS);
        const lsRoster = localStorage.getItem(LS_ROSTER);

        setIbprItems(lsIbpr ? JSON.parse(lsIbpr) : ibprR);
        setPersonnelNeeds(lsNeeds ? JSON.parse(lsNeeds) : sdmR.kebutuhan || []);
        setPersonnelRoster(lsRoster ? JSON.parse(lsRoster) : sdmR.personel || []);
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
  }, [refreshUser]);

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
      setPersonnelRoster((prev) => {
        const idx = prev.findIndex((p) => p.id === person.id);
        const next = idx >= 0 ? prev.map((p) => (p.id === person.id ? person : p)) : [person, ...prev];
        localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "upsert", sheet: "Personel", item: person });
    },
    [pushToSheets]
  );

  const bulkImportPersonnel = useCallback(
    async (people: PersonnelRecord[]) => {
      setPersonnelRoster((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]));
        people.forEach((p) => map.set(p.id, p));
        const next = Array.from(map.values());
        localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "bulk_upsert", sheet: "Personel", items: people });
    },
    [pushToSheets]
  );

  const deletePersonnel = useCallback(
    async (id: string) => {
      setPersonnelRoster((prev) => {
        const next = prev.filter((p) => p.id !== id);
        localStorage.setItem(LS_ROSTER, JSON.stringify(next));
        return next;
      });
      await pushToSheets({ action: "delete", sheet: "Personel", id });
    },
    [pushToSheets]
  );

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
    localStorage.removeItem(LS_IBPR);
    localStorage.removeItem(LS_NEEDS);
    localStorage.removeItem(LS_ROSTER);
    setIbprItems(initialIbpr);
    setPersonnelNeeds(initialNeeds);
    setPersonnelRoster(initialRoster);
  }, [initialIbpr, initialNeeds, initialRoster]);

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
        sheetsUrl,
        setSheetsUrl,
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
