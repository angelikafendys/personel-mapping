export type UserRole = "operasi" | "jj" | "management";

export type AssetType = "stasiun" | "jpl" | "rumah_istirahat";

export type OwnershipType = "KAI" | "DJKA (BMN)" | "Pihak Luar" | "Belum Teridentifikasi";

export type CombinedRiskLevel = "KRITIS" | "TINGGI" | "WASPADA" | "AMAN";

export type IbprRiskLevel = "Rendah" | "Sedang" | "Tinggi" | "Ekstrem";

export type IbprStatus = "Open" | "In Progress" | "Closed";

export type PersonnelJabatan = "PJL" | "PPKA" | "Petugas Langsir";

export interface JalurRel {
  id: string;
  lintas: string;
  petak1: string;
  petak2: string;
  kmStart: string;
  kmEnd: string;
  daop: string;
  wilker: string;
  status: string;
  jmlRel: number;
  tqi: string;
  coords: [[number, number], [number, number]];
}

export interface StationAsset {
  id: string;
  type: "stasiun";
  code: string;
  name: string;
  daop: string;
  kelas: string;
  status: string;
  persinyalan: string;
  kabkot: string;
  provinsi: string;
  jmlPpkaExisting: number;
  ownership: OwnershipType;
  lat: number;
  lon: number;
}

export interface JplAsset {
  id: string;
  type: "jpl";
  noJpl: string;
  name: string;
  daop: string;
  remark: string;
  kabkot: string;
  provinsi: string;
  ownership: OwnershipType;
  guardStatus: string; // Dijaga JJ | Dijaga OP | Dijaga Pihak Luar | Tidak Dijaga
  km: string;
  petak: string;
  lat: number;
  lon: number;
}

export interface RumahIstirahatAsset {
  id: string;
  type: "rumah_istirahat";
  name: string;
  category: "Griya Karya" | "Rumah Singgah";
  lokasi: string;
  alamat: string;
  daop: string;
  ownership: OwnershipType;
  lat: number;
  lon: number;
}

export type AnyAsset = StationAsset | JplAsset | RumahIstirahatAsset;

export interface JplSummaryRow {
  daop: string;
  dijagaJJ: number;
  dijagaOP: number;
  dijagaPihakLuar: number;
  tidakDijaga: number;
  totalResmi: number;
  milikDJKA: number;
  milikKAI: number;
}

export interface IbprItem {
  id: string;
  assetId: string;
  assetName?: string;
  assetType: AssetType;
  lokasi: string;
  daop: string;
  kategori?: string; // UA / UC / Operasi / Prasarana
  bahaya: string; // Unsafe Action / Unsafe Condition
  potensiRisiko: string;
  dampak: string;
  pengendalianExisting: string;
  likelihood: number; // 1-5
  severity: number; // 1-5
  riskScore: number;
  tingkatRisiko: IbprRiskLevel;
  rencanaMitigasi: string;
  pic: string;
  deadline: string;
  status: IbprStatus;
  source?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface PersonnelNeed {
  id: string;
  assetId: string;
  assetName: string;
  assetType: AssetType;
  daop: string;
  jabatan: PersonnelJabatan;
  tempatDilayani: number; // c
  shiftPerHari: number; // d
  orangPerShift: number; // e
  koefisien: number; // f
  indeks: number; // g
  kebutuhanHitungan: number; // c * d * e * f * g
  kebutuhanDitetapkan: number; // rounded / manual target
  organik: number;
  nonOrganik: number;
  jumlahEksisting: number; // organik + nonOrganik
  selisih: number; // jumlahEksisting - kebutuhanDitetapkan
  updatedAt?: string;
}

export interface PersonnelRecord {
  id: string;
  nipp: string;
  nama: string;
  jabatan: PersonnelJabatan;
  assetId: string;
  lokasi: string;
  wilayah: string;
  kedudukan?: string;
  pyGroup?: string;
  unitCode?: string;
  statusKepegawaian: "Organik" | "Non Organik";
  tmtBekerja?: string;
  tmtJabatan?: string;
  tmtPensiun?: string;
  tahunPensiun?: string;
  ijazah?: string;
  noSertifikat: string;
  masaBerlakuSertifikat: string;
  sertifikasiDimiliki?: string;
  sertifikasiStandar?: string;
  kesesuaianSertifikasi?: string;
  statusSertifikasi: "Valid" | "Hampir Habis" | "Expired" | "Belum Ada";
  pengajuanSelanjutnya?: string;
  noSertifikatPemeriksa?: string;
  masaBerlakuPemeriksa?: string;
  noSertifikatPerawat?: string;
  masaBerlakuPerawat?: string;
  noSertifikatAsp?: string;
  masaBerlakuAsp?: string;
  noSertifikatDjka2?: string;
  masaBerlakuDjka2?: string;
  statusAktif: "Aktif" | "Cuti" | "Diklat" | "Non Aktif";
}

export interface CombinedRiskAssessment {
  level: CombinedRiskLevel;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  maxIbprScore: number;
  maxIbprLevel: IbprRiskLevel | "Belum Ada";
  openIbprCount: number;
  shortageTotal: number;
  reason: string;
}

export interface UserSession {
  username: string;
  displayName: string;
  role: UserRole;
  unit: string;
}
