import type { DataAplikasi, Pegawai } from './types';
import { formatTanggalPendekID, statusHari, waktuSekarangWITA } from './waktu';

export function formatRentangTanggalAbsen(
  tanggalAwal: string | null,
  tanggalAkhir: string | null
): string | null {
  const awal = formatTanggalPendekID(tanggalAwal);
  const akhir = formatTanggalPendekID(tanggalAkhir);

  if (awal && akhir) {
    if (tanggalAwal === tanggalAkhir) {
      return awal;
    }
    return `${awal} s.d. ${akhir}`;
  }
  if (awal) {
    return `Mulai ${awal}`;
  }
  if (akhir) {
    return `s.d. ${akhir}`;
  }
  return null;
}

function formatBarisPegawai(pegawai: Pegawai, nomor: number): string {
  const nama = pegawai.nama.trim() || '(Tanpa Nama)';
  const rentangTanggal = formatRentangTanggalAbsen(pegawai.tanggalAwal, pegawai.tanggalAkhir);
  const keterangan = pegawai.keterangan.trim();

  const detailBagian: string[] = [];
  if (rentangTanggal) detailBagian.push(rentangTanggal);
  if (keterangan) detailBagian.push(keterangan);

  if (detailBagian.length > 0) {
    return `${nomor}. ${nama} (${detailBagian.join(' - ')})`;
  }
  return `${nomor}. ${nama}`;
}

export interface KelompokStatusAbsen {
  status: string;
  pegawai: Pegawai[];
}

export function groupAbsentByStatus(data: DataAplikasi): KelompokStatusAbsen[] {
  const daftarTidakHadir = data.pegawai.filter((p) => !p.hadir);
  if (daftarTidakHadir.length === 0) return [];

  const grouped = new Map<string, Pegawai[]>();
  const tanpaKategori: Pegawai[] = [];

  for (const pegawai of daftarTidakHadir) {
    const kat = pegawai.kategori ? pegawai.kategori.trim() : '';
    if (!kat) {
      tanpaKategori.push(pegawai);
    } else {
      const existing = grouped.get(kat);
      if (existing) {
        existing.push(pegawai);
      } else {
        grouped.set(kat, [pegawai]);
      }
    }
  }

  const hasil: KelompokStatusAbsen[] = [];
  const sudahDiproses = new Set<string>();

  for (const kat of data.kategoriAbsen) {
    const trimmed = kat.trim();
    const list = grouped.get(trimmed);
    if (list && list.length > 0) {
      hasil.push({ status: trimmed, pegawai: list });
      sudahDiproses.add(trimmed);
    }
  }

  for (const [kat, list] of grouped.entries()) {
    if (!sudahDiproses.has(kat) && list.length > 0) {
      hasil.push({ status: kat, pegawai: list });
    }
  }

  if (tanpaKategori.length > 0) {
    hasil.push({ status: 'Tanpa Kategori', pegawai: tanpaKategori });
  }

  return hasil;
}

export function generateWhatsAppReport(data: DataAplikasi, now: Date = new Date()): string {
  const judul = data.pengaturan.judulLaporan.trim() || 'LAPORAN KEHADIRAN';
  const infoWaktu = waktuSekarangWITA(now);
  const status = statusHari(infoWaktu.tanggal, data.pengaturan);

  if (status.libur) {
    const alasan = status.alasan ?? 'Hari Libur';
    return [`*${judul}*`, infoWaktu.teksLengkap, '', `Hari ini libur (${alasan}).`].join('\n');
  }

  const daftarTidakHadir = data.pegawai.filter((p) => !p.hadir);

  if (daftarTidakHadir.length === 0) {
    return [`*${judul}*`, infoWaktu.teksLengkap, '', '*Tidak Hadir (0)*', 'Nihil'].join('\n');
  }

  const kelompok = groupAbsentByStatus(data);
  const lines: string[] = [`*${judul}*`, infoWaktu.teksLengkap];

  for (const grup of kelompok) {
    lines.push('');
    lines.push(`*${grup.status} (${grup.pegawai.length})*`);
    grup.pegawai.forEach((pegawai, idx) => {
      lines.push(formatBarisPegawai(pegawai, idx + 1));
    });
  }

  return lines.join('\n');
}
