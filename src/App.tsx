import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AturanHariLibur,
  CadanganSebelumRestore,
  DataAdminCloud,
  DataAplikasi,
  Pegawai,
  StatusPublikasi,
  StatusSinkronAdmin,
  ToastMessage,
  ToastType,
} from './types';
import { generateId, localStorageAdapter } from './storage';
import {
  clearAdminSession,
  createAdminSession,
  getValidAdminSession,
  hasAdminAccount,
  touchAdminSession,
} from './auth';
import {
  getPublicBoardHash,
  hitungHashDataAdmin,
  hitungHashKontenSnapshot,
  loadKonfigurasiAppsScript,
  loadStatusPublikasi,
  loadStatusSinkronAdmin,
  saveStatusPublikasi,
  saveStatusSinkronAdmin,
} from './publish';
import { PublicBoardView } from './components/PublicBoardView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminPanelView } from './components/AdminPanelView';
import { ToastContainer } from './components/ToastContainer';

type AppRoute = 'papan' | 'admin';

function parseHashRoute(hash: string): AppRoute {
  const normalized = hash.trim().toLowerCase();
  if (normalized === '#/admin' || normalized.startsWith('#/admin/')) {
    return 'admin';
  }
  return 'papan';
}

function AdminWorkspace({ onNavigateToPublic }: { onNavigateToPublic: () => void }) {
  const [initialBoot] = useState(() => {
    const available = localStorageAdapter.isAvailable();
    if (!available) {
      return {
        data: localStorageAdapter.loadData().data,
        warning:
          'Penyimpanan lokal (localStorage) tidak tersedia atau diblokir oleh browser. Data tidak akan tersimpan setelah halaman ditutup.',
      };
    }
    const loaded = localStorageAdapter.loadData();
    return {
      data: loaded.data,
      warning: loaded.error,
    };
  });

  const [storageWarning, setStorageWarning] = useState<string | null>(initialBoot.warning);
  const [data, setData] = useState<DataAplikasi>(initialBoot.data);

  const [preRestoreBackup, setPreRestoreBackup] = useState<CadanganSebelumRestore | null>(() =>
    localStorageAdapter.loadPreRestoreBackup()
  );

  const [statusPublikasi, setStatusPublikasi] = useState<StatusPublikasi>(() =>
    loadStatusPublikasi()
  );
  const [currentContentHash, setCurrentContentHash] = useState<string | null>(null);

  const [statusSinkronAdmin, setStatusSinkronAdmin] = useState<StatusSinkronAdmin>(() =>
    loadStatusSinkronAdmin()
  );
  const [currentAdminHash, setCurrentAdminHash] = useState<string | null>(null);

  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    const session = getValidAdminSession();
    return session !== null && hasAdminAccount(initialBoot.data.pengaturan);
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastTouchRef = useRef<number>(0);

  // Hitung hash isi snapshot publik dan data admin saat data berubah
  useEffect(() => {
    let cancelled = false;
    void Promise.all([hitungHashKontenSnapshot(data), hitungHashDataAdmin(data)]).then(
      ([publicHash, adminHash]) => {
        if (!cancelled) {
          setCurrentContentHash(publicHash);
          setCurrentAdminHash(adminHash);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [data]);

  const adaPerubahanBelumDipublikasikan =
    statusPublikasi.hashTerakhir === null ||
    (currentContentHash !== null && currentContentHash !== statusPublikasi.hashTerakhir);

  const adaPerubahanAdminBelumDisimpan =
    statusSinkronAdmin.hashTerakhir === null ||
    (currentAdminHash !== null && currentAdminHash !== statusSinkronAdmin.hashTerakhir);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, text: string) => {
      const id = generateId();
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const persistData = useCallback(
    (nextData: DataAplikasi) => {
      setData(nextData);
      const result = localStorageAdapter.saveData(nextData);
      if (!result.ok && result.error) {
        setStorageWarning(result.error);
        notify('error', result.error);
      }
    },
    [notify]
  );

  // Pantau aktivitas dan batas waktu 15 menit sesi admin
  useEffect(() => {
    if (!isAdminLoggedIn) return;

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouchRef.current < 15_000) return;
      lastTouchRef.current = now;
      const stillValid = touchAdminSession(now);
      if (!stillValid) {
        setIsAdminLoggedIn(false);
        notify('info', 'Sesi admin berakhir otomatis setelah 15 menit tanpa aktivitas.');
      }
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'mousemove'];
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    const interval = window.setInterval(() => {
      if (!getValidAdminSession()) {
        setIsAdminLoggedIn(false);
        notify('info', 'Sesi admin berakhir otomatis setelah 15 menit tanpa aktivitas.');
      }
    }, 10_000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
      window.clearInterval(interval);
    };
  }, [isAdminLoggedIn, notify]);

  const handleSetupAdmin = (credentials: {
    adminUser: string;
    adminPassHash: string;
    adminSalt: string;
  }) => {
    const nextData: DataAplikasi = {
      ...data,
      pengaturan: {
        ...data.pengaturan,
        ...credentials,
      },
    };
    persistData(nextData);
    notify('success', 'Akun admin berhasil dibuat.');
  };

  const handleLoginSuccess = (username: string) => {
    createAdminSession(username);
    lastTouchRef.current = Date.now();
    setIsAdminLoggedIn(true);
    notify('success', `Berhasil masuk sebagai ${username}.`);
  };

  const handleLogout = () => {
    clearAdminSession();
    setIsAdminLoggedIn(false);
    notify('info', 'Anda telah keluar dari Panel Admin.');
  };

  const handleChangePegawai = (nextPegawai: Pegawai[]) => {
    persistData({
      ...data,
      pegawai: nextPegawai,
    });
  };

  const handleUpdateCategoriesAndEmployees = (
    nextCategories: string[],
    nextPegawai?: Pegawai[]
  ) => {
    persistData({
      ...data,
      kategoriAbsen: nextCategories,
      pegawai: nextPegawai ?? data.pegawai,
    });
  };

  const handleChangeAturanLibur = (nextAturan: AturanHariLibur) => {
    persistData({
      ...data,
      pengaturan: {
        ...data.pengaturan,
        hariLiburMingguan: nextAturan.hariLiburMingguan,
        liburKhusus: nextAturan.liburKhusus,
        masukKhusus: [],
      },
    });
  };

  const handleBackupCompleted = (backupIso: string): DataAplikasi => {
    const nextData: DataAplikasi = {
      ...data,
      pengaturan: {
        ...data.pengaturan,
        terakhirBackup: backupIso,
      },
    };
    persistData(nextData);
    return nextData;
  };

  const handleApplyRestore = (restoredData: DataAplikasi, includeAdminAccount: boolean) => {
    const preSaveResult = localStorageAdapter.savePreRestoreBackup(data);
    if (!preSaveResult.ok && preSaveResult.error) {
      notify('error', preSaveResult.error);
    } else {
      setPreRestoreBackup(localStorageAdapter.loadPreRestoreBackup());
    }

    const mergedPengaturan = includeAdminAccount
      ? { ...restoredData.pengaturan }
      : {
          ...restoredData.pengaturan,
          adminUser: data.pengaturan.adminUser,
          adminPassHash: data.pengaturan.adminPassHash,
          adminSalt: data.pengaturan.adminSalt,
        };

    const nextData: DataAplikasi = {
      versi: 2,
      pegawai: restoredData.pegawai,
      kategoriAbsen: restoredData.kategoriAbsen,
      pengaturan: mergedPengaturan,
    };

    persistData(nextData);

    if (includeAdminAccount && !hasAdminAccount(mergedPengaturan)) {
      clearAdminSession();
      setIsAdminLoggedIn(false);
      notify(
        'info',
        'Restore berhasil diterapkan. Karena file backup tidak memiliki akun admin, silakan buat akun admin baru.'
      );
      return;
    }

    notify('success', 'Data backup berhasil diterapkan. Anda dapat membatalkannya kapan saja.');
  };

  const handleUndoRestore = () => {
    if (!preRestoreBackup) return;
    persistData(preRestoreBackup.data);
    localStorageAdapter.clearPreRestoreBackup();
    setPreRestoreBackup(null);
    notify('success', 'Restore dibatalkan. Data sebelumnya telah dikembalikan.');
  };

  const handleSaveBoardName = (namaBaru: string) => {
    persistData({
      ...data,
      pengaturan: {
        ...data.pengaturan,
        namaPapan: namaBaru,
      },
    });
  };

  const handleSaveReportTitle = (judulBaru: string) => {
    persistData({
      ...data,
      pengaturan: {
        ...data.pengaturan,
        judulLaporan: judulBaru,
      },
    });
  };

  const handleChangePassword = (newSalt: string, newHash: string) => {
    persistData({
      ...data,
      pengaturan: {
        ...data.pengaturan,
        adminSalt: newSalt,
        adminPassHash: newHash,
      },
    });
  };

  const handleMarkPublished = useCallback(
    (waktuIso: string) => {
      void hitungHashKontenSnapshot(data).then((hash) => {
        const nextStatus: StatusPublikasi = {
          terakhirDipublikasikan: waktuIso,
          hashTerakhir: hash,
        };
        setCurrentContentHash(hash);
        setStatusPublikasi(nextStatus);
        saveStatusPublikasi(nextStatus);
      });
    },
    [data]
  );

  const handleMarkAdminSynced = useCallback(
    (waktuIso: string) => {
      void hitungHashDataAdmin(data).then((hash) => {
        const nextStatus: StatusSinkronAdmin = {
          terakhirDisimpan: waktuIso,
          hashTerakhir: hash,
        };
        setCurrentAdminHash(hash);
        setStatusSinkronAdmin(nextStatus);
        saveStatusSinkronAdmin(nextStatus);
      });
    },
    [data]
  );

  const handleApplyCloudAdminData = useCallback(
    (cloudData: DataAdminCloud, disimpanPada: string | null) => {
      const preSaveResult = localStorageAdapter.savePreRestoreBackup(data);
      if (!preSaveResult.ok && preSaveResult.error) {
        notify('error', preSaveResult.error);
      } else {
        setPreRestoreBackup(localStorageAdapter.loadPreRestoreBackup());
      }

      // Pertahankan akun login admin lokal & riwayat backup lokal perangkat ini
      const nextData: DataAplikasi = {
        versi: 2,
        pegawai: cloudData.pegawai,
        kategoriAbsen: cloudData.kategoriAbsen,
        pengaturan: {
          ...cloudData.pengaturan,
          adminUser: data.pengaturan.adminUser,
          adminPassHash: data.pengaturan.adminPassHash,
          adminSalt: data.pengaturan.adminSalt,
          terakhirBackup: data.pengaturan.terakhirBackup,
        },
      };

      persistData(nextData);

      void hitungHashDataAdmin(nextData).then((hash) => {
        const nextSyncStatus: StatusSinkronAdmin = {
          terakhirDisimpan: disimpanPada ?? new Date().toISOString(),
          hashTerakhir: hash,
        };
        setCurrentAdminHash(hash);
        setStatusSinkronAdmin(nextSyncStatus);
        saveStatusSinkronAdmin(nextSyncStatus);
      });

      notify(
        'success',
        'Data admin berhasil dimuat dari Google Sheet. Data sebelumnya tersimpan di cadangan sebelum restore.'
      );
    },
    [data, notify, persistData]
  );

  return (
    <>
      {!isAdminLoggedIn ? (
        <AdminLoginView
          pengaturan={data.pengaturan}
          onBackToBoard={onNavigateToPublic}
          onSetupAdmin={handleSetupAdmin}
          onLoginSuccess={handleLoginSuccess}
        />
      ) : (
        <AdminPanelView
          data={data}
          preRestoreBackup={preRestoreBackup}
          statusPublikasi={statusPublikasi}
          adaPerubahanBelumDipublikasikan={adaPerubahanBelumDipublikasikan}
          statusSinkronAdmin={statusSinkronAdmin}
          adaPerubahanAdminBelumDisimpan={adaPerubahanAdminBelumDisimpan}
          storageWarning={storageWarning}
          onChangePegawai={handleChangePegawai}
          onUpdateCategoriesAndEmployees={handleUpdateCategoriesAndEmployees}
          onChangeAturanLibur={handleChangeAturanLibur}
          onBackupCompleted={handleBackupCompleted}
          onApplyRestore={handleApplyRestore}
          onUndoRestore={handleUndoRestore}
          onSaveBoardName={handleSaveBoardName}
          onSaveReportTitle={handleSaveReportTitle}
          onChangePassword={handleChangePassword}
          onMarkPublished={handleMarkPublished}
          onMarkAdminSynced={handleMarkAdminSynced}
          onApplyCloudAdminData={handleApplyCloudAdminData}
          onOpenPublicBoard={onNavigateToPublic}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  const [currentHash, setCurrentHash] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.hash : ''
  );

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentHash(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const route = parseHashRoute(currentHash);

  const navigateToPublic = useCallback(() => {
    const config = loadKonfigurasiAppsScript();
    const targetHash = getPublicBoardHash(config.alamatSkrip);
    window.location.hash = targetHash;
    setCurrentHash(targetHash);
  }, []);

  // Rute #/papan atau tanpa hash: Papan Publik hanya baca, tidak membaca data pegawai dari localStorage
  if (route === 'papan') {
    return <PublicBoardView currentHash={currentHash} />;
  }

  return <AdminWorkspace onNavigateToPublic={navigateToPublic} />;
}
