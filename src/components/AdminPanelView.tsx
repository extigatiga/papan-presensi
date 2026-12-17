import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Copy,
  DatabaseBackup,
  ExternalLink,
  LogOut,
  MessageSquareText,
  Monitor,
  Settings,
  Tags,
  UploadCloud,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  AdminTab,
  AturanHariLibur,
  CadanganSebelumRestore,
  DataAdminCloud,
  DataAplikasi,
  Pegawai,
  StatusPublikasi,
  StatusSinkronAdmin,
  ToastType,
} from '../types';
import { getBackupStatus } from '../storage';
import {
  getPublicBoardUrl,
  loadKonfigurasiAppsScript,
  validasiAlamatSkrip,
} from '../publish';
import { statusHari, waktuSekarangWITA } from '../waktu';
import { EmployeeManager } from './EmployeeManager';
import { BoardView } from './BoardView';
import { ReportSection } from './ReportSection';
import { PublishManager } from './PublishManager';
import { CategoryManager } from './CategoryManager';
import { HolidayManager } from './HolidayManager';
import { BackupRestoreManager } from './BackupRestoreManager';
import { SettingsManager } from './SettingsManager';

interface AdminPanelViewProps {
  data: DataAplikasi;
  preRestoreBackup: CadanganSebelumRestore | null;
  statusPublikasi: StatusPublikasi;
  adaPerubahanBelumDipublikasikan: boolean;
  statusSinkronAdmin: StatusSinkronAdmin;
  adaPerubahanAdminBelumDisimpan: boolean;
  storageWarning: string | null;
  onChangePegawai: (nextPegawai: Pegawai[]) => void;
  onUpdateCategoriesAndEmployees: (nextCategories: string[], nextPegawai?: Pegawai[]) => void;
  onChangeAturanLibur: (nextAturan: AturanHariLibur) => void;
  onBackupCompleted: (backupIso: string) => DataAplikasi;
  onApplyRestore: (restoredData: DataAplikasi, includeAdminAccount: boolean) => void;
  onUndoRestore: () => void;
  onSaveBoardName: (namaBaru: string) => void;
  onSaveReportTitle: (judulBaru: string) => void;
  onChangePassword: (newSalt: string, newHash: string) => void;
  onMarkPublished: (waktuIso: string) => void;
  onMarkAdminSynced: (waktuIso: string) => void;
  onApplyCloudAdminData: (cloudData: DataAdminCloud, disimpanPada: string | null) => void;
  onOpenPublicBoard: () => void;
  onLogout: () => void;
  onNotify: (type: ToastType, text: string) => void;
}

