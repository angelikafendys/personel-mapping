"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Layers, MapPin, Moon, Search, Sun, Compass } from "lucide-react";
import type { AnyAsset, CombinedRiskLevel } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { AssetDrawer, type DrawerTab } from "@/components/AssetDrawer";

type CartoTheme = "positron" | "darkmatter" | "voyager";

const CARTO_TILES: Record<
  CartoTheme,
  { label: string; url: string; attr: string; bg: string }
> = {
  positron: {
    label: "Positron (Terang)",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    attr: "&copy; OpenStreetMap &copy; CARTO",
    bg: "bg-slate-100",
  },
  darkmatter: {
    label: "Dark Matter (Gelap)",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attr: "&copy; OpenStreetMap &copy; CARTO",
    bg: "bg-slate-950",
  },
  voyager: {
    label: "Voyager (Berwarna)",
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    attr: "&copy; OpenStreetMap &copy; CARTO",
    bg: "bg-sky-50",
  },
};

export default function MapView({ initialAssetId }: { initialAssetId?: string | null }) {
  const {
    jalurList,
    stasiunList,
    jplList,
    rumahList,
    allAssets,
    daopList,
    getAssetRisk,
  } = useAppData();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const jalurLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [theme, setTheme] = useState<CartoTheme>("voyager");
  const [showJalur, setShowJalur] = useState(true);
  const [showStasiun, setShowStasiun] = useState(true);
  const [showJpl, setShowJpl] = useState(true);
  const [showRumah, setShowRumah] = useState(true);

  const [daopFilter, setDaopFilter] = useState<string>("ALL");
  const [ownershipFilter, setOwnershipFilter] = useState<string>("ALL");
  const [riskFilter, setRiskFilter] = useState<string>("ALL");
  const [searchText, setSearchText] = useState<string>("");

  const [selectedAsset, setSelectedAsset] = useState<AnyAsset | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("ibpr");
  const [activeCardAsset, setActiveCardAsset] = useState<AnyAsset | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-6.8, 107.6],
      zoom: 7,
      preferCanvas: true,
    });

    const tile = L.tileLayer(CARTO_TILES.voyager.url, {
      attribution: CARTO_TILES.voyager.attr,
      maxZoom: 19,
      subdomains: "abcd",
    }).addTo(map);

    const jalurGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    jalurLayerRef.current = jalurGroup;
    markerLayerRef.current = markerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch CartoDB Basemap theme
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = CARTO_TILES[theme];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attr,
      maxZoom: 19,
      subdomains: "abcd",
    }).addTo(map);
  }, [theme]);

  // Render Jalur Rel layer
  useEffect(() => {
    const group = jalurLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showJalur) return;

    const filtered =
      daopFilter === "ALL" ? jalurList : jalurList.filter((j) => j.daop === daopFilter);

    filtered.forEach((seg) => {
      const isAktif = seg.status.toLowerCase().includes("aktif") && !seg.status.toLowerCase().includes("non");
      const poly = L.polyline(seg.coords, {
        color: isAktif ? "#2563eb" : "#94a3b8",
        weight: isAktif ? 3 : 2,
        opacity: isAktif ? 0.78 : 0.45,
        dashArray: isAktif ? undefined : "5, 5",
      });
      poly.bindTooltip(
        `<div style="font-size:11px"><b>${seg.lintas}</b><br/>Petak: ${seg.petak1} - ${seg.petak2}<br/>KM ${seg.kmStart} - ${seg.kmEnd} | ${seg.daop}<br/>Status: ${seg.status} | TQI: ${seg.tqi}</div>`,
        { sticky: true }
      );
      poly.addTo(group);
    });
  }, [jalurList, showJalur, daopFilter]);

  const filteredAssets = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list: AnyAsset[] = [];

    if (showStasiun) list.push(...stasiunList);
    if (showJpl) list.push(...jplList);
    if (showRumah) list.push(...rumahList);

    return list.filter((a) => {
      if (daopFilter !== "ALL" && a.daop !== daopFilter) return false;
      if (ownershipFilter !== "ALL" && !a.ownership.includes(ownershipFilter)) return false;
      if (q) {
        const hay = `${a.name} ${a.id} ${a.daop} ${a.type === "jpl" ? a.remark : ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (riskFilter !== "ALL") {
        const r = getAssetRisk(a);
        if (r.level !== (riskFilter as CombinedRiskLevel)) return false;
      }
      return true;
    });
  }, [
    showStasiun,
    showJpl,
    showRumah,
    stasiunList,
    jplList,
    rumahList,
    daopFilter,
    ownershipFilter,
    riskFilter,
    searchText,
    getAssetRisk,
  ]);

  // Render Asset Markers
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    filteredAssets.forEach((asset) => {
      const risk = getAssetRisk(asset);
      const radius =
        asset.type === "stasiun" ? 6.5 : asset.type === "rumah_istirahat" ? 6 : 5;
      const strokeColor =
        asset.type === "stasiun"
          ? "#0f172a"
          : asset.type === "rumah_istirahat"
          ? "#0f766e"
          : "#ffffff";

      const marker = L.circleMarker([asset.lat, asset.lon], {
        radius: risk.level === "KRITIS" ? radius + 2.5 : radius,
        fillColor:
          risk.level === "AMAN" && asset.type === "rumah_istirahat"
            ? "#0d9488"
            : risk.level === "AMAN" && asset.type === "stasiun"
            ? "#2563eb"
            : risk.color,
        color: strokeColor,
        weight: asset.type === "stasiun" ? 2 : 1.5,
        opacity: 1,
        fillOpacity: 0.92,
      });

      marker.bindTooltip(
        `<div style="font-size:11px"><b>${asset.name}</b><br/>${asset.daop} &middot; Milik: ${asset.ownership}<br/>Risiko Gabungan: <b>${risk.level}</b></div>`,
        { direction: "top" }
      );

      marker.on("click", () => {
        setActiveCardAsset(asset);
      });

      marker.addTo(group);
    });
  }, [filteredAssets, getAssetRisk]);

  // Handle initialAssetId query parameter
  useEffect(() => {
    if (!initialAssetId || allAssets.length === 0 || !mapRef.current) return;
    const found = allAssets.find((a) => a.id === initialAssetId);
    if (found) {
      mapRef.current.setView([found.lat, found.lon], 14);
      setActiveCardAsset(found);
      setSelectedAsset(found);
      setDrawerTab("ibpr");
    }
  }, [initialAssetId, allAssets]);

  const searchResults = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (q.length < 2) return [];
    return allAssets
      .filter((a) => `${a.name} ${a.id}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [searchText, allAssets]);

  const flyToAsset = (asset: AnyAsset) => {
    if (mapRef.current) {
      mapRef.current.setView([asset.lat, asset.lon], 14, { animate: true });
    }
    setActiveCardAsset(asset);
    setSearchText("");
  };

  const activeCardRisk = activeCardAsset ? getAssetRisk(activeCardAsset) : null;

  return (
    <div className="relative h-[calc(100vh-3.5rem)] w-full overflow-hidden">
      {/* Map Container */}
      <div ref={mapContainerRef} className={`h-full w-full ${CARTO_TILES[theme].bg}`} />

      {/* Top Left Search & Filters Panel */}
      <div className="absolute left-3 top-3 z-20 flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-lg backdrop-blur">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari Stasiun (mis. Tarahan), JPL, Rumah..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {searchResults.length > 0 && (
            <div className="mt-1.5 max-h-48 overflow-auto rounded-xl border border-slate-200 bg-white shadow-md">
              {searchResults.map((a) => (
                <button
                  key={a.id}
                  onClick={() => flyToAsset(a)}
                  className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-blue-50"
                >
                  <div>
                    <div className="font-bold text-slate-900">{a.name}</div>
                    <div className="text-[10px] text-slate-500">
                      {a.daop} &middot; {a.ownership}
                    </div>
                  </div>
                  <MapPin className="h-3.5 w-3.5 text-blue-600" />
                </button>
              ))}
            </div>
          )}

          {/* Layer Toggles */}
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <button
              onClick={() => setShowJalur(!showJalur)}
              className={`rounded-lg px-2 py-1 ${
                showJalur ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              Jalur Rel ({jalurList.length})
            </button>
            <button
              onClick={() => setShowStasiun(!showStasiun)}
              className={`rounded-lg px-2 py-1 ${
                showStasiun ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              Stasiun ({stasiunList.length})
            </button>
            <button
              onClick={() => setShowJpl(!showJpl)}
              className={`rounded-lg px-2 py-1 ${
                showJpl ? "bg-amber-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              JPL ({jplList.length})
            </button>
            <button
              onClick={() => setShowRumah(!showRumah)}
              className={`rounded-lg px-2 py-1 ${
                showRumah ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              Rumah Istirahat ({rumahList.length})
            </button>
          </div>

          {/* Dropdown Filters */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            <select
              value={daopFilter}
              onChange={(e) => setDaopFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Semua Daop</option>
              {daopList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Semua Milik</option>
              <option value="KAI">Milik KAI</option>
              <option value="DJKA">Milik DJKA (BMN)</option>
            </select>

            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              <option value="ALL">Semua Risiko</option>
              <option value="KRITIS">Kritis (Merah)</option>
              <option value="TINGGI">Tinggi (Oranye)</option>
              <option value="WASPADA">Waspada (Kuning)</option>
              <option value="AMAN">Aman (Hijau)</option>
            </select>
          </div>

          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
            <span>Menampilkan {filteredAssets.length} titik aset</span>
            <span className="flex items-center gap-1">
              <Layers className="h-3 w-3" /> CartoDB Basemap
            </span>
          </div>
        </div>
      </div>

      {/* Top Right CartoDB 3-Theme Switcher */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur">
        <button
          onClick={() => setTheme("positron")}
          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            theme === "positron"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Sun className="h-3.5 w-3.5" />
          Positron
        </button>
        <button
          onClick={() => setTheme("darkmatter")}
          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            theme === "darkmatter"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Moon className="h-3.5 w-3.5" />
          Dark Matter
        </button>
        <button
          onClick={() => setTheme("voyager")}
          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
            theme === "voyager"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Voyager
        </button>
      </div>

      {/* Bottom Left Legend */}
      <div className="absolute bottom-4 left-3 z-20 hidden rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-[11px] shadow-lg backdrop-blur sm:block">
        <p className="font-bold text-slate-800">Legenda Indeks Risiko Gabungan</p>
        <div className="mt-1.5 flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Kritis
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> Tinggi
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Waspada
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Stasiun Aman
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> Rumah Istirahat
          </span>
        </div>
      </div>

      {/* Clicked Asset Floating Action Card with 3 Required Buttons (IBPR, Personel, Fasilitas) */}
      {activeCardAsset && activeCardRisk && (
        <div className="absolute bottom-4 right-3 z-20 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  {activeCardAsset.type === "rumah_istirahat"
                    ? activeCardAsset.category
                    : activeCardAsset.type}
                </span>
                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  Milik: {activeCardAsset.ownership}
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: activeCardRisk.color }}
                >
                  {activeCardRisk.level}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                {activeCardAsset.name}
              </h3>
              <p className="text-[11px] text-slate-500">{activeCardAsset.daop}</p>
            </div>
            <button
              onClick={() => setActiveCardAsset(null)}
              className="rounded-lg px-2 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              ✕
            </button>
          </div>

          <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
            {activeCardRisk.reason}
          </p>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              onClick={() => {
                setSelectedAsset(activeCardAsset);
                setDrawerTab("ibpr");
              }}
              className="rounded-xl bg-blue-600 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
            >
              IBPR ({activeCardRisk.openIbprCount})
            </button>
            <button
              onClick={() => {
                setSelectedAsset(activeCardAsset);
                setDrawerTab("personel");
              }}
              className="rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              Personel
            </button>
            <button
              onClick={() => {
                setSelectedAsset(activeCardAsset);
                setDrawerTab("fasilitas");
              }}
              className="rounded-xl bg-teal-600 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
            >
              Fasilitas
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Detail Drawer */}
      <AssetDrawer
        asset={selectedAsset}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        onClose={() => setSelectedAsset(null)}
      />
    </div>
  );
}
