import type {
  AnyAsset,
  CombinedRiskAssessment,
  IbprItem,
  IbprRiskLevel,
  PersonnelJabatan,
  PersonnelNeed,
} from "@/types/ibpr";

export function classifyIbprScore(score: number): IbprRiskLevel {
  if (score >= 16) return "Ekstrem";
  if (score >= 10) return "Tinggi";
  if (score >= 5) return "Sedang";
  return "Rendah";
}

export const DEFAULT_SDM_PARAMS: Record<
  PersonnelJabatan,
  { shiftPerHari: number; orangPerShift: number; koefisien: number; indeks: number }
> = {
  PJL: {
    shiftPerHari: 3,
    orangPerShift: 1,
    koefisien: 1.2126245847,
    indeks: 1.04,
  },
  PPKA: {
    shiftPerHari: 4,
    orangPerShift: 1,
    koefisien: 1.228956229,
    indeks: 1.0416666667,
  },
  "Petugas Langsir": {
    shiftPerHari: 3,
    orangPerShift: 1,
    koefisien: 1.2126245847,
    indeks: 1.04,
  },
};

export function calcPersonnelNeed(input: {
  tempatDilayani: number;
  shiftPerHari: number;
  orangPerShift: number;
  koefisien: number;
  indeks: number;
  kebutuhanDitetapkan?: number;
  organik: number;
  nonOrganik: number;
}) {
  const hitungan =
    input.tempatDilayani *
    input.shiftPerHari *
    input.orangPerShift *
    input.koefisien *
    input.indeks;
  const ditetapkan =
    input.kebutuhanDitetapkan !== undefined && input.kebutuhanDitetapkan > 0
      ? input.kebutuhanDitetapkan
      : Math.max(1, Math.round(hitungan));
  const organik = Math.max(0, input.organik);
  const nonOrganik = Math.max(0, input.nonOrganik);
  const jumlahEksisting = organik + nonOrganik;
  const selisih = jumlahEksisting - ditetapkan;
  return {
    kebutuhanHitungan: Number(hitungan.toFixed(2)),
    kebutuhanDitetapkan: ditetapkan,
    organik,
    nonOrganik,
    jumlahEksisting,
    selisih,
  };
}

