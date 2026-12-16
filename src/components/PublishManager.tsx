import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Link2,
  PlugZap,
  Save,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { DataAplikasi, StatusPublikasi, ToastType } from '../types';
import {
  buatSnapshotPublik,
  clearKunciRahasia,
  getAdminUrl,
  getPublicBoardUrl,
  loadKonfigurasiAppsScript,
  publikasikanKeAppsScript,
  saveKonfigurasiAppsScript,
  ujiKoneksiAppsScript,
  validasiAlamatSkrip,
} from '../publish';
import { formatTanggalSingkatWITA } from '../waktu';

interface PublishManagerProps {
  data: DataAplikasi;
  statusPublikasi: StatusPublikasi;
  adaPerubahanBelumDipublikasikan: boolean;
  onToggleTampilkanKategori: (aktif: boolean) => void;
  onMarkPublished: (waktuIso: string) => void;
  onNotify: (type: ToastType, text: string) => void;
}

export function PublishManager({
  data,
  statusPublikasi,
  adaPerubahanBelumDipublikasikan,
  onToggleTampilkanKategori,
  onMarkPublished,
  onNotify,
}: PublishManagerProps) {
  const initialConfig = useMemo(() => loadKonfigurasiAppsScript(), []);
  const [alamatSkrip, setAlamatSkrip] = useState<string>(initialConfig.alamatSkrip);
  const [kunciRahasia, setKunciRahasia] = useState<string>(initialConfig.kunciRahasia);
  const [savedAlamatSkrip, setSavedAlamatSkrip] = useState<string>(initialConfig.alamatSkrip);
  const [showKey, setShowKey] = useState(false);

  const [isTesting, setIsTesting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [fallbackCopyUrl, setFallbackCopyUrl] = useState<string | null>(null);
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [connectionResult, setConnectionResult] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [publishResult, setPublishResult] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const previewPayload = useMemo(() => buatSnapshotPublik(data), [data]);
  const previewJson = useMemo(() => JSON.stringify(previewPayload, null, 2), [previewPayload]);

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

      {/* Saklar Kategori di Papan Publik */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Tampilan Kategori di Papan Publik
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Jika nonaktif, data publik tidak menyertakan kategori absen dan Papan Publik hanya
              menampilkan status &ldquo;Tidak Hadir&rdquo;. Laporan WhatsApp di admin tetap lengkap
              beserta kategori dan keterangan.
            </p>
          </div>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 self-start sm:self-center shrink-0">
            <input
              type="checkbox"
              checked={data.pengaturan.tampilkanKategori}
              onChange={(e) => {
                onToggleTampilkanKategori(e.target.checked);
                onNotify(
                  'info',
                  e.target.checked
                    ? 'Kategori absen akan ditampilkan di papan publik setelah dipublikasikan.'
                    : 'Kategori absen disembunyikan dari papan publik setelah dipublikasikan.'
                );
              }}
              className="h-5 w-5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span className="text-sm font-semibold text-slate-900">
              Tampilkan kategori (Sakit/Cuti/Tugas Luar) di papan publik
            </span>
          </label>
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
                disabled={!kunciRahasia}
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
              disabled={isPublishing || isTesting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-wait disabled:bg-emerald-500 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>{isPublishing ? 'Memublikasikan...' : 'Publikasikan Sekarang'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={isTesting || isPublishing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 whitespace-nowrap"
            >
              <PlugZap className="h-4 w-4" />
              <span>{isTesting ? 'Menguji...' : 'Uji Koneksi'}</span>
            </button>

            <button
              type="submit"
              disabled={isPublishing || isTesting}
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
            (memang itu fungsinya), tetapi hanya pemegang kunci rahasia yang dapat mengubahnya.
          </p>
        </div>

        {/* Panduan singkat (lipat/buka) */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-slate-900 hover:bg-slate-100/70"
          >
            <span>Panduan Singkat Menyiapkan Google Sheet &amp; Apps Script</span>
            {guideOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
            )}
          </button>

          {guideOpen && (
            <ol className="list-decimal space-y-1.5 border-t border-slate-200 px-8 py-3.5 text-xs leading-relaxed text-slate-700">
              <li>
                Buat sebuah <strong>Google Sheet</strong> baru di Google Drive Anda untuk menyimpan
                snapshot papan kehadiran.
              </li>
              <li>
                Di Google Sheet tersebut, buka menu <strong>Ekstensi</strong> &rarr;{' '}
                <strong>Apps Script</strong>, lalu tempel kode web app Apps Script (fungsi{' '}
                <span className="font-mono">doGet</span> untuk membaca snapshot dan{' '}
                <span className="font-mono">doPost</span> untuk memverifikasi kunci lalu menyimpan
                data dengan tambahan <span className="font-mono">diperbaruiPada</span>,{' '}
                <span className="font-mono">zonaWaktu: &quot;Asia/Makassar&quot;</span>, dan{' '}
                <span className="font-mono">versi: 1</span>).
              </li>
              <li>
                Buka <strong>Project Settings</strong> &rarr; <strong>Script Properties</strong>,
                tambahkan properti bernama <span className="font-mono font-semibold">KUNCI</span>{' '}
                dengan nilai kunci rahasia yang panjang dan acak, lalu simpan.
              </li>
              <li>
                Klik <strong>Deploy</strong> &rarr; <strong>New deployment</strong>, pilih jenis{' '}
                <strong>Web app</strong>, atur <strong>Execute as: Me</strong> dan{' '}
                <strong>Who has access: Anyone</strong>, lalu klik <strong>Deploy</strong> dan
                salin alamat Web app yang berakhiran <span className="font-mono">/exec</span>.
              </li>
              <li>
                Tempel alamat <span className="font-mono">/exec</span> dan nilai{' '}
                <span className="font-mono">KUNCI</span> pada formulir di atas, klik{' '}
                <strong>Simpan Pengaturan</strong>, lalu coba <strong>Uji Koneksi</strong> dan{' '}
                <strong>Publikasikan Sekarang</strong>.
              </li>
            </ol>
          )}
        </div>
      </section>

      {/* Pratinjau isi snapshot publik */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Pratinjau Data Snapshot yang Akan Dikirim
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Hanya memuat judul, status saklar kategori, pengaturan hari libur, serta nama, divisi,
          status hadir, dan kategori pegawai (bernilai null jika saklar kategori dimatikan) sesuai
          urutan di admin. Keterangan, tanggal absen, ID internal, akun admin, kunci rahasia, dan
          alamat skrip tidak disertakan. Server Apps Script akan menambahkan{' '}
          <span className="font-mono">diperbaruiPada</span>,{' '}
          <span className="font-mono">zonaWaktu</span>, dan{' '}
          <span className="font-mono">versi</span>.
        </p>
        <pre className="mt-4 max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
          {previewJson}
        </pre>
      </section>
    </div>
  );
}
