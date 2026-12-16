import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Lock, ShieldAlert, UserPlus } from 'lucide-react';
import type { Pengaturan } from '../types';
import {
  MIN_PASSWORD_LENGTH,
  createAdminCredentials,
  formatRemainingDuration,
  getLoginLockStatus,
  hasAdminAccount,
  isWebCryptoAvailable,
  recordFailedLogin,
  resetFailedLogins,
  verifyPassword,
} from '../auth';

interface AdminLoginViewProps {
  pengaturan: Pengaturan;
  onBackToBoard: () => void;
  onSetupAdmin: (credentials: {
    adminUser: string;
    adminPassHash: string;
    adminSalt: string;
  }) => void;
  onLoginSuccess: (username: string) => void;
}

export function AdminLoginView({
  pengaturan,
  onBackToBoard,
  onSetupAdmin,
  onLoginSuccess,
}: AdminLoginViewProps) {
  const isFirstTimeSetup = !hasAdminAccount(pengaturan);
  const cryptoAvailable = isWebCryptoAvailable();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [lockStatus, setLockStatus] = useState(() => getLoginLockStatus());

  useEffect(() => {
    if (isFirstTimeSetup) return;
    setLockStatus(getLoginLockStatus());
  }, [isFirstTimeSetup]);

  useEffect(() => {
    if (!lockStatus.terkunci) return;
    const interval = window.setInterval(() => {
      setLockStatus(getLoginLockStatus());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [lockStatus.terkunci]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!cryptoAvailable) {
      setErrorMessage(
        'Fitur enkripsi browser (Web Crypto / crypto.subtle) tidak tersedia. Buka aplikasi melalui HTTPS atau localhost.'
      );
      return;
    }

    const cleanUser = username.trim();
    if (cleanUser.length < 3) {
      setErrorMessage('Username minimal 3 karakter.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const credentials = await createAdminCredentials(cleanUser, password);
      resetFailedLogins();
      onSetupAdmin(credentials);
      onLoginSuccess(credentials.adminUser);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membuat akun admin. Silakan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const currentLock = getLoginLockStatus();
    setLockStatus(currentLock);
    if (currentLock.terkunci) {
      setErrorMessage(
        `Terlalu banyak percobaan gagal. Coba lagi dalam ${formatRemainingDuration(currentLock.sisaMs)}.`
      );
      return;
    }

    if (!cryptoAvailable) {
      setErrorMessage(
        'Fitur enkripsi browser (Web Crypto / crypto.subtle) tidak tersedia. Buka aplikasi melalui HTTPS atau localhost.'
      );
      return;
    }

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMessage('Masukkan username dan password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const userMatches = cleanUser === pengaturan.adminUser;
      const passMatches = await verifyPassword(
        password,
        pengaturan.adminSalt,
        pengaturan.adminPassHash
      );

      if (userMatches && passMatches) {
        resetFailedLogins();
        setLockStatus(getLoginLockStatus());
        onLoginSuccess(pengaturan.adminUser);
        return;
      }

      const failResult = recordFailedLogin();
      setLockStatus(getLoginLockStatus());
      setPassword('');

      if (failResult.terkunci) {
        setErrorMessage(
          `Percobaan login gagal 5 kali. Akses login dikunci selama ${formatRemainingDuration(failResult.sisaMs)}.`
        );
      } else {
        setErrorMessage(
          `Username atau password salah. Sisa percobaan: ${failResult.sisaPercobaan} kali.`
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memverifikasi login.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <span className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Admin Papan Kehadiran
          </span>
          <button
            type="button"
            onClick={onBackToBoard}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Buka Papan Publik (#/papan)</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-16">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
              {isFirstTimeSetup ? <UserPlus className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">
                {isFirstTimeSetup ? 'Buat Akun Admin' : 'Masuk Admin'}
              </h1>
              <p className="text-xs text-slate-500">
                {isFirstTimeSetup
                  ? 'Belum ada akun admin. Buat kredensial untuk mengelola data pegawai.'
                  : 'Masukkan akun admin untuk mengelola daftar kehadiran.'}
              </p>
            </div>
          </div>

          {!cryptoAvailable && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <p>
                Browser tidak menyediakan Web Crypto API (crypto.subtle). Pastikan halaman
                dibuka melalui HTTPS atau localhost.
              </p>
            </div>
          )}

          {!isFirstTimeSetup && lockStatus.terkunci && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <div>
                <p className="font-semibold">Login dikunci sementara</p>
                <p className="mt-0.5 text-xs text-red-800 tabular-nums">
                  Terlalu banyak percobaan gagal. Coba lagi dalam{' '}
                  {formatRemainingDuration(lockStatus.sisaMs)}.
                </p>
              </div>
            </div>
          )}

          {errorMessage && !lockStatus.terkunci && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              {errorMessage}
            </div>
          )}

          <form
            onSubmit={isFirstTimeSetup ? handleSetupSubmit : handleLoginSubmit}
            className="mt-6 space-y-4"
            noValidate
          >
            <div>
              <label
                htmlFor="admin-username"
                className="block text-sm font-medium text-slate-700"
              >
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isSubmitting || (!isFirstTimeSetup && lockStatus.terkunci)}
                placeholder="Contoh: admin"
                className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100"
                required
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isFirstTimeSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting || (!isFirstTimeSetup && lockStatus.terkunci)}
                  placeholder={
                    isFirstTimeSetup
                      ? `Minimal ${MIN_PASSWORD_LENGTH} karakter`
                      : 'Masukkan password'
                  }
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {isFirstTimeSetup && (
                <p className="mt-1 text-xs text-slate-500">
                  Password disimpan dalam bentuk hash SHA-256 dengan salt acak.
                </p>
              )}
            </div>

            {isFirstTimeSetup && (
              <div>
                <label
                  htmlFor="admin-confirm-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Konfirmasi Password
                </label>
                <input
                  id="admin-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Ketik ulang password"
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100"
                  required
                />
              </div>
            )}

            <button
              type="submit"
              disabled={
                isSubmitting || !cryptoAvailable || (!isFirstTimeSetup && lockStatus.terkunci)
              }
              className="mt-2 min-h-12 w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {isSubmitting
                ? 'Memproses...'
                : isFirstTimeSetup
                  ? 'Buat Akun Admin & Masuk'
                  : 'Masuk'}
            </button>
          </form>

          <div className="mt-6 space-y-2 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
            <p>
              Alamat halaman: <span className="font-mono text-slate-700">#/admin</span> (halaman
              pengelolaan) · <span className="font-mono text-slate-700">#/papan</span> (papan
              publik hanya baca).
            </p>
            <p>
              Catatan keamanan: Login ini hanya pembatas tampilan, bukan pengaman data, karena
              aplikasi berjalan sepenuhnya di browser.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