const TABS: { id: AdminTab; label: string; icon: LucideIcon }[] = [
  { id: 'pegawai', label: 'Daftar Pegawai', icon: Users },
  { id: 'pratinjau', label: 'Pratinjau Papan', icon: Monitor },
  { id: 'laporan', label: 'Laporan WhatsApp', icon: MessageSquareText },
  { id: 'publikasikan', label: 'Publikasikan', icon: UploadCloud },
  { id: 'kategori', label: 'Kategori Absen', icon: Tags },
  { id: 'libur', label: 'Hari Libur', icon: CalendarDays },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export function AdminPanelView({
  data,
  preRestoreBackup,
  statusPublikasi,
  adaPerubahanBelumDipublikasikan,
  statusSinkronAdmin,
  adaPerubahanAdminBelumDisimpan,
  storageWarning,
  onChangePegawai,
  onUpdateCategoriesAndEmployees,
  onChangeAturanLibur,
  onBackupCompleted,
  onApplyRestore,
  onUndoRestore,
  onSaveBoardName,
  onSaveReportTitle,
  onChangePassword,
  onMarkPublished,
  onMarkAdminSynced,
  onApplyCloudAdminData,
  onOpenPublicBoard,
  onLogout,
  onNotify,
}: AdminPanelViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('pegawai');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const backupStatus = getBackupStatus(data.pengaturan.terakhirBackup);
  const infoWaktu = waktuSekarangWITA();
  const statusHariIni = statusHari(infoWaktu.tanggal, data.pengaturan);
  const activeTabLabel = TABS.find((t) => t.id === activeTab)?.label ?? 'Daftar Pegawai';

  useEffect(() => {
    if (!isSidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  const handleSelectTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleCopyPublicLink = async () => {
    const config = loadKonfigurasiAppsScript();
    const checked = validasiAlamatSkrip(config.alamatSkrip);
    if (!checked.valid) {
      setActiveTab('publikasikan');
      onNotify(
        'info',
        'Isi dan simpan Alamat Skrip di tab Publikasikan terlebih dahulu untuk menyalin tautan papan publik.'
      );
      return;
    }

    const url = getPublicBoardUrl(checked.url);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
        onNotify('success', 'Tautan papan publik berhasil disalin.');
        return;
      }
      throw new Error('Clipboard API tidak tersedia');
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = url;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.focus();
        temp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(temp);
        if (ok) {
          onNotify('success', 'Tautan papan publik berhasil disalin.');
          return;
        }
      } catch {
        // Lanjut ke pesan info
      }
      setActiveTab('publikasikan');
      onNotify('info', 'Salin tautan papan publik dari halaman Publikasikan.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200 bg-white">
        <div className="flex h-full items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-expanded={isSidebarOpen}
              aria-controls="admin-sidebar"
              aria-label={isSidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <span className="sr-only">
                {isSidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              </span>
              <span className="relative block h-4 w-5" aria-hidden="true">
                <span
                  className={`absolute left-0 top-1/2 block h-0.5 w-5 rounded-full bg-slate-800 transition-all duration-200 ease-out ${
                    isSidebarOpen ? 'translate-y-0 rotate-45' : '-translate-y-1.5 rotate-0'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 block h-0.5 w-5 rounded-full bg-slate-800 transition-all duration-200 ease-out ${
                    isSidebarOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 block h-0.5 w-5 rounded-full bg-slate-800 transition-all duration-200 ease-out ${
                    isSidebarOpen ? 'translate-y-0 -rotate-45' : 'translate-y-1.5 rotate-0'
                  }`}
                />
              </span>
            </button>

            <div className="flex min-w-0 items-baseline gap-2.5">
              <span className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                Panel Admin
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="hidden truncate text-sm font-medium text-slate-600 sm:inline">
                {activeTabLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyPublicLink()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Copy className="h-4 w-4" />
              <span className="hidden md:inline">Salin Tautan Papan Publik</span>
              <span className="md:hidden">Salin Tautan</span>
            </button>
            <button
              type="button"
              onClick={onOpenPublicBoard}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-4 w-4" />
              <span className="hidden sm:inline">Papan Publik</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative flex min-h-[calc(100vh-4rem)]">
        {/* Lapisan latar belakang mobile saat navigasi samping terbuka */}
        {isSidebarOpen && (
          <div
            aria-hidden="true"
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 top-16 z-20 bg-slate-900/30 lg:hidden"
          />
        )}

        {/* Navigasi samping */}
        <aside
          id="admin-sidebar"
          aria-label="Menu Admin"
          aria-hidden={!isSidebarOpen}
          className={`fixed bottom-0 left-0 top-16 z-30 w-64 overflow-y-auto border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:sticky lg:top-16 lg:z-10 lg:h-[calc(100vh-4rem)] lg:shrink-0 lg:overflow-x-hidden lg:transition-[width] lg:duration-200 lg:ease-out ${
            isSidebarOpen
              ? 'translate-x-0 shadow-lg lg:w-64 lg:shadow-none'
              : '-translate-x-full shadow-none lg:w-0 lg:translate-x-0 lg:border-r-0'
          }`}
        >
          <nav className="w-64 space-y-1 p-3">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  tabIndex={isSidebarOpen ? 0 : -1}
                  onClick={() => handleSelectTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-white' : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.id === 'publikasikan' && adaPerubahanBelumDipublikasikan && (
                    <span
                      title="Ada perubahan belum dipublikasikan"
                      className={`shrink-0 text-xs font-semibold ${
                        active ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      *
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3.5 text-sm">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              className={
                statusHariIni.libur
                  ? 'font-semibold text-orange-800'
                  : 'font-semibold text-emerald-800'
              }
            >
              {statusHariIni.libur
                ? `Hari ini: libur (${statusHariIni.alasan})`
                : 'Hari ini: hari kerja'}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="text-slate-600 tabular-nums">{infoWaktu.teksTanggal} (WITA)</span>
          </div>
          {activeTab !== 'libur' && (
            <button
              type="button"
              onClick={() => setActiveTab('libur')}
              className="text-xs font-medium text-slate-600 underline underline-offset-4 transition-colors hover:text-slate-900"
            >
              Atur Hari Libur
            </button>
          )}
        </div>

        {storageWarning && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Peringatan Penyimpanan Lokal</p>
              <p className="mt-0.5 text-amber-900">{storageWarning}</p>
            </div>
          </div>
        )}

        {adaPerubahanBelumDipublikasikan && activeTab !== 'publikasikan' && (
          <div
            role="status"
            className="mb-5 flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <p>Ada perubahan yang belum dipublikasikan ke Papan Publik (#/papan).</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('publikasikan')}
              className="min-h-10 rounded-lg border border-amber-700 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              Publikasikan Sekarang
            </button>
          </div>
        )}

        {backupStatus.perluBackup && activeTab !== 'backup' && (
          <div
            role="status"
            className="mb-5 flex flex-col gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <p>
                {backupStatus.belumPernah
                  ? 'Data belum pernah di-backup. Unduh salinan JSON agar data tetap aman.'
                  : `Backup terakhir sudah lebih dari 7 hari (${backupStatus.hariSejakBackup} hari lalu).`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Buka Backup
            </button>
          </div>
        )}

        {activeTab === 'pegawai' && (
          <EmployeeManager
            pegawaiList={data.pegawai}
            kategoriAbsen={data.kategoriAbsen}
            onChangePegawai={onChangePegawai}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'pratinjau' && (
          <BoardView
            data={data}
            onGoToEmployees={() => setActiveTab('pegawai')}
          />
        )}

        {activeTab === 'laporan' && (
          <ReportSection data={data} onNotify={onNotify} />
        )}

        {activeTab === 'publikasikan' && (
          <PublishManager
            data={data}
            statusPublikasi={statusPublikasi}
            adaPerubahanBelumDipublikasikan={adaPerubahanBelumDipublikasikan}
            statusSinkronAdmin={statusSinkronAdmin}
            adaPerubahanAdminBelumDisimpan={adaPerubahanAdminBelumDisimpan}
            onMarkPublished={onMarkPublished}
            onMarkAdminSynced={onMarkAdminSynced}
            onApplyCloudAdminData={onApplyCloudAdminData}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'kategori' && (
          <CategoryManager
            kategoriAbsen={data.kategoriAbsen}
            pegawaiList={data.pegawai}
            onUpdateCategoriesAndEmployees={onUpdateCategoriesAndEmployees}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'libur' && (
          <HolidayManager
            aturan={data.pengaturan}
            onChangeAturan={onChangeAturanLibur}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'backup' && (
          <BackupRestoreManager
            data={data}
            preRestoreBackup={preRestoreBackup}
            onBackupCompleted={onBackupCompleted}
            onApplyRestore={onApplyRestore}
            onUndoRestore={onUndoRestore}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'pengaturan' && (
          <SettingsManager
            pengaturan={data.pengaturan}
            onSaveBoardName={onSaveBoardName}
            onSaveReportTitle={onSaveReportTitle}
            onChangePassword={onChangePassword}
            onNotify={onNotify}
          />
        )}

        {/* Catatan keamanan jujur & info rute */}
        <footer className="mt-8 space-y-1.5 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
          <p>
            Alamat Admin: <span className="font-mono text-slate-700">#/admin</span> · Alamat Papan
            Publik: <span className="font-mono text-slate-700">#/papan</span>
          </p>
          <p>
            Catatan: Login ini hanya pembatas tampilan, bukan pengaman data, karena aplikasi
            berjalan di browser. Sesi admin akan keluar otomatis setelah 15 menit tanpa aktivitas.
          </p>
        </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
