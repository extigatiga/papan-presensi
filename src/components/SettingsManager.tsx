import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Save } from 'lucide-react';
import type { Pengaturan, ToastType } from '../types';
import {
  MIN_PASSWORD_LENGTH,
  generateSalt,
  hashPassword,
  isWebCryptoAvailable,
  verifyPassword,
} from '../auth';

import { DEFAULT_NAMA_PAPAN } from '../storage';

interface SettingsManagerProps {
  pengaturan: Pengaturan;
  onSaveBoardName: (namaBaru: string) => void;
  onSaveReportTitle: (judulBaru: string) => void;
  onChangePassword: (newSalt: string, newHash: string) => void;
  onNotify: (type: ToastType, text: string) => void;
}

export function SettingsManager({
  pengaturan,
  onSaveBoardName,
  onSaveReportTitle,
  onChangePassword,
  onNotify,
}: SettingsManagerProps) {
  const [namaPapan, setNamaPapan] = useState(pengaturan.namaPapan);
  const [judulLaporan, setJudulLaporan] = useState(pengaturan.judulLaporan);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  useEffect(() => {
    setNamaPapan(pengaturan.namaPapan);
  }, [pengaturan.namaPapan]);

  useEffect(() => {
    setJudulLaporan(pengaturan.judulLaporan);
  }, [pengaturan.judulLaporan]);

  const handleSaveBoardName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = namaPapan.trim();
    if (!cleaned) {
      onNotify('error', 'Nama papan tidak boleh kosong.');
      return;
    }
    onSaveBoardName(cleaned);
    onNotify('success', 'Nama papan berhasil disimpan.');
  };

  const handleResetBoardName = () => {
    setNamaPapan(DEFAULT_NAMA_PAPAN);
    onSaveBoardName(DEFAULT_NAMA_PAPAN);
    onNotify('info', `Nama papan dikembalikan ke "${DEFAULT_NAMA_PAPAN}".`);
  };

  const handleSaveTitle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = judulLaporan.trim();
    if (!cleaned) {
      onNotify('error', 'Judul laporan tidak boleh kosong.');
      return;
    }
    onSaveReportTitle(cleaned);
    onNotify('success', 'Judul laporan berhasil disimpan.');
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!isWebCryptoAvailable()) {
      setPasswordError(
        'Web Crypto API (crypto.subtle) tidak tersedia. Buka aplikasi lewat HTTPS atau localhost.'
      );
      return;
    }

    if (!oldPassword) {
      setPasswordError('Masukkan password lama terlebih dahulu.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const validOld = await verifyPassword(
        oldPassword,
        pengaturan.adminSalt,
        pengaturan.adminPassHash
      );
      if (!validOld) {
        setPasswordError('Password lama tidak sesuai.');
        return;
      }

      const nextSalt = generateSalt();
      const nextHash = await hashPassword(newPassword, nextSalt);
      onChangePassword(nextSalt, nextHash);

      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify('success', 'Password admin berhasil diperbarui.');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Gagal memperbarui password admin.'
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pengaturan Nama Papan (Header Papan Publik) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Pengaturan Nama Papan</h2>
            <p className="mt-1 text-sm text-slate-600">
              Nama ini ditampilkan pada bilah atas Papan Publik (bawaan:{' '}
              <span className="font-medium text-slate-800">{DEFAULT_NAMA_PAPAN}</span>). Publikasikan
              ulang setelah mengubah agar tampil di Papan Publik.
            </p>
          </div>
          {pengaturan.namaPapan !== DEFAULT_NAMA_PAPAN && (
            <button
              type="button"
              onClick={handleResetBoardName}
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Kembalikan Default
            </button>
          )}
        </div>

        <form onSubmit={handleSaveBoardName} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="nama-papan" className="sr-only">
            Nama Papan
          </label>
          <input
            id="nama-papan"
            type="text"
            value={namaPapan}
            onChange={(e) => setNamaPapan(e.target.value)}
            placeholder={DEFAULT_NAMA_PAPAN}
            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Nama Papan</span>
          </button>
        </form>
      </section>

      {/* Pengaturan Judul Laporan */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Pengaturan Judul Laporan</h2>
        <p className="mt-1 text-sm text-slate-600">
          Judul ini ditampilkan di bagian atas daftar kehadiran dan pada baris pertama laporan
          WhatsApp.
        </p>

        <form onSubmit={handleSaveTitle} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="judul-laporan" className="sr-only">
            Judul Laporan
          </label>
          <input
            id="judul-laporan"
            type="text"
            value={judulLaporan}
            onChange={(e) => setJudulLaporan(e.target.value)}
            placeholder="Contoh: LAPORAN KEHADIRAN"
            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Judul</span>
          </button>
        </form>
      </section>

      {/* Ganti Password Admin */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Ganti Password Admin</h2>
            <p className="mt-1 text-sm text-slate-600">
              Username aktif:{' '}
              <span className="font-medium text-slate-900">{pengaturan.adminUser}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((prev) => !prev)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showPasswords ? 'Sembunyikan' : 'Tampilkan'}</span>
          </button>
        </div>

        {passwordError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {passwordError}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="mt-4 max-w-md space-y-4">
          <div>
            <label htmlFor="old-password" className="block text-sm font-medium text-slate-700">
              Password Lama
            </label>
            <input
              id="old-password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              disabled={isUpdatingPassword}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              required
            />
          </div>

          <div>
            <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">
              Password Baru
            </label>
            <input
              id="new-password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={isUpdatingPassword}
              placeholder={`Minimal ${MIN_PASSWORD_LENGTH} karakter`}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              required
            />
          </div>

          <div>
            <label
              htmlFor="confirm-new-password"
              className="block text-sm font-medium text-slate-700"
            >
              Konfirmasi Password Baru
            </label>
            <input
              id="confirm-new-password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              disabled={isUpdatingPassword}
              placeholder="Ketik ulang password baru"
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              required
            />
          </div>

          <button
            type="submit"
            disabled={isUpdatingPassword}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:bg-slate-400 whitespace-nowrap"
          >
            <KeyRound className="h-4 w-4" />
            <span>{isUpdatingPassword ? 'Menyimpan...' : 'Perbarui Password'}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
