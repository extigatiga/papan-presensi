import type {
  DataAdminCloud,
  DataAplikasi,
  KonfigurasiAppsScript,
  PegawaiPublik,
  SnapshotPublik,
  SnapshotPublikPayload,
  StatusPublikasi,
  StatusSinkronAdmin,
} from './types';
import {
  DEFAULT_NAMA_PAPAN,
  validateAturanHariLibur,
  validateDataAplikasi,
} from './storage';
import { batasAkhirAbsen, isValidDateOnlyString, ZONA_WAKTU_WITA } from './waktu';

const PUBLISH_STATUS_KEY = 'papan_kehadiran_status_publikasi_v1';
const ADMIN_SYNC_STATUS_KEY = 'papan_kehadiran_status_sinkron_admin_v1';
const ADMIN_SCRIPT_URL_KEY = 'papan_kehadiran_apps_script_url_v1';
const ADMIN_SCRIPT_KEY_KEY = 'papan_kehadiran_apps_script_key_v1';
const PUBLIC_READER_SCRIPT_URL_KEY = 'papan_kehadiran_publik_skrip_url_v1';

const APPS_SCRIPT_PREFIX = 'https://script.google.com/macros/s/';
const APPS_SCRIPT_SUFFIX = '/exec';
const APPS_SCRIPT_PATH_REGEX = /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validasi alamat web app Google Apps Script:
 * harus diawali https://script.google.com/macros/s/ dan berakhiran /exec.
 */
export function validasiAlamatSkrip(
  raw: string
): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Alamat skrip wajib diisi.',
    };
  }

  if (!trimmed.startsWith(APPS_SCRIPT_PREFIX) || !trimmed.endsWith(APPS_SCRIPT_SUFFIX)) {
    return {
      valid: false,
      error:
        'Alamat skrip harus diawali https://script.google.com/macros/s/ dan berakhiran /exec.',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'script.google.com' ||
      parsed.port !== '' ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      parsed.search !== '' ||
      parsed.hash !== '' ||
      !APPS_SCRIPT_PATH_REGEX.test(parsed.pathname)
    ) {
      return {
        valid: false,
        error:
          'Format alamat skrip tidak valid. Gunakan alamat deploy web app yang berakhiran /exec tanpa parameter tambahan.',
      };
    }

    return { valid: true, url: `${parsed.origin}${parsed.pathname}` };
  } catch {
    return {
      valid: false,
      error: 'Format alamat skrip tidak valid.',
    };
  }
}

const APPS_SCRIPT_ID_REGEX = /^[A-Za-z0-9_-]+$/;

/**
 * Mengekstrak ID deployment dari alamat web app Apps Script yang valid.
 */
export function ekstrakIdSkrip(raw: string): string | null {
  const checked = validasiAlamatSkrip(raw);
  if (!checked.valid) return null;
  const id = checked.url.slice(APPS_SCRIPT_PREFIX.length, -APPS_SCRIPT_SUFFIX.length);
  return APPS_SCRIPT_ID_REGEX.test(id) ? id : null;
}

/**
 * Menyusun alamat web app Apps Script lengkap dari ID deployment (?id=...).
 */
export function bangunAlamatSkripDariId(
  rawId: string
): { valid: true; url: string; id: string } | { valid: false; error: string } {
  const trimmed = rawId.trim();
  if (!trimmed || !APPS_SCRIPT_ID_REGEX.test(trimmed)) {
    return { valid: false, error: 'ID skrip pada tautan papan tidak valid.' };
  }
  const fullUrl = `${APPS_SCRIPT_PREFIX}${trimmed}${APPS_SCRIPT_SUFFIX}`;
  const checked = validasiAlamatSkrip(fullUrl);
  if (!checked.valid) {
    return { valid: false, error: checked.error };
  }
  return { valid: true, url: checked.url, id: trimmed };
}

/**
 * Mengambil parameter "id" (singkat) atau "s" (lama) dari hash URL (#/papan?id=<ID>).
 */
