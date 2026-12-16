export type UserRole = "operasi" | "jj" | "management";

export type AssetType = "stasiun" | "jpl" | "rumah_istirahat";

export type OwnershipType = "KAI" | "DJKA (BMN)" | "Pihak Luar" | "Belum Teridentifikasi";

export type CombinedRiskLevel = "KRITIS" | "TINGGI" | "WASPADA" | "AMAN";

export type IbprRiskLevel = "Rendah" | "Sedang" | "Tinggi" | "Ekstrem";

export type IbprStatus = "Open" | "In Progress" | "Closed";

export type PersonnelJabatan = "PJL" | "PPKA" | "Petugas Langsir" | string;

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
  guardStatus: string;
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
  kategori?: string;
  bahaya: string;
  potensiRisiko: string;
  dampak: string;
  pengendalianExisting: string;
  likelihood: number;
  severity: number;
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
  team?: "Operasi" | "JJ";
  tempatDilayani: number;
  shiftPerHari: number;
  orangPerShift: number;
  koefisien: number;
  indeks: number;
  kebutuhanHitungan: number;
  kebutuhanDitetapkan: number;
  organik: number;
  nonOrganik: number;
  jumlahEksisting: number;
  selisih: number;
  updatedAt?: string;
}

export interface TrainingHistoryItem {
  nama: string;
  jenis: "Mandatory" | "Non-Mandatory";
  tanggal: string;
  noSertifikat: string;
  validTo: string;
}

export interface TrainingScheduleItem {
  id: string;
  nipp: string;
  nama: string;
  jabatan: string;
  wilayah: string;
  namaPelatihan: string;
  kategori: "Mandatory" | "Non-Mandatory";
  jadwalTanggal: string;
  penyelenggara: string;
  prioritas: "Tinggi" | "Sedang" | "Normal";
  status: "Direncanakan" | "Terjadwal" | "Selesai";
  catatan?: string;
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
  posisiAsli?: string;
  personnelArea?: string;
  abbrOrg?: string;
  abbrKorsa?: string;
  korsaText?: string;
  pyGroup?: string;
  jobGroup?: string;
  empSubgroup?: string;
  unitCode?: string;
  statusKepegawaian: "Organik" | "Non Organik";
  tempatLahir?: string;
  tanggalLahir?: string;
  tmtBekerja?: string;
  tmtOrganik?: string;
  tmtJabatan?: string;
  tmtPensiun?: string;
  tahunPensiun?: string;
  ijazah?: string;
  jurusan?: string;
  tglLulus?: string;
  sekolah?: string;
  noTelepon?: string;
  alamat?: string;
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
  mutasiStatus?: "Mutasi/Rotasi" | "Baru" | "Tetap";
  mutasiKeterangan?: string;
  prevPosisi?: string;
  prevArea?: string;
  prevKedudukan?: string;
  mandatoryCount?: number;
  nonMandatoryCount?: number;
  recentTrainings?: TrainingHistoryItem[];
}

export type FacilityCategory =
  | "Griya Karya"
  | "Rumah Singgah"
  | "Alat Komunikasi"
  | "Safety";

export interface FacilityItem {
  id: string;
  kategori: FacilityCategory;
  nama: string;
  assetId?: string;
  lokasi: string;
  daop: string;
  jumlah: number;
  kondisi: "Baik" | "Rusak Ringan" | "Rusak Berat" | "Kurang";
  keterangan: string;
  ownership?: OwnershipType;
  lat?: number;
  lon?: number;
}

export interface TemuanStasiunItem {
  id: string;
  no: string;
  daop: string;
  qc: string;
  stasiunName: string;
  assetId: string;
  tanggalTemuan: string;
  kategori: string;
  temuan: string;
  tanggalTl: string;
  detailTl: string;
  linkDokumentasi: string;
  status: "OPEN" | "CLOSE";
  source?: string;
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
