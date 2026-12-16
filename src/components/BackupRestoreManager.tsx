import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { CadanganSebelumRestore, DataAplikasi, ToastType } from '../types';
import { buildBackupFilename, getBackupStatus, validateDataAplikasi } from '../storage';
import { formatTanggalSingkatWITA } from '../waktu';
import { hasAdminAccount } from '../auth';
import { ConfirmDialog } from './ConfirmDialog';

interface BackupRestoreManagerProps {
  data: DataAplikasi;
  preRestoreBackup: CadanganSebelumRestore | null;
  onBackupCompleted: (backupIso: string) => DataAplikasi;
  onApplyRestore: (restoredData: DataAplikasi, includeAdminAccount: boolean) => void;
  onUndoRestore: () => void;
  onNotify: (type: ToastType, text: string) => void;
}

interface PendingRestorePreview {
  fileName: string;
  data: DataAplikasi;
  migratedFromV1: boolean;
}

export function BackupRestoreManager({
  data,
  preRestoreBackup,
  onBackupCompleted,
  onApplyRestore,
  onUndoRestore,
  onNotify,
}: BackupRestoreManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PendingRestorePreview | null>(null);
  const [includeAdmin, setIncludeAdmin] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [confirmUndoOpen, setConfirmUndoOpen] = useState(false);

  const backupStatus = getBackupStatus(data.pengaturan.terakhirBackup);

  const handleDownloadBackup = () => {
    const now = new Date();
    const nowIso = now.toISOString();
    const updatedData = onBackupCompleted(nowIso);

    try {
      const jsonString = JSON.stringify(updatedData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = buildBackupFilename(now);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify('success', `Backup berhasil diunduh (${buildBackupFilename(now)}).`);
    } catch {
      onNotify('error', 'Gagal mengunduh file backup JSON.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    setPreview(null);
    setIncludeAdmin(false);

    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setRestoreError('File tidak valid: isi file bukan format JSON yang benar.');
        onNotify('error', 'File backup ditolak karena bukan JSON yang valid.');
        return;
      }

      const validated = validateDataAplikasi(parsed);
      if (!validated.valid) {
        setRestoreError(validated.error);
        onNotify('error', 'Struktur data file backup tidak valid.');
        return;
      }

      setPreview({
        fileName: file.name,
        data: validated.data,
        migratedFromV1: Boolean(validated.migratedFromV1),
      });
    } catch {
      setRestoreError('Gagal membaca file yang dipilih.');
      onNotify('error', 'Gagal membaca file backup.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmRestore = () => {
    if (!preview) return;
    onApplyRestore(preview.data, includeAdmin);
    setConfirmRestoreOpen(false);
    setPreview(null);
    setIncludeAdmin(false);
  };

  const handleConfirmUndo = () => {
    onUndoRestore();
    setConfirmUndoOpen(false);
  };

  const previewHadirCount = preview ? preview.data.pegawai.filter((p) => p.hadir).length : 0;
  const previewAbsenCount = preview ? preview.data.pegawai.length - previewHadirCount : 0;
  const backupHasAdmin = preview ? hasAdminAccount(preview.data.pengaturan) : false;

  return (
    <div className="space-y-6">
      {/* Bagian Backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Backup Data (Ekspor JSON)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Unduh seluruh data pegawai, kategori absen, dan pengaturan dalam satu file JSON.
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Backup terakhir:{' '}
              <span className="font-medium text-slate-800">
                {formatTanggalSingkatWITA(data.pengaturan.terakhirBackup)}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Unduh Backup JSON</span>
          </button>
        </div>

        {backupStatus.perluBackup && (
          <div
            role="status"
            className="mt-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <p>
              {backupStatus.belumPernah
                ? 'Anda belum pernah melakukan backup data. Sebaiknya unduh file backup sekarang agar data aman jika browser dibersihkan.'
                : `Backup terakhir sudah berumur ${backupStatus.hariSejakBackup} hari (lebih dari 7 hari). Lakukan backup ulang untuk mengamankan data terbaru.`}
            </p>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>
            File backup berisi daftar data pegawai serta hash dan salt akun admin (bukan password
            asli). Simpan file backup di folder yang aman dan jangan dibagikan ke pihak yang tidak
            berkepentingan.
          </p>
        </div>
      </section>

      {/* Bagian Cadangan Sebelum Restore (jika ada) */}
      {preRestoreBackup && (
        <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-amber-950">
                Cadangan Sebelum Restore Tersedia
              </h2>
              <p className="mt-1 text-sm text-amber-900">
                Data lama sebelum restore terakhir disimpan pada{' '}
                <span className="font-medium">
                  {formatTanggalSingkatWITA(preRestoreBackup.disimpanPada)}
                </span>{' '}
                ({preRestoreBackup.data.pegawai.length} pegawai,{' '}
                {preRestoreBackup.data.kategoriAbsen.length} kategori).
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirmUndoOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-amber-700 bg-white px-4 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Batalkan Restore</span>
            </button>
          </div>
        </section>
      )}

      {/* Bagian Restore */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Restore Data (Impor JSON)</h2>
        <p className="mt-1 text-sm text-slate-600">
          Pilih file backup JSON untuk memulihkan data. Sebelum restore diterapkan, data saat ini
          akan otomatis disimpan sebagai cadangan sebelum restore.
        </p>

        <div className="mt-4">
          <input
            ref={fileInputRef}
            id="restore-file-input"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="sr-only"
          />
          <label
            htmlFor="restore-file-input"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>Pilih File Backup (.json)</span>
          </label>
        </div>

        {restoreError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <p className="font-semibold">File backup ditolak</p>
            <p className="mt-0.5 text-xs text-red-800">{restoreError}</p>
          </div>
        )}

        {preview && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <div className="flex items-center gap-2.5">
              <FileJson className="h-5 w-5 text-slate-700" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Pratinjau File Backup</h3>
                <p className="text-xs text-slate-500">{preview.fileName}</p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Jumlah Pegawai</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                  {preview.data.pegawai.length} orang (Hadir: {previewHadirCount}, Tidak Hadir:{' '}
                  {previewAbsenCount})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Jumlah Kategori Absen</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                  {preview.data.kategoriAbsen.length} kategori
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Tanggal Backup</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {preview.data.pengaturan.terakhirBackup
                    ? formatTanggalSingkatWITA(preview.data.pengaturan.terakhirBackup)
                    : 'Tidak tercatat di file'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Judul Laporan</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {preview.data.pengaturan.judulLaporan}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Kategori di Papan Publik</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {preview.data.pengaturan.tampilkanKategori
                    ? 'Ditampilkan (Sakit/Cuti/Tugas Luar)'
                    : 'Disembunyikan (hanya "Tidak Hadir")'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Pengaturan Hari Libur</dt>
                <dd className="mt-0.5 text-xs text-slate-700 tabular-nums">
                  {preview.migratedFromV1
                    ? 'File backup versi 1 — otomatis dimigrasi ke versi 2 dengan libur bawaan Sabtu & Minggu.'
                    : `Libur mingguan: ${preview.data.pengaturan.hariLiburMingguan.length} hari · Libur khusus: ${preview.data.pengaturan.liburKhusus.length} tanggal · Masuk khusus: ${preview.data.pengaturan.masukKhusus.length} tanggal.`}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-slate-200 pt-4">
              <label className="flex items-start gap-3 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={includeAdmin}
                  onChange={(e) => setIncludeAdmin(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>
                  <span className="font-medium">Sertakan akun admin dari file backup</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Jika tidak dicentang (bawaan), username dan password admin saat ini tetap
                    digunakan.
                    {includeAdmin && !backupHasAdmin
                      ? ' Perhatian: file backup ini tidak berisi akun admin.'
                      : ''}
                  </span>
                </span>
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmRestoreOpen(true)}
                className="min-h-11 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                Terapkan Restore
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setIncludeAdmin(false);
                }}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmRestoreOpen}
        title="Konfirmasi Restore Data"
        description={`Data saat ini (${data.pegawai.length} pegawai) akan diganti dengan data dari file backup (${preview?.data.pegawai.length ?? 0} pegawai). Salinan data lama akan disimpan otomatis sehingga Anda masih bisa memilih "Batalkan Restore". Lanjutkan?`}
        confirmLabel="Ya, Terapkan Restore"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={handleConfirmRestore}
        onCancel={() => setConfirmRestoreOpen(false)}
      />

      <ConfirmDialog
        open={confirmUndoOpen}
        title="Batalkan Restore"
        description="Data aplikasi akan dikembalikan persis seperti sebelum proses restore terakhir dilakukan. Lanjutkan?"
        confirmLabel="Ya, Kembalikan Data Lama"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={handleConfirmUndo}
        onCancel={() => setConfirmUndoOpen(false)}
      />
    </div>
  );
}