export function computeCombinedRisk(
  asset: AnyAsset,
  ibprList: IbprItem[],
  needsList: PersonnelNeed[]
): CombinedRiskAssessment {
  const activeIbpr = ibprList.filter((i) => i.status !== "Closed");
  const maxScore = activeIbpr.reduce((m, i) => Math.max(m, i.riskScore || 0), 0);
  const maxLevel: IbprRiskLevel | "Belum Ada" =
    activeIbpr.length > 0 ? classifyIbprScore(maxScore) : "Belum Ada";

  const shortageTotal = needsList.reduce((sum, n) => sum + (n.selisih < 0 ? Math.abs(n.selisih) : 0), 0);
  const isUnattendedJpl =
    asset.type === "jpl" && asset.guardStatus.toLowerCase().includes("tidak dijaga");

  // Combined index: High IBPR + Personnel shortage => KRITIS (Merah)
  if (maxLevel === "Ekstrem" || (maxLevel === "Tinggi" && (shortageTotal > 0 || isUnattendedJpl))) {
    const reasons: string[] = [];
    if (maxLevel === "Ekstrem") reasons.push(`IBPR Ekstrem (skor ${maxScore})`);
    if (maxLevel === "Tinggi") reasons.push(`IBPR Tinggi (skor ${maxScore})`);
    if (shortageTotal > 0) reasons.push(`Kekurangan ${shortageTotal} personel`);
    if (isUnattendedJpl) reasons.push("JPL Tidak Dijaga");

    return {
      level: "KRITIS",
      color: "#dc2626",
      bgClass: "bg-red-100 dark:bg-red-950/60",
      textClass: "text-red-700 dark:text-red-300",
      borderClass: "border-red-300 dark:border-red-800",
      maxIbprScore: maxScore,
      maxIbprLevel: maxLevel,
      openIbprCount: activeIbpr.length,
      shortageTotal,
      reason: reasons.join(" + "),
    };
  }

  if (maxLevel === "Tinggi" || (maxLevel === "Sedang" && (shortageTotal > 0 || isUnattendedJpl))) {
    const reasons: string[] = [];
    reasons.push(`IBPR ${maxLevel} (skor ${maxScore})`);
    if (shortageTotal > 0) reasons.push(`Kekurangan ${shortageTotal} personel`);
    if (isUnattendedJpl) reasons.push("JPL Tidak Dijaga");

    return {
      level: "TINGGI",
      color: "#ea580c",
      bgClass: "bg-orange-100 dark:bg-orange-950/60",
      textClass: "text-orange-700 dark:text-orange-300",
      borderClass: "border-orange-300 dark:border-orange-800",
      maxIbprScore: maxScore,
      maxIbprLevel: maxLevel,
      openIbprCount: activeIbpr.length,
      shortageTotal,
      reason: reasons.join(" + "),
    };
  }

  if (maxLevel === "Sedang" || shortageTotal > 0 || isUnattendedJpl) {
    const reasons: string[] = [];
    if (maxLevel === "Sedang") reasons.push(`IBPR Sedang (skor ${maxScore})`);
    if (shortageTotal > 0) reasons.push(`Kekurangan ${shortageTotal} personel`);
    if (isUnattendedJpl) reasons.push("JPL Tidak Dijaga");

    return {
      level: "WASPADA",
      color: "#eab308",
      bgClass: "bg-amber-100 dark:bg-amber-950/60",
      textClass: "text-amber-800 dark:text-amber-300",
      borderClass: "border-amber-300 dark:border-amber-800",
      maxIbprScore: maxScore,
      maxIbprLevel: maxLevel,
      openIbprCount: activeIbpr.length,
      shortageTotal,
      reason: reasons.join(" + "),
    };
  }

  return {
    level: "AMAN",
    color: "#16a34a",
    bgClass: "bg-emerald-100 dark:bg-emerald-950/60",
    textClass: "text-emerald-700 dark:text-emerald-300",
    borderClass: "border-emerald-300 dark:border-emerald-800",
    maxIbprScore: maxScore,
    maxIbprLevel: maxLevel,
    openIbprCount: activeIbpr.length,
    shortageTotal,
    reason: activeIbpr.length > 0 ? `IBPR Rendah (skor ${maxScore}) & Personel Cukup` : "Tidak ada temuan kritis / Personel cukup",
  };
}

export function normalizeDaop(raw: string | undefined | null): string {
  if (!raw) return "LAINNYA";
  const u = raw.toUpperCase().replace(/\s+/g, " ").trim();
  if (u.includes("DAOP 1") || u.includes("DAOP I ")) return "DAOP 1 JAKARTA";
  if (u.includes("DAOP 2") || u.includes("DAOP II")) return "DAOP 2 BANDUNG";
  if (u.includes("DAOP 3") || u.includes("DAOP III")) return "DAOP 3 CIREBON";
  if (u.includes("DAOP 4") || u.includes("DAOP IV")) return "DAOP 4 SEMARANG";
  if (u.includes("DAOP 5") || u.includes("DAOP V")) return "DAOP 5 PURWOKERTO";
  if (u.includes("DAOP 6") || u.includes("DAOP VI")) return "DAOP 6 YOGYAKARTA";
  if (u.includes("DAOP 7") || u.includes("DAOP VII")) return "DAOP 7 MADIUN";
  if (u.includes("DAOP 8") || u.includes("DAOP VIII")) return "DAOP 8 SURABAYA";
  if (u.includes("DAOP 9") || u.includes("DAOP IX")) return "DAOP 9 JEMBER";
  if (u.includes("DIVRE 1") || u.includes("DIVRE I ") || u.endsWith("DIVRE I")) return "DIVRE I SUMATERA UTARA";
  if (u.includes("DIVRE 2") || u.includes("DIVRE II")) return "DIVRE II SUMATERA BARAT";
  if (u.includes("DIVRE 3") || u.includes("DIVRE III")) return "DIVRE III PALEMBANG";
  if (u.includes("DIVRE 4") || u.includes("DIVRE IV")) return "DIVRE IV TANJUNGKARANG";
  return u;
}
