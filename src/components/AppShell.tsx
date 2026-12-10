"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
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
  { href: "/map", label: "Peta Interaktif", icon: MapIcon },
  { href: "/ibpr", label: "Data IBPR", icon: ShieldAlert },
  { href: "/personel", label: "Personel & SDM", icon: Users },
  { href: "/fasilitas", label: "Fasilitas (Rumah Istirahat)", icon: Building2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, syncStatus } = useAppData();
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
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-indigo-800 text-white shadow-sm">
                <Train className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <span className="block text-sm font-bold tracking-tight text-slate-900">
                  IBPR &amp; Personel Mapping
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  Integrasi Keselamatan Lintas Jawa &amp; Sumatera
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <NotificationCenter />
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

            {user && roleInfo && (
              <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 sm:flex">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${roleInfo.badgeColor}`}
                >
                  {roleInfo.label}
                </span>
                <span className="text-xs font-medium text-slate-700">{user.username}</span>
              </div>
            )}

            <button
              onClick={handleLogout}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600"
              title="Keluar"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white p-3 lg:hidden">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
                      active ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <SheetsSyncModal open={sheetsModalOpen} onClose={() => setSheetsModalOpen(false)} />
    </div>
  );
}
