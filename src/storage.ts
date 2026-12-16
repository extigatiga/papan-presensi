import type {
  AturanHariLibur,
  CadanganSebelumRestore,
  DataAplikasi,
  LiburKhususItem,
  MasukKhususItem,
  Pegawai,
  Pengaturan,
  StorageAdapter,
  ValidasiRestoreResult,
} from './types';
import {
  DEFAULT_HARI_LIBUR_MINGGUAN,
  isValidDateOnlyString,
  waktuSekarangWITA,
} from './waktu';

export const DATA_STORAGE_KEY = 'papan_kehadiran_pegawai_v1';
export const PRE_RESTORE_STORAGE_KEY = 'papan_kehadiran_sebelum_restore_v1';
const STORAGE_PROBE_KEY = 'papan_kehadiran_probe_v1';

export const DEFAULT_NAMA_PAPAN = 'Papan Kehadiran Pegawai';
const DEFAULT_KATEGORI_ABSEN = ['Tugas Luar', 'Cuti', 'Sakit'];
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function createDefaultData(): DataAplikasi {
  return {
    versi: 2,
    pegawai: [],
    kategoriAbsen: [...DEFAULT_KATEGORI_ABSEN],
    pengaturan: {
      namaPapan: DEFAULT_NAMA_PAPAN,
      judulLaporan: 'LAPORAN KEHADIRAN',
      tampilkanKategori: true,
      adminUser: '',
      adminPassHash: '',
      adminSalt: '',
      terakhirBackup: null,
      hariLiburMingguan: [...DEFAULT_HARI_LIBUR_MINGGUAN],
      liburKhusus: [],
      masukKhusus: [],
    },
  };
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `pgw-${Date.now().toString(36)}-${randomPart}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidIsoDateString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

export function validateAturanHariLibur(
  source: Record<string, unknown>,
  allowDefaultsWhenMissing: boolean
): { valid: true; aturan: AturanHariLibur } | { valid: false; error: string } {
  // 1. hariLiburMingguan
  let hariLiburMingguan: number[];
  if (source.hariLiburMingguan === undefined && allowDefaultsWhenMissing) {
    hariLiburMingguan = [...DEFAULT_HARI_LIBUR_MINGGUAN];
  } else {
    if (!Array.isArray(source.hariLiburMingguan)) {
      return {
        valid: false,
        error: 'Pengaturan "hariLiburMingguan" harus berupa array angka hari (0-6).',
      };
    }
    const seenDays = new Set<number>();
    hariLiburMingguan = [];
    for (let i = 0; i < source.hariLiburMingguan.length; i++) {
      const val = source.hariLiburMingguan[i];
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 6) {
        return {
          valid: false,
          error: `Nilai "hariLiburMingguan" ke-${i + 1} tidak valid (harus bilangan bulat 0 sampai 6).`,
        };
      }
      if (!seenDays.has(val)) {
        seenDays.add(val);
        hariLiburMingguan.push(val);
      }
    }
    hariLiburMingguan.sort((a, b) => a - b);
  }

  // 2. liburKhusus
  let liburKhusus: LiburKhususItem[];
  if (source.liburKhusus === undefined && allowDefaultsWhenMissing) {
    liburKhusus = [];
  } else {
    if (!Array.isArray(source.liburKhusus)) {
      return {
        valid: false,
        error: 'Pengaturan "liburKhusus" harus berupa array objek { tanggal, nama }.',
      };
    }
    const seenDates = new Set<string>();
    liburKhusus = [];
    for (let i = 0; i < source.liburKhusus.length; i++) {
      const item = source.liburKhusus[i];
      if (!isPlainObject(item)) {
        return { valid: false, error: `Data "liburKhusus" ke-${i + 1} bukan objek yang valid.` };
      }
      if (!isValidDateOnlyString(item.tanggal)) {
        return {
          valid: false,
          error: `Data "liburKhusus" ke-${i + 1} memiliki tanggal tidak valid (harus format YYYY-MM-DD).`,
        };
      }
      if (typeof item.nama !== 'string' || item.nama.trim().length === 0) {
        return {
          valid: false,
          error: `Data "liburKhusus" ke-${i + 1} harus memiliki nama libur yang tidak kosong.`,
        };
      }
      const tanggal = item.tanggal.trim();
      if (seenDates.has(tanggal)) {
        return {
          valid: false,
          error: `Terdapat tanggal ganda pada "liburKhusus" (${tanggal}).`,
        };
      }
      seenDates.add(tanggal);
      liburKhusus.push({ tanggal, nama: item.nama.trim() });
    }
    liburKhusus.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }

  // 3. masukKhusus
  let masukKhusus: MasukKhususItem[];
  if (source.masukKhusus === undefined && allowDefaultsWhenMissing) {
    masukKhusus = [];
  } else {
    if (!Array.isArray(source.masukKhusus)) {
      return {
        valid: false,
        error: 'Pengaturan "masukKhusus" harus berupa array objek { tanggal }.',
      };
    }
    const seenDates = new Set<string>();
    masukKhusus = [];
    for (let i = 0; i < source.masukKhusus.length; i++) {
      const item = source.masukKhusus[i];
      if (!isPlainObject(item)) {
        return { valid: false, error: `Data "masukKhusus" ke-${i + 1} bukan objek yang valid.` };
      }
      if (!isValidDateOnlyString(item.tanggal)) {
        return {
          valid: false,
          error: `Data "masukKhusus" ke-${i + 1} memiliki tanggal tidak valid (harus format YYYY-MM-DD).`,
        };
      }
      const tanggal = item.tanggal.trim();
      if (seenDates.has(tanggal)) {
        return {
          valid: false,
          error: `Terdapat tanggal ganda pada "masukKhusus" (${tanggal}).`,
        };
      }
      seenDates.add(tanggal);
      masukKhusus.push({ tanggal });
    }
    masukKhusus.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }

  return {
    valid: true,
    aturan: {
      hariLiburMingguan,
      liburKhusus,
      masukKhusus,
    },
  };
}

export function validateDataAplikasi(raw: unknown): ValidasiRestoreResult {
  if (!isPlainObject(raw)) {
    return { valid: false, error: 'Format file tidak valid: isi utama harus berupa objek JSON.' };
  }

  if (raw.versi !== 1 && raw.versi !== 2) {
    return {
      valid: false,
      error: `Versi data tidak didukung (ditemukan: ${String(raw.versi ?? 'kosong')}, diharapkan: 1 atau 2).`,
    };
  }

  const isV1 = raw.versi === 1;

  if (!Array.isArray(raw.pegawai)) {
    return { valid: false, error: 'Format tidak valid: daftar "pegawai" harus berupa array.' };
  }

  const pegawaiBersih: Pegawai[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.pegawai.length; i++) {
    const item = raw.pegawai[i];
    if (!isPlainObject(item)) {
      return { valid: false, error: `Data pegawai ke-${i + 1} bukan objek yang valid.` };
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0) {
      return { valid: false, error: `Data pegawai ke-${i + 1} memiliki "id" yang tidak valid.` };
    }
    if (seenIds.has(item.id)) {
      return { valid: false, error: `Terdapat ID pegawai duplikat pada baris ke-${i + 1}.` };
    }
    if (typeof item.nama !== 'string') {
      return { valid: false, error: `Data pegawai ke-${i + 1} memiliki "nama" yang bukan teks.` };
    }
    if (typeof item.divisi !== 'string') {
      return { valid: false, error: `Data pegawai ke-${i + 1} memiliki "divisi" yang bukan teks.` };
    }
    if (typeof item.hadir !== 'boolean') {
      return { valid: false, error: `Data pegawai ke-${i + 1} memiliki status "hadir" yang bukan boolean.` };
    }
    if (item.kategori !== null && typeof item.kategori !== 'string') {
      return {
        valid: false,
        error: `Data pegawai ke-${i + 1} memiliki "kategori" yang bukan teks atau null.`,
      };
    }

    let tanggalAwal: string | null = null;
    if (item.tanggalAwal !== undefined && item.tanggalAwal !== null && item.tanggalAwal !== '') {
      if (!isValidDateOnlyString(item.tanggalAwal)) {
        return {
          valid: false,
          error: `Data pegawai ke-${i + 1} memiliki "tanggalAwal" tidak valid (harus format YYYY-MM-DD).`,
        };
      }
      tanggalAwal = item.tanggalAwal.trim();
    }

    let tanggalAkhir: string | null = null;
    if (item.tanggalAkhir !== undefined && item.tanggalAkhir !== null && item.tanggalAkhir !== '') {
      if (!isValidDateOnlyString(item.tanggalAkhir)) {
        return {
          valid: false,
          error: `Data pegawai ke-${i + 1} memiliki "tanggalAkhir" tidak valid (harus format YYYY-MM-DD).`,
        };
      }
      tanggalAkhir = item.tanggalAkhir.trim();
    }

    if (typeof item.keterangan !== 'string') {
      return {
        valid: false,
        error: `Data pegawai ke-${i + 1} memiliki "keterangan" yang bukan teks.`,
      };
    }
    if (!isValidIsoDateString(item.diperbaruiPada)) {
      return {
        valid: false,
        error: `Data pegawai ke-${i + 1} memiliki tanggal "diperbaruiPada" yang tidak valid.`,
      };
    }

    seenIds.add(item.id);
    pegawaiBersih.push({
      id: item.id.trim(),
      nama: item.nama,
      divisi: item.divisi,
      hadir: item.hadir,
      kategori: item.kategori === null || item.kategori.trim() === '' ? null : item.kategori.trim(),
      tanggalAwal,
      tanggalAkhir,
      keterangan: item.keterangan,
      diperbaruiPada: item.diperbaruiPada,
    });
  }

  if (!Array.isArray(raw.kategoriAbsen)) {
    return {
      valid: false,
      error: 'Format tidak valid: "kategoriAbsen" harus berupa array teks.',
    };
  }

  const kategoriBersih: string[] = [];
  const seenKategori = new Set<string>();
  for (let i = 0; i < raw.kategoriAbsen.length; i++) {
    const kat = raw.kategoriAbsen[i];
    if (typeof kat !== 'string' || kat.trim().length === 0) {
      return {
        valid: false,
        error: `Kategori absen ke-${i + 1} harus berupa teks yang tidak kosong.`,
      };
    }
    const trimmed = kat.trim();
    const key = trimmed.toLowerCase();
    if (!seenKategori.has(key)) {
      seenKategori.add(key);
      kategoriBersih.push(trimmed);
    }
  }

  if (!isPlainObject(raw.pengaturan)) {
    return { valid: false, error: 'Format tidak valid: "pengaturan" harus berupa objek.' };
  }

  const p = raw.pengaturan;
  if (typeof p.judulLaporan !== 'string') {
    return { valid: false, error: 'Pengaturan "judulLaporan" harus berupa teks.' };
  }
  if (typeof p.adminUser !== 'string') {
    return { valid: false, error: 'Pengaturan "adminUser" harus berupa teks.' };
  }
  if (typeof p.adminPassHash !== 'string') {
    return { valid: false, error: 'Pengaturan "adminPassHash" harus berupa teks.' };
  }
  if (typeof p.adminSalt !== 'string') {
    return { valid: false, error: 'Pengaturan "adminSalt" harus berupa teks.' };
  }
  if (p.terakhirBackup !== null && !isValidIsoDateString(p.terakhirBackup)) {
    return {
      valid: false,
      error: 'Pengaturan "terakhirBackup" harus berupa tanggal ISO yang valid atau null.',
    };
  }

  if (p.namaPapan !== undefined && typeof p.namaPapan !== 'string') {
    return { valid: false, error: 'Pengaturan "namaPapan" harus berupa teks.' };
  }

  if (p.tampilkanKategori !== undefined && typeof p.tampilkanKategori !== 'boolean') {
    return {
      valid: false,
      error: 'Pengaturan "tampilkanKategori" harus berupa boolean (true/false).',
    };
  }

  const holidayCheck = validateAturanHariLibur(p, isV1);
  if (!holidayCheck.valid) {
    return { valid: false, error: holidayCheck.error };
  }

  const pengaturanBersih: Pengaturan = {
    namaPapan:
      typeof p.namaPapan === 'string' && p.namaPapan.trim()
        ? p.namaPapan.trim()
        : DEFAULT_NAMA_PAPAN,
    judulLaporan: p.judulLaporan.trim() || 'LAPORAN KEHADIRAN',
    tampilkanKategori: p.tampilkanKategori === undefined ? true : p.tampilkanKategori,
    adminUser: p.adminUser,
    adminPassHash: p.adminPassHash,
    adminSalt: p.adminSalt,
    terakhirBackup: p.terakhirBackup,
    hariLiburMingguan: holidayCheck.aturan.hariLiburMingguan,
    liburKhusus: holidayCheck.aturan.liburKhusus,
    masukKhusus: holidayCheck.aturan.masukKhusus,
  };

  return {
    valid: true,
    migratedFromV1: isV1,
    data: {
      versi: 2,
      pegawai: pegawaiBersih,
      kategoriAbsen: kategoriBersih,
      pengaturan: pengaturanBersih,
    },
  };
}

export function checkLocalStorageAvailability(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return false;
    }
    window.localStorage.setItem(STORAGE_PROBE_KEY, '1');
    window.localStorage.removeItem(STORAGE_PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

export const localStorageAdapter: StorageAdapter = {
  isAvailable: checkLocalStorageAvailability,

  loadData() {
    try {
      const raw = window.localStorage.getItem(DATA_STORAGE_KEY);
      if (raw === null) {
        return { data: createDefaultData(), error: null, corrupted: false };
      }
      const parsed: unknown = JSON.parse(raw);
      const validated = validateDataAplikasi(parsed);
      if (!validated.valid) {
        return {
          data: createDefaultData(),
          error: `Data tersimpan rusak atau tidak sesuai struktur: ${validated.error}`,
          corrupted: true,
        };
      }
      // Migrasi otomatis data versi 1 ke versi 2 di localStorage
      if (validated.migratedFromV1) {
        try {
          window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(validated.data));
        } catch {
          // Abaikan jika gagal menulis ulang migrasi
        }
      }
      return { data: validated.data, error: null, corrupted: false };
    } catch {
      return {
        data: createDefaultData(),
        error:
          'Tidak dapat membaca penyimpanan lokal (localStorage). Perubahan hanya bertahan selama halaman terbuka.',
        corrupted: false,
      };
    }
  },

  saveData(data: DataAplikasi) {
    try {
      window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
      return { ok: true, error: null };
    } catch {
      return {
        ok: false,
        error:
          'Gagal menyimpan data ke localStorage. Periksa izin penyimpanan browser atau kapasitas memori.',
      };
    }
  },

  loadPreRestoreBackup(): CadanganSebelumRestore | null {
    try {
      const raw = window.localStorage.getItem(PRE_RESTORE_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isPlainObject(parsed) || !isValidIsoDateString(parsed.disimpanPada)) {
        return null;
      }
      const validated = validateDataAplikasi(parsed.data);
      if (!validated.valid) {
        return null;
      }
      return {
        disimpanPada: parsed.disimpanPada,
        data: validated.data,
      };
    } catch {
      return null;
    }
  },

  savePreRestoreBackup(data: DataAplikasi) {
    try {
      const payload: CadanganSebelumRestore = {
        disimpanPada: new Date().toISOString(),
        data,
      };
      window.localStorage.setItem(PRE_RESTORE_STORAGE_KEY, JSON.stringify(payload));
      return { ok: true, error: null };
    } catch {
      return {
        ok: false,
        error: 'Gagal menyimpan cadangan sebelum restore ke localStorage.',
      };
    }
  },

  clearPreRestoreBackup() {
    try {
      window.localStorage.removeItem(PRE_RESTORE_STORAGE_KEY);
    } catch {
      // Abaikan jika penyimpanan tidak tersedia
    }
  },
};

export function getBackupStatus(terakhirBackup: string | null): {
  perluBackup: boolean;
  belumPernah: boolean;
  hariSejakBackup: number | null;
} {
  if (!terakhirBackup) {
    return { perluBackup: true, belumPernah: true, hariSejakBackup: null };
  }
  const timestamp = Date.parse(terakhirBackup);
  if (Number.isNaN(timestamp)) {
    return { perluBackup: true, belumPernah: true, hariSejakBackup: null };
  }
  const diffMs = Math.max(0, Date.now() - timestamp);
  const hari = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  return {
    perluBackup: diffMs > SEVEN_DAYS_MS,
    belumPernah: false,
    hariSejakBackup: hari,
  };
}

export function buildBackupFilename(date: Date = new Date()): string {
  const { tanggal } = waktuSekarangWITA(date);
  return `backup-papan-kehadiran-${tanggal}.json`;
}
