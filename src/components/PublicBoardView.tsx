import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { SnapshotPublik } from '../types';
import {
  ambilSnapshotPublikDariSkrip,
  bangunAlamatSkripDariId,
  loadAlamatSkripPembaca,
  parseAlamatSkripDariHash,
  saveAlamatSkripPembaca,
  validasiAlamatSkrip,
} from '../publish';
import { DEFAULT_NAMA_PAPAN } from '../storage';
import {
  apakahAbsenSudahLewat,
  formatTanggalSingkatWITA,
  statusHari,
  waktuSekarangWITA,
} from '../waktu';

type LoadState =
  | 'unconfigured'
  | 'invalid-link'
  | 'loading'
  | 'ready'
  | 'unpublished'
  | 'error';

interface PublicBoardViewProps {
  currentHash: string;
}

export function PublicBoardView({ currentHash }: PublicBoardViewProps) {
  const [snapshot, setSnapshot] = useState<SnapshotPublik | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState<string | null>(null);
  const [tanggalWitaSaatCek, setTanggalWitaSaatCek] = useState<string>(
    () => waktuSekarangWITA().tanggal
  );

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement && document.documentElement.requestFullscreen);

  const resolvedSource = useMemo(() => {
    const parsedParam = parseAlamatSkripDariHash(currentHash);
    if (parsedParam.adaParam) {
      const checked =
        parsedParam.jenis === 'id'
          ? bangunAlamatSkripDariId(parsedParam.nilai)
          : validasiAlamatSkrip(parsedParam.nilai);
      if (!checked.valid) {
        return { kind: 'invalid' as const };
      }
      return { kind: 'url' as const, url: checked.url, fromParam: true };
    }

    const saved = loadAlamatSkripPembaca();
    if (!saved) {
      return { kind: 'unconfigured' as const };
    }
    return { kind: 'url' as const, url: saved, fromParam: false };
  }, [currentHash]);

  const fetchBoardData = useCallback(async () => {
    setErrorBanner(null);
    setErrorMessage(null);
    setTanggalWitaSaatCek(waktuSekarangWITA().tanggal);

    if (resolvedSource.kind === 'invalid') {
      setSnapshot(null);
      setLoadState('invalid-link');
      return;
    }

    if (resolvedSource.kind === 'unconfigured') {
      setSnapshot(null);
      setLoadState('unconfigured');
      return;
    }

    setLoadState('loading');
    const result = await ambilSnapshotPublikDariSkrip(resolvedSource.url);

    if (result.status === 'ok') {
      saveAlamatSkripPembaca(resolvedSource.url);
      setSnapshot(result.data);
      setLoadState('ready');
      setErrorBanner(null);
      return;
    }

    if (result.status === 'belum-dipublikasikan') {
      saveAlamatSkripPembaca(resolvedSource.url);
      setSnapshot((prev) => {
        if (prev) {
          setLoadState('ready');
          setErrorBanner(
            'Papan belum dipublikasikan. Menampilkan data terakhir yang berhasil dimuat.'
          );
          return prev;
        }
        setLoadState('unpublished');
        return null;
      });
      return;
    }

    setSnapshot((prev) => {
      if (prev) {
        setLoadState('ready');
        setErrorBanner(`${result.pesan} Menampilkan data terakhir yang berhasil dimuat.`);
        return prev;
      }
      setErrorMessage(result.pesan);
      setLoadState('error');
      return null;
    });
  }, [resolvedSource]);

  // Muat sekali saat halaman dibuka atau parameter hash berubah (tanpa pemuatan ulang otomatis)
  useEffect(() => {
    void fetchBoardData();
  }, [fetchBoardData]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    setFullscreenNote(null);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setFullscreenNote('Mode layar penuh tidak didukung atau diblokir oleh browser ini.');
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const { daftarHadir, daftarTidakHadir, totalHadir, totalTidakHadir } = useMemo(() => {
    const pegawai = snapshot?.pegawai ?? [];
    const semuaHadir = pegawai.filter(
      (p) => p.hadir || apakahAbsenSudahLewat(p.hadir, p.absenSampai ?? null, tanggalWitaSaatCek)
    );
    const semuaTidakHadir = pegawai.filter(
      (p) => !p.hadir && !apakahAbsenSudahLewat(p.hadir, p.absenSampai ?? null, tanggalWitaSaatCek)
    );

    if (!normalizedQuery) {
      return {
        daftarHadir: semuaHadir,
        daftarTidakHadir: semuaTidakHadir,
        totalHadir: semuaHadir.length,
        totalTidakHadir: semuaTidakHadir.length,
      };
    }

    const cocok = (nama: string, divisi: string) =>
      nama.toLowerCase().includes(normalizedQuery) ||
      divisi.toLowerCase().includes(normalizedQuery);

    return {
      daftarHadir: semuaHadir.filter((p) => cocok(p.nama, p.divisi)),
      daftarTidakHadir: semuaTidakHadir.filter((p) => cocok(p.nama, p.divisi)),
      totalHadir: semuaHadir.length,
      totalTidakHadir: semuaTidakHadir.length,
    };
  }, [snapshot, normalizedQuery, tanggalWitaSaatCek]);

  const isLoading = loadState === 'loading';
  const canReload = resolvedSource.kind === 'url';
  const totalPegawai = snapshot?.pegawai.length ?? 0;
  const statusHariIni = useMemo(
    () => (snapshot ? statusHari(tanggalWitaSaatCek, snapshot) : null),
    [snapshot, tanggalWitaSaatCek]
  );
  const hasilPencarianKosong =
    snapshot !== null &&
    normalizedQuery.length > 0 &&
    daftarHadir.length === 0 &&
    daftarTidakHadir.length === 0;

  const namaPapanTampil = snapshot?.namaPapan?.trim() || DEFAULT_NAMA_PAPAN;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = namaPapanTampil;
    }
  }, [namaPapanTampil]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl whitespace-nowrap shrink-0">
            {namaPapanTampil}
          </h1>

          <div className="flex items-center gap-2.5 shrink-0">
            {canReload && (
              <button
                type="button"
                onClick={() => void fetchBoardData()}
                disabled={isLoading}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-wait disabled:bg-slate-500 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{isLoading ? 'Memuat...' : 'Muat Ulang'}</span>
              </button>
            )}

            {canFullscreen && (
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-4 w-4" />
                    <span className="hidden sm:inline">Keluar Layar Penuh</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-4 w-4" />
                    <span className="hidden sm:inline">Layar Penuh</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {fullscreenNote && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700"
          >
            <span>{fullscreenNote}</span>
            <button
              type="button"
              onClick={() => setFullscreenNote(null)}
              aria-label="Tutup pemberitahuan"
              className="rounded p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <p className="font-medium">{errorBanner}</p>
          </div>
        )}

        {/* Kondisi: Tautan papan tidak valid */}
        {loadState === 'invalid-link' && (
          <section
            role="alert"
            className="rounded-xl border border-red-200 bg-white px-6 py-16 text-center"
          >
            <h2 className="text-xl font-bold text-red-800">Tautan papan tidak valid</h2>
            <p className="mx-auto mt-2 max-w-md text-base text-slate-600">
              Alamat sumber data papan pada tautan ini tidak sesuai. Minta tautan papan terbaru
              yang dibagikan pengelola.
            </p>
          </section>
        )}

        {/* Kondisi: Papan belum dikonfigurasi */}
        {loadState === 'unconfigured' && (
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="text-xl font-bold text-slate-900">
              Papan belum dikonfigurasi. Gunakan tautan papan yang dibagikan admin.
            </h2>
            <p className="mx-auto mt-2 max-w-md text-base text-slate-600">
              Buka tautan papan lengkap yang dibagikan terlebih dahulu agar perangkat ini dapat
              menampilkan data kehadiran.
            </p>
          </section>
        )}

        {/* Kondisi Awal: Memuat pertama kali */}
        {snapshot === null && isLoading && (
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-800">Memuat data papan kehadiran...</p>
          </section>
        )}

        {/* Kondisi: Belum dipublikasikan */}
        {snapshot === null && loadState === 'unpublished' && (
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <h2 className="text-xl font-bold text-slate-900">Papan belum dipublikasikan</h2>
            <p className="mx-auto mt-2 max-w-md text-base text-slate-600">
              Data kehadiran publik belum tersedia. Tekan tombol Muat Ulang setelah papan
              dipublikasikan.
            </p>
            <button
              type="button"
              onClick={() => void fetchBoardData()}
              className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Muat Ulang</span>
            </button>
          </section>
        )}

        {/* Kondisi: Gagal memuat tanpa data cadangan */}
        {snapshot === null && loadState === 'error' && (
          <section
            role="alert"
            className="rounded-xl border border-red-200 bg-white px-6 py-16 text-center"
          >
            <h2 className="text-xl font-bold text-red-800">
              Gagal memuat data papan kehadiran
            </h2>
            <p className="mx-auto mt-2 max-w-md text-base text-slate-600">
              {errorMessage ??
                'Periksa koneksi jaringan lalu tekan Muat Ulang untuk mengambil data terbaru.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchBoardData()}
              className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Muat Ulang</span>
            </button>
          </section>
        )}

        {/* Data Papan Publik tersedia - Hari Libur */}
        {snapshot !== null && statusHariIni?.libur && (
          <section
            aria-label="Informasi Hari Libur"
            className="rounded-xl border border-orange-200 bg-white px-6 py-16 text-center sm:px-10 sm:py-24"
          >
            <p className="text-sm font-semibold text-slate-500 sm:text-base">{snapshot.judul}</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-orange-800 sm:text-5xl">
              Hari ini libur ({statusHariIni.alasan})
            </h2>
            <p className="mt-6 text-sm text-slate-500 tabular-nums sm:text-base">
              Data terakhir diperbarui: {formatTanggalSingkatWITA(snapshot.diperbaruiPada)}
            </p>
          </section>
        )}

        {/* Data Papan Publik tersedia - Hari Kerja */}
        {snapshot !== null && !statusHariIni?.libur && (
          <>
            <section
              aria-label="Ringkasan Kehadiran Publik"
              className="mb-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-7"
            >
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {snapshot.judul}
                  </h2>
                  <p className="mt-2 text-sm font-medium text-slate-600 tabular-nums sm:text-base">
                    Terakhir diperbarui:{' '}
                    <span className="font-semibold text-slate-900">
                      {formatTanggalSingkatWITA(snapshot.diperbaruiPada)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 border-t border-slate-200 pt-4 text-lg font-bold tabular-nums sm:text-2xl lg:border-t-0 lg:pt-0">
                  <span className="text-emerald-700">Hadir {totalHadir}</span>
                  <span aria-hidden="true" className="font-normal text-slate-300">
                    |
                  </span>
                  <span className="text-orange-700">Absen {totalTidakHadir}</span>
                </div>
              </div>
            </section>

            {/* Kolom Pencarian Nama */}
            <div className="relative mb-6">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pegawai"
                aria-label="Cari nama pegawai"
                className="min-h-13 w-full rounded-xl border border-slate-300 bg-white py-3 pl-12 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            {totalPegawai === 0 ? (
              <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
                <p className="text-lg font-semibold text-slate-900">
                  Belum ada daftar pegawai pada papan yang dipublikasikan.
                </p>
              </section>
            ) : hasilPencarianKosong ? (
              <section className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                <p className="text-base font-medium text-slate-900">
                  Tidak ditemukan pegawai yang cocok dengan &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-4 min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Tampilkan Semua Pegawai
                </button>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
                {/* Daftar Hadir */}
                <section
                  aria-labelledby="publik-heading-hadir"
                  className="rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                    <div className="flex items-baseline gap-3">
                      <h3
                        id="publik-heading-hadir"
                        className="text-lg font-bold text-emerald-800 sm:text-xl"
                      >
                        Hadir
                      </h3>
                      <span className="text-base font-semibold text-slate-500 tabular-nums">
                        {normalizedQuery
                          ? `${daftarHadir.length} dari ${totalHadir}`
                          : `${totalHadir} orang`}
                      </span>
                    </div>
                    <span className="text-sm font-semibold text-emerald-700">Status: Hadir</span>
                  </div>

                  {daftarHadir.length === 0 ? (
                    <p className="px-6 py-8 text-base text-slate-500">Nihil</p>
                  ) : (
                    <ol className="divide-y divide-slate-100">
                      {daftarHadir.map((pegawai, index) => (
                        <li
                          key={`${pegawai.nama}-${index}`}
                          className="flex items-center justify-between gap-4 px-6 py-4"
                        >
                          <div className="flex min-w-0 items-baseline gap-3.5">
                            <span className="w-7 shrink-0 text-right text-base font-medium text-slate-400 tabular-nums">
                              {index + 1}.
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-base font-semibold text-slate-900 sm:text-lg">
                                {pegawai.nama || '(Tanpa Nama)'}
                              </p>
                              {pegawai.divisi.trim() && (
                                <p className="truncate text-sm text-slate-500">
                                  {pegawai.divisi.trim()}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 text-sm font-bold text-emerald-700">
                            Hadir
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                {/* Daftar Tidak Hadir (kategori hanya tampil jika tampilkanKategori true & tidak null; TANPA keterangan) */}
                <section
                  aria-labelledby="publik-heading-tidak-hadir"
                  className="rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                    <div className="flex items-baseline gap-3">
                      <h3
                        id="publik-heading-tidak-hadir"
                        className="text-lg font-bold text-orange-800 sm:text-xl"
                      >
                        Absen
                      </h3>
                      <span className="text-base font-semibold text-slate-500 tabular-nums">
                        {normalizedQuery
                          ? `${daftarTidakHadir.length} dari ${totalTidakHadir}`
                          : `${totalTidakHadir} orang`}
                      </span>
                    </div>
                    <span className="text-sm font-semibold text-orange-700">
                      Status: Absen
                    </span>
                  </div>

                  {daftarTidakHadir.length === 0 ? (
                    <p className="px-6 py-8 text-base text-slate-500">Nihil</p>
                  ) : (
                    <ol className="divide-y divide-slate-100">
                      {daftarTidakHadir.map((pegawai, index) => {
                        const labelStatus =
                          snapshot.tampilkanKategori && pegawai.kategori?.trim()
                            ? pegawai.kategori.trim()
                            : 'Tidak Hadir';
                        return (
                          <li
                            key={`${pegawai.nama}-${index}`}
                            className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                          >
                            <div className="flex min-w-0 items-baseline gap-3.5">
                              <span className="w-7 shrink-0 text-right text-base font-medium text-slate-400 tabular-nums">
                                {index + 1}.
                              </span>
                              <div className="min-w-0">
                                <p className="text-base font-semibold text-slate-900 sm:text-lg">
                                  {pegawai.nama || '(Tanpa Nama)'}
                                </p>
                                {pegawai.divisi.trim() && (
                                  <p className="text-sm text-slate-500">{pegawai.divisi.trim()}</p>
                                )}
                              </div>
                            </div>

                            <div className="pl-10 sm:shrink-0 sm:pl-0 sm:text-right">
                              <span className="text-sm font-bold text-orange-700 sm:text-base">
                                {labelStatus}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
