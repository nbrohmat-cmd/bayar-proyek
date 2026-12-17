/* Migrasi.gs — (1) migrasi skema aman: setup() menambah tab/kolom baru tanpa menyentuh data lama;
   (2) impor/sinkron data dari spreadsheet lama (hanya dibaca), cocok berdasarkan NAMA header,
   upsert idempoten dengan kunci alami, mode pindai (dry-run), dan aman diulang (delta-sync sebelum cutover). */
var A = A || {};


/* ---------- (1) Migrasi skema ---------- */
function migrasiSkema_(ss) {
  var laporan = [];
  Object.keys(TABEL).forEach(function (t) {
    var kolom = TABEL[t], sh = ss.getSheetByName(t);
    if (!sh) {
      sh = ss.insertSheet(t);
      sh.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold').setBackground('#1B2A41').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
      laporan.push('+ tab ' + t);
    } else {
      var lastCol = Math.max(1, sh.getLastColumn()), head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
      var kurang = kolom.filter(function (k) { return head.indexOf(k) < 0; });
      if (kurang.length) {
        var mulai = head.filter(String).length + 1;
        if (sh.getMaxColumns() < mulai + kurang.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), mulai + kurang.length - 1 - sh.getMaxColumns());
        sh.getRange(1, mulai, 1, kurang.length).setValues([kurang]).setFontWeight('bold').setBackground('#1B2A41').setFontColor('#FFFFFF');
        laporan.push('+ kolom ' + t + ': ' + kurang.join(', '));
      }
    }
    var headAkhir = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    headAkhir.forEach(function (h, i) { if (KOLOM_TEKS[h]) sh.getRange(2, i + 1, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'); });
  });
  var awal = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (awal && ss.getSheets().length > 1 && awal.getLastRow() === 0) ss.deleteSheet(awal);
  return laporan;
}

/* ---------- (2) Impor data dari spreadsheet lama ---------- */
var KUNCI_MIGRASI = {
  Perusahaan: function (r) { return norm_(r.nama); },
  Pengguna: function (r) { return String(r.email || '').trim().toLowerCase(); },
  Proyek: function (r) { return (r.id_perusahaan + '|' + norm_(r.nama)); },
  Subkon: function (r) { return (r.id_perusahaan + '|' + norm_(r.nama)); },
  Pekerja: function (r) { return (r.id_perusahaan + '|' + (String(r.nik || '').replace(/\D/g, '') || norm_(r.nama))); },
  Kontrak: function (r) { return (r.id_perusahaan + '|' + norm_(r.no_spk)); },
  Item: function (r) { return (r.id_kontrak + '|' + String(r.kode).trim()); }
};
/* Kolom yang TIDAK ditimpa saat baris sudah ada (keputusan di app baru dipertahankan) */
var JANGAN_TIMPA = { id: 1, aktif: 1, dibuat: 1, peran: 1, cakupan: 1, perusahaan: 1, login_terakhir: 1, folder: 1, status: 1, bobot: 1, jumlah: 1 };
var ALIAS = { 'nama perusahaan': 'nama', 'no spk': 'no_spk', 'no. spk': 'no_spk', 'nilai kontrak': 'nilai', 'gaji pokok per hari': 'gaji_harian', 'gaji harian': 'gaji_harian',
  'uang makan': 'uang_makan', 'uang makan per hari': 'uang_makan', 'no hp': 'hp', 'no. hp': 'hp', 'whatsapp': 'hp', 'jenis pph': 'jenis_pph', 'uraian pekerjaan': 'uraian',
  'volume kontrak': 'volume', 'harga satuan': 'harga', 'npwp ada': 'npwp_ada', 'mandor': 'kelompok', 'kelompok/mandor': 'kelompok' };
function norm_(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function bukaSumber_(idAtauUrl) {
  var m = String(idAtauUrl).match(/\/d\/([A-Za-z0-9_-]{20,})/), id = m ? m[1] : String(idAtauUrl).trim();
  if (!id) throw galat_('VALIDATION', 'Isi ID atau URL spreadsheet lama.');
  if (id === prop_('SPREADSHEET_ID')) throw galat_('VALIDATION', 'Itu spreadsheet aplikasi ini. Masukkan spreadsheet LAMA.');
  try { return SpreadsheetApp.openById(id); } catch (e) { throw galat_('VALIDATION', 'Spreadsheet tidak dapat dibuka. Pastikan ID benar dan dibagikan ke akun pemilik aplikasi.'); }
}
function bacaSumber_(ss, nama) {
  var sh = ss.getSheetByName(nama); if (!sh) return null;
  var v = sh.getDataRange().getValues(); if (v.length <= 1) return [];
  var h = v[0].map(function (x) { var k = norm_(x); return ALIAS[k] || k.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); });
  return v.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r) { var o = {}; h.forEach(function (k, i) { if (k) o[k] = keString_(r[i]); }); return o; });
}

