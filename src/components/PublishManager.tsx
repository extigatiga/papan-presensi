import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Link2,
  PlugZap,
  Save,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  DataAdminCloud,
  DataAplikasi,
  StatusPublikasi,
  StatusSinkronAdmin,
  ToastType,
} from '../types';
import {
  buatSnapshotPublik,
  clearKunciRahasia,
  getAdminUrl,
  getPublicBoardUrl,
  loadKonfigurasiAppsScript,
  muatDataAdminDariAppsScript,
  publikasikanKeAppsScript,
  saveKonfigurasiAppsScript,
  simpanDataAdminKeAppsScript,
  ujiKoneksiAppsScript,
  validasiAlamatSkrip,
} from '../publish';
import { APPS_SCRIPT_CODE_TEMPLATE } from '../appsScriptTemplate';
import { formatTanggalSingkatWITA } from '../waktu';
import { ConfirmDialog } from './ConfirmDialog';

interface PublishManagerProps {
  data: DataAplikasi;
  statusPublikasi: StatusPublikasi;
  adaPerubahanBelumDipublikasikan: boolean;
  statusSinkronAdmin: StatusSinkronAdmin;
  adaPerubahanAdminBelumDisimpan: boolean;
  onMarkPublished: (waktuIso: string) => void;
  onMarkAdminSynced: (waktuIso: string) => void;
  onApplyCloudAdminData: (cloudData: DataAdminCloud, disimpanPada: string | null) => void;
  onNotify: (type: ToastType, text: string) => void;
}

