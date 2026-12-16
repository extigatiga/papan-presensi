import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { DataAplikasi, ToastType } from '../types';
import { generateWhatsAppReport, groupAbsentByStatus } from '../report';
import { statusHari, waktuSekarangWITA } from '../waktu';

interface ReportSectionProps {
  data: DataAplikasi;
  onNotify: (type: ToastType, text: string) => void;
}

export function ReportSection({ data, onNotify }: ReportSectionProps) {
  const [now, setNow] = useState(() => new Date());
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [manualCopyMode, setManualCopyMode] = useState(false);
  const [manualCopyText, setManualCopyText] = useState('');
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (manualCopyMode && fallbackTextareaRef.current) {
      fallbackTextareaRef.current.focus();
      fallbackTextareaRef.current.select();
    }
  }, [manualCopyMode, manualCopyText]);

  const reportPreview = useMemo(() => generateWhatsAppReport(data, now), [data, now]);
  const kelompokStatus = useMemo(() => groupAbsentByStatus(data), [data]);
  const totalTidakHadir = useMemo(
    () => data.pegawai.filter((p) => !p.hadir).length,
    [data.pegawai]
  );
  const statusHariIni = useMemo(
    () => statusHari(waktuSekarangWITA(now).tanggal, data.pengaturan),
    [now, data.pengaturan]
  );

  const handleCopyReport = async () => {
    const freshTime = new Date();
    setNow(freshTime);
    const text = generateWhatsAppReport(data, freshTime);

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setManualCopyMode(false);
        setCopiedRecently(true);
        onNotify('success', 'Laporan berhasil disalin ke clipboard.');
        window.setTimeout(() => setCopiedRecently(false), 2500);
        return;
      }
      throw new Error('Clipboard API tidak tersedia');
    } catch {
      setManualCopyText(text);
      setManualCopyMode(true);

      window.setTimeout(() => {
        const textarea = fallbackTextareaRef.current;
        if (!textarea) return;
        textarea.focus();
        textarea.select();
        let execSucceeded = false;
        try {
          execSucceeded = document.execCommand('copy');
        } catch {
          execSucceeded = false;
        }
        if (execSucceeded) {
          setCopiedRecently(true);
          onNotify(
            'success',
            'Laporan disalin lewat mode cadangan. Jika belum tersalin, tekan Ctrl+C pada kotak teks.'
          );
          window.setTimeout(() => setCopiedRecently(false), 2500);
        } else {
          onNotify(
            'info',
            'Akses clipboard otomatis diblokir browser. Tekan Ctrl+C untuk menyalin teks yang sudah terpilih.'
          );
        }
      }, 0);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Laporan WhatsApp
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Hanya memuat pegawai yang tidak hadir, dikelompokkan berdasarkan status absen
              (tanpa emoji).
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 whitespace-nowrap shrink-0"
          >
            {copiedRecently ? (
              <>
                <Check className="h-4 w-4" />
                <span>Laporan Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Salin Laporan</span>
              </>
            )}
          </button>
        </div>

        {/* Ringkasan status hari atau jumlah per status */}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-slate-200 py-3 text-xs text-slate-600 tabular-nums">
          {statusHariIni.libur ? (
            <span className="font-semibold text-orange-800">
              Hari ini libur ({statusHariIni.alasan}) — laporan tidak menampilkan daftar pegawai.
            </span>
          ) : (
            <>
              <span className="font-semibold text-orange-800">
                Total Tidak Hadir: {totalTidakHadir} orang
              </span>
              {kelompokStatus.map((grup) => (
                <span key={grup.status}>
                  <span aria-hidden="true" className="mr-4 text-slate-300">
                    ·
                  </span>
                  {grup.status}:{' '}
                  <strong className="font-semibold text-slate-800">{grup.pegawai.length}</strong>
                </span>
              ))}
            </>
          )}
        </div>

        <div className="mt-5">
          {manualCopyMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                <span>Tekan Ctrl+C (atau Cmd+C) untuk menyalin teks laporan di bawah ini.</span>
                <button
                  type="button"
                  onClick={() => setManualCopyMode(false)}
                  className="shrink-0 underline hover:text-amber-800"
                >
                  Tutup
                </button>
              </div>
              <textarea
                ref={fallbackTextareaRef}
                readOnly
                value={manualCopyText}
                onFocus={(e) => e.currentTarget.select()}
                rows={14}
                aria-label="Teks laporan untuk disalin manual"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-4 font-mono text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          ) : (
            <pre className="max-h-[34rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-sm leading-relaxed text-slate-800">
              {reportPreview}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
