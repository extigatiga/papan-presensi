import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatTanggalDMY, parseTanggalDMY, waktuSekarangWITA } from '../waktu';

interface DateInputIDProps {
  id?: string;
  value: string; // 'YYYY-MM-DD' atau ''
  onChange: (nextIsoDate: string) => void;
  min?: string; // 'YYYY-MM-DD'
  placeholder?: string;
  ariaLabel?: string;
  required?: boolean;
  className?: string;
}

const NAMA_BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const HARI_SINGKAT_SENIN = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1, // 0-indexed
    day: Number(m[3]),
  };
}

function toIsoString(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DateInputID({
  id,
  value,
  onChange,
  min,
  placeholder = 'DD / MM / YYYY',
  ariaLabel,
  required = false,
  className = '',
}: DateInputIDProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [textValue, setTextValue] = useState<string>(() => formatTanggalDMY(value));
  const [isInvalid, setIsInvalid] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const todayWitaIso = useMemo(() => waktuSekarangWITA().tanggal, []);

  const initialView = useMemo(() => {
    const parsed = parseIsoParts(value) ?? parseIsoParts(todayWitaIso);
    if (parsed) {
      return { year: parsed.year, month: parsed.month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value, todayWitaIso]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  // Sinkronkan teks saat prop value berubah dari luar
  useEffect(() => {
    setTextValue(formatTanggalDMY(value));
    setIsInvalid(false);
  }, [value]);

  // Tutup popover saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const openCalendar = () => {
    const base = parseIsoParts(value) ?? parseIsoParts(min ?? '') ?? parseIsoParts(todayWitaIso);
    if (base) {
      setViewYear(base.year);
      setViewMonth(base.month);
    }
    setIsOpen((prev) => !prev);
  };

  const handleTextChange = (raw: string) => {
    // Hanya izinkan angka, spasi, garis miring, dan tanda hubung
    const cleaned = raw.replace(/[^\d/\-\s]/g, '');
    setTextValue(cleaned);

    if (cleaned.trim() === '') {
      setIsInvalid(false);
      onChange('');
      return;
    }

    const parsedIso = parseTanggalDMY(cleaned);
    if (parsedIso) {
      setIsInvalid(false);
      onChange(parsedIso);
      const parts = parseIsoParts(parsedIso);
      if (parts) {
        setViewYear(parts.year);
        setViewMonth(parts.month);
      }
    }
  };

  const handleBlur = () => {
    const trimmed = textValue.trim();
    if (trimmed === '') {
      setIsInvalid(false);
      setTextValue('');
      onChange('');
      return;
    }

    const parsedIso = parseTanggalDMY(trimmed);
    if (parsedIso) {
      setIsInvalid(false);
      setTextValue(formatTanggalDMY(parsedIso));
      onChange(parsedIso);
    } else {
      setIsInvalid(true);
    }
  };

  const handleClear = () => {
    setTextValue('');
    setIsInvalid(false);
    onChange('');
    setIsOpen(false);
  };

  const handleSelectDate = (iso: string) => {
    if (min && iso < min) return;
    setTextValue(formatTanggalDMY(iso));
    setIsInvalid(false);
    onChange(iso);
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Hitung grid kalender (Senin = kolom 0 .. Minggu = kolom 6)
  const calendarCells = useMemo(() => {
    const firstDayUtc = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const mondayOffset = (firstDayUtc + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < mondayOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const baseYear = parseIsoParts(todayWitaIso)?.year ?? new Date().getFullYear();
    const minY = Math.min(baseYear - 5, viewYear - 1);
    const maxY = Math.max(baseYear + 5, viewYear + 1);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y++) {
      list.push(y);
    }
    return list;
  }, [todayWitaIso, viewYear]);

  const todayDisabled = Boolean(min && todayWitaIso < min);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={textValue}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-label={ariaLabel}
          required={required}
          className={`min-h-11 w-full rounded-lg border bg-white py-2 pl-3 pr-16 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            isInvalid
              ? 'border-red-400 focus:border-red-600 focus:ring-red-600/15'
              : 'border-slate-300 focus:border-slate-900 focus:ring-slate-900/10'
          } ${className}`}
        />

        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {!required && textValue && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Kosongkan tanggal"
              title="Kosongkan tanggal"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={openCalendar}
            aria-label="Buka kalender"
            aria-expanded={isOpen}
            title="Pilih dari kalender"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isInvalid && (
        <p className="mt-1 text-xs font-medium text-red-700">
          Gunakan format DD / MM / YYYY (contoh: 16 / 12 / 2026).
        </p>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label="Pilih tanggal"
          className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg"
        >
          {/* Navigasi Bulan & Tahun */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Bulan sebelumnya"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex flex-1 items-center justify-center gap-1">
              <select
                aria-label="Pilih bulan"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {NAMA_BULAN_ID.map((namaBulan, idx) => (
                  <option key={namaBulan} value={idx}>
                    {namaBulan}
                  </option>
                ))}
              </select>

              <select
                aria-label="Pilih tahun"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Bulan berikutnya"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Header Nama Hari */}
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
            {HARI_SINGKAT_SENIN.map((hari) => (
              <span key={hari} className="py-1">
                {hari}
              </span>
            ))}
          </div>

          {/* Grid Tanggal */}
          <div className="mt-1 grid grid-cols-7 gap-1">
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <span key={`empty-${idx}`} className="h-8" />;
              }
              const cellIso = toIsoString(viewYear, viewMonth, day);
              const isSelected = value === cellIso;
              const isToday = todayWitaIso === cellIso;
              const isDisabled = Boolean(min && cellIso < min);

              return (
                <button
                  key={cellIso}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleSelectDate(cellIso)}
                  className={`flex h-8 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-slate-900 font-semibold text-white'
                      : isDisabled
                        ? 'cursor-not-allowed text-slate-300'
                        : isToday
                          ? 'border border-slate-900 bg-slate-50 font-semibold text-slate-900 hover:bg-slate-200'
                          : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Tombol Aksi Bawah */}
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
            <button
              type="button"
              disabled={todayDisabled}
              onClick={() => handleSelectDate(todayWitaIso)}
              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Hari Ini
            </button>
            {!required && (
              <button
                type="button"
                onClick={handleClear}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                Kosongkan
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
