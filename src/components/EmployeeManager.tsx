import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck2,
  GripVertical,
  ListPlus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Pegawai, ToastType } from '../types';
import { generateId } from '../storage';
import {
  apakahAbsenSudahLewat,
  batasAkhirAbsen,
  formatTanggalDMY,
  waktuSekarangWITA,
} from '../waktu';
import { ConfirmDialog } from './ConfirmDialog';
import { DateRangeInputID } from './DateRangeInputID';

interface DragState {
  id: string;
  nama: string;
  fromIndex: number;
  dropSlot: number;
  pointerX: number;
  pointerY: number;
}

interface ParsedBatchEntry {
  nama: string;
  divisi: string;
  isDuplicate: boolean;
}

/**
 * Mem-parsing teks daftar pegawai (satu baris satu pegawai).
 * Mendukung salin-tempel langsung 2 kolom dari Excel/Google Sheets (Tab),
 * atau pemisah titik koma (;) dan pipa (|). Koma tidak dijadikan pemisah agar
 * gelar seperti ", S.Kom." tetap utuh sebagai bagian dari nama.
 */
function parseBatchEmployees(
  rawText: string,
  defaultDivisi: string,
  existingNames: Set<string>,
  skipDuplicates: boolean
): ParsedBatchEntry[] {
  const lines = rawText.split(/\r?\n/);
  const seenInBatch = new Set<string>();
  const fallbackDivisi = defaultDivisi.trim();
  const entries: ParsedBatchEntry[] = [];

  for (const rawLine of lines) {
    // Hapus nomor urut di awal baris jika disalin dari daftar bernomor/bullet (mis. "1. ", "2) ", "- ")
    const cleaned = rawLine.replace(/^\s*(?:\d+\s*[.)]|[-*•])\s+/, '').trim();
    if (!cleaned) continue;

    let namaPart = cleaned;
    let divisiPart = '';

    if (cleaned.includes('\t')) {
      const [first, ...rest] = cleaned.split('\t');
      namaPart = first.trim();
      divisiPart = rest.join(' ').trim();
    } else if (cleaned.includes(';')) {
      const [first, ...rest] = cleaned.split(';');
      namaPart = first.trim();
      divisiPart = rest.join(';').trim();
    } else if (cleaned.includes('|')) {
      const [first, ...rest] = cleaned.split('|');
      namaPart = first.trim();
      divisiPart = rest.join('|').trim();
    }

    if (!namaPart) continue;

    const key = namaPart.toLowerCase();
    const alreadyExists = existingNames.has(key) || seenInBatch.has(key);
    const isDuplicate = skipDuplicates && alreadyExists;
    if (!isDuplicate) {
      seenInBatch.add(key);
    }

    entries.push({
      nama: namaPart,
      divisi: divisiPart || fallbackDivisi,
      isDuplicate,
    });
  }

  return entries;
}

interface EmployeeManagerProps {
  pegawaiList: Pegawai[];
  kategoriAbsen: string[];
  onChangePegawai: (nextList: Pegawai[]) => void;
  onNotify: (type: ToastType, text: string) => void;
}