export function PublishManager({
  data,
  statusPublikasi,
  adaPerubahanBelumDipublikasikan,
  statusSinkronAdmin,
  adaPerubahanAdminBelumDisimpan,
  onMarkPublished,
  onMarkAdminSynced,
  onApplyCloudAdminData,
  onNotify,
}: PublishManagerProps) {
  const initialConfig = useMemo(() => loadKonfigurasiAppsScript(), []);
  const [alamatSkrip, setAlamatSkrip] = useState<string>(initialConfig.alamatSkrip);
  const [kunciRahasia, setKunciRahasia] = useState<string>(initialConfig.kunciRahasia);
  const [savedAlamatSkrip, setSavedAlamatSkrip] = useState<string>(initialConfig.alamatSkrip);
  const [showKey, setShowKey] = useState(false);

  const [isTesting, setIsTesting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);
  const [isLoadingAdmin, setIsLoadingAdmin] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedScriptCode, setCopiedScriptCode] = useState(false);
  const [fallbackScriptCopy, setFallbackScriptCopy] = useState(false);
  const [fallbackCopyUrl, setFallbackCopyUrl] = useState<string | null>(null);
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scriptCodeTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [connectionResult, setConnectionResult] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [publishResult, setPublishResult] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [syncResult, setSyncResult] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [pendingCloudLoad, setPendingCloudLoad] = useState<{
    data: DataAdminCloud;
    disimpanPada: string | null;
  } | null>(null);

  const isBusy = isTesting || isPublishing || isSavingAdmin || isLoadingAdmin;

  const urlValidation = useMemo(() => {
    if (!alamatSkrip.trim()) return null;
    return validasiAlamatSkrip(alamatSkrip);
  }, [alamatSkrip]);

  const activeValidUrl = useMemo(() => {
    const checkInput = validasiAlamatSkrip(alamatSkrip);
    if (checkInput.valid) return checkInput.url;
    const checkSaved = validasiAlamatSkrip(savedAlamatSkrip);
    if (checkSaved.valid) return checkSaved.url;
    return null;
  }, [alamatSkrip, savedAlamatSkrip]);

  const shareablePublicUrl = useMemo(
    () => (activeValidUrl ? getPublicBoardUrl(activeValidUrl) : null),
    [activeValidUrl]
  );
  const adminUrl = getAdminUrl();

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConnectionResult(null);
    setPublishResult(null);
    setSyncResult(null);

    const trimmedUrl = alamatSkrip.trim();
    if (trimmedUrl) {
      const checked = validasiAlamatSkrip(trimmedUrl);
      if (!checked.valid) {
        setConnectionResult({ type: 'error', message: checked.error });
        onNotify('error', checked.error);
        return;
      }
      const saved = saveKonfigurasiAppsScript({
        alamatSkrip: checked.url,
        kunciRahasia,
      });
      if (!saved) {
        onNotify('error', 'Gagal menyimpan pengaturan ke localStorage browser ini.');
        return;
      }
      setAlamatSkrip(checked.url);
      setSavedAlamatSkrip(checked.url);
      onNotify('success', 'Pengaturan Apps Script berhasil disimpan di browser ini.');
      return;
    }

    const saved = saveKonfigurasiAppsScript({ alamatSkrip: '', kunciRahasia });
    if (!saved) {
      onNotify('error', 'Gagal menyimpan pengaturan ke localStorage browser ini.');
      return;
    }
    setSavedAlamatSkrip('');
    onNotify('info', 'Alamat skrip dikosongkan dan pengaturan diperbarui.');
  };

  const handleClearKey = () => {
    setKunciRahasia('');
    clearKunciRahasia();
    setPublishResult(null);
    setSyncResult(null);
    onNotify('info', 'Kunci rahasia telah dihapus dari browser ini.');
  };

  const handleTestConnection = async () => {
    setConnectionResult(null);
    const checked = validasiAlamatSkrip(alamatSkrip);
    if (!checked.valid) {
      setConnectionResult({ type: 'error', message: checked.error });
      onNotify('error', checked.error);
      return;
    }

    setIsTesting(true);
    try {
      const res = await ujiKoneksiAppsScript(checked.url);
      if (res.ok) {
        const msg = res.diperbaruiPada
          ? `Terhubung. Data terakhir diperbarui: ${formatTanggalSingkatWITA(res.diperbaruiPada)}`
          : 'Terhubung. Belum ada data yang dipublikasikan di Google Sheet.';
        setConnectionResult({ type: 'success', message: msg });
        onNotify('success', msg);
      } else {
        setConnectionResult({ type: 'error', message: res.error });
        onNotify('error', res.error);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handlePublishNow = async () => {
    setPublishResult(null);
    const checked = validasiAlamatSkrip(alamatSkrip);
    if (!checked.valid) {
      setPublishResult({ type: 'error', message: checked.error });
      onNotify('error', checked.error);
      return;
    }

    if (!kunciRahasia.trim()) {
      const msg = 'Kunci rahasia wajib diisi sebelum memublikasikan.';
      setPublishResult({ type: 'error', message: msg });
      onNotify('error', msg);
      return;
    }

    // Pastikan alamat dan kunci terbaru ikut tersimpan secara lokal saat publikasi
    saveKonfigurasiAppsScript({ alamatSkrip: checked.url, kunciRahasia });
    setAlamatSkrip(checked.url);
    setSavedAlamatSkrip(checked.url);

    const payload = buatSnapshotPublik(data);

    setIsPublishing(true);
    try {
      const res = await publikasikanKeAppsScript(checked.url, kunciRahasia, payload);
      if (res.ok) {
        onMarkPublished(res.diperbaruiPada);
        const successMsg =
          'Berhasil dipublikasikan, papan publik langsung memakai data terbaru';
        setPublishResult({ type: 'success', message: successMsg });
        onNotify('success', successMsg);
      } else {
        setPublishResult({ type: 'error', message: res.error });
        onNotify('error', res.error);
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSaveAdminToSheet = async () => {
    setSyncResult(null);
    const checked = validasiAlamatSkrip(alamatSkrip);
    if (!checked.valid) {
      setSyncResult({ type: 'error', message: checked.error });
      onNotify('error', checked.error);
      return;
    }

    if (!kunciRahasia.trim()) {
      const msg = 'Kunci rahasia wajib diisi sebelum menyimpan data admin ke Google Sheet.';
      setSyncResult({ type: 'error', message: msg });
      onNotify('error', msg);
      return;
    }

    saveKonfigurasiAppsScript({ alamatSkrip: checked.url, kunciRahasia });
    setAlamatSkrip(checked.url);
    setSavedAlamatSkrip(checked.url);

    setIsSavingAdmin(true);
    try {
      const res = await simpanDataAdminKeAppsScript(checked.url, kunciRahasia, data);
      if (res.ok) {
        onMarkAdminSynced(res.disimpanPada);
        const msg =
          'Data lengkap admin berhasil disimpan ke Google Sheet (tab DataAdmin dan tabel DaftarPegawai).';
        setSyncResult({ type: 'success', message: msg });
        onNotify('success', msg);
      } else {
        setSyncResult({ type: 'error', message: res.error });
        onNotify('error', res.error);
      }
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const handleLoadAdminFromSheet = async () => {
    setSyncResult(null);
    const checked = validasiAlamatSkrip(alamatSkrip);
    if (!checked.valid) {
      setSyncResult({ type: 'error', message: checked.error });
      onNotify('error', checked.error);
      return;
    }

    if (!kunciRahasia.trim()) {
      const msg = 'Kunci rahasia wajib diisi untuk memuat data admin dari Google Sheet.';
      setSyncResult({ type: 'error', message: msg });
      onNotify('error', msg);
      return;
    }

    saveKonfigurasiAppsScript({ alamatSkrip: checked.url, kunciRahasia });
    setAlamatSkrip(checked.url);
    setSavedAlamatSkrip(checked.url);

    setIsLoadingAdmin(true);
    try {
      const res = await muatDataAdminDariAppsScript(checked.url, kunciRahasia);
      if (!res.ok) {
        setSyncResult({ type: 'error', message: res.error });
        onNotify('error', res.error);
        return;
      }

      if (res.kosong) {
        const msg =
          'Belum ada data admin yang tersimpan di Google Sheet. Klik "Simpan Data Admin ke Sheet" terlebih dahulu.';
        setSyncResult({ type: 'info', message: msg });
        onNotify('info', msg);
        return;
      }

      setPendingCloudLoad({ data: res.data, disimpanPada: res.disimpanPada });
    } finally {
      setIsLoadingAdmin(false);
    }
  };

  const handleConfirmApplyCloudLoad = () => {
    if (!pendingCloudLoad) return;
    onApplyCloudAdminData(pendingCloudLoad.data, pendingCloudLoad.disimpanPada);
    setPendingCloudLoad(null);
    setSyncResult({
      type: 'success',
      message:
        'Data admin berhasil dimuat dari Google Sheet. Data sebelumnya tersimpan otomatis di cadangan sebelum restore.',
    });
  };

  const handleCopyShareableLink = async () => {
    setFallbackCopyUrl(null);
    if (!shareablePublicUrl) {
      onNotify(
        'error',
        'Masukkan alamat skrip Apps Script yang valid terlebih dahulu untuk membuat tautan papan publik.'
      );
      return;
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareablePublicUrl);
        onNotify('success', 'Tautan papan publik berhasil disalin.');
        return;
      }
      throw new Error('Clipboard API tidak tersedia');
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = shareablePublicUrl;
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
        // Lanjut ke cadangan textarea terpilih
      }
      setFallbackCopyUrl(shareablePublicUrl);
      onNotify(
        'info',
        'Browser memblokir salin otomatis. Salin tautan dari kotak teks di bawah ini.'
      );
      window.setTimeout(() => {
        fallbackTextareaRef.current?.focus();
        fallbackTextareaRef.current?.select();
      }, 0);
    }
  };

  const handleCopyScriptCode = async () => {
    setFallbackScriptCopy(false);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(APPS_SCRIPT_CODE_TEMPLATE);
        setCopiedScriptCode(true);
        onNotify('success', 'Kode Apps Script berhasil disalin.');
        window.setTimeout(() => setCopiedScriptCode(false), 2500);
        return;
      }
      throw new Error('Clipboard API tidak tersedia');
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = APPS_SCRIPT_CODE_TEMPLATE;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.focus();
        temp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(temp);
        if (ok) {
          setCopiedScriptCode(true);
          onNotify('success', 'Kode Apps Script berhasil disalin.');
          window.setTimeout(() => setCopiedScriptCode(false), 2500);
          return;
        }
      } catch {
        // Lanjut ke cadangan textarea terpilih
      }
      setFallbackScriptCopy(true);
      onNotify('info', 'Browser memblokir salin otomatis. Salin kode dari kotak teks di bawah.');
      window.setTimeout(() => {
        scriptCodeTextareaRef.current?.focus();
        scriptCodeTextareaRef.current?.select();
      }, 0);
    }
  };

  const cloudPreviewDescription = useMemo(() => {
    if (!pendingCloudLoad) return '';
    const total = pendingCloudLoad.data.pegawai.length;
    const hadir = pendingCloudLoad.data.pegawai.filter((p) => p.hadir).length;
    const absen = total - hadir;
    const totalKategori = pendingCloudLoad.data.kategoriAbsen.length;
    const totalLibur = pendingCloudLoad.data.pengaturan.liburKhusus.length;
    const waktuTeks = formatTanggalSingkatWITA(pendingCloudLoad.disimpanPada);
    return `Ditemukan data di Google Sheet (disimpan: ${waktuTeks}) berisi ${total} pegawai (${hadir} hadir, ${absen} absen), ${totalKategori} kategori absen, dan ${totalLibur} libur khusus. Menerapkan data ini akan mengganti data pegawai dan pengaturan tampilan di perangkat ini. Akun login admin browser ini tetap dipertahankan, dan data lama otomatis dicadangkan di tab Backup & Restore.`;
  }, [pendingCloudLoad]);

  return (
    <div className="space-y-6">
      {/* Status Publikasi & Tautan Papan Publik */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Status Publikasi Papan</h2>
            <p className="mt-1 text-sm text-slate-600 tabular-nums">
              Terakhir dipublikasikan:{' '}
              <span className="font-semibold text-slate-900">
                {formatTanggalSingkatWITA(statusPublikasi.terakhirDipublikasikan)}
              </span>
            </p>
            <p
              className={`mt-1.5 text-sm font-semibold ${
                adaPerubahanBelumDipublikasikan ? 'text-amber-800' : 'text-emerald-700'
              }`}
            >
              {adaPerubahanBelumDipublikasikan
                ? 'Ada perubahan yang belum dipublikasikan'
                : 'Data papan publik sudah sesuai dengan data saat ini'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyShareableLink()}
            disabled={!shareablePublicUrl}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Copy className="h-4 w-4" />
            <span>Salin Tautan Papan Publik</span>
          </button>
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
          <div className="min-w-0">
            <span className="font-medium text-slate-500">
              Tautan Papan Publik (bagikan tautan ini ke orang lain):
            </span>
            {shareablePublicUrl ? (
              <p className="mt-0.5 break-all font-mono text-slate-800">{shareablePublicUrl}</p>
            ) : (
              <p className="mt-0.5 text-slate-500">
                Isi alamat skrip Apps Script yang valid di bawah untuk membentuk tautan papan
                publik.
              </p>
            )}
          </div>

          {fallbackCopyUrl && (
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-3">
              <label
                htmlFor="fallback-public-url"
                className="block text-xs font-medium text-slate-700"
              >
                Salin tautan papan publik secara manual (Ctrl+C / Cmd+C):
              </label>
              <textarea
                id="fallback-public-url"
                ref={fallbackTextareaRef}
                readOnly
                rows={2}
                value={fallbackCopyUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white p-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

          <div className="min-w-0 border-t border-slate-100 pt-3">
            <span className="font-medium text-slate-500">
              Alamat Admin (jangan dibagikan ke orang lain):
            </span>
            <p className="mt-0.5 truncate font-mono text-slate-700" title={adminUrl}>
              {adminUrl}
            </p>
          </div>
        </div>
      </section>

      {publishResult && (
        <div
          role={publishResult.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-xl border px-5 py-4 text-sm ${
            publishResult.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          {publishResult.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          )}
          <p className="font-medium">{publishResult.message}</p>
        </div>
      )}

      {connectionResult && (
        <div
          role={connectionResult.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-xl border px-5 py-4 text-sm ${
            connectionResult.type === 'success'
              ? 'border-slate-300 bg-white text-slate-900'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          {connectionResult.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
          )}
          <p className="font-medium tabular-nums">{connectionResult.message}</p>
        </div>
      )}

      {/* Pengaturan Google Apps Script */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Publikasi via Google Apps Script (Google Sheet)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Data papan publik dikirim ke web app Apps Script milik Anda dan disimpan di Google
              Sheet, sehingga perubahan langsung tampil di Papan Publik tanpa commit ke GitHub.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveConfig} className="mt-5 space-y-4">
          <div>
            <label htmlFor="apps-script-url" className="block text-sm font-medium text-slate-700">
              Alamat Skrip (URL Web App berakhiran /exec)
            </label>
            <input
              id="apps-script-url"
              type="url"
              autoComplete="off"
              spellCheck={false}
              value={alamatSkrip}
              onChange={(e) => {
                setAlamatSkrip(e.target.value);
                setConnectionResult(null);
              }}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
            />
            {urlValidation && !urlValidation.valid && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{urlValidation.error}</p>
            )}
          </div>

          <div>
            <label htmlFor="apps-script-key" className="block text-sm font-medium text-slate-700">
              Kunci Rahasia
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id="apps-script-key"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  value={kunciRahasia}
                  onChange={(e) => setKunciRahasia(e.target.value)}
                  placeholder="Masukkan nilai properti skrip KUNCI"
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-3.5 pr-11 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Sembunyikan kunci rahasia' : 'Tampilkan kunci rahasia'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearKey}
                disabled={!kunciRahasia || isBusy}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-4 w-4" />
                <span>Hapus Kunci</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handlePublishNow()}
              disabled={isBusy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-wait disabled:bg-emerald-500 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>{isPublishing ? 'Memublikasikan...' : 'Publikasikan Sekarang'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={isBusy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 whitespace-nowrap"
            >
              <PlugZap className="h-4 w-4" />
              <span>{isTesting ? 'Menguji...' : 'Uji Koneksi'}</span>
            </button>

            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>

        {/* Peringatan keamanan kunci & alamat skrip */}
        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            <strong>Catatan keamanan:</strong> Alamat skrip dan kunci rahasia hanya disimpan di
            browser komputer ini pada penyimpanan terpisah (tidak ikut file backup JSON, tidak ikut
            snapshot publik, dan tidak dicatat di konsol). Gunakan kunci yang panjang dan acak.
            Siapa pun yang memegang alamat skrip dapat <strong>membaca</strong> isi papan publik
            (memang itu fungsinya), tetapi hanya pemegang kunci rahasia yang dapat mengubah papan
            maupun menyimpan/memuat data lengkap admin.
          </p>
        </div>
      </section>

      {/* Sinkronisasi Data Lengkap Admin ke Google Sheet */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900">
              Simpan &amp; Muat Data Pegawai (Google Sheet)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Simpan seluruh data yang diinput di Panel Admin (daftar pegawai lengkap dengan tanggal
              absen dan keterangan, kategori absen, hari libur, serta pengaturan nama papan) ke tab
              terpisah di Google Sheet agar dapat dimuat kembali dari komputer atau browser lain.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <p className="text-slate-600 tabular-nums">
            Terakhir disimpan ke Sheet:{' '}
            <span className="font-semibold text-slate-900">
              {formatTanggalSingkatWITA(statusSinkronAdmin.terakhirDisimpan)}
            </span>
          </p>
          <p
            className={`mt-1 text-xs font-semibold ${
              adaPerubahanAdminBelumDisimpan ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {adaPerubahanAdminBelumDisimpan
              ? 'Ada perubahan data admin yang belum disimpan ke Google Sheet'
              : 'Data admin di perangkat ini sudah tersimpan di Google Sheet'}
          </p>
        </div>

        {syncResult && (
          <div
            role={syncResult.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
              syncResult.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : syncResult.type === 'info'
                  ? 'border-slate-300 bg-slate-50 text-slate-900'
                  : 'border-red-200 bg-red-50 text-red-950'
            }`}
          >
            {syncResult.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            ) : (
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  syncResult.type === 'info' ? 'text-slate-600' : 'text-red-700'
                }`}
              />
            )}
            <p className="font-medium">{syncResult.message}</p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleSaveAdminToSheet()}
            disabled={isBusy}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60 whitespace-nowrap"
          >
            <CloudUpload className="h-4 w-4" />
            <span>{isSavingAdmin ? 'Menyimpan ke Sheet...' : 'Simpan Data Admin ke Sheet'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLoadAdminFromSheet()}
            disabled={isBusy}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 whitespace-nowrap"
          >
            <CloudDownload className="h-4 w-4" />
            <span>{isLoadingAdmin ? 'Memuat dari Sheet...' : 'Muat Data Admin dari Sheet'}</span>
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Data admin disimpan di tab <span className="font-mono text-slate-700">DataAdmin</span> dan
          salinan tabel yang mudah dibaca di tab{' '}
          <span className="font-mono text-slate-700">DaftarPegawai</span>. Papan Publik hanya
          membaca tab <span className="font-mono text-slate-700">PapanPublik</span> (tanpa
          keterangan). Akun login admin dan kunci rahasia tidak pernah dikirim ke Google Sheet.
        </p>
      </section>

      {/* Panduan Singkat & Kode Google Apps Script (lipat/buka) */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          aria-expanded={guideOpen}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-5 py-4 text-left text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50"
        >
          <span className="flex items-center gap-2.5">
            <Code2 className="h-4 w-4 shrink-0 text-slate-600" />
            <span>Panduan &amp; Kode Google Apps Script (Code.gs)</span>
          </span>
          {guideOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
          )}
        </button>

        {guideOpen && (
          <div className="space-y-4 border-t border-slate-200 px-5 py-5 sm:px-6">
            <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
              <li>
                Buat atau buka <strong>Google Sheet</strong> Anda di Google Drive.
              </li>
              <li>
                Buka menu <strong>Ekstensi</strong> &rarr; <strong>Apps Script</strong>, hapus kode
                bawaan di <span className="font-mono">Code.gs</span>, lalu tempel kode lengkap di
                bawah ini dan simpan.
              </li>
              <li>
                Buka <strong>Project Settings</strong> &rarr; <strong>Script Properties</strong>,
                pastikan ada properti bernama{' '}
                <span className="font-mono font-semibold">KUNCI</span> dengan nilai kunci rahasia
                yang panjang dan acak, lalu simpan.
              </li>
              <li>
                Jika baru pertama kali: klik <strong>Deploy</strong> &rarr;{' '}
                <strong>New deployment</strong> &rarr; pilih <strong>Web app</strong> &rarr; atur{' '}
                <strong>Execute as: Me</strong> dan <strong>Who has access: Anyone</strong> &rarr;{' '}
                <strong>Deploy</strong>. Jika sudah pernah deploy sebelumnya: klik{' '}
                <strong>Deploy</strong> &rarr; <strong>Manage deployments</strong> &rarr; ikon edit
                &rarr; ubah <strong>Version</strong> ke <strong>New version</strong> &rarr;{' '}
                <strong>Deploy</strong> (alamat <span className="font-mono">/exec</span> tetap sama).
              </li>
              <li>
                Tempel alamat <span className="font-mono">/exec</span> dan nilai{' '}
                <span className="font-mono">KUNCI</span> pada formulir di atas, klik{' '}
                <strong>Simpan Pengaturan</strong>, lalu uji dengan <strong>Uji Koneksi</strong>,{' '}
                <strong>Simpan Data Admin ke Sheet</strong>, dan{' '}
                <strong>Publikasikan Sekarang</strong>.
              </li>
            </ol>

            <div className="rounded-lg border border-slate-200 bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
                <span className="font-mono text-xs font-semibold text-slate-800">
                  Code.gs (mendukung Publikasikan + Simpan/Muat Data Admin)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyScriptCode()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  {copiedScriptCode ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="text-emerald-800">Kode Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin Kode Apps Script</span>
                    </>
                  )}
                </button>
              </div>

              {fallbackScriptCopy ? (
                <div className="p-3">
                  <textarea
                    ref={scriptCodeTextareaRef}
                    readOnly
                    rows={14}
                    value={APPS_SCRIPT_CODE_TEMPLATE}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-md border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              ) : (
                <pre className="max-h-80 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-slate-800">
                  <code>{APPS_SCRIPT_CODE_TEMPLATE}</code>
                </pre>
              )}
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingCloudLoad !== null}
        title="Muat Data Admin dari Google Sheet?"
        description={cloudPreviewDescription}
        confirmLabel="Ya, Terapkan Data"
        cancelLabel="Batal"
        variant="primary"
        onConfirm={handleConfirmApplyCloudLoad}
        onCancel={() => setPendingCloudLoad(null)}
      />
    </div>
  );
}
