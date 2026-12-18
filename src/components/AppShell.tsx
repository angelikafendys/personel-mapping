"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ClipboardCheck,
  ExternalLink,
  FileSpreadsheet,
  Layers,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  RefreshCw,
  ShieldAlert,
  Train,
  Users,
  X,
} from "lucide-react";
import { useAppData } from "@/context/AppDataContext";
import { ROLE_PERMISSIONS } from "@/lib/auth";
import { SheetsSyncModal } from "@/components/SheetsSyncModal";
import { NotificationCenter } from "@/components/NotificationCenter";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/map", label: "Peta", icon: MapIcon },
  { href: "/ibpr", label: "Data IBPR", icon: ShieldAlert },
  { href: "/personel", label: "Personel & SDM", icon: Users },
  { href: "/fasilitas", label: "Fasilitas", icon: Building2 },
  { href: "/aset", label: "Aset", icon: Layers },
  { href: "/temuan-stasiun", label: "Temuan Stasiun", icon: ClipboardCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, syncStatus, lastSyncedAt, sheetsEditUrl, pullFromSheets } = useAppData();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);

  if (pathname.startsWith("/login")) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const roleInfo = user ? ROLE_PERMISSIONS[user.role] : null;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-indigo-800 text-white shadow-sm">
              <Train className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                IBPR &amp; SDM
              </span>
              <span className="block text-[10px] font-medium text-slate-500">
                Monitoring Lintas KAI
              </span>
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 text-xs">
          {user && roleInfo && (
            <div className="mb-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${roleInfo.badgeColor}`}
                >
                  {roleInfo.label}
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-700">
                  {user.username}
                </span>
              </div>
              <p className="mt-1 truncate text-[10px] text-slate-500">{user.unit}</p>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-bold text-slate-700 sm:text-sm">
              {NAV_ITEMS.find((i) => i.href === pathname)?.label || "Sistem Monitoring"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <NotificationCenter />
            <button
              onClick={() => {
                if (sheetsEditUrl) {
                  window.open(sheetsEditUrl, "_blank", "noopener,noreferrer");
                } else {
                  setSheetsModalOpen(true);
                }
              }}
              className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              title={
                sheetsEditUrl
                  ? "Buka Google Spreadsheet untuk Edit Data Langsung"
                  : "Atur URL Google Spreadsheet untuk Edit Langsung"
              }
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Edit di Spreadsheet</span>
            </button>
            <button
              onClick={() => pullFromSheets()}
              disabled={syncStatus === "syncing"}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              title={
                lastSyncedAt
                  ? `Terakhir sinkron: ${lastSyncedAt} (Auto-sync aktif setiap 15 dtk)`
                  : "Tarik update terbaru dari Google Sheets"
              }
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncStatus === "syncing" ? "animate-spin text-emerald-600" : ""}`}
              />
              <span className="hidden md:inline">
                {lastSyncedAt ? `Live (${lastSyncedAt})` : "Sync"}
              </span>
            </button>
            <button
              onClick={() => setSheetsModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              title="Konfigurasi & Sync Google Sheets"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Google Sheets</span>
              {syncStatus === "syncing" && (
                <span className="h-2 w-2 animate-ping rounded-full bg-emerald-500" />
              )}
              {syncStatus === "ok" && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
            </button>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>

      <SheetsSyncModal open={sheetsModalOpen} onClose={() => setSheetsModalOpen(false)} />
    </div>
  );
}