export function EmployeeManager({
  pegawaiList,
  kategoriAbsen,
  onChangePegawai,
  onNotify,
}: EmployeeManagerProps) {
  const [newNama, setNewNama] = useState('');
  const [newDivisi, setNewDivisi] = useState('');
  const [filterQuery, setFilterQuery] = useState('');

  const [pendingDelete, setPendingDelete] = useState<Pegawai | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmResetExpiredOpen, setConfirmResetExpiredOpen] = useState(false);

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [batchDefaultDivisi, setBatchDefaultDivisi] = useState('');
  const [batchSkipDuplicates, setBatchSkipDuplicates] = useState(true);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const pegawaiListRef = useRef<Pegawai[]>(pegawaiList);
  pegawaiListRef.current = pegawaiList;

  const normalizedFilter = filterQuery.trim().toLowerCase();
  const isFiltering = normalizedFilter.length > 0;

  const displayedEmployees = useMemo(() => {
    if (!isFiltering) return pegawaiList;
    return pegawaiList.filter(
      (p) =>
        p.nama.toLowerCase().includes(normalizedFilter) ||
        p.divisi.toLowerCase().includes(normalizedFilter)
    );
  }, [pegawaiList, isFiltering, normalizedFilter]);

  const jumlahTidakHadir = useMemo(
    () => pegawaiList.filter((p) => !p.hadir).length,
    [pegawaiList]
  );

  const hariIniWita = useMemo(() => waktuSekarangWITA().tanggal, []);

  const pegawaiAbsenLewat = useMemo(
    () =>
      pegawaiList.filter((p) =>
        apakahAbsenSudahLewat(
          p.hadir,
          batasAkhirAbsen(p.tanggalAwal, p.tanggalAkhir),
          hariIniWita
        )
      ),
    [pegawaiList, hariIniWita]
  );

  const existingNameSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of pegawaiList) {
      const normalized = p.nama.trim().toLowerCase();
      if (normalized) set.add(normalized);
    }
    return set;
  }, [pegawaiList]);

  const parsedBatchEntries = useMemo(
    () => parseBatchEmployees(batchText, batchDefaultDivisi, existingNameSet, batchSkipDuplicates),
    [batchText, batchDefaultDivisi, existingNameSet, batchSkipDuplicates]
  );

  const validBatchEntries = useMemo(
    () => parsedBatchEntries.filter((entry) => !entry.isDuplicate),
    [parsedBatchEntries]
  );

  const skippedDuplicateCount = parsedBatchEntries.length - validBatchEntries.length;

  useEffect(() => {
    if (!batchModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBatchModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [batchModalOpen]);

  const handleCloseBatchModal = () => {
    setBatchModalOpen(false);
  };

  const handleSubmitBatchAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (validBatchEntries.length === 0) {
      onNotify(
        'error',
        skippedDuplicateCount > 0
          ? 'Semua nama yang dimasukkan sudah ada di daftar pegawai.'
          : 'Masukkan minimal satu nama pegawai terlebih dahulu.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const addedList: Pegawai[] = validBatchEntries.map((entry) => ({
      id: generateId(),
      nama: entry.nama,
      divisi: entry.divisi,
      hadir: true,
      kategori: null,
      tanggalAwal: null,
      tanggalAkhir: null,
      keterangan: '',
      diperbaruiPada: nowIso,
    }));

    onChangePegawai([...pegawaiList, ...addedList]);
    setBatchText('');
    setBatchDefaultDivisi('');
    setBatchModalOpen(false);

    const suffix =
      skippedDuplicateCount > 0 ? ` (${skippedDuplicateCount} nama duplikat dilewati)` : '';
    onNotify('success', `${addedList.length} pegawai berhasil ditambahkan${suffix}.`);
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const namaBersih = newNama.trim();
    if (!namaBersih) {
      onNotify('error', 'Nama pegawai tidak boleh kosong.');
      return;
    }

    const baru: Pegawai = {
      id: generateId(),
      nama: namaBersih,
      divisi: newDivisi.trim(),
      hadir: true,
      kategori: null,
      tanggalAwal: null,
      tanggalAkhir: null,
      keterangan: '',
      diperbaruiPada: new Date().toISOString(),
    };

    onChangePegawai([...pegawaiList, baru]);
    setNewNama('');
    setNewDivisi('');
    onNotify('success', `Pegawai "${namaBersih}" ditambahkan.`);
  };

  const updateEmployee = (id: string, patch: Partial<Pegawai>) => {
    const nowIso = new Date().toISOString();
    const next = pegawaiList.map((p) =>
      p.id === id ? { ...p, ...patch, diperbaruiPada: nowIso } : p
    );
    onChangePegawai(next);
  };

  const handleToggleStatus = (pegawai: Pegawai, jadiHadir: boolean) => {
    if (pegawai.hadir === jadiHadir) return;
    if (jadiHadir) {
      updateEmployee(pegawai.id, {
        hadir: true,
        kategori: null,
        tanggalAwal: null,
        tanggalAkhir: null,
        keterangan: '',
      });
    } else {
      updateEmployee(pegawai.id, {
        hadir: false,
        kategori: pegawai.kategori ?? kategoriAbsen[0] ?? null,
      });
    }
  };

  const computeDropSlot = useCallback((clientY: number): number => {
    const list = pegawaiListRef.current;
    for (let i = 0; i < list.length; i++) {
      const el = rowRefs.current.get(list[i].id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        return i;
      }
    }
    return list.length;
  }, []);

  const handleMoveKeyboard = (index: number, direction: -1 | 1) => {
    if (isFiltering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= pegawaiList.length) return;
    const next = [...pegawaiList];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onChangePegawai(next);
  };

  const startGrabDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    pegawai: Pegawai,
    index: number
  ) => {
    if (isFiltering || pegawaiList.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    const initial: DragState = {
      id: pegawai.id,
      nama: pegawai.nama || '(Tanpa Nama)',
      fromIndex: index,
      dropSlot: index,
      pointerX: e.clientX,
      pointerY: e.clientY,
    };
    dragStateRef.current = initial;
    setDragState(initial);
  };

  useEffect(() => {
    if (!dragState) return;

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;

      // Gulir otomatis perlahan jika mendekati tepi atas/bawah layar
      const edgeThreshold = 72;
      if (e.clientY < edgeThreshold) {
        window.scrollBy(0, -14);
      } else if (e.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy(0, 14);
      }

      const nextSlot = computeDropSlot(e.clientY);
      const updated: DragState = {
        ...current,
        dropSlot: nextSlot,
        pointerX: e.clientX,
        pointerY: e.clientY,
      };
      dragStateRef.current = updated;
      setDragState(updated);
    };

    const finishDrag = (commit: boolean) => {
      const current = dragStateRef.current;
      dragStateRef.current = null;
      setDragState(null);

      if (!commit || !current) return;
      const { fromIndex, dropSlot } = current;
      if (dropSlot === fromIndex || dropSlot === fromIndex + 1) return;

      const list = pegawaiListRef.current;
      if (fromIndex < 0 || fromIndex >= list.length) return;
      const next = [...list];
      const [moved] = next.splice(fromIndex, 1);
      const targetIndex = dropSlot > fromIndex ? dropSlot - 1 : dropSlot;
      next.splice(targetIndex, 0, moved);
      onChangePegawai(next);
    };

    const handlePointerUp = () => finishDrag(true);
    const handlePointerCancel = () => finishDrag(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishDrag(false);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [Boolean(dragState), computeDropSlot, onChangePegawai]);

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const nama = pendingDelete.nama || '(Tanpa Nama)';
    onChangePegawai(pegawaiList.filter((p) => p.id !== pendingDelete.id));
    setPendingDelete(null);
    onNotify('success', `Pegawai "${nama}" dihapus.`);
  };

  const handleConfirmResetAll = () => {
    const nowIso = new Date().toISOString();
    const next = pegawaiList.map((p) => ({
      ...p,
      hadir: true,
      kategori: null,
      tanggalAwal: null,
      tanggalAkhir: null,
      keterangan: '',
      diperbaruiPada: nowIso,
    }));
    onChangePegawai(next);
    setConfirmResetOpen(false);
    onNotify('success', 'Semua pegawai diatur ulang menjadi Hadir.');
  };

  const handleConfirmResetExpired = () => {
    const expiredIds = new Set(pegawaiAbsenLewat.map((p) => p.id));
    if (expiredIds.size === 0) {
      setConfirmResetExpiredOpen(false);
      return;
    }

    const nowIso = new Date().toISOString();
    const next = pegawaiList.map((p) =>
      expiredIds.has(p.id)
        ? {
            ...p,
            hadir: true,
            kategori: null,
            tanggalAwal: null,
            tanggalAkhir: null,
            keterangan: '',
            diperbaruiPada: nowIso,
          }
        : p
    );

    onChangePegawai(next);
    setConfirmResetExpiredOpen(false);
    onNotify(
      'success',
      `${expiredIds.size} pegawai yang tanggal absennya sudah lewat dikembalikan menjadi Hadir.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Formulir Tambah Pegawai */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setBatchModalOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ListPlus className="h-4 w-4" />
            <span>Tambah Banyak</span>
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={pegawaiAbsenLewat.length === 0}
              onClick={() => setConfirmResetExpiredOpen(true)}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 tabular-nums ${
                pegawaiAbsenLewat.length > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <CalendarCheck2 className="h-4 w-4" />
              <span>
                {pegawaiAbsenLewat.length > 0
                  ? `Reset yang Sudah Lewat (${pegawaiAbsenLewat.length})`
                  : 'Reset yang Sudah Lewat'}
              </span>
            </button>
            <button
              type="button"
              disabled={pegawaiList.length === 0 || jumlahTidakHadir === 0}
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Semua ke Hadir</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={handleAddEmployee}
          className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <label htmlFor="tambah-nama" className="sr-only">
              Nama Pegawai
            </label>
            <input
              id="tambah-nama"
              type="text"
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder="Nama pegawai (wajib)"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="tambah-divisi" className="sr-only">
              Divisi / Bagian (opsional)
            </label>
            <input
              id="tambah-divisi"
              type="text"
              value={newDivisi}
              onChange={(e) => setNewDivisi(e.target.value)}
              placeholder="Divisi / unit kerja (opsional)"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah</span>
            </button>
          </div>
        </form>
      </section>

      {/* Daftar Pegawai */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daftar Pegawai ({pegawaiList.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Hadir: {pegawaiList.length - jumlahTidakHadir} · Tidak Hadir: {jumlahTidakHadir}.
              Tahan dan seret pegangan di kiri baris untuk mengatur urutan pada papan dan laporan
              WhatsApp.
            </p>
          </div>

          {pegawaiList.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Saring nama..."
                aria-label="Saring daftar pegawai"
                className="min-h-10 w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label="Hapus saringan"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {isFiltering && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
            Menampilkan {displayedEmployees.length} dari {pegawaiList.length} pegawai. Pengurutan
            seret-dan-lepas dinonaktifkan selama pencarian aktif.
          </div>
        )}

        {pegawaiList.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">Belum ada pegawai terdaftar.</p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan pegawai menggunakan formulir di atas atau pulihkan dari file backup JSON.
            </p>
          </div>
        ) : displayedEmployees.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-slate-600">
              Tidak ada pegawai yang cocok dengan pencarian "{filterQuery.trim()}".
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {displayedEmployees.map((pegawai, idx) => {
              const actualIndex = isFiltering
                ? pegawaiList.findIndex((p) => p.id === pegawai.id)
                : idx;
              const kategoriTidakTerdaftar =
                pegawai.kategori !== null &&
                pegawai.kategori.trim() !== '' &&
                !kategoriAbsen.includes(pegawai.kategori);

              const isDraggingThis = dragState?.id === pegawai.id;
              const isDropActive =
                dragState !== null &&
                dragState.dropSlot !== dragState.fromIndex &&
                dragState.dropSlot !== dragState.fromIndex + 1;
              const showDropLineTop =
                !isFiltering && isDropActive && dragState.dropSlot === actualIndex;
              const showDropLineBottom =
                !isFiltering &&
                isDropActive &&
                actualIndex === pegawaiList.length - 1 &&
                dragState.dropSlot === pegawaiList.length;

              return (
                <li
                  key={pegawai.id}
                  ref={(el) => {
                    if (el) {
                      rowRefs.current.set(pegawai.id, el);
                    } else {
                      rowRefs.current.delete(pegawai.id);
                    }
                  }}
                  className={`relative p-4 transition-opacity sm:px-5 sm:py-4 ${
                    isDraggingThis ? 'bg-slate-50 opacity-45' : ''
                  }`}
                >
                  {showDropLineTop && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 -top-0.5 z-10 h-1 bg-slate-900"
                    />
                  )}
                  {showDropLineBottom && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 -bottom-0.5 z-10 h-1 bg-slate-900"
                    />
                  )}

                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
                    {/* Pegangan Seret (Grab & Drag) & Nomor */}
                    <div className="flex items-center gap-2 lg:w-20 lg:shrink-0 lg:pt-0.5">
                      <button
                        type="button"
                        onPointerDown={(e) => startGrabDrag(e, pegawai, actualIndex)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            handleMoveKeyboard(actualIndex, -1);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            handleMoveKeyboard(actualIndex, 1);
                          }
                        }}
                        disabled={isFiltering || pegawaiList.length < 2}
                        aria-label={`Tahan dan seret untuk mengubah urutan ${pegawai.nama || 'pegawai'}`}
                        title={
                          isFiltering
                            ? 'Hapus pencarian untuk mengurutkan'
                            : 'Tahan dan seret untuk mengubah urutan (atau gunakan panah atas/bawah)'
                        }
                        className="inline-flex h-11 w-10 shrink-0 touch-none select-none items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800 cursor-grab active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <GripVertical className="h-4 w-4" />
                      </button>
                      <span className="w-7 text-sm font-medium text-slate-500 tabular-nums">
                        {actualIndex + 1}.
                      </span>
                    </div>

                    {/* Input Nama & Divisi */}
                    <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12">
                      <div className="sm:col-span-7">
                        <label htmlFor={`nama-${pegawai.id}`} className="sr-only">
                          Nama pegawai
                        </label>
                        <input
                          id={`nama-${pegawai.id}`}
                          type="text"
                          value={pegawai.nama}
                          onChange={(e) => updateEmployee(pegawai.id, { nama: e.target.value })}
                          placeholder="Nama pegawai"
                          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label htmlFor={`divisi-${pegawai.id}`} className="sr-only">
                          Divisi pegawai
                        </label>
                        <input
                          id={`divisi-${pegawai.id}`}
                          type="text"
                          value={pegawai.divisi}
                          onChange={(e) => updateEmployee(pegawai.id, { divisi: e.target.value })}
                          placeholder="Divisi (opsional)"
                          className="min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                        />
                      </div>

                      {/* Jika Absen: Dropdown Kategori, Rentang Tanggal Absen, serta Keterangan */}
                      {!pegawai.hadir && (
                        <div className="grid grid-cols-1 gap-2.5 pt-1 sm:col-span-12 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <label
                              htmlFor={`kategori-${pegawai.id}`}
                              className="mb-1 block text-xs font-medium text-slate-600"
                            >
                              Kategori Absen
                            </label>
                            <select
                              id={`kategori-${pegawai.id}`}
                              value={pegawai.kategori ?? ''}
                              onChange={(e) =>
                                updateEmployee(pegawai.id, {
                                  kategori: e.target.value === '' ? null : e.target.value,
                                })
                              }
                              className="min-h-11 w-full rounded-lg border border-orange-300 bg-orange-50/50 px-3 py-2 text-sm text-slate-900 focus:border-orange-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-600/15"
                            >
                              <option value="">-- Tanpa Kategori --</option>
                              {kategoriTidakTerdaftar && pegawai.kategori && (
                                <option value={pegawai.kategori}>{pegawai.kategori}</option>
                              )}
                              {kategoriAbsen.map((kat) => (
                                <option key={kat} value={kat}>
                                  {kat}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-7">
                            <label
                              htmlFor={`tgl-rentang-${pegawai.id}`}
                              className="mb-1 block text-xs font-medium text-slate-600"
                            >
                              Tanggal Absen (Awal – Akhir)
                            </label>
                            <DateRangeInputID
                              id={`tgl-rentang-${pegawai.id}`}
                              startDate={pegawai.tanggalAwal}
                              endDate={pegawai.tanggalAkhir}
                              onChange={(nextStart, nextEnd) =>
                                updateEmployee(pegawai.id, {
                                  tanggalAwal: nextStart,
                                  tanggalAkhir: nextEnd,
                                })
                              }
                              ariaLabel={`Rentang tanggal absen ${pegawai.nama || 'pegawai'}`}
                            />
                            {apakahAbsenSudahLewat(
                              pegawai.hadir,
                              batasAkhirAbsen(pegawai.tanggalAwal, pegawai.tanggalAkhir),
                              hariIniWita
                            ) && (
                              <p className="mt-1 text-xs font-medium text-amber-800">
                                Tanggal absen sudah lewat — otomatis tampil Hadir di Papan Publik.
                              </p>
                            )}
                          </div>

                          <div className="sm:col-span-12">
                            <label
                              htmlFor={`ket-${pegawai.id}`}
                              className="mb-1 block text-xs font-medium text-slate-600"
                            >
                              Keterangan (opsional)
                            </label>
                            <input
                              id={`ket-${pegawai.id}`}
                              type="text"
                              value={pegawai.keterangan}
                              onChange={(e) =>
                                updateEmployee(pegawai.id, { keterangan: e.target.value })
                              }
                              placeholder="Misal: Dinas ke Palangka Raya"
                              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Toggle Hadir / Absen & Hapus */}
                    <div className="flex items-center justify-between gap-2 lg:shrink-0">
                      <div
                        role="group"
                        aria-label={`Status kehadiran ${pegawai.nama}`}
                        className="inline-grid grid-cols-2 rounded-lg border border-slate-300 bg-slate-100 p-1"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(pegawai, true)}
                          aria-pressed={pegawai.hadir}
                          className={`min-h-10 rounded-md px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                            pegawai.hadir
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Hadir
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(pegawai, false)}
                          aria-pressed={!pegawai.hadir}
                          className={`min-h-10 rounded-md px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                            !pegawai.hadir
                              ? 'bg-orange-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Absen
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPendingDelete(pegawai)}
                        aria-label={`Hapus pegawai ${pegawai.nama}`}
                        title="Hapus pegawai"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {dragState && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${Math.min(
              Math.max(12, dragState.pointerX - 24),
              window.innerWidth - 260
            )}px, ${Math.min(
              Math.max(12, dragState.pointerY - 24),
              window.innerHeight - 64
            )}px, 0)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-50 flex max-w-xs items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-lg"
        >
          <GripVertical className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="text-slate-400 tabular-nums">{dragState.fromIndex + 1}.</span>
          <span className="truncate">{dragState.nama}</span>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus Pegawai"
        description={`Apakah Anda yakin ingin menghapus "${pendingDelete?.nama || '(Tanpa Nama)'}" dari daftar pegawai? Tindakan ini dapat dibatalkan hanya jika Anda memiliki file backup.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Semua ke Hadir"
        description={`Semua ${jumlahTidakHadir} pegawai yang saat ini berstatus Tidak Hadir akan diubah menjadi Hadir, serta kategori dan keterangannya akan dikosongkan. Lanjutkan?`}
        confirmLabel="Ya, Reset Semua"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={handleConfirmResetAll}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmDialog
        open={confirmResetExpiredOpen}
        title="Reset Pegawai yang Tanggal Absennya Sudah Lewat"
        description={`Ditemukan ${pegawaiAbsenLewat.length} pegawai yang batas tanggal absennya sudah lewat dari hari ini (${formatTanggalDMY(hariIniWita)} WITA): ${pegawaiAbsenLewat
          .slice(0, 5)
          .map((p) => p.nama || '(Tanpa Nama)')
          .join(', ')}${pegawaiAbsenLewat.length > 5 ? `, dan ${pegawaiAbsenLewat.length - 5} lainnya` : ''}. Ubah status mereka menjadi Hadir dan kosongkan data absennya?`}
        confirmLabel="Ya, Reset ke Hadir"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={handleConfirmResetExpired}
        onCancel={() => setConfirmResetExpiredOpen(false)}
      />

      {batchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-add-title"
          onClick={handleCloseBatchModal}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 id="batch-add-title" className="text-base font-semibold text-slate-900">
                  Tambah Banyak Pegawai
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Tempel daftar pegawai satu nama per baris. Untuk menyertakan divisi, salin 2 kolom
                  langsung dari Excel/Google Sheet atau pisahkan dengan titik koma (
                  <span className="font-mono">;</span>) atau <span className="font-mono">|</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseBatchModal}
                aria-label="Tutup jendela tambah banyak pegawai"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitBatchAdd}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                <div>
                  <label
                    htmlFor="batch-pegawai-textarea"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Daftar Pegawai (satu baris satu pegawai)
                  </label>
                  <textarea
                    id="batch-pegawai-textarea"
                    rows={7}
                    value={batchText}
                    onChange={(e) => setBatchText(e.target.value)}
                    placeholder={
                      'Ahmad Fauzi; Keuangan\nSiti Rahmawati; Umum\nBudi Santoso, S.Kom.'
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                  <div>
                    <label
                      htmlFor="batch-default-divisi"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Divisi bawaan jika tidak tertulis (opsional)
                    </label>
                    <input
                      id="batch-default-divisi"
                      type="text"
                      value={batchDefaultDivisi}
                      onChange={(e) => setBatchDefaultDivisi(e.target.value)}
                      placeholder="Misal: Sekretariat"
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>

                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={batchSkipDuplicates}
                      onChange={(e) => setBatchSkipDuplicates(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span>Lewati nama yang sudah ada / duplikat</span>
                  </label>
                </div>

                {parsedBatchEntries.length > 0 && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        Pratinjau: {validBatchEntries.length} pegawai siap ditambahkan
                      </span>
                      {skippedDuplicateCount > 0 && (
                        <span className="font-medium text-amber-800 tabular-nums">
                          {skippedDuplicateCount} duplikat dilewati
                        </span>
                      )}
                    </div>
                    <div className="max-h-44 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-100 text-slate-600">
                          <tr>
                            <th className="w-10 px-3 py-2 font-medium">No</th>
                            <th className="px-3 py-2 font-medium">Nama</th>
                            <th className="px-3 py-2 font-medium">Divisi</th>
                            <th className="px-3 py-2 text-right font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {parsedBatchEntries.map((item, idx) => (
                            <tr
                              key={`${item.nama}-${idx}`}
                              className={item.isDuplicate ? 'bg-slate-50 text-slate-400' : ''}
                            >
                              <td className="px-3 py-1.5 tabular-nums text-slate-500">
                                {idx + 1}.
                              </td>
                              <td className="px-3 py-1.5 font-medium">
                                <span className={item.isDuplicate ? 'line-through' : 'text-slate-900'}>
                                  {item.nama}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 text-slate-600">
                                {item.divisi || '-'}
                              </td>
                              <td className="px-3 py-1.5 text-right font-medium">
                                {item.isDuplicate ? (
                                  <span className="text-amber-700">Dilewati</span>
                                ) : (
                                  <span className="text-emerald-700">Ditambahkan</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={handleCloseBatchModal}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={validBatchEntries.length === 0}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <ListPlus className="h-4 w-4" />
                  <span className="tabular-nums">
                    {validBatchEntries.length > 0
                      ? `Tambahkan ${validBatchEntries.length} Pegawai`
                      : 'Tambahkan Pegawai'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
