import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatTanggalDMY, waktuSekarangWITA } from '../waktu';

interface DateRangeInputIDProps {
  id?: string;
  startDate: string | null; // 'YYYY-MM-DD' | null
  endDate: string | null; // 'YYYY-MM-DD' | null
  onChange: (nextStart: string | null, nextEnd: string | null) => void;
  ariaLabel?: string;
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

function parseIsoParts(iso: string | null): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
  };
}

function toIsoString(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function DateRangeInputID({
  id,
  startDate,
  endDate,
  onChange,
  ariaLabel = 'Pilih rentang tanggal absen',
}: DateRangeInputIDProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [pendingStart, setPendingStart] = useState<string | null>(null);
  const [hoverIso, setHoverIso] = useState<string | null>(null);

  const todayWitaIso = useMemo(() => waktuSekarangWITA().tanggal, []);

  const initialView = useMemo(() => {
    const parsed = parseIsoParts(startDate) ?? parseIsoParts(endDate) ?? parseIsoParts(todayWitaIso);
    if (parsed) {
      return { year: parsed.year, month: parsed.month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [startDate, endDate, todayWitaIso]);

  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setPendingStart(null);
        setHoverIso(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setPendingStart(null);
        setHoverIso(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggleCalendar = () => {
    if (isOpen) {
      setIsOpen(false);
      setPendingStart(null);
      setHoverIso(null);
      return;
    }
    const base = parseIsoParts(startDate) ?? parseIsoParts(endDate) ?? parseIsoParts(todayWitaIso);
    if (base) {
      setViewYear(base.year);
      setViewMonth(base.month);
    }
    setPendingStart(null);
    setHoverIso(null);
    setIsOpen(true);
  };

  const handleSelectDate = (cellIso: string) => {
    if (pendingStart === null) {
      // Klik pertama: tentukan tanggal awal (langsung tersimpan untuk mode 1 hari bila ditutup)
      setPendingStart(cellIso);
      setHoverIso(null);
      onChange(cellIso, null);
      return;
    }

    // Klik kedua: tentukan tanggal akhir (atau 1 hari bila tanggal sama)
    if (cellIso === pendingStart) {
      onChange(cellIso, null);
    } else if (cellIso > pendingStart) {
      onChange(pendingStart, cellIso);
    } else {
      onChange(cellIso, pendingStart);
    }

    setPendingStart(null);
    setHoverIso(null);
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    const parts = parseIsoParts(todayWitaIso);
    if (parts) {
      setViewYear(parts.year);
      setViewMonth(parts.month);
    }
    handleSelectDate(todayWitaIso);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPendingStart(null);
    setHoverIso(null);
    onChange(null, null);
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

  // Rentang visual untuk sorotan di kalender
  const { highlightStart, highlightEnd } = useMemo(() => {
    if (pendingStart !== null) {
      if (hoverIso) {
        return hoverIso >= pendingStart
          ? { highlightStart: pendingStart, highlightEnd: hoverIso }
          : { highlightStart: hoverIso, highlightEnd: pendingStart };
      }
      return { highlightStart: pendingStart, highlightEnd: pendingStart };
    }

    if (startDate && endDate) {
      return endDate >= startDate
        ? { highlightStart: startDate, highlightEnd: endDate }
        : { highlightStart: endDate, highlightEnd: startDate };
    }
    if (startDate) {
      return { highlightStart: startDate, highlightEnd: startDate };
    }
    if (endDate) {
      return { highlightStart: endDate, highlightEnd: endDate };
    }
    return { highlightStart: null, highlightEnd: null };
  }, [pendingStart, hoverIso, startDate, endDate]);

  const displayLabel = useMemo(() => {
    const startText = formatTanggalDMY(startDate);
    const endText = formatTanggalDMY(endDate);
    if (startText && endText && startDate !== endDate) {
      return `${startText}  s.d.  ${endText}`;
    }
    if (startText) {
      return startText;
    }
    if (endText) {
      return `s.d. ${endText}`;
    }
    return '';
  }, [startDate, endDate]);

  const hasValue = Boolean(startDate || endDate);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          onClick={toggleCalendar}
          aria-label={ariaLabel}
          aria-expanded={isOpen}
          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white py-2 pl-3 pr-16 text-left text-sm tabular-nums transition-colors focus:outline-none focus:ring-2 ${
            isOpen
              ? 'border-slate-900 ring-2 ring-slate-900/10'
              : 'border-slate-300 hover:border-slate-400 focus:border-slate-900 focus:ring-slate-900/10'
          }`}
        >
          {displayLabel ? (
            <span className="truncate font-medium text-slate-900">{displayLabel}</span>
          ) : (
            <span className="truncate text-slate-400">DD / MM / YYYY — DD / MM / YYYY</span>
          )}
        </button>

        <div className="pointer-events-none absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {hasValue && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Kosongkan tanggal"
              title="Kosongkan tanggal"
              className="pointer-events-auto rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <span aria-hidden="true" className="p-1.5 text-slate-500">
            <Calendar className="h-4 w-4" />
          </span>
        </div>
      </div>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Pilih rentang tanggal absen"
          className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg sm:w-80"
        >
          {/* Petunjuk langkah klik 1 / klik 2 */}
          <div className="mb-2.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
            {pendingStart ? (
              <span>
                Awal: <strong className="text-slate-900 tabular-nums">{formatTanggalDMY(pendingStart)}</strong>.
                Klik tanggal akhir (atau klik tanggal sama untuk 1 hari).
              </span>
            ) : (
              <span>Klik tanggal pertama untuk awal, lalu klik tanggal kedua untuk akhir.</span>
            )}
          </div>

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
          <div
            className="mt-1 grid grid-cols-7 gap-1"
            onMouseLeave={() => setHoverIso(null)}
          >
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <span key={`empty-${idx}`} className="h-8" />;
              }
              const cellIso = toIsoString(viewYear, viewMonth, day);
              const isEndpoint = cellIso === highlightStart || cellIso === highlightEnd;
              const isInRange = Boolean(
                highlightStart &&
                  highlightEnd &&
                  cellIso > highlightStart &&
                  cellIso < highlightEnd
              );
              const isToday = todayWitaIso === cellIso;

              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={() => handleSelectDate(cellIso)}
                  onMouseEnter={() => {
                    if (pendingStart !== null) setHoverIso(cellIso);
                  }}
                  className={`flex h-8 items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors ${
                    isEndpoint
                      ? 'bg-slate-900 font-semibold text-white'
                      : isInRange
                        ? 'bg-slate-200 font-medium text-slate-900 hover:bg-slate-300'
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
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={handleSelectToday}
              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Hari Ini
            </button>

            <div className="flex items-center gap-1.5">
              {pendingStart && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingStart(null);
                    setHoverIso(null);
                    setIsOpen(false);
                  }}
                  className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  1 Hari Saja
                </button>
              )}
              {hasValue && (
                <button
                  type="button"
                  onClick={() => handleClear()}
                  className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