export function parseAlamatSkripDariHash(
  hash: string
):
  | { adaParam: false }
  | { adaParam: true; jenis: 'id' | 's'; nilai: string } {
  const queryIndex = hash.indexOf('?');
  if (queryIndex === -1) {
    return { adaParam: false };
  }
  const queryString = hash.slice(queryIndex + 1);
  const params = new URLSearchParams(queryString);
  if (params.has('id')) {
    return { adaParam: true, jenis: 'id', nilai: params.get('id') ?? '' };
  }
  if (params.has('s')) {
    return { adaParam: true, jenis: 's', nilai: params.get('s') ?? '' };
  }
  return { adaParam: false };
}

/**
 * Membangun objek snapshot publik dengan secara eksplisit hanya memilih
 * field tampilan: namaPapan, judul, aturan hari libur, serta
 * nama, divisi, hadir, kategori pegawai (mengikuti urutan di admin).
 * TIDAK pernah menyertakan keterangan, tanggal absen, id internal,
 * akun admin, hash/salt password, kunci rahasia, atau alamat skrip.
 */
export function buatSnapshotPublik(data: DataAplikasi): SnapshotPublikPayload {
  const pegawaiPublik: PegawaiPublik[] = data.pegawai.map((p) => ({
    nama: p.nama,
    divisi: p.divisi,
    hadir: p.hadir,
    kategori: p.hadir ? null : p.kategori && p.kategori.trim() !== '' ? p.kategori.trim() : null,
    absenSampai: p.hadir ? null : batasAkhirAbsen(p.tanggalAwal, p.tanggalAkhir),
  }));

  return {
    namaPapan: data.pengaturan.namaPapan.trim() || DEFAULT_NAMA_PAPAN,
    judul: data.pengaturan.judulLaporan.trim() || 'LAPORAN KEHADIRAN',
    tampilkanKategori: true,
    hariLiburMingguan: [...data.pengaturan.hariLiburMingguan],
    liburKhusus: data.pengaturan.liburKhusus.map((item) => ({
      tanggal: item.tanggal,
      nama: item.nama,
    })),
    masukKhusus: [],
    pegawai: pegawaiPublik,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fallbackHashHex(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Menghitung hash isi snapshot publik (termasuk saklar kategori dan aturan hari libur,
 * tanpa timestamp diperbaruiPada) untuk mendeteksi perubahan belum dipublikasikan.
 */
export async function hitungHashKontenSnapshot(data: DataAplikasi): Promise<string> {
  const payload = buatSnapshotPublik(data);
  const serialized = JSON.stringify(payload);

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(serialized);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }

  return fallbackHashHex(serialized);
}

export function loadStatusPublikasi(): StatusPublikasi {
  try {
    const raw = window.localStorage.getItem(PUBLISH_STATUS_KEY);
    if (!raw) {
      return { terakhirDipublikasikan: null, hashTerakhir: null };
    }
    const parsed = JSON.parse(raw) as Partial<StatusPublikasi>;
    return {
      terakhirDipublikasikan:
        typeof parsed.terakhirDipublikasikan === 'string' ? parsed.terakhirDipublikasikan : null,
      hashTerakhir: typeof parsed.hashTerakhir === 'string' ? parsed.hashTerakhir : null,
    };
  } catch {
    return { terakhirDipublikasikan: null, hashTerakhir: null };
  }
}

export function saveStatusPublikasi(status: StatusPublikasi): boolean {
  try {
    window.localStorage.setItem(PUBLISH_STATUS_KEY, JSON.stringify(status));
    return true;
  } catch {
    return false;
  }
}

export function loadKonfigurasiAppsScript(): KonfigurasiAppsScript {
  try {
    const alamatSkrip = window.localStorage.getItem(ADMIN_SCRIPT_URL_KEY) ?? '';
    const kunciRahasia = window.localStorage.getItem(ADMIN_SCRIPT_KEY_KEY) ?? '';
    return { alamatSkrip, kunciRahasia };
  } catch {
    return { alamatSkrip: '', kunciRahasia: '' };
  }
}

export function saveKonfigurasiAppsScript(config: KonfigurasiAppsScript): boolean {
  try {
    const url = config.alamatSkrip.trim();
    if (url) {
      window.localStorage.setItem(ADMIN_SCRIPT_URL_KEY, url);
    } else {
      window.localStorage.removeItem(ADMIN_SCRIPT_URL_KEY);
    }

    if (config.kunciRahasia) {
      window.localStorage.setItem(ADMIN_SCRIPT_KEY_KEY, config.kunciRahasia);
    } else {
      window.localStorage.removeItem(ADMIN_SCRIPT_KEY_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearKunciRahasia(): boolean {
  try {
    window.localStorage.removeItem(ADMIN_SCRIPT_KEY_KEY);
    return true;
  } catch {
    return false;
  }
}

export function loadAlamatSkripPembaca(): string | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_READER_SCRIPT_URL_KEY);
    if (!raw) return null;
    const checked = validasiAlamatSkrip(raw);
    return checked.valid ? checked.url : null;
  } catch {
    return null;
  }
}

export function saveAlamatSkripPembaca(alamatSkrip: string): boolean {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) return false;
  try {
    window.localStorage.setItem(PUBLIC_READER_SCRIPT_URL_KEY, checked.url);
    return true;
  } catch {
    return false;
  }
}

export function validasiSnapshotPublik(
  raw: unknown
): { valid: true; data: SnapshotPublik } | { valid: false; error: string } {
  if (!isPlainObject(raw)) {
    return { valid: false, error: 'Format balasan data papan bukan objek JSON.' };
  }

  if (raw.ok === false) {
    const galat =
      typeof raw.galat === 'string' && raw.galat.trim() !== ''
        ? raw.galat.trim()
        : 'Server skrip mengembalikan status galat.';
    return { valid: false, error: galat };
  }

  const versi = raw.versi === undefined ? 1 : raw.versi;
  if (typeof versi !== 'number' || !Number.isInteger(versi) || versi < 1) {
    return { valid: false, error: 'Versi data papan publik tidak valid.' };
  }

  const diperbaruiRaw = raw.diperbaruiPada === undefined ? null : raw.diperbaruiPada;
  if (
    diperbaruiRaw !== null &&
    (typeof diperbaruiRaw !== 'string' || Number.isNaN(Date.parse(diperbaruiRaw)))
  ) {
    return { valid: false, error: 'Field diperbaruiPada pada data papan tidak valid.' };
  }

  const namaPapanRaw = raw.namaPapan === undefined ? DEFAULT_NAMA_PAPAN : raw.namaPapan;
  if (typeof namaPapanRaw !== 'string') {
    return { valid: false, error: 'Field namaPapan pada data papan tidak valid.' };
  }

  const judulRaw = raw.judul === undefined ? '' : raw.judul;
  if (typeof judulRaw !== 'string') {
    return { valid: false, error: 'Field judul pada data papan tidak valid.' };
  }

  if (raw.tampilkanKategori !== undefined && typeof raw.tampilkanKategori !== 'boolean') {
    return { valid: false, error: 'Field tampilkanKategori pada data papan tidak valid.' };
  }
  const tampilkanKategori = raw.tampilkanKategori === undefined ? true : raw.tampilkanKategori;

  if (!Array.isArray(raw.pegawai)) {
    return { valid: false, error: 'Field pegawai pada data papan bukan array.' };
  }

  const holidayCheck = validateAturanHariLibur(raw, true);
  if (!holidayCheck.valid) {
    return { valid: false, error: holidayCheck.error };
  }

  const pegawaiBersih: PegawaiPublik[] = [];
  for (let i = 0; i < raw.pegawai.length; i++) {
    const item = raw.pegawai[i];
    if (!isPlainObject(item)) {
      return { valid: false, error: `Entri pegawai ke-${i + 1} tidak valid.` };
    }
    if (
      typeof item.nama !== 'string' ||
      typeof item.divisi !== 'string' ||
      typeof item.hadir !== 'boolean' ||
      (item.kategori !== null && item.kategori !== undefined && typeof item.kategori !== 'string')
    ) {
      return { valid: false, error: `Tipe data pegawai ke-${i + 1} tidak valid.` };
    }
    if (
      item.absenSampai !== undefined &&
      item.absenSampai !== null &&
      !isValidDateOnlyString(item.absenSampai)
    ) {
      return { valid: false, error: `Tanggal absen pegawai ke-${i + 1} tidak valid.` };
    }
    const kategoriRaw = typeof item.kategori === 'string' ? item.kategori.trim() : null;
    const absenSampai =
      !item.hadir && isValidDateOnlyString(item.absenSampai) ? item.absenSampai.trim() : null;
    pegawaiBersih.push({
      nama: item.nama,
      divisi: item.divisi,
      hadir: item.hadir,
      kategori: !tampilkanKategori || item.hadir || !kategoriRaw ? null : kategoriRaw,
      absenSampai,
    });
  }

  return {
    valid: true,
    data: {
      versi,
      zonaWaktu: ZONA_WAKTU_WITA,
      diperbaruiPada: diperbaruiRaw,
      namaPapan: namaPapanRaw.trim() || DEFAULT_NAMA_PAPAN,
      judul: judulRaw.trim() || 'LAPORAN KEHADIRAN',
      tampilkanKategori,
      hariLiburMingguan: holidayCheck.aturan.hariLiburMingguan,
      liburKhusus: holidayCheck.aturan.liburKhusus,
      masukKhusus: [],
      pegawai: pegawaiBersih,
    },
  };
}

export type HasilAmbilSnapshot =
  | { status: 'ok'; data: SnapshotPublik }
  | { status: 'belum-dipublikasikan' }
  | { status: 'galat'; pesan: string };

/**
 * Memuat snapshot papan publik dengan GET sederhana (tanpa header kustom)
 * ke alamat web app Google Apps Script ditambah parameter t=<timestamp>.
 */
export async function ambilSnapshotPublikDariSkrip(
  alamatSkrip: string
): Promise<HasilAmbilSnapshot> {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) {
    return { status: 'galat', pesan: checked.error };
  }

  const separator = checked.url.includes('?') ? '&' : '?';
  const fetchUrl = `${checked.url}${separator}t=${Date.now()}`;

  try {
    const response = await fetch(fetchUrl);
    if (!response.ok) {
      return {
        status: 'galat',
        pesan: `Gagal memuat data dari skrip (kode status ${response.status}).`,
      };
    }

    const rawText = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        status: 'galat',
        pesan:
          'Balasan skrip bukan JSON yang valid. Pastikan alamat skrip benar dan akses web app diatur ke "Anyone".',
      };
    }

    const validated = validasiSnapshotPublik(parsed);
    if (!validated.valid) {
      return { status: 'galat', pesan: validated.error };
    }

    if (validated.data.diperbaruiPada === null && validated.data.pegawai.length === 0) {
      return { status: 'belum-dipublikasikan' };
    }

    return { status: 'ok', data: validated.data };
  } catch {
    return {
      status: 'galat',
      pesan: 'Gagal menghubungi alamat skrip. Periksa koneksi internet dan alamat skrip.',
    };
  }
}

