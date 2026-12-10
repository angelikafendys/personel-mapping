"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Layers, MapPin, Moon, Search, Sun, Compass } from "lucide-react";
import type { AnyAsset, CombinedRiskLevel } from "@/types/ibpr";
import { useAppData } from "@/context/AppDataContext";
import { AssetDrawer, type DrawerTab } from "@/components/AssetDrawer";

type CartoTheme = "positron" | "darkmatter" | "voyager";

function createAssetDivIcon(asset: AnyAsset, bgColor: string, isShortage: boolean) {
  const size = asset.type === "stasiun" ? 24 : 22;
  const ring = isShortage ? "box-shadow:0 0 0 3px rgba(220,38,38,0.28),0 2px 6px rgba(15,23,42,0.35);" : "box-shadow:0 2px 6px rgba(15,23,42,0.35);";

  if (asset.type === "stasiun") {
    // Rounded Square + Train icon
    return L.divIcon({
      className: "custom-div-icon",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      html: `<div style="width:${size}px;height:${size}px;border-radius:6px;background:${bgColor};border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/><path d="M8 15h.01"/><path d="M16 15h.01"/>
        </svg>
      </div>`,
    });
  }

  if (asset.type === "jpl") {
    // Diamond + Crossing Gate X icon
    return L.divIcon({
      className: "custom-div-icon",
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      html: `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
        <div style="width:18px;height:18px;transform:rotate(45deg);border-radius:4px;background:${bgColor};border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">
          <svg style="transform:rotate(-45deg)" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round">
            <path d="M6 6l12 12"/><path d="M18 6L6 18"/>
          </svg>
        </div>
      </div>`,
    });
  }

  // Rumah Singgah / Griya Karya: Circle + Home icon
  return L.divIcon({
    className: "custom-div-icon",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:999px;background:${bgColor};border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9 20v-6h6v6"/>
      </svg>
    </div>`,
  });
}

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

  // Render Asset Markers with distinct icons (Stasiun, JPL, Rumah Singgah) & shortage-based colors
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    filteredAssets.forEach((asset) => {
      const risk = getAssetRisk(asset);
      const isShortage = risk.shortageTotal > 0;
      const isUnattendedJpl =
        asset.type === "jpl" && asset.guardStatus.toLowerCase().includes("tidak dijaga");

      // Color priority based on personnel shortage
      let markerColor = "#16a34a"; // Green: personel cukup
      if (isShortage) {
        markerColor = "#dc2626"; // Red: kekurangan personel
      } else if (isUnattendedJpl) {
        markerColor = "#d97706"; // Amber: JPL tidak dijaga
      } else if (asset.type === "rumah_istirahat") {
        markerColor = "#0d9488"; // Teal: Rumah Singgah / Griya Karya
      }

      const marker = L.marker([asset.lat, asset.lon], {
        icon: createAssetDivIcon(asset, markerColor, isShortage),
      });

      const shortageLine = isShortage
        ? `<br/><span style="color:#dc2626;font-weight:700">⚠ Kekurangan ${risk.shortageTotal} personel</span>`
        : `<br/><span style="color:#15803d">Personel tercukupi</span>`;

      marker.bindTooltip(
        `<div style="font-size:11px"><b>${asset.name}</b><br/>${asset.daop} &middot; Milik: ${asset.ownership}${shortageLine}</div>`,
        { direction: "top", offset: [0, -8] }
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
        <p className="font-bold text-slate-800">Legenda Ikon Aset &amp; Status Personel</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded bg-slate-700" /> Stasiun (Kotak)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rotate-45 rounded-sm bg-slate-700" /> JPL (Belah Ketupat)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-full bg-teal-600" /> Rumah Singgah (Bulat)
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-1.5">
          <span className="flex items-center gap-1 font-semibold text-red-700">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Kekurangan Personel
          </span>
          <span className="flex items-center gap-1 font-semibold text-amber-700">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> JPL Tidak Dijaga
          </span>
          <span className="flex items-center gap-1 font-semibold text-emerald-700">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Personel Cukup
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
