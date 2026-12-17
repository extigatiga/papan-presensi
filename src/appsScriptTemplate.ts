export const APPS_SCRIPT_CODE_TEMPLATE = `/**
 * Google Apps Script Web App untuk Papan Kehadiran Pegawai
 *
 * Pengaturan wajib:
 * 1. Project Settings -> Script Properties -> tambah properti bernama KUNCI
 *    dengan nilai kunci rahasia yang panjang dan acak.
 * 2. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 3. Gunakan URL Web App berakhiran /exec di panel admin aplikasi.
 */

var SHEET_PUBLIK = 'PapanPublik';
var SHEET_ADMIN = 'DataAdmin';
var SHEET_TABEL = 'DaftarPegawai';

function buatResponJson(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ambilAtauBuatSheet(ss, namaSheet) {
  var sheet = ss.getSheetByName(namaSheet);
  if (!sheet) {
    sheet = ss.insertSheet(namaSheet);
  }
  return sheet;
}

function cocokkanKunci(kunciMasuk) {
  var kunciBenar = PropertiesService.getScriptProperties().getProperty('KUNCI');
  if (!kunciBenar || typeof kunciMasuk !== 'string') {
    return false;
  }
  if (kunciMasuk.length !== kunciBenar.length) {
    return false;
  }
  var selisih = 0;
  for (var i = 0; i < kunciBenar.length; i++) {
    selisih |= kunciMasuk.charCodeAt(i) ^ kunciBenar.charCodeAt(i);
  }
  return selisih === 0;
}

/**
 * GET publik: hanya mengembalikan snapshot papan publik (tanpa keterangan,
 * tanpa tanggal absen, tanpa data admin).
 */
function doGet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_PUBLIK);
    var raw = sheet ? String(sheet.getRange('A1').getValue() || '').trim() : '';

    if (!raw) {
      return buatResponJson({
        versi: 1,
        zonaWaktu: 'Asia/Makassar',
        diperbaruiPada: null,
        namaPapan: 'Papan Kehadiran Pegawai',
        judul: 'LAPORAN KEHADIRAN',
        tampilkanKategori: true,
        hariLiburMingguan: [0, 6],
        liburKhusus: [],
        masukKhusus: [],
        pegawai: []
      });
    }

    return ContentService
      .createTextOutput(raw)
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return buatResponJson({
      ok: false,
      galat: 'Gagal membaca data papan publik.'
    });
  }
}

/**
 * Menulis ringkasan tabel pegawai yang mudah dibaca di sheet DaftarPegawai.
 */
function perbaruiTabelPegawai(ss, dataAdmin, waktuIso) {
  var sheet = ambilAtauBuatSheet(ss, SHEET_TABEL);
  sheet.clearContents();

  var header = [
    'No',
    'Nama',
    'Divisi',
    'Status',
    'Kategori',
    'Tanggal Awal',
    'Tanggal Akhir',
    'Keterangan',
    'Terakhir Disimpan (UTC)'
  ];

  var pegawai = Array.isArray(dataAdmin.pegawai) ? dataAdmin.pegawai : [];
  var rows = [header];

  for (var i = 0; i < pegawai.length; i++) {
    var p = pegawai[i] || {};
    rows.push([
      i + 1,
      String(p.nama || ''),
      String(p.divisi || ''),
      p.hadir ? 'Hadir' : 'Absen',
      p.hadir ? '' : String(p.kategori || ''),
      p.hadir ? '' : String(p.tanggalAwal || ''),
      p.hadir ? '' : String(p.tanggalAkhir || ''),
      p.hadir ? '' : String(p.keterangan || ''),
      waktuIso
    ]);
  }

  sheet.getRange(1, 1, rows.length, header.length).setValues(rows);
  sheet.getRange(1, 1, 1, header.length).setFontWeight('bold');
}

/**
 * POST terautentikasi dengan KUNCI:
 * - aksi: "publikasikan" (default) -> simpan snapshot publik ke PapanPublik
 * - aksi: "simpanAdmin" -> simpan data lengkap admin ke DataAdmin & DaftarPegawai
 * - aksi: "muatAdmin" -> baca data lengkap admin dari DataAdmin
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (lockErr) {
    return buatResponJson({
      ok: false,
      galat: 'Server sedang sibuk. Silakan coba beberapa detik lagi.'
    });
  }

  try {
    if (!e || !e.postData || typeof e.postData.contents !== 'string') {
      return buatResponJson({ ok: false, galat: 'Permintaan tidak berisi data.' });
    }

    var body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return buatResponJson({ ok: false, galat: 'Format permintaan bukan JSON yang valid.' });
    }

    if (!body || !cocokkanKunci(body.kunci)) {
      return buatResponJson({ ok: false, galat: 'Kunci rahasia tidak sesuai.' });
    }

    var aksi = typeof body.aksi === 'string' ? body.aksi : 'publikasikan';
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sekarangIso = new Date().toISOString();

    if (aksi === 'publikasikan') {
      if (!body.data || typeof body.data !== 'object') {
        return buatResponJson({ ok: false, galat: 'Data snapshot publik tidak ditemukan.' });
      }

      var snapshot = {
        versi: 1,
        zonaWaktu: 'Asia/Makassar',
        diperbaruiPada: sekarangIso,
        namaPapan: String(body.data.namaPapan || 'Papan Kehadiran Pegawai'),
        judul: String(body.data.judul || 'LAPORAN KEHADIRAN'),
        tampilkanKategori: body.data.tampilkanKategori !== false,
        hariLiburMingguan: Array.isArray(body.data.hariLiburMingguan)
          ? body.data.hariLiburMingguan
          : [0, 6],
        liburKhusus: Array.isArray(body.data.liburKhusus) ? body.data.liburKhusus : [],
        masukKhusus: [],
        pegawai: Array.isArray(body.data.pegawai) ? body.data.pegawai : []
      };

      var sheetPublik = ambilAtauBuatSheet(ss, SHEET_PUBLIK);
      sheetPublik.getRange('A1').setValue(JSON.stringify(snapshot));

      return buatResponJson({
        ok: true,
        diperbaruiPada: sekarangIso
      });
    }

    if (aksi === 'simpanAdmin') {
      if (!body.data || typeof body.data !== 'object') {
        return buatResponJson({ ok: false, galat: 'Data admin tidak ditemukan.' });
      }

      var dataAdmin = {
        versi: 2,
        disimpanPada: sekarangIso,
        pegawai: Array.isArray(body.data.pegawai) ? body.data.pegawai : [],
        kategoriAbsen: Array.isArray(body.data.kategoriAbsen) ? body.data.kategoriAbsen : [],
        pengaturan: body.data.pengaturan && typeof body.data.pengaturan === 'object'
          ? body.data.pengaturan
          : {}
      };

      var sheetAdmin = ambilAtauBuatSheet(ss, SHEET_ADMIN);
      sheetAdmin.getRange('A1').setValue(JSON.stringify(dataAdmin));
      perbaruiTabelPegawai(ss, dataAdmin, sekarangIso);

      return buatResponJson({
        ok: true,
        disimpanPada: sekarangIso
      });
    }

    if (aksi === 'muatAdmin') {
      var sheetBaca = ss.getSheetByName(SHEET_ADMIN);
      var rawAdmin = sheetBaca ? String(sheetBaca.getRange('A1').getValue() || '').trim() : '';

      if (!rawAdmin) {
        return buatResponJson({
          ok: true,
          kosong: true,
          disimpanPada: null,
          data: null
        });
      }

      var parsedAdmin = JSON.parse(rawAdmin);
      return buatResponJson({
        ok: true,
        kosong: false,
        disimpanPada: parsedAdmin.disimpanPada || null,
        data: parsedAdmin
      });
    }

    return buatResponJson({ ok: false, galat: 'Aksi tidak dikenali.' });
  } catch (err) {
    return buatResponJson({
      ok: false,
      galat: 'Terjadi kesalahan saat memproses permintaan di Apps Script.'
    });
  } finally {
    lock.releaseLock();
  }
}
`;