function rencanaMigrasi_(p, tulis) {
  var t = p.tabel; if (!KUNCI_MIGRASI[t]) throw galat_('VALIDATION', 'Tabel ini tidak didukung untuk migrasi: ' + t);
  var src = bacaSumber_(bukaSumber_(p.sumber), p.sheet || t);
  if (src === null) throw galat_('VALIDATION', 'Sheet "' + (p.sheet || t) + '" tidak ada di spreadsheet lama.');
  var kolom = TABEL[t], pakaiPt = kolom.indexOf('id_perusahaan') > -1;
  if (pakaiPt && !p.id_perusahaan) throw galat_('VALIDATION', 'Pilih perusahaan tujuan.');
  var idx = {}, idxId = {}; DB.all(t).forEach(function (r) { idx[KUNCI_MIGRASI[t](r)] = r; if (r.id) idxId[r.id] = r; });   // cocok lewat id lalu kunci alami
  var res = { tambah: 0, ubah: 0, lewati: 0, salah: [], kolomDikenali: [], contoh: [] }, seen = {}, baru = [];
  if (src.length) res.kolomDikenali = Object.keys(src[0]).filter(function (k) { return kolom.indexOf(k) > -1; });
  src.forEach(function (s, i) {
    if (pakaiPt) s.id_perusahaan = s.id_perusahaan || p.id_perusahaan;
    if (t === 'Pengguna') s.email = String(s.email || '').trim().toLowerCase();
    if (s.hp) s.hp = String(s.hp).replace(/[^0-9]/g, '').replace(/^62/, '0');
    var k = KUNCI_MIGRASI[t](s);
    if (!k || /\|$/.test(k) || seen[k]) { res.lewati++; if (!k || /\|$/.test(k)) res.salah.push('baris ' + (i + 2) + ': kunci kosong'); return; }
    seen[k] = 1;
    var ada = (s.id && idxId[s.id]) || idx[k];
    if (ada) {
      var patch = {}, berubah = false;
      kolom.forEach(function (c) { if (JANGAN_TIMPA[c] || s[c] === undefined || s[c] === '') return; if (String(ada[c]) !== String(s[c])) { patch[c] = s[c]; berubah = true; } });
      if (berubah) { res.ubah++; if (tulis) DB.update(t, ada.id, patch); } else res.lewati++;
    } else {
      var o = {}; kolom.forEach(function (c) { if (s[c] !== undefined) o[c] = s[c]; });
      o.id = o.id || uuid_(); if (kolom.indexOf('aktif') > -1 && o.aktif === undefined) o.aktif = true; if (kolom.indexOf('dibuat') > -1 && !o.dibuat) o.dibuat = sekarang_();
      if (t === 'Pengguna' && !o.peran) o.peran = 'pelaksana';
      baru.push(o); res.tambah++; if (res.contoh.length < 5) res.contoh.push(o);
    }
  });
  if (tulis && baru.length) DB.insert(t, baru);
  if (tulis && t === 'Item') { var ks = {}; baru.forEach(function (b) { ks[b.id_kontrak] = 1; }); Object.keys(ks).forEach(function (id) { if (DB.get('Kontrak', id)) hitungUlangBobot_(id); }); }
  return res;
}

A['migrasi.pindai'] = ({ roles: ['superadmin'], fn: function (ctx, p) { return rencanaMigrasi_(p, false); } });
A['migrasi.jalankan'] = ({ roles: ['superadmin'], tulis: true, fn: function (ctx, p) {
  return kunci_(function () { var r = rencanaMigrasi_(p, true); catatLog_(ctx, 'MIGRASI', p.tabel, r.tambah + ' baru, ' + r.ubah + ' diperbarui'); return r; });
} });
A['migrasi.daftarSheet'] = ({ roles: ['superadmin'], fn: function (ctx, p) {
  var ss = bukaSumber_(p.sumber);
  return { nama: ss.getName(), sheet: ss.getSheets().map(function (s) { return { nama: s.getName(), baris: Math.max(0, s.getLastRow() - 1) }; }) };
} });

/* Tambah kolom baru ke tab yang sudah ada tanpa perlu menjalankan setup() (dipanggil di dalam kunci_). */
function pastikanKolom_(t, kolom) {
  var d = muatTabel_(t);
  if (d.head.indexOf(kolom) > -1) return;
  var sh = sheet_(t), lastCol = Math.max(1, sh.getLastColumn());
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  if (head.indexOf(kolom) < 0) {
    if (sh.getMaxColumns() < lastCol + 1) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
    sh.getRange(1, lastCol + 1).setValue(kolom).setFontWeight('bold').setBackground('#1B2A41').setFontColor('#FFFFFF');
    head.push(kolom);
  }
  d.head = head;
  naikkanVersi_(['tab_' + t, 'data']);
}
