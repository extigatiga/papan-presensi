import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Pegawai, ToastType } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface CategoryManagerProps {
  kategoriAbsen: string[];
  pegawaiList: Pegawai[];
  onUpdateCategoriesAndEmployees: (nextCategories: string[], nextPegawai?: Pegawai[]) => void;
  onNotify: (type: ToastType, text: string) => void;
}

export function CategoryManager({
  kategoriAbsen,
  pegawaiList,
  onUpdateCategoriesAndEmployees,
  onNotify,
}: CategoryManagerProps) {
  const [newCategory, setNewCategory] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [pendingDelete, setPendingDelete] = useState<{
    name: string;
    usageCount: number;
  } | null>(null);

  const usageMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of pegawaiList) {
      if (p.kategori) {
        counts.set(p.kategori, (counts.get(p.kategori) ?? 0) + 1);
      }
    }
    return counts;
  }, [pegawaiList]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCategory.trim();
    if (!cleaned) {
      onNotify('error', 'Nama kategori tidak boleh kosong.');
      return;
    }
    const exists = kategoriAbsen.some((k) => k.toLowerCase() === cleaned.toLowerCase());
    if (exists) {
      onNotify('error', `Kategori "${cleaned}" sudah ada.`);
      return;
    }
    onUpdateCategoriesAndEmployees([...kategoriAbsen, cleaned]);
    setNewCategory('');
    onNotify('success', `Kategori "${cleaned}" ditambahkan.`);
  };

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditingValue(kategoriAbsen[index]);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditingValue('');
  };

  const saveEdit = (index: number) => {
    const oldName = kategoriAbsen[index];
    const nextName = editingValue.trim();

    if (!nextName) {
      onNotify('error', 'Nama kategori tidak boleh kosong.');
      return;
    }

    const duplicate = kategoriAbsen.some(
      (k, i) => i !== index && k.toLowerCase() === nextName.toLowerCase()
    );
    if (duplicate) {
      onNotify('error', `Kategori "${nextName}" sudah digunakan.`);
      return;
    }

    if (oldName === nextName) {
      cancelEdit();
      return;
    }

    const nextCategories = kategoriAbsen.map((k, i) => (i === index ? nextName : k));
    const nowIso = new Date().toISOString();
    const nextPegawai = pegawaiList.map((p) =>
      p.kategori === oldName ? { ...p, kategori: nextName, diperbaruiPada: nowIso } : p
    );

    onUpdateCategoriesAndEmployees(nextCategories, nextPegawai);
    cancelEdit();
    onNotify('success', `Kategori "${oldName}" diubah menjadi "${nextName}".`);
  };

  const requestDelete = (name: string) => {
    const usageCount = usageMap.get(name) ?? 0;
    setPendingDelete({ name, usageCount });
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    const { name, usageCount } = pendingDelete;
    const nextCategories = kategoriAbsen.filter((k) => k !== name);

    if (usageCount > 0) {
      const nowIso = new Date().toISOString();
      const nextPegawai = pegawaiList.map((p) =>
        p.kategori === name ? { ...p, kategori: null, diperbaruiPada: nowIso } : p
      );
      onUpdateCategoriesAndEmployees(nextCategories, nextPegawai);
      onNotify(
        'success',
        `Kategori "${name}" dihapus dan ${usageCount} pegawai diubah menjadi tanpa kategori.`
      );
    } else {
      onUpdateCategoriesAndEmployees(nextCategories);
      onNotify('success', `Kategori "${name}" dihapus.`);
    }

    setPendingDelete(null);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Tambah Kategori Absen</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Kategori ini muncul pada pilihan dropdown saat pegawai ditandai Tidak Hadir.
        </p>

        <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="tambah-kategori" className="sr-only">
            Nama kategori baru
          </label>
          <input
            id="tambah-kategori"
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Contoh: Izin, Diklat, WFH"
            className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Kategori</span>
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Daftar Kategori ({kategoriAbsen.length})
          </h2>
        </div>

        {kategoriAbsen.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            Belum ada kategori absen. Tambahkan kategori baru di atas.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {kategoriAbsen.map((kat, index) => {
              const isEditing = editingIndex === index;
              const usageCount = usageMap.get(kat) ?? 0;

              return (
                <li
                  key={kat}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  {isEditing ? (
                    <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveEdit(index);
                          } else if (e.key === 'Escape') {
                            cancelEdit();
                          }
                        }}
                        aria-label="Ubah nama kategori"
                        className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        autoFocus
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(index)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <Check className="h-4 w-4" />
                          <span>Simpan</span>
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <X className="h-4 w-4" />
                          <span>Batal</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-sm font-medium text-slate-900">{kat}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {usageCount > 0
                            ? `Sedang dipakai oleh ${usageCount} pegawai`
                            : 'Tidak sedang dipakai pegawai'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(index)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Ubah Nama</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(kat)}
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
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus Kategori Absen"
        description={
          pendingDelete && pendingDelete.usageCount > 0
            ? `Kategori "${pendingDelete.name}" sedang digunakan oleh ${pendingDelete.usageCount} pegawai. Jika dihapus, kategori pegawai tersebut akan dikosongkan. Lanjutkan?`
            : `Apakah Anda yakin ingin menghapus kategori "${pendingDelete?.name ?? ''}"?`
        }
        confirmLabel="Ya, Hapus Kategori"
        cancelLabel="Batal"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
