"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldCheck, Train, User } from "lucide-react";
import { useAppData } from "@/context/AppDataContext";

const ROLE_PRESETS = [
  {
    role: "operasi",
    label: "Operasi (OP)",
    username: "operasi",
    pass: "operasi123",
    desc: "Kelola IBPR & Personel Stasiun, PPKA, Petugas Langsir, dan JPL Operasi.",
    color: "border-blue-200 bg-blue-50/70 hover:border-blue-400 text-blue-900",
    badge: "bg-blue-600 text-white",
  },
  {
    role: "jj",
    label: "Jalan Rel & Jembatan (JJ)",
    username: "jj",
    pass: "jj123",
    desc: "Kelola IBPR & Personel JPL JJ, PJL, Jalur Rel, dan Rumah Istirahat.",
    color: "border-amber-200 bg-amber-50/70 hover:border-amber-400 text-amber-950",
    badge: "bg-amber-600 text-white",
  },
  {
    role: "management",
    label: "Management",
    username: "management",
    pass: "mgmt123",
    desc: "Akses penuh seluruh Daop/Divre, approval IBPR, dan konfigurasi Google Sheets.",
    color: "border-emerald-200 bg-emerald-50/70 hover:border-emerald-400 text-emerald-950",
    badge: "bg-emerald-700 text-white",
  },
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAppData();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Login gagal.");
        setSubmitting(false);
        return;
      }
      await refreshUser();
      const next = searchParams.get("next") || "/";
      router.push(next);
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan saat login.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl md:grid-cols-2">
        {/* Left Info Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-blue-800 to-indigo-900 p-8 text-white">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white/10 px-3.5 py-2 backdrop-blur">
              <Train className="h-6 w-6 text-amber-300" />
              <span className="text-sm font-bold tracking-wide">IBPR &amp; SDM MAPPING</span>
            </div>
            <h1 className="mt-6 text-2xl font-bold leading-snug">
              Sistem Integrasi Pemetaan IBPR, Aset Prasarana &amp; Personel
            </h1>
            <p className="mt-3 text-sm text-blue-100/85">
              Monitoring lokasi Stasiun, JPL (KAI &amp; DJKA), Rumah Istirahat, Jalur Rel,
              serta analisis risiko gabungan dengan ketersediaan personel PJL, PPKA, dan Petugas Langsir.
            </p>
          </div>

          <div className="mt-8 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Pilih Cepat Akun Role (Demo / Default):
            </p>
            {ROLE_PRESETS.map((preset) => (
              <button
                key={preset.role}
                type="button"
                onClick={() => {
                  setUsername(preset.username);
                  setPassword(preset.pass);
                  setError("");
                }}
                className="w-full rounded-xl border border-white/15 bg-white/10 p-3 text-left transition hover:bg-white/20"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{preset.label}</span>
                  <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-mono text-blue-100">
                    {preset.username} / {preset.pass}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-blue-100/80">{preset.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Right Form */}
        <div className="flex flex-col justify-center p-8 sm:p-10">
          <div className="flex items-center gap-2 text-blue-700">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">Autentikasi Role</span>
          </div>
          <h2 className="mt-2 text-2xl font-bold text-slate-900">Masuk ke Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">
            Gunakan akun sesuai unit kerja Anda: <b>Operasi</b>, <b>JJ</b>, atau <b>Management</b>.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Username
              </label>
              <div className="relative mt-1.5">
                <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="operasi / jj / management"
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-50"
            >
              {submitting ? "Memproses..." : "Masuk Aplikasi"}
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-500">
            Klik salah satu kartu role di sebelah kiri untuk mengisi username &amp; password secara otomatis.
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-slate-900 text-white">Memuat...</div>}>
      <LoginForm />
    </Suspense>
  );
}
