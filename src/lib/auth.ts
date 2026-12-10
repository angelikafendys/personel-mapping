import crypto from "crypto";
import type { UserRole, UserSession } from "@/types/ibpr";

export const SESSION_COOKIE_NAME = "ibpr_session";

const AUTH_SECRET =
  process.env.AUTH_SECRET || "kai-ibpr-mapping-secret-2026-change-in-prod";

export interface AccountDef extends UserSession {
  password: string;
}

export const ACCOUNTS: AccountDef[] = [
  {
    username: process.env.USER_OPERASI || "operasi",
    password: process.env.PASS_OPERASI || "operasi123",
    displayName: "Unit Operasi (OP)",
    role: "operasi",
    unit: "Operasi Perjalanan Kereta Api",
  },
  {
    username: process.env.USER_JJ || "jj",
    password: process.env.PASS_JJ || "jj123",
    displayName: "Unit Jalan Rel & Jembatan (JJ)",
    role: "jj",
    unit: "Prasarana Jalan Rel & Jembatan",
  },
  {
    username: process.env.USER_MGMT || "management",
    password: process.env.PASS_MGMT || "mgmt123",
    displayName: "Management & Monitoring",
    role: "management",
    unit: "Manajemen Eksekutif / Pengawasan",
  },
];

export function authenticateCredentials(
  username: string,
  password: string
): UserSession | null {
  const cleanUser = username.trim().toLowerCase();
  const found = ACCOUNTS.find(
    (a) => a.username.toLowerCase() === cleanUser && a.password === password
  );
  if (!found) return null;
  return {
    username: found.username,
    displayName: found.displayName,
    role: found.role,
    unit: found.unit,
  };
}

export function signSession(session: UserSession): string {
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySession(token: string | undefined | null): UserSession | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!decoded?.username || !decoded?.role) return null;
    return decoded as UserSession;
  } catch {
    return null;
  }
}

export const ROLE_PERMISSIONS: Record<
  UserRole,
  {
    label: string;
    badgeColor: string;
    canEditAll: boolean;
    canApproveStatus: boolean;
    canConfigSheets: boolean;
    description: string;
  }
> = {
  operasi: {
    label: "Operasi",
    badgeColor: "bg-blue-600 text-white",
    canEditAll: false,
    canApproveStatus: false,
    canConfigSheets: false,
    description:
      "Kelola IBPR & Personel (PPKA, Petugas Langsir, PJL Operasi) di Stasiun & JPL Operasi.",
  },
  jj: {
    label: "Jalan Rel & Jembatan (JJ)",
    badgeColor: "bg-amber-600 text-white",
    canEditAll: false,
    canApproveStatus: false,
    canConfigSheets: false,
    description:
      "Kelola IBPR & Personel (PJL JJ) di JPL Jalan Rel, Jalur Rel, serta Rumah Istirahat.",
  },
  management: {
    label: "Management",
    badgeColor: "bg-emerald-700 text-white",
    canEditAll: true,
    canApproveStatus: true,
    canConfigSheets: true,
    description:
      "Akses penuh seluruh wilayah & unit, persetujuan status mitigasi IBPR, dan konfigurasi Google Sheets.",
  },
};