export type HasilUjiKoneksi =
  | { ok: true; diperbaruiPada: string | null }
  | { ok: false; error: string };

export async function ujiKoneksiAppsScript(alamatSkrip: string): Promise<HasilUjiKoneksi> {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  const hasil = await ambilSnapshotPublikDariSkrip(checked.url);
  if (hasil.status === 'ok') {
    return { ok: true, diperbaruiPada: hasil.data.diperbaruiPada };
  }
  if (hasil.status === 'belum-dipublikasikan') {
    return { ok: true, diperbaruiPada: null };
  }
  return { ok: false, error: hasil.pesan };
}

export type HasilPublikasi =
  | { ok: true; diperbaruiPada: string }
  | { ok: false; error: string };

/**
 * Mengirim snapshot publik ke web app Apps Script menggunakan POST
 * dengan Content-Type: text/plain;charset=utf-8 agar tidak memicu preflight CORS.
 */
export async function publikasikanKeAppsScript(
  alamatSkrip: string,
  kunciRahasia: string,
  payload: SnapshotPublikPayload
): Promise<HasilPublikasi> {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  if (!kunciRahasia || kunciRahasia.trim() === '') {
    return { ok: false, error: 'Kunci rahasia wajib diisi sebelum memublikasikan.' };
  }

  try {
    const response = await fetch(checked.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        aksi: 'publikasikan',
        kunci: kunciRahasia,
        data: payload,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Gagal memublikasikan: server skrip mengembalikan status ${response.status}.`,
      };
    }

    const rawText = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        error:
          'Balasan server bukan JSON yang valid. Pastikan alamat skrip benar dan deployment web app diatur "Execute as: Me" serta akses "Anyone".',
      };
    }

    if (!isPlainObject(parsed)) {
      return {
        ok: false,
        error: 'Format balasan server skrip tidak dikenali.',
      };
    }

    if (parsed.ok === true) {
      const diperbaruiPada =
        typeof parsed.diperbaruiPada === 'string' && !Number.isNaN(Date.parse(parsed.diperbaruiPada))
          ? parsed.diperbaruiPada
          : new Date().toISOString();
      return { ok: true, diperbaruiPada };
    }

    if (parsed.ok === false) {
      const galat =
        typeof parsed.galat === 'string' && parsed.galat.trim() !== ''
          ? parsed.galat.trim()
          : 'Publikasi ditolak oleh server skrip.';
      return { ok: false, error: galat };
    }

    return {
      ok: false,
      error: 'Balasan server skrip tidak memiliki status "ok" yang valid.',
    };
  } catch {
    return {
      ok: false,
      error:
        'Tidak ada koneksi internet atau alamat skrip tidak dapat dihubungi. Periksa jaringan dan alamat /exec Anda.',
    };
  }
}

/**
 * Membangun payload data lengkap admin untuk disimpan ke Google Sheet.
 * Hanya menyertakan data pegawai (termasuk tanggal absen & keterangan),
 * kategori absen, hari libur, dan pengaturan tampilan.
 * TIDAK pernah menyertakan kredensial login admin (adminUser/hash/salt),
 * kunci rahasia, atau alamat skrip.
 */
export function buatPayloadDataAdmin(data: DataAplikasi): DataAdminCloud {
  return {
    versi: 2,
    pegawai: data.pegawai.map((p) => ({
      id: p.id,
      nama: p.nama,
      divisi: p.divisi,
      hadir: p.hadir,
      kategori: p.hadir ? null : p.kategori && p.kategori.trim() !== '' ? p.kategori.trim() : null,
      tanggalAwal: p.hadir ? null : p.tanggalAwal,
      tanggalAkhir: p.hadir ? null : p.tanggalAkhir,
      keterangan: p.hadir ? '' : p.keterangan,
      diperbaruiPada: p.diperbaruiPada,
    })),
    kategoriAbsen: [...data.kategoriAbsen],
    pengaturan: {
      namaPapan: data.pengaturan.namaPapan.trim() || DEFAULT_NAMA_PAPAN,
      judulLaporan: data.pengaturan.judulLaporan.trim() || 'LAPORAN KEHADIRAN',
      tampilkanKategori: true,
      hariLiburMingguan: [...data.pengaturan.hariLiburMingguan],
      liburKhusus: data.pengaturan.liburKhusus.map((item) => ({
        tanggal: item.tanggal,
        nama: item.nama,
      })),
      masukKhusus: [],
    },
  };
}

/**
 * Menghitung hash isi data admin (tanpa timestamp simpan & tanpa kredensial login)
 * untuk mendeteksi perubahan data pegawai/pengaturan yang belum disimpan ke Sheet.
 */
export async function hitungHashDataAdmin(data: DataAplikasi): Promise<string> {
  const payload = buatPayloadDataAdmin(data);
  const normalized = {
    pegawai: payload.pegawai.map((p) => ({
      id: p.id,
      nama: p.nama,
      divisi: p.divisi,
      hadir: p.hadir,
      kategori: p.kategori,
      tanggalAwal: p.tanggalAwal,
      tanggalAkhir: p.tanggalAkhir,
      keterangan: p.keterangan,
    })),
    kategoriAbsen: payload.kategoriAbsen,
    pengaturan: payload.pengaturan,
  };
  const serialized = JSON.stringify(normalized);

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    const encoded = new TextEncoder().encode(serialized);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }

  return fallbackHashHex(serialized);
}

export function loadStatusSinkronAdmin(): StatusSinkronAdmin {
  try {
    const raw = window.localStorage.getItem(ADMIN_SYNC_STATUS_KEY);
    if (!raw) {
      return { terakhirDisimpan: null, hashTerakhir: null };
    }
    const parsed = JSON.parse(raw) as Partial<StatusSinkronAdmin>;
    return {
      terakhirDisimpan:
        typeof parsed.terakhirDisimpan === 'string' ? parsed.terakhirDisimpan : null,
      hashTerakhir: typeof parsed.hashTerakhir === 'string' ? parsed.hashTerakhir : null,
    };
  } catch {
    return { terakhirDisimpan: null, hashTerakhir: null };
  }
}

export function saveStatusSinkronAdmin(status: StatusSinkronAdmin): boolean {
  try {
    window.localStorage.setItem(ADMIN_SYNC_STATUS_KEY, JSON.stringify(status));
    return true;
  } catch {
    return false;
  }
}

export function validasiDataAdminCloud(
  raw: unknown
): { valid: true; data: DataAdminCloud; disimpanPada: string | null } | { valid: false; error: string } {
  if (!isPlainObject(raw)) {
    return { valid: false, error: 'Data admin dari Google Sheet bukan objek JSON yang valid.' };
  }

  const pengaturanRaw = isPlainObject(raw.pengaturan) ? raw.pengaturan : null;
  if (!pengaturanRaw) {
    return { valid: false, error: 'Field pengaturan pada data admin di Google Sheet tidak valid.' };
  }

  // Gunakan validator utama dengan kredensial lokal kosong agar struktur & tipe data terjamin aman
  const synthetic = {
    versi: raw.versi ?? 2,
    pegawai: raw.pegawai,
    kategoriAbsen: raw.kategoriAbsen,
    pengaturan: {
      ...pengaturanRaw,
      adminUser: '',
      adminPassHash: '',
      adminSalt: '',
      terakhirBackup: null,
    },
  };

  const checked = validateDataAplikasi(synthetic);
  if (!checked.valid) {
    return { valid: false, error: `Data admin di Google Sheet tidak valid: ${checked.error}` };
  }

  const disimpanPada =
    typeof raw.disimpanPada === 'string' && !Number.isNaN(Date.parse(raw.disimpanPada))
      ? raw.disimpanPada
      : null;

  return {
    valid: true,
    disimpanPada,
    data: {
      versi: 2,
      disimpanPada,
      pegawai: checked.data.pegawai,
      kategoriAbsen: checked.data.kategoriAbsen,
      pengaturan: {
        namaPapan: checked.data.pengaturan.namaPapan,
        judulLaporan: checked.data.pengaturan.judulLaporan,
        tampilkanKategori: true,
        hariLiburMingguan: checked.data.pengaturan.hariLiburMingguan,
        liburKhusus: checked.data.pengaturan.liburKhusus,
        masukKhusus: [],
      },
    },
  };
}

export type HasilSimpanAdmin =
  | { ok: true; disimpanPada: string }
  | { ok: false; error: string };

/**
 * Mengirim data lengkap admin (pegawai, tanggal absen, keterangan, kategori, hari libur, pengaturan)
 * ke Google Apps Script untuk disimpan di tab DataAdmin & DaftarPegawai.
 */
export async function simpanDataAdminKeAppsScript(
  alamatSkrip: string,
  kunciRahasia: string,
  data: DataAplikasi
): Promise<HasilSimpanAdmin> {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  if (!kunciRahasia || kunciRahasia.trim() === '') {
    return { ok: false, error: 'Kunci rahasia wajib diisi sebelum menyimpan data ke Google Sheet.' };
  }

  const payload = buatPayloadDataAdmin(data);

  try {
    const response = await fetch(checked.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        aksi: 'simpanAdmin',
        kunci: kunciRahasia,
        data: payload,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Gagal menyimpan ke Google Sheet (status server ${response.status}).`,
      };
    }

    const rawText = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        error:
          'Balasan server bukan JSON yang valid. Pastikan kode Apps Script terbaru sudah di-deploy ulang ("New deployment" atau versi baru).',
      };
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, error: 'Format balasan server skrip tidak dikenali.' };
    }

    if (parsed.ok === true) {
      const disimpanPada =
        typeof parsed.disimpanPada === 'string' && !Number.isNaN(Date.parse(parsed.disimpanPada))
          ? parsed.disimpanPada
          : new Date().toISOString();
      return { ok: true, disimpanPada };
    }

    if (parsed.ok === false) {
      const galat =
        typeof parsed.galat === 'string' && parsed.galat.trim() !== ''
          ? parsed.galat.trim()
          : 'Penyimpanan data admin ditolak oleh server skrip.';
      return { ok: false, error: galat };
    }

    return { ok: false, error: 'Balasan server skrip tidak memiliki status "ok" yang valid.' };
  } catch {
    return {
      ok: false,
      error:
        'Tidak ada koneksi internet atau alamat skrip tidak dapat dihubungi. Periksa jaringan dan alamat /exec Anda.',
    };
  }
}

