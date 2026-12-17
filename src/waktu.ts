import type { AturanHariLibur, StatusHariResult } from './types';

export const ZONA_WAKTU_WITA = 'Asia/Makassar';
export const DEFAULT_HARI_LIBUR_MINGGUAN: readonly number[] = [0, 6];

export const NAMA_HARI_INDONESIA = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const BULAN_PENDEK_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export interface InfoWaktuWITA {
  tanggal: string; // YYYY-MM-DD (zona Asia/Makassar)
  namaHari: string; // Contoh: 'Rabu'
  hariKe: number; // 0 = Minggu .. 6 = Sabtu
  jam: string; // Contoh: '08.00'
  teksTanggal: string; // Contoh: 'Rabu, 16 Desember 2026'
  teksLengkap: string; // Contoh: 'Rabu, 16 Desember 2026 | 08.00 WITA'
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function isValidDateOnlyString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Memformat string tanggal ISO ('YYYY-MM-DD') menjadi 'DD / MM / YYYY'.
 */
export function formatTanggalDMY(isoDate: string | null | undefined, compact = false): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return '';
  const [, year, month, day] = match;
  return compact ? `${day}/${month}/${year}` : `${day} / ${month} / ${year}`;
}

/**
 * Mengurai teks berformat DD/MM/YYYY (atau DD / MM / YYYY atau DD-MM-YYYY)
 * menjadi string ISO 'YYYY-MM-DD' yang valid, atau null jika tidak valid.
 */
export function parseTanggalDMY(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let dayStr: string;
  let monthStr: string;
  let yearStr: string;

  const sepMatch = /^(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{4})$/.exec(trimmed);
  if (sepMatch) {
    dayStr = sepMatch[1].padStart(2, '0');
    monthStr = sepMatch[2].padStart(2, '0');
    yearStr = sepMatch[3];
  } else {
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length !== 8) return null;
    dayStr = digitsOnly.slice(0, 2);
    monthStr = digitsOnly.slice(2, 4);
    yearStr = digitsOnly.slice(4, 8);
  }

  const iso = `${yearStr}-${monthStr}-${dayStr}`;
  return isValidDateOnlyString(iso) ? iso : null;
}

/**
 * Menghitung hari dalam seminggu (0 = Minggu .. 6 = Sabtu) langsung dari
 * string tanggal 'YYYY-MM-DD' menggunakan kalender UTC sehingga tidak
 * terpengaruh zona waktu perangkat.
 */
export function hariDariTanggal(tanggalISO: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggalISO.trim());
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function waktuSekarangWITA(date: Date = new Date()): InfoWaktuWITA {
  const isoParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_WAKTU_WITA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const isoYear = isoParts.find((p) => p.type === 'year')?.value ?? '2026';
  const isoMonth = isoParts.find((p) => p.type === 'month')?.value ?? '01';
  const isoDay = isoParts.find((p) => p.type === 'day')?.value ?? '01';
  const tanggal = `${isoYear}-${isoMonth}-${isoDay}`;

  const hariKe = hariDariTanggal(tanggal);
  const namaHari = NAMA_HARI_INDONESIA[hariKe];

  const displayParts = new Intl.DateTimeFormat('id-ID', {
    timeZone: ZONA_WAKTU_WITA,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(date);

  const day = displayParts.find((p) => p.type === 'day')?.value ?? String(Number(isoDay));
  const month = capitalizeFirst(displayParts.find((p) => p.type === 'month')?.value ?? '');
  const year = displayParts.find((p) => p.type === 'year')?.value ?? isoYear;

  const timeParts = new Intl.DateTimeFormat('id-ID', {
    timeZone: ZONA_WAKTU_WITA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const hour = (timeParts.find((p) => p.type === 'hour')?.value ?? '00').padStart(2, '0');
  const minute = (timeParts.find((p) => p.type === 'minute')?.value ?? '00').padStart(2, '0');
  const jam = `${hour}.${minute}`;
  const teksTanggal = `${namaHari}, ${day} ${month} ${year}`;

  return {
    tanggal,
    namaHari,
    hariKe,
    jam,
    teksTanggal,
    teksLengkap: `${teksTanggal} | ${jam} WITA`,
  };
}

export function formatTanggalJamWITA(date: Date = new Date()): string {
  return waktuSekarangWITA(date).teksLengkap;
}

export function formatTanggalSingkatWITA(isoString: string | null): string {
  if (!isoString) return 'Belum pernah';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'Tidak valid';
  return waktuSekarangWITA(new Date(parsed)).teksLengkap;
}

export function formatTanggalPendekID(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return null;
  return `${day} ${BULAN_PENDEK_ID[monthIdx]} ${year}`;
}

export function formatTanggalDenganHariID(dateStr: string): string {
  const pendek = formatTanggalPendekID(dateStr);
  if (!pendek) return dateStr;
  const hari = NAMA_HARI_INDONESIA[hariDariTanggal(dateStr)];
  return `${hari}, ${pendek}`;
}

/**
 * Fungsi murni untuk menentukan status hari (libur atau hari kerja)
 * berdasarkan string tanggal WITA ('YYYY-MM-DD') dan aturan hari libur.
 *
 * Urutan prioritas:
 * 1. Tanggal ada di liburKhusus -> libur (alasan = nama libur khusus)
 * 2. Hari dalam seminggu ada di hariLiburMingguan -> libur (alasan = nama hari Indonesia)
 * 3. Selain itu -> hari kerja
 */
export function statusHari(
  tanggalWITA: string,
  pengaturan: AturanHariLibur
): StatusHariResult {
  const tanggal = tanggalWITA.trim();

  const liburKhususCocok = pengaturan.liburKhusus.find((item) => item.tanggal === tanggal);
  if (liburKhususCocok) {
    return { libur: true, alasan: liburKhususCocok.nama };
  }

  const hariKe = hariDariTanggal(tanggal);
  if (pengaturan.hariLiburMingguan.includes(hariKe)) {
    return { libur: true, alasan: NAMA_HARI_INDONESIA[hariKe] };
  }

  return { libur: false, alasan: null };
}

/**
 * Mengembalikan batas tanggal akhir absen ('YYYY-MM-DD') dari pasangan
 * tanggalAwal & tanggalAkhir. Jika hanya satu tanggal diisi (absen 1 hari),
 * tanggal tersebut yang menjadi batas akhir.
 */
export function batasAkhirAbsen(
  tanggalAwal: string | null | undefined,
  tanggalAkhir: string | null | undefined
): string | null {
  const awalValid = isValidDateOnlyString(tanggalAwal) ? tanggalAwal.trim() : null;
  const akhirValid = isValidDateOnlyString(tanggalAkhir) ? tanggalAkhir.trim() : null;

  if (awalValid && akhirValid) {
    return akhirValid >= awalValid ? akhirValid : awalValid;
  }
  return akhirValid ?? awalValid ?? null;
}

/**
 * Mengembalikan true jika pegawai berstatus tidak hadir tetapi batas tanggal
 * absennya sudah lewat dari tanggal hari ini (WITA).
 */
export function apakahAbsenSudahLewat(
  hadir: boolean,
  batasAkhir: string | null | undefined,
  tanggalHariIniWITA: string
): boolean {
  if (hadir) return false;
  if (!batasAkhir || !isValidDateOnlyString(batasAkhir)) return false;
  return batasAkhir.trim() < tanggalHariIniWITA.trim();
}

