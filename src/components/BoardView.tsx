import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Search, X } from 'lucide-react';
import type { DataAplikasi } from '../types';
import { formatRentangTanggalAbsen } from '../report';
import {
  apakahAbsenSudahLewat,
  batasAkhirAbsen,
  statusHari,
  waktuSekarangWITA,
} from '../waktu';

interface BoardViewProps {
  data: DataAplikasi;
  onGoToEmployees?: () => void;
}

export function BoardView({ data, onGoToEmployees }: BoardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const infoWaktu = useMemo(() => waktuSekarangWITA(now), [now]);
  const statusHariIni = useMemo(
    () => statusHari(infoWaktu.tanggal, data.pengaturan),
    [infoWaktu.tanggal, data.pengaturan]
  );

  const { daftarHadir, daftarTidakHadir, totalHadir, totalTidakHadir } = useMemo(() => {
    const isEfektifHadir = (p: DataAplikasi['pegawai'][number]) =>
      p.hadir ||
      apakahAbsenSudahLewat(
        p.hadir,
        batasAkhirAbsen(p.tanggalAwal, p.tanggalAkhir),
        infoWaktu.tanggal
      );

    const semuaHadir = data.pegawai.filter(isEfektifHadir);
    const semuaTidakHadir = data.pegawai.filter((p) => !isEfektifHadir(p));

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
  }, [data.pegawai, normalizedQuery, infoWaktu.tanggal]);

  const totalPegawai = data.pegawai.length;
  const hasilPencarianKosong =
    normalizedQuery.length > 0 && daftarHadir.length === 0 && daftarTidakHadir.length === 0;

  return (
    <div className="space-y-6">
      {statusHariIni.libur && (
        <div
          role="status"
          className="flex flex-col gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-5 py-4 text-orange-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" />
            <div>
              <p className="text-base font-semibold">
                Hari ini libur ({statusHariIni.alasan})
              </p>
              <p className="mt-0.5 text-xs text-orange-900">
                Di Papan Publik, daftar kehadiran disembunyikan otomatis. Di panel admin, Anda
                tetap dapat melihat dan mengelola status pegawai.
              </p>
            </div>
          </div>
          <span className="pl-8 text-xs font-semibold text-orange-800 sm:shrink-0 sm:pl-0">
            Hari ini: libur ({statusHariIni.alasan})
          </span>
        </div>
      )}

      {/* Ringkasan Tanggal & Statistik (Pratinjau Lokal Lengkap) */}
      <section
        aria-label="Ringkasan Pratinjau Papan Lokal"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Pratinjau lokal (memuat keterangan &amp; tanggal absen; tidak ditampilkan di papan
              publik)
            </p>
            <p className="mt-1 text-sm font-medium text-slate-500 tabular-nums">
              {infoWaktu.teksLengkap}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              {data.pengaturan.judulLaporan.trim() || 'LAPORAN KEHADIRAN'}
            </h2>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 pt-4 md:border-t-0 md:pt-0">
            <div className="pr-4 sm:px-6 md:first:pl-0">
              <p className="text-xs font-medium text-slate-500">Total Pegawai</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {totalPegawai}
              </p>
            </div>
            <div className="px-4 sm:px-6">
              <p className="text-xs font-medium text-emerald-700">Hadir</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {totalHadir}
              </p>
            </div>
            <div className="pl-4 sm:px-6 md:last:pr-0">
              <p className="text-xs font-medium text-orange-700">Tidak Hadir</p>
              <p className="mt-1 text-2xl font-semibold text-orange-700 tabular-nums">
                {totalTidakHadir}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pencarian */}
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama pegawai atau divisi..."
          aria-label="Cari nama pegawai"
          className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {totalPegawai === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">Belum ada data pegawai</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Tambahkan pegawai terlebih dahulu pada tab Daftar Pegawai.
          </p>
          {onGoToEmployees && (
            <button
              type="button"
              onClick={onGoToEmployees}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <span>Buka Daftar Pegawai</span>
            </button>
          )}
        </div>
      ) : hasilPencarianKosong ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              Tidak ditemukan pegawai yang cocok dengan "{searchQuery.trim()}".
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Tampilkan Semua Pegawai
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
            {/* Kelompok Hadir */}
            <section
              aria-labelledby="heading-hadir"
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-baseline gap-2.5">
                  <h3 id="heading-hadir" className="text-base font-semibold text-emerald-800">
                    Hadir
                  </h3>
                  <span className="text-sm font-medium text-slate-500 tabular-nums">
                    {normalizedQuery
                      ? `${daftarHadir.length} dari ${totalHadir}`
                      : `${totalHadir} orang`}
                  </span>
                </div>
                <span className="text-xs font-medium text-emerald-700">Status: Hadir</span>
              </div>

              {daftarHadir.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Nihil</p>
              ) : (
                <ol className="divide-y divide-slate-100">
                  {daftarHadir.map((pegawai, index) => (
                    <li
                      key={pegawai.id}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                    >
                      <div className="flex min-w-0 items-baseline gap-3">
                        <span className="w-6 shrink-0 text-right text-sm text-slate-400 tabular-nums">
                          {index + 1}.
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {pegawai.nama || '(Tanpa Nama)'}
                          </p>
                          {pegawai.divisi.trim() && (
                            <p className="truncate text-xs text-slate-500">
                              {pegawai.divisi.trim()}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-emerald-700">
                        Hadir
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Kelompok Tidak Hadir */}
            <section
              aria-labelledby="heading-tidak-hadir"
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-baseline gap-2.5">
                  <h3
                    id="heading-tidak-hadir"
                    className="text-base font-semibold text-orange-800"
                  >
                    Tidak Hadir
                  </h3>
                  <span className="text-sm font-medium text-slate-500 tabular-nums">
                    {normalizedQuery
                      ? `${daftarTidakHadir.length} dari ${totalTidakHadir}`
                      : `${totalTidakHadir} orang`}
                  </span>
                </div>
                <span className="text-xs font-medium text-orange-700">Status: Tidak Hadir</span>
              </div>

              {daftarTidakHadir.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Nihil</p>
              ) : (
                <ol className="divide-y divide-slate-100">
                  {daftarTidakHadir.map((pegawai, index) => {
                    const rentangTanggal = formatRentangTanggalAbsen(
                      pegawai.tanggalAwal,
                      pegawai.tanggalAkhir
                    );
                    return (
                      <li
                        key={pegawai.id}
                        className="flex flex-col gap-1.5 px-5 py-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                      >
                        <div className="flex min-w-0 items-baseline gap-3">
                          <span className="w-6 shrink-0 text-right text-sm text-slate-400 tabular-nums">
                            {index + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              <p className="text-sm font-medium text-slate-900">
                                {pegawai.nama || '(Tanpa Nama)'}
                              </p>
                              {pegawai.divisi.trim() && (
                                <span className="text-xs text-slate-500">
                                  · {pegawai.divisi.trim()}
                                </span>
                              )}
                            </div>
                            {rentangTanggal && (
                              <p className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                                Tanggal: {rentangTanggal}
                              </p>
                            )}
                            {pegawai.keterangan.trim() && (
                              <p className="mt-0.5 text-sm text-slate-600">
                                Keterangan: {pegawai.keterangan.trim()}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pl-9 sm:shrink-0 sm:pl-0 sm:text-right">
                          <span className="text-xs font-semibold text-orange-700">
                            {pegawai.kategori?.trim() || 'Tanpa Kategori'}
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
    </div>
  );
}