export type HasilMuatAdmin =
  | { ok: true; kosong: true }
  | { ok: true; kosong: false; data: DataAdminCloud; disimpanPada: string | null }
  | { ok: false; error: string };

/**
 * Memuat data lengkap admin dari Google Apps Script menggunakan POST + KUNCI
 * (tidak memakai GET agar kunci rahasia tidak pernah masuk ke URL).
 */
export async function muatDataAdminDariAppsScript(
  alamatSkrip: string,
  kunciRahasia: string
): Promise<HasilMuatAdmin> {
  const checked = validasiAlamatSkrip(alamatSkrip);
  if (!checked.valid) {
    return { ok: false, error: checked.error };
  }

  if (!kunciRahasia || kunciRahasia.trim() === '') {
    return { ok: false, error: 'Kunci rahasia wajib diisi untuk memuat data admin dari Google Sheet.' };
  }

  try {
    const response = await fetch(checked.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        aksi: 'muatAdmin',
        kunci: kunciRahasia,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Gagal memuat dari Google Sheet (status server ${response.status}).`,
      };
    }

    const rawText = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        error:
          'Balasan server bukan JSON yang valid. Pastikan kode Apps Script terbaru sudah di-deploy ulang.',
      };
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, error: 'Format balasan server skrip tidak dikenali.' };
    }

    if (parsed.ok === false) {
      const galat =
        typeof parsed.galat === 'string' && parsed.galat.trim() !== ''
          ? parsed.galat.trim()
          : 'Permintaan memuat data admin ditolak oleh server skrip.';
      return { ok: false, error: galat };
    }

    if (parsed.ok !== true) {
      return { ok: false, error: 'Balasan server skrip tidak valid.' };
    }

    if (parsed.kosong === true || parsed.data === null || parsed.data === undefined) {
      return { ok: true, kosong: true };
    }

    const validated = validasiDataAdminCloud(parsed.data);
    if (!validated.valid) {
      return { ok: false, error: validated.error };
    }

    const disimpanPada =
      typeof parsed.disimpanPada === 'string' && !Number.isNaN(Date.parse(parsed.disimpanPada))
        ? parsed.disimpanPada
        : validated.disimpanPada;

    return {
      ok: true,
      kosong: false,
      data: validated.data,
      disimpanPada,
    };
  } catch {
    return {
      ok: false,
      error:
        'Tidak ada koneksi internet atau alamat skrip tidak dapat dihubungi. Periksa jaringan dan alamat /exec Anda.',
    };
  }
}

export function getPublicBoardHash(alamatSkrip?: string): string {
  if (alamatSkrip) {
    const id = ekstrakIdSkrip(alamatSkrip);
    if (id) {
      return `#/papan?id=${encodeURIComponent(id)}`;
    }
  }
  return '#/papan';
}

export function getPublicBoardUrl(alamatSkrip?: string): string {
  const hash = getPublicBoardHash(alamatSkrip);
  if (typeof window === 'undefined') return hash;
  return `${window.location.origin}${window.location.pathname}${hash}`;
}

export function getAdminUrl(): string {
  if (typeof window === 'undefined') return '#/admin';
  return `${window.location.origin}${window.location.pathname}#/admin`;
}
