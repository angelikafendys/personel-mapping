"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Bell, BellRing, CalendarClock, X } from "lucide-react";
import { useAppData } from "@/context/AppDataContext";
import { getRetirementStatus, getSoonestCertExpiry } from "@/lib/certification";

interface ActiveAlertItem {
  id: string;
  kind: "cert" | "retire";
  nama: string;
  nipp: string;
  jabatan: string;
  lokasi: string;
  detail: string;
  badge: string;
  urgent: "red" | "orange" | "amber";
  sortVal: number;
}

export function NotificationCenter() {
  const { personnelRoster, loading } = useAppData();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<"all" | "cert" | "retire">("all");
  const [toastVisible, setToastVisible] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<string>("default");

  const { alerts, certCount, retireCount } = useMemo(() => {
    const list: ActiveAlertItem[] = [];
    let cCount = 0;
    let rCount = 0;

    for (const p of personnelRoster) {
      const cert = getSoonestCertExpiry(p);
      if (cert.urgency === "expired" || cert.urgency === "critical" || cert.urgency === "warning") {
        cCount++;
        list.push({
          id: `cert-${p.id}`,
          kind: "cert",
          nama: p.nama,
          nipp: p.nipp,
          jabatan: p.jabatan,
          lokasi: p.lokasi,
          detail: `${cert.label} (${cert.noSertifikat}) · Berlaku s/d ${cert.expiryDate}`,
          badge:
            cert.urgency === "expired"
              ? `Expired ${Math.abs(cert.daysLeft ?? 0)} hr`
              : `${cert.daysLeft} hari lagi`,
          urgent:
            cert.urgency === "expired"
              ? "red"
              : cert.urgency === "critical"
              ? "orange"
              : "amber",
          sortVal: cert.daysLeft ?? 9999,
        });
      }

      const ret = getRetirementStatus(p);
      if (ret.urgency === "retired" || ret.urgency === "critical" || ret.urgency === "warning") {
        rCount++;
        list.push({
          id: `ret-${p.id}`,
          kind: "retire",
          nama: p.nama,
          nipp: p.nipp,
          jabatan: p.jabatan,
          lokasi: p.lokasi,
          detail: `TMT Pensiun: ${ret.retirementDate}`,
          badge:
            ret.urgency === "retired"
              ? "Memasuki Pensiun"
              : `${ret.monthsLeft} bln (${ret.daysLeft} hr)`,
          urgent:
            ret.urgency === "retired"
              ? "red"
              : ret.urgency === "critical"
              ? "orange"
              : "amber",
          sortVal: ret.daysLeft ?? 9999,
        });
      }
    }

    list.sort((a, b) => a.sortVal - b.sortVal);
    return { alerts: list, certCount: cCount, retireCount: rCount };
  }, [personnelRoster]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("Notification" in window) {
      setBrowserPerm(Notification.permission);
    }
    if (!loading && alerts.length > 0) {
      const dismissed = sessionStorage.getItem("kai_ibpr_toast_dismissed");
      if (!dismissed) {
        setToastVisible(true);
      }
    }
  }, [loading, alerts.length]);

  const requestBrowserNotif = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === "granted" && alerts.length > 0) {
      new Notification("Pengingat Aktif SDM & Sertifikasi KAI", {
        body: `${certCount} personel mendekati/lewat masa sertifikasi & ${retireCount} personel mendekati usia pensiun.`,
      });
    }
  };

  const visibleAlerts = useMemo(() => {
    if (filterTab === "cert") return alerts.filter((a) => a.kind === "cert");
    if (filterTab === "retire") return alerts.filter((a) => a.kind === "retire");
    return alerts;
  }, [alerts, filterTab]);

  return (
    <>
      <div className="relative">
        <button
          onClick={() => setDropdownOpen(!dropdownOpen)}
          className="relative flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          title="Pengingat Aktif Sertifikasi & Usia Pensiun"
        >
          <Bell className="h-4 w-4 text-amber-700" />
          <span className="hidden md:inline">Notifikasi</span>
          {alerts.length > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {alerts.length}
            </span>
          )}
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 top-11 z-50 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <BellRing className="h-4 w-4 text-amber-600" />
                <span className="text-xs font-bold text-slate-900">
                  Pengingat Aktif SDM ({alerts.length})
                </span>
              </div>
              <button
                onClick={() => setDropdownOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-[11px]">
              <div className="flex gap-1">
                <button
                  onClick={() => setFilterTab("all")}
                  className={`rounded-lg px-2 py-1 font-bold ${
                    filterTab === "all" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Semua ({alerts.length})
                </button>
                <button
                  onClick={() => setFilterTab("cert")}
                  className={`rounded-lg px-2 py-1 font-bold ${
                    filterTab === "cert" ? "bg-amber-600 text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Sertifikasi ({certCount})
                </button>
                <button
                  onClick={() => setFilterTab("retire")}
                  className={`rounded-lg px-2 py-1 font-bold ${
                    filterTab === "retire" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Pensiun ({retireCount})
                </button>
              </div>
              {browserPerm !== "granted" && (
                <button
                  onClick={requestBrowserNotif}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Push Browser
                </button>
              )}
            </div>

            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
              {visibleAlerts.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  Tidak ada pengingat aktif saat ini.
                </div>
              ) : (
                visibleAlerts.map((a) => (
                  <Link
                    key={a.id}
                    href="/personel"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-3 hover:bg-slate-50"
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        a.kind === "cert"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {a.kind === "cert" ? (
                        <Award className="h-4 w-4" />
                      ) : (
                        <CalendarClock className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-bold text-slate-900">
                          {a.nama} ({a.nipp})
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                            a.urgent === "red"
                              ? "bg-red-600"
                              : a.urgent === "orange"
                              ? "bg-orange-600"
                              : "bg-amber-600"
                          }`}
                        >
                          {a.badge}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-600">
                        {a.jabatan} &middot; {a.lokasi}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">{a.detail}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-right">
              <Link
                href="/"
                onClick={() => setDropdownOpen(false)}
                className="text-[11px] font-bold text-blue-600 hover:underline"
              >
                Lihat Ringkasan Lengkap di Dashboard &rarr;
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Floating Active Reminder Banner */}
      {toastVisible && alerts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-amber-300 bg-white p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <BellRing className="h-5 w-5 animate-pulse" />
            </div>
            <div className="flex-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-slate-900">Pengingat Aktif Personel</p>
                <button
                  onClick={() => {
                    setToastVisible(false);
                    sessionStorage.setItem("kai_ibpr_toast_dismissed", "1");
                  }}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-slate-600">
                Terdapat <b className="text-red-700">{certCount} pekerja</b> mendekati/lewat masa
                sertifikasi habis dan <b className="text-indigo-700">{retireCount} pekerja</b>{" "}
                mendekati usia pensiun (&le; 12 bulan).
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setToastVisible(false);
                    setDropdownOpen(true);
                  }}
                  className="rounded-lg bg-amber-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  Lihat Daftar ({alerts.length})
                </button>
                {browserPerm !== "granted" && (
                  <button
                    onClick={requestBrowserNotif}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Aktifkan Notif Browser
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
