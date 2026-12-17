export interface Pegawai {
  id: string;
  nama: string;
  divisi: string;
  hadir: boolean;
  kategori: string | null;
  tanggalAwal: string | null;
  tanggalAkhir: string | null;
  keterangan: string;
  diperbaruiPada: string;
}

export interface LiburKhususItem {
  tanggal: string; // YYYY-MM-DD
  nama: string;
}

export interface MasukKhususItem {
  tanggal: string; // YYYY-MM-DD
}

export interface AturanHariLibur {
  hariLiburMingguan: number[]; // 0 = Minggu .. 6 = Sabtu
  liburKhusus: LiburKhususItem[];
  masukKhusus: MasukKhususItem[];
}

export interface StatusHariResult {
  libur: boolean;
  alasan: string | null;
}

export interface Pengaturan extends AturanHariLibur {
  namaPapan: string;
  judulLaporan: string;
  tampilkanKategori: boolean;
  adminUser: string;
  adminPassHash: string;
  adminSalt: string;
  terakhirBackup: string | null;
}

export interface DataAplikasi {
  versi: 2;
  pegawai: Pegawai[];
  kategoriAbsen: string[];
  pengaturan: Pengaturan;
}

export interface CadanganSebelumRestore {
  disimpanPada: string;
  data: DataAplikasi;
}

export interface StorageAdapter {
  isAvailable: () => boolean;
  loadData: () => { data: DataAplikasi; error: string | null; corrupted: boolean };
  saveData: (data: DataAplikasi) => { ok: boolean; error: string | null };
  loadPreRestoreBackup: () => CadanganSebelumRestore | null;
  savePreRestoreBackup: (data: DataAplikasi) => { ok: boolean; error: string | null };
  clearPreRestoreBackup: () => void;
}

export type ValidasiRestoreResult =
  | { valid: true; data: DataAplikasi; migratedFromV1?: boolean }
  | { valid: false; error: string };

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  text: string;
}

export interface PegawaiPublik {
  nama: string;
  divisi: string;
  hadir: boolean;
  kategori: string | null;
  absenSampai?: string | null;
}

export interface SnapshotPublikPayload extends AturanHariLibur {
  namaPapan: string;
  judul: string;
  tampilkanKategori: boolean;
  pegawai: PegawaiPublik[];
}

export interface SnapshotPublik extends SnapshotPublikPayload {
  versi: number;
  zonaWaktu: 'Asia/Makassar';
  diperbaruiPada: string | null;
}

export interface StatusPublikasi {
  terakhirDipublikasikan: string | null;
  hashTerakhir: string | null;
}

export interface StatusSinkronAdmin {
  terakhirDisimpan: string | null;
  hashTerakhir: string | null;
}

export interface DataAdminCloud {
  versi: 2;
  disimpanPada?: string | null;
  pegawai: Pegawai[];
  kategoriAbsen: string[];
  pengaturan: {
    namaPapan: string;
    judulLaporan: string;
    tampilkanKategori: boolean;
    hariLiburMingguan: number[];
    liburKhusus: LiburKhususItem[];
    masukKhusus: MasukKhususItem[];
  };
}

export interface KonfigurasiAppsScript {
  alamatSkrip: string;
  kunciRahasia: string;
}

export type AdminTab =
  | 'pegawai'
  | 'pratinjau'
  | 'laporan'
  | 'publikasikan'
  | 'libur'
  | 'kategori'
  | 'backup'
  | 'pengaturan';
