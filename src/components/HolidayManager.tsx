import { useMemo, useState } from 'react';
import { CalendarDays, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { AturanHariLibur, LiburKhususItem, ToastType } from '../types';
import {
  NAMA_HARI_INDONESIA,
  formatTanggalDenganHariID,
  isValidDateOnlyString,
  statusHari,
  waktuSekarangWITA,
} from '../waktu';
import { ConfirmDialog } from './ConfirmDialog';

interface HolidayManagerProps {
  aturan: AturanHariLibur;
  onChangeAturan: (nextAturan: AturanHariLibur) => void;
  onNotify: (type: ToastType, text: string) => void;
}

const URUTAN_HARI_UI = [1, 2, 3, 4, 5, 6, 0] as const;

export function HolidayManager({
  aturan,
  onChangeAturan,
  onNotify,
}: HolidayManagerProps) {
  const [newTanggal, setNewTanggal] = useState('');
  const [newNama, setNewNama] = useState('');

  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [editTanggal, setEditTanggal] = useState('');
  const [editNama, setEditNama] = useState('');

  const [pendingDelete, setPendingDelete] = useState<LiburKhususItem | null>(null);

  const infoWaktu = waktuSekarangWITA();
  const statusHariIni = useMemo(
    () => statusHari(infoWaktu.tanggal, aturan),
    [infoWaktu.tanggal, aturan]
  );

  const hariIniMasukKhusus = useMemo(
    () => aturan.masukKhusus.some((item) => item.tanggal === infoWaktu.tanggal),
    [aturan.masukKhusus, infoWaktu.tanggal]
  );

  const liburTerurut = useMemo(
    () => [...aturan.liburKhusus].sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    [aturan.liburKhusus]
  );

  const masukKhususTerurut = useMemo(
    () => [...aturan.masukKhusus].sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    [aturan.masukKhusus]
  );

  const handleToggleHariMingguan = (hariKe: number) => {
    const exists = aturan.hariLiburMingguan.includes(hariKe);
    const nextHari = exists
      ? aturan.hariLiburMingguan.filter((d) => d !== hariKe)
      : [...aturan.hariLiburMingguan, hariKe].sort((a, b) => a - b);

    onChangeAturan({
      ...aturan,
      hariLiburMingguan: nextHari,
    });
  };

  const handleTandaiHariIniMasuk = () => {
    if (hariIniMasukKhusus) return;
    const nextMasuk = [...aturan.masukKhusus, { tanggal: infoWaktu.tanggal }].sort((a, b) =>
      a.tanggal.localeCompare(b.tanggal)
    );
    onChangeAturan({
      ...aturan,
      masukKhusus: nextMasuk,
    });
    onNotify('success', `Tanggal ${infoWaktu.tanggal} ditandai tetap masuk.`);
  };

  const handleBatalkanMasukKhusus = (tanggal: string) => {
    const nextMasuk = aturan.masukKhusus.filter((item) => item.tanggal !== tanggal);
    onChangeAturan({
      ...aturan,
      masukKhusus: nextMasuk,
    });
    onNotify('info', `Penandaan tetap masuk untuk ${tanggal} dibatalkan.`);
  };

  const handleAddLiburKhusus = (e: React.FormEvent) => {
    e.preventDefault();
    const tanggal = newTanggal.trim();
    const nama = newNama.trim();

    if (!isValidDateOnlyString(tanggal)) {
      onNotify('error', 'Tanggal libur khusus tidak valid. Pilih tanggal yang benar.');
      return;
    }
    if (!nama) {
      onNotify('error', 'Nama hari libur khusus tidak boleh kosong.');
      return;
    }
    if (aturan.liburKhusus.some((item) => item.tanggal === tanggal)) {
      onNotify('error', `Tanggal ${tanggal} sudah ada dalam daftar libur khusus.`);
      return;
    }

    const nextLibur = [...aturan.liburKhusus, { tanggal, nama }].sort((a, b) =>
      a.tanggal.localeCompare(b.tanggal)
    );
    onChangeAturan({
      ...aturan,
      liburKhusus: nextLibur,
    });
    setNewTanggal('');
    setNewNama('');
    onNotify('success', `Libur khusus "${nama}" (${tanggal}) ditambahkan.`);
  };

  const startEdit = (item: LiburKhususItem) => {
    setEditingDateKey(item.tanggal);
    setEditTanggal(item.tanggal);
    setEditNama(item.nama);
  };

  const cancelEdit = () => {
    setEditingDateKey(null);
    setEditTanggal('');
    setEditNama('');
  };

  const saveEdit = () => {
    if (!editingDateKey) return;
    const tanggal = editTanggal.trim();
    const nama = editNama.trim();

    if (!isValidDateOnlyString(tanggal)) {
      onNotify('error', 'Tanggal libur khusus tidak valid.');
      return;
    }
    if (!nama) {
      onNotify('error', 'Nama hari libur khusus tidak boleh kosong.');
      return;
    }
    const isDuplicate = aturan.liburKhusus.some(
      (item) => item.tanggal === tanggal && item.tanggal !== editingDateKey
    );
    if (isDuplicate) {
      onNotify('error', `Tanggal ${tanggal} sudah terdaftar pada libur khusus lain.`);
      return;
    }

    const nextLibur = aturan.liburKhusus
      .map((item) => (item.tanggal === editingDateKey ? { tanggal, nama } : item))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    onChangeAturan({
      ...aturan,
      liburKhusus: nextLibur,
    });
    cancelEdit();
    onNotify('success', 'Data libur khusus berhasil diperbarui.');
  };

  const confirmDeleteLibur = () => {
    if (!pendingDelete) return;
    const nextLibur = aturan.liburKhusus.filter(
      (item) => item.tanggal !== pendingDelete.tanggal
    );
    onChangeAturan({
      ...aturan,
      liburKhusus: nextLibur,
    });
    onNotify('success', `Libur khusus "${pendingDelete.nama}" dihapus.`);
    setPendingDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* Status Hari Ini (WITA) & Pengecualian Masuk Khusus */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Zona waktu WITA (Asia/Makassar) · {infoWaktu.teksTanggal}
            </p>
            <h2
              className={`mt-1 text-lg font-semibold ${
                statusHariIni.libur ? 'text-orange-800' : 'text-emerald-800'
              }`}
            >
              {statusHariIni.libur
                ? `Hari ini: libur (${statusHariIni.alasan})`
                : 'Hari ini: hari kerja'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Aturan hari libur hanya mengatur mode tampilan papan dan teks laporan; data status
              pegawai tidak diubah atau dihapus otomatis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hariIniMasukKhusus ? (
              <button
                type="button"
                onClick={() => handleBatalkanMasukKhusus(infoWaktu.tanggal)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Batalkan Tetap Masuk Hari Ini</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleTandaiHariIniMasuk}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Tandai hari ini tetap masuk</span>
              </button>
            )}
          </div>
        </div>

        {masukKhususTerurut.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-700">
              Tanggal Ditandai Tetap Masuk ({masukKhususTerurut.length})
            </p>
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
              {masukKhususTerurut.map((item) => (
                <li
                  key={item.tanggal}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <div className="tabular-nums">
                    <span className="font-medium text-slate-900">
                      {formatTanggalDenganHariID(item.tanggal)}
                    </span>
                    <span className="ml-2 font-mono text-xs text-slate-500">
                      ({item.tanggal})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBatalkanMasukKhusus(item.tanggal)}
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Batalkan
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Hari Libur Mingguan */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Hari Libur Mingguan</h2>
        <p className="mt-1 text-sm text-slate-600">
          Centang hari yang secara rutin merupakan hari libur (bawaan: Sabtu dan Minggu).
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {URUTAN_HARI_UI.map((hariKe) => {
            const checked = aturan.hariLiburMingguan.includes(hariKe);
            return (
              <label
                key={hariKe}
                className={`flex min-h-12 items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  checked
                    ? 'border-orange-300 bg-orange-50/70 text-orange-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleHariMingguan(hariKe)}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>{NAMA_HARI_INDONESIA[hariKe]}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Daftar Libur Khusus */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Libur Khusus (Tanggal Merah &amp; Cuti Bersama)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Tambahkan tanggal merah atau cuti bersama secara manual. Tanggal ganda tidak diizinkan.
        </p>

        <form
          onSubmit={handleAddLiburKhusus}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label htmlFor="libur-tanggal" className="mb-1 block text-xs font-medium text-slate-600">
              Tanggal
            </label>
            <input
              id="libur-tanggal"
              type="date"
              value={newTanggal}
              onChange={(e) => setNewTanggal(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              required
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="libur-nama" className="mb-1 block text-xs font-medium text-slate-600">
              Nama Hari Libur
            </label>
            <input
              id="libur-nama"
              type="text"
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder="Contoh: Cuti Bersama"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              required
            />
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah</span>
            </button>
          </div>
        </form>

        <div className="mt-5 border-t border-slate-200 pt-4">
          {liburTerurut.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada libur khusus yang ditambahkan.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {liburTerurut.map((item) => {
                const isEditing = editingDateKey === item.tanggal;
                return (
                  <li
                    key={item.tanggal}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                        <input
                          type="date"
                          value={editTanggal}
                          onChange={(e) => setEditTanggal(e.target.value)}
                          aria-label="Ubah tanggal libur"
                          className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editNama}
                          onChange={(e) => setEditNama(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEdit();
                            } else if (e.key === 'Escape') {
                              cancelEdit();
                            }
                          }}
                          aria-label="Ubah nama libur"
                          className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <Check className="h-4 w-4" />
                            <span>Simpan</span>
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <X className="h-4 w-4" />
                            <span>Batal</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{item.nama}</p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {formatTanggalDenganHariID(item.tanggal)} ·{' '}
                            <span className="font-mono">{item.tanggal}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(item)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:border-red-200 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus Libur Khusus"
        description={`Hapus "${pendingDelete?.nama ?? ''}" (${pendingDelete?.tanggal ?? ''}) dari daftar libur khusus?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        onConfirm={confirmDeleteLibur}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
