/* Dokumen.gs — arsip berkas Drive (folder perusahaan/proyek), paket PDF pembayaran (subkon & upah harian)
   dengan tanda terima ber-QR (HMAC), unduh PDF terotorisasi, dan verifikasi publik keaslian dokumen. */
var A = A || {};


/* ---------- Folder & arsip Drive ---------- */
function folderAnak_(induk, nama) { var it = induk.getFoldersByName(nama); return it.hasNext() ? it.next() : induk.createFolder(nama); }
function folderProyek_(idPt, idPr, jenis) {
  var k = 'FOLDER_' + idPt + '_' + (idPr || '-') + '_' + jenis, id = prop_(k);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var root = DriveApp.getFolderById(prop_('FOLDER_ID'));
  var pt = DB.get('Perusahaan', idPt) || { nama: idPt }, pr = idPr ? (DB.get('Proyek', idPr) || { nama: idPr }) : { nama: 'Umum' };
  var f = folderAnak_(folderAnak_(folderAnak_(root, String(pt.nama).slice(0, 80)), String(pr.nama).slice(0, 80)), jenis);
  setProp_(k, f.getId()); flushProp_();
  return f;
}
function arsipBerkas_(idPt, idPr, jenis, nama, base64, mime, publik) {
  var data = String(base64).replace(/^data:[^,]+,/, '');
  var blob = Utilities.newBlob(Utilities.base64Decode(data), mime || 'application/octet-stream', nama);
  var file = folderProyek_(idPt, idPr, jenis).createFile(blob);
  if (publik) { try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.warn('Berbagi tautan ditolak kebijakan domain', e); } }
  return { id: file.getId(), url: file.getUrl() };
}

/* ---------- Kode QR ber-HMAC ---------- */
function tandaDok_(id, noDok, nilai) { return hmacHex_(id + '|' + noDok + '|' + Math.round(angka_(nilai)), prop_('QR_SECRET') || rahasiaSesi_()).slice(0, 20); }
/* Tanda tangan elektronik ber-QR: satu kode per baris persetujuan */
function kodeTtd_(r) { return 'T.' + r.id + '.' + hmacHex_('TTD|' + r.id + '|' + r.id_pengajuan + '|' + r.langkah + '|' + r.email + '|' + r.waktu, prop_('QR_SECRET') || rahasiaSesi_()).slice(0, 16); }
function urlVerifikasi_(kode, idPt) {
  var base = String(pengaturan_(idPt).url_frontend || '').replace(/\/+$/, '');
  return base ? base + '/#/verifikasi?k=' + encodeURIComponent(kode) : ScriptApp.getService().getUrl() + '?verifikasi=' + encodeURIComponent(kode);
}
function gambarQR_(teks) {
  try {
    var r = UrlFetchApp.fetch('https://quickchart.io/qr?size=220&margin=1&ecLevel=M&text=' + encodeURIComponent(teks), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) return 'data:image/png;base64,' + Utilities.base64Encode(r.getBlob().getBytes());
  } catch (e) { console.warn('QR gagal', e); }
  return '';
}

/* ---------- HTML → PDF ---------- */
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rp_(n) { return esc_(rupiah_(n)); }
function pct_(n) { return (Math.round(angka_(n) * 100) / 100).toFixed(2).replace('.', ',') + '%'; }
function angkaId_(n, d) { var x = (Math.round(angka_(n) * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toFixed(d || 0).split('.'); return x[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (x[1] ? ',' + x[1] : ''); }
var CSS_PDF = 'body{font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#1E293B;margin:0}' +
  '.kop{border-bottom:3px solid #1B2A41;padding-bottom:8px;margin-bottom:14px}.kop b{font-size:16px;color:#1B2A41}.kop small{color:#475569}' +
  'h1{font-size:14px;color:#1B2A41;margin:14px 0 6px}h2{font-size:12px;color:#1B2A41;margin:14px 0 6px;border-left:4px solid #F26B1D;padding-left:6px}' +
  'table{width:100%;border-collapse:collapse;margin:4px 0 10px}th,td{border:1px solid #CBD5E1;padding:4px 6px;text-align:left;vertical-align:top;font-size:10.5px}' +
  'th{background:#EEF2F7;font-size:9.5px}td.n,th.n{text-align:right}.hl td{background:#FFF4EC;font-weight:bold}.tot td{font-weight:bold;background:#F1F5F9}' +
  '.pb{page-break-before:always}.ttd td{height:58px;text-align:center;vertical-align:bottom;font-size:9.5px}.muted{color:#64748B}' +
  '.foto img{width:230px;height:160px;object-fit:cover;margin:4px;border:1px solid #CBD5E1}.qr{float:right;text-align:center;margin-left:12px}' +
  '.judul{text-align:center;margin:6px 0 12px}.judul b{font-size:14px;text-decoration:underline;letter-spacing:.3px}.judul div{font-size:11px;margin-top:2px}' +
  'table.rk{border:none;margin:0 0 6px}table.rk td{border:none;padding:2px 4px;font-size:11px}table.rk td.rp{width:22px;text-align:left}table.rk td.v{width:110px;text-align:right}' +
  'table.rk tr.sum td.v,table.rk tr.sum td.rp{border-top:1px solid #1E293B;font-weight:bold}table.rk tr.kep td{font-weight:bold;padding-top:9px}table.rk td.no{width:16px}' +
  'table.rk tr.akhir td{font-weight:bold;font-size:11.5px;background:#FFF4EC}table.rk td.jml{width:80px;text-align:right;color:#475569}' +
  'table.tt{margin-top:10px}table.tt td,table.tt th{text-align:center;font-size:9px;padding:3px 2px;width:14.28%}table.tt td.ruang{height:84px;vertical-align:middle;color:#166534;font-size:7.5px}table.tt td.ruang img{width:66px;height:66px;display:block;margin:0 auto 1px}' +
  'table.tt td.nm{font-weight:bold;text-decoration:underline}.fotobox{display:inline-block;width:48%;margin:0 1% 8px;vertical-align:top;text-align:center;font-size:9px}.fotobox img{width:100%;height:190px;object-fit:cover;border:1px solid #CBD5E1}';
function kopHtml_(pt) {
  return '<div class="kop"><b>' + esc_(pt.nama) + '</b><br><small>' + esc_(pt.alamat || '') + (pt.npwp ? ' · NPWP ' + esc_(pt.npwp) : '') + '</small></div>';
}
function ttdHtml_(riw) {
  var langkah = langkahTtd_(riw);
  var lbl = { 1: 'Pelaksana', 2: 'Admin Proyek', 3: 'Manager', 4: 'Cost Control', 5: 'Pimpinan', 6: 'Keuangan' };
  var sel = [1, 2, 3, 4, 5, 6].map(function (i) { var r = langkah[i]; return '<td>' + (r ? '✓ ' + esc_(r.nama || r.email) + '<br><span class="muted">' + esc_(String(r.waktu).slice(0, 16)) + '</span>' : '-') + '</td>'; }).join('');
  return '<table class="ttd"><tr>' + [1, 2, 3, 4, 5, 6].map(function (i) { return '<th>' + lbl[i] + '</th>'; }).join('') + '</tr><tr>' + sel + '</tr></table>' +
    '<p class="muted">Persetujuan dilakukan secara elektronik di aplikasi ' + APP_NAMA + ' dan tercatat di log audit.</p>';
}
function terbilang_(n) {
  n = Math.floor(Math.abs(angka_(n)));
  var s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  var f = function (x) {
    if (x < 12) return s[x]; if (x < 20) return f(x - 10) + ' belas'; if (x < 100) return f(Math.floor(x / 10)) + ' puluh ' + f(x % 10);
    if (x < 200) return 'seratus ' + f(x - 100); if (x < 1000) return f(Math.floor(x / 100)) + ' ratus ' + f(x % 100);
    if (x < 2000) return 'seribu ' + f(x - 1000); if (x < 1e6) return f(Math.floor(x / 1000)) + ' ribu ' + f(x % 1000);
    if (x < 1e9) return f(Math.floor(x / 1e6)) + ' juta ' + f(x % 1e6); if (x < 1e12) return f(Math.floor(x / 1e9)) + ' miliar ' + f(x % 1e9);
    return f(Math.floor(x / 1e12)) + ' triliun ' + f(x % 1e12);
  };
  var t = f(n).replace(/\s+/g, ' ').trim() || 'nol';
  return t.charAt(0).toUpperCase() + t.slice(1) + ' rupiah';
}
function tandaTerimaHtml_(pt, noTt, penerima, nilai, uraian, qr, kode, url, tglTf, kota) {
  return '<div class="pb"></div>' + kopHtml_(pt) + '<div class="judul"><b>TANDA TERIMA PEMBAYARAN</b><div>No. ' + esc_(noTt) + '</div></div>' +
    (qr ? '<div class="qr"><img src="' + qr + '" width="130" height="130"><br><small>Pindai untuk verifikasi</small></div>' : '') +
    '<table><tr><th style="width:150px">Telah terima dari</th><td>' + esc_(pt.nama) + '</td></tr>' +
    '<tr><th>Penerima</th><td>' + esc_(penerima) + '</td></tr><tr><th>Uang sejumlah</th><td><b>' + rp_(nilai) + '</b></td></tr>' +
    '<tr><th>Terbilang</th><td><i>' + esc_(terbilang_(nilai)) + '</i></td></tr>' +
    '<tr><th>Untuk pembayaran</th><td>' + esc_(uraian) + '</td></tr>' + (tglTf ? '<tr><th>Tanggal transfer</th><td>' + esc_(tglId_(tglTf)) + '</td></tr>' : '') +
    '<tr><th>Kode verifikasi</th><td style="font-family:monospace">' + esc_(kode) + '</td></tr></table>' +
    '<p class="muted">Keaslian dokumen dapat diperiksa di: ' + esc_(url) + '</p>' +
    '<p style="text-align:right;margin:14px 0 4px">' + esc_(kota ? kota + ', ' : '') + '……………………………… 20……</p>' +
    '<table class="ttd" style="margin-top:4px"><tr><th style="width:50%">Yang menerima,</th><th>Yang menyerahkan,</th></tr>' +
    '<tr><td style="height:95px;vertical-align:middle">' + (angka_(nilai) >= 5000000 ? '<div style="border:1px dashed #94A3B8;width:80px;height:50px;margin:0 auto;font-size:8px;color:#94A3B8;padding-top:14px">Meterai<br>Rp10.000</div>' : '') + '</td><td></td></tr>' +
    '<tr><td><b>(……………………………………)</b><br>' + esc_(String(penerima).split(' · ')[0]) + '</td><td><b>(……………………………………)</b><br>Keuangan ' + esc_(pt.nama || '') + '</td></tr></table>' +
    '<p class="muted" style="font-size:8.5px">Tanda terima ini ditandatangani basah oleh penerima dan petugas keuangan, lalu dipindai/diarsipkan.</p>';
}

/* Persetujuan terakhir yang sah untuk tiap langkah (1–6), tanpa baris otomatis sistem */
function langkahTtd_(riw) {
  var o = {}; riw.forEach(function (r) { if (r.aksi === 'KEMBALIKAN' || r.aksi === 'BATAL' || r.aksi === 'DOKUMEN_TERBIT' || r.email === 'sistem') return; o[r.langkah] = r; });
  return o;
}
var BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function tglId_(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (+m[3]) + ' ' + BULAN_ID[+m[2] - 1] + ' ' + m[1] : ''; }

/* Form "PENGAJUAN PEMBAYARAN PROGRESS" (gaya rekapitulasi lapangan) + tanda tangan berjenjang + lampiran progres & foto.
   Dipakai untuk cetak kapan saja (pengajuan.cetak) dan sebagai halaman pertama paket PDF setelah dibayar. */
function htmlFormSK_(r) {
  var pt = DB.get('Perusahaan', r.id_perusahaan) || {}, pr = DB.get('Proyek', r.id_proyek) || {}, k = DB.get('Kontrak', r.id_kontrak) || {}, sub = DB.get('Subkon', k.id_subkon) || {};
  var per = r.id_periode ? DB.get('Periode', r.id_periode) : null, riw = riwayat_(r.id), termin = r.jenis === 'TERMIN', pemilik = r.pph_ditanggung === 'pemilik';
  var K = angka_(r.k), t = angka_(r.pph_tarif), pphK = Math.round(K * t / 100), retTot = Math.round(K * angka_(r.retensi_persen) / 100);
  var JUDUL = { TERMIN: 'PENGAJUAN PEMBAYARAN PROGRESS', DP: 'PENGAJUAN PEMBAYARAN UANG MUKA', RETENSI: 'PENGAJUAN PEMBAYARAN RETENSI' };
  var v = function (n) { return n === '' ? '' : (angka_(n) ? esc_(angkaId_(n)) : '-'); };
  var baris = function (no, lbl, n, o) { o = o || {}; return '<tr class="' + (o.kls || '') + '"><td class="no">' + (no || '') + '</td><td>' + lbl + '</td><td class="jml">' + (o.jml || '') + '</td><td class="rp">' + (n === null ? '' : 'Rp') + '</td><td class="v">' + (n === null ? (o.teks || '') : v(n)) + '</td></tr>'; };
  var kep = function (lbl) { return '<tr class="kep"><td colspan="5">' + lbl + '</td></tr>'; };
  var h = kopHtml_(pt) + '<div class="judul"><b>' + JUDUL[r.jenis] + '</b><div>SUBKONTRAKTOR ' + esc_(String(sub.nama || '').toUpperCase()) + '</div>' +
    '<div class="muted">No. ' + esc_(r.no) + ' · Proyek ' + esc_(pr.nama) + (k.uraian ? ' · ' + esc_(k.uraian) : '') + (per ? ' · Minggu ke-' + esc_(per.minggu_awal) + (angka_(per.panjang) === 2 ? '–' + esc_(per.minggu_akhir) : '') + ' (' + esc_(tglId_(per.tgl_mulai)) + ' s.d. ' + esc_(tglId_(per.tgl_selesai)) + ')' : '') + '</div></div>';
  h += '<p style="margin:0 0 4px">Berdasarkan:</p><table class="rk"><tr><td class="no">1</td><td>Surat Perintah Kerja (SPK) No. ' + esc_(k.no_spk) + (k.tgl_spk ? ' tanggal ' + esc_(tglId_(k.tgl_spk)) : '') + '</td></tr>' +
    (angka_(k.addendum_ke) ? '<tr><td class="no">2</td><td>Addendum ke-' + esc_(k.addendum_ke) + ' (kerja tambah / kerja kurang)</td></tr>' : '') + '</table>';
  h += '<table class="rk">' + kep('NILAI KONTRAK') +
    baris(1, 'KONTRAK' + (angka_(k.addendum_ke) ? ' (setelah addendum ke-' + esc_(k.addendum_ke) + ')' : ''), K) + baris(2, 'KERJA KURANG', 0) + baris(3, 'KERJA TAMBAH', 0) +
    baris('', 'KONTRAK BARU', K, { kls: 'sum', jml: 'Jumlah A' }) +
    baris('', ({ PPH23: 'PPh 23', PPH21_OP: 'PPh 21', NONE: 'PPh' }[r.pph_jenis] || (/^KONS/.test(r.pph_jenis) ? 'PPh Final Jasa Konstruksi' : 'PPh')) + ' (' + esc_(angkaId_(t, 2)) + '%) ' + (pemilik ? 'ditanggung pemilik pekerjaan' : 'dipotong dari subkon'), pemilik ? pphK : -pphK) +
    baris('', 'NILAI KONTRAK SETELAH PPh', pemilik ? K + pphK : K - pphK, { kls: 'sum' }) +
    kep('UANG MUKA (DP) DAN RETENSI') + baris(1, 'UANG MUKA ' + esc_(angkaId_(r.dp_persen, 2)) + '%', r.dp_nilai) + baris(2, 'RETENSI ' + esc_(angkaId_(r.retensi_persen, 2)) + '%', retTot) +
    baris('', '', angka_(r.dp_nilai) + retTot, { kls: 'sum', jml: 'Jumlah B' });
  if (termin) {
    var lalu = DB.all('PengajuanSK').filter(function (x) { return x.id_kontrak === r.id_kontrak && x.jenis === 'TERMIN' && x.id !== r.id && dibayar_(x) && String(x.no) < String(r.no); })
      .sort(function (a, b) { return String(a.no).localeCompare(String(b.no)); });
    var urutan = ['Pertama', 'Kedua', 'Ketiga', 'Keempat', 'Kelima', 'Keenam', 'Ketujuh', 'Kedelapan', 'Kesembilan', 'Kesepuluh'];
    h += kep('PROGRESS TERAKHIR LAPANGAN') + baris('', 'Progress kumulatif s.d. periode ini', null, { jml: 'Jumlah C', teks: '<b>' + pct_(r.p) + '</b>' }) +
      kep('REALISASI PEMBAYARAN PROGRESS') +
      (lalu.length ? lalu.map(function (x, i) { return baris(i + 1, 'Progress ' + (urutan[i] || '') + ' (ke-' + (i + 1) + ') · ' + esc_(x.no), x.bayar_bruto); }).join('') : baris('', '<span class="muted">Belum ada pembayaran progress sebelumnya</span>', 0)) +
      baris('', 'Total Pembayaran', r.sudah_dibayar, { kls: 'sum' }) +
      kep('POTONGAN PENGEMBALIAN UANG MUKA ' + esc_(angkaId_(r.dp_persen, 2)) + '% DAN RETENSI ' + esc_(angkaId_(r.retensi_persen, 2)) + '%') +
      baris(1, 'Pengembalian uang muka s.d. progress ini', r.kembali_dp) + baris(2, 'Retensi ' + esc_(angkaId_(r.retensi_persen, 2)) + '% s.d. progress ini', r.retensi) +
      baris('', '', angka_(r.kembali_dp) + angka_(r.retensi), { kls: 'sum', jml: 'Jumlah D' }) +
      kep('&nbsp;') + baris('', 'PROGRESS (' + pct_(r.p) + ' × kontrak)', r.nilai_progres, { jml: 'Jumlah F' }) + baris('', 'POTONGAN', -(angka_(r.kembali_dp) + angka_(r.retensi)), { jml: 'Jumlah G' }) +
      baris('', 'PROGRESS YANG TELAH TERBAYAR', -angka_(r.sudah_dibayar));
  } else {
    h += kep('&nbsp;') + baris('', r.jenis === 'DP' ? 'UANG MUKA YANG DIAJUKAN' : 'RETENSI YANG DILEPAS (masa pemeliharaan selesai)', r.bayar_bruto);
  }
  h += baris('', 'YANG DAPAT DIBAYARKAN (bruto)', r.bayar_bruto, { kls: 'sum', jml: 'Jumlah' }) +
    baris('', 'PPh ' + esc_(angkaId_(t, 2)) + '% ' + (pemilik ? '(ditanggung pemilik pekerjaan, tidak dipotong: ' + rp_(r.pph) + ')' : 'dipotong'), pemilik ? 0 : -angka_(r.pph)) +
    baris('', 'DITRANSFER KE SUBKONTRAKTOR', r.ditransfer, { kls: 'akhir', jml: 'Dibulatkan' }) + '</table>';
  if (angka_(r.ditransfer_hitung) > 0) h += '<p class="muted">Realisasi: hasil hitung ' + rp_(r.ditransfer_hitung) + ', dibayar ' + rp_(r.ditransfer) + ' (bruto & PPh disesuaikan).</p>';
  if (sub.rekening) h += '<p class="muted" style="margin:2px 0">Rekening penerima: ' + esc_(sub.rekening) + '</p>';
  /* Tanda tangan berjenjang sesuai urutan persetujuan */
  var L = langkahTtd_(riw);
  var kol = [{ ket: 'Diajukan oleh', jab: 'Subkontraktor', nm: sub.nama, basah: true }, { ket: 'Dibuat oleh', jab: 'Pelaksana', r: L[1] }, { ket: 'Diajukan oleh', jab: 'Admin Proyek', r: L[2] },
    { ket: 'Diperiksa oleh', jab: 'Manager', r: L[3] }, { ket: 'Diperiksa oleh', jab: 'Cost Control', r: L[4] }, { ket: 'Disetujui oleh', jab: 'Pimpinan', r: L[5] }, { ket: 'Dibayar oleh', jab: 'Keuangan', r: L[6] }];
  h += '<p style="text-align:right;margin:10px 0 0">' + esc_(pr.lokasi ? String(pr.lokasi).split(',')[0] : '') + (pr.lokasi ? ', ' : '') + esc_(tglId_(r.dibuat)) + '</p>' +
    '<table class="tt"><tr>' + kol.map(function (c, i) { return '<th>' + (i + 1) + '. ' + c.ket + '</th>'; }).join('') + '</tr><tr>' +
    kol.map(function (c) { var qr = c.r ? gambarQR_(urlVerifikasi_(kodeTtd_(c.r), r.id_perusahaan)) : ''; return '<td class="ruang">' + (c.r ? (qr ? '<img src="' + qr + '">' : '✓ Disetujui elektronik<br>') + esc_(String(c.r.waktu).slice(0, 16)) + (aktif_(c.r.darurat) ? '<br>(mode darurat)' : '') : '') + '</td>'; }).join('') + '</tr><tr>' +
    kol.map(function (c) { var nm = c.r ? (c.r.nama || c.r.email) : c.nm; return '<td class="nm">' + (nm ? esc_(nm) : '(………………)') + '</td>'; }).join('') + '</tr><tr>' +
    kol.map(function (c) { return '<td>' + c.jab + '</td>'; }).join('') + '</tr></table>' +
    '<p class="muted" style="font-size:8.5px">Tanda tangan berupa QR: pindai untuk memastikan persetujuan itu benar tercatat di aplikasi ' + esc_(APP_NAMA) + '. Kolom tanpa QR ditandatangani basah.</p>';
  /* Lampiran 1: progres per item */
  if (per) {
    var it = {}; itemKontrak_(k.id).forEach(function (x) { it[x.id] = x; });
    var rows = DB.where('ProgresItem', 'id_periode', per.id).map(function (x) { return { i: it[x.id_item] || {}, x: x }; }).sort(function (a, b) { return angka_(a.i.urut) - angka_(b.i.urut); });
    h += '<div class="pb"></div>' + kopHtml_(pt) + '<h2>Lampiran 1 · Progress per Item Pekerjaan</h2><p class="muted">' + esc_(r.no) + ' · ' + esc_(sub.nama) + ' · Minggu ke-' + esc_(per.minggu_awal) + (angka_(per.panjang) === 2 ? '–' + esc_(per.minggu_akhir) : '') + ' (' + esc_(tglId_(per.tgl_mulai)) + ' s.d. ' + esc_(tglId_(per.tgl_selesai)) + ')</p>' +
      '<table><tr><th>Kode</th><th>Uraian</th><th>Sat</th><th class="n">Vol. kontrak</th><th class="n">s.d. lalu</th><th class="n">Periode ini</th><th class="n">s.d. ini</th><th class="n">Bobot</th><th class="n">Progress</th><th class="n">Nilai s.d. ini</th></tr>' +
      rows.map(function (o) { return '<tr><td>' + esc_(o.i.kode) + '</td><td>' + esc_(o.i.uraian) + '</td><td>' + esc_(o.i.satuan) + '</td><td class="n">' + angkaId_(o.i.volume, 2) + '</td><td class="n">' + angkaId_(o.x.vol_lalu, 2) + '</td><td class="n">' + angkaId_(o.x.vol_ini, 2) + '</td><td class="n">' + angkaId_(o.x.vol_kum, 2) + '</td><td class="n">' + pct_(o.i.bobot) + '</td><td class="n">' + pct_(o.x.tertimbang) + '</td><td class="n">' + rp_(o.x.nilai_kum) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="8">Progress s.d. periode ini</td><td class="n">' + pct_(per.progres_kum) + '</td><td class="n">' + rp_(per.nilai_kum) + '</td></tr></table>';
    /* Lampiran 2: foto dokumentasi */
    var foto = json2_(per.foto, []).slice(0, 10);
    if (foto.length) {
      h += '<div class="pb"></div>' + kopHtml_(pt) + '<h2>Lampiran 2 · Foto Dokumentasi</h2><p class="muted">' + esc_(pr.nama) + ' · Minggu ke-' + esc_(per.minggu_awal) + ' · ' + foto.length + ' foto</p>' + foto.map(function (f, i) {
        try { var b = DriveApp.getFileById(f.id).getBlob(); return '<div class="fotobox"><img src="data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()) + '"><br>' + (i + 1) + '. ' + esc_(f.ket || '') + '</div>'; } catch (e) { return ''; }
      }).join('');
    }
  }
  return h;
}

/* Membuat paket PDF; dipanggil dari antrean (di luar waktu tunggu pengguna) */
function buatDokumen_(tipe, id) {
  var tabel = TABEL_AJU[tipe], r = DB.get(tabel, id);
  if (!r) return 'hilang';
  if (r.status !== 'DIBAYAR') return 'lewati';
  var pt = DB.get('Perusahaan', r.id_perusahaan) || {}, pr = DB.get('Proyek', r.id_proyek) || {}, riw = riwayat_(r.id);
  var th = hariIni_().slice(0, 4), nomor = kunci_(function () { return [nomorUrut_('DOK_' + th), nomorUrut_('TT_' + th)]; });   // pesan nomor di dalam lock
  r = DB.get(tabel, id);
  var noDok = 'DOK-' + th + '-' + ('000' + nomor[0]).slice(-4), noTt = 'TT-' + th + '-' + ('000' + nomor[1]).slice(-4);
  var idDok = uuid_(), nilai = tipe === 'SK' ? angka_(r.ditransfer) : angka_(r.total_diterima);
  var kode = idDok + '.' + tandaDok_(idDok, noDok, nilai), url = urlVerifikasi_(kode, r.id_perusahaan), qr = gambarQR_(url);
  var html = '<html><head><meta charset="utf-8"><style>' + CSS_PDF + '</style></head><body>', penerima, uraian;
  if (tipe === 'SK') {
    var k = DB.get('Kontrak', r.id_kontrak) || {}, sub = DB.get('Subkon', k.id_subkon) || {}, per = r.id_periode ? DB.get('Periode', r.id_periode) : null;
    penerima = sub.nama + (sub.rekening ? ' · Rek. ' + sub.rekening : ''); uraian = JENIS_PENGAJUAN[r.jenis] + (per ? ' minggu ke-' + per.minggu_awal + (angka_(per.panjang) === 2 ? '–' + per.minggu_akhir : '') : '') + ' · SPK ' + k.no_spk;
    html += htmlFormSK_(r);
  } else {
    var rinci = DB.where('RincianHR', 'id_pengajuan', r.id).sort(function (a, b) { return String(a.kelompok).localeCompare(String(b.kelompok)) || String(a.nama).localeCompare(String(b.nama)); });
    penerima = r.jml_pekerja + ' pekerja harian' + (r.kelompok ? ' · ' + r.kelompok : ''); uraian = 'Upah harian ' + pr.nama + ' ' + r.tgl_mulai + ' s.d. ' + r.tgl_selesai;
    html += kopHtml_(pt) + '<h1>DAFTAR UPAH PEKERJA HARIAN</h1><p>No. ' + esc_(r.no) + ' · Proyek ' + esc_(pr.nama) + ' · Periode ' + esc_(r.tgl_mulai) + ' s.d. ' + esc_(r.tgl_selesai) + (r.kelompok ? ' · Kelompok ' + esc_(r.kelompok) : '') + '</p>' +
      '<table><tr><th>No</th><th>Nama</th><th>Kelompok</th><th class="n">Hari</th><th class="n">Lembur (jam)</th><th class="n">Upah pokok</th><th class="n">Uang makan</th><th class="n">Lembur</th><th class="n">Bruto</th><th class="n">PPh 21</th><th class="n">Diterima</th><th style="width:70px">Tanda tangan</th></tr>' +
      rinci.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc_(x.nama) + '</td><td>' + esc_(x.kelompok) + '</td><td class="n">' + angkaId_(x.hari, 1) + '</td><td class="n">' + angkaId_(x.jam_lembur, 1) + '</td><td class="n">' + rp_(x.upah_pokok) + '</td><td class="n">' + rp_(x.uang_makan) + '</td><td class="n">' + rp_(x.upah_lembur) + '</td><td class="n">' + rp_(x.bruto) + '</td><td class="n">' + rp_(x.pph) + '</td><td class="n">' + rp_(x.diterima) + '</td><td></td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="3">Total</td><td class="n">' + angkaId_(r.total_hari, 1) + '</td><td class="n">' + angkaId_(r.total_lembur, 1) + '</td><td class="n">' + rp_(r.total_pokok) + '</td><td class="n">' + rp_(r.total_makan) + '</td><td class="n">' + rp_(r.total_upah_lembur) + '</td><td class="n">' + rp_(r.total_bruto) + '</td><td class="n">' + rp_(r.total_pph) + '</td><td class="n">' + rp_(r.total_diterima) + '</td><td></td></tr></table>' +
      '<h2>Rekap PPh 21 (TER harian)</h2><table><tr><th>Nama</th><th>NIK</th><th class="n">Bruto</th><th class="n">PPh 21</th><th>Catatan</th></tr>' +
      rinci.filter(function (x) { return angka_(x.pph) > 0 || aktif_(x.tinjau); }).map(function (x) { var w = DB.get('Pekerja', x.id_pekerja) || {}; return '<tr><td>' + esc_(x.nama) + '</td><td>' + esc_(w.nik || '-') + '</td><td class="n">' + rp_(x.bruto) + '</td><td class="n">' + rp_(x.pph) + '</td><td>' + (aktif_(x.tinjau) ? 'Perlu ditinjau konsultan' : '') + '</td></tr>'; }).join('') + '</table>' + ttdHtml_(riw);
  }
  html += tandaTerimaHtml_(pt, noTt, penerima, nilai, uraian, qr, kode, url, r.tgl_transfer, pr.lokasi ? String(pr.lokasi).split(',')[0] : '') + '</body></html>';
  var pdf = Utilities.newBlob(html, 'text/html', r.no + '.html').getAs('application/pdf').setName(r.no + ' ' + noDok + '.pdf');
  var file = folderProyek_(r.id_perusahaan, r.id_proyek, 'dokumen').createFile(pdf);
  return kunci_(function () {
    var r2 = DB.get(tabel, id); if (r2.status !== 'DIBAYAR') return 'lewati';
    DB.insert('Dokumen', [{ id: idDok, id_pengajuan: r2.id, tipe: tipe, id_perusahaan: r2.id_perusahaan, no_dok: noDok, no_tt: noTt, file_id: file.getId(), url: file.getUrl(), kode: kode,
      nilai: nilai, penerima: penerima, status: 'sah', terbit: sekarang_(), oleh: 'sistem' }]);
    DB.update(tabel, r2.id, { status: 'DOKUMEN_TERBIT', diubah: sekarang_() });
    DB.insert('Persetujuan', [{ id: uuid_(), id_pengajuan: r2.id, tipe: tipe, langkah: 6, peran: 'keuangan', email: 'sistem', nama: 'Sistem', aksi: 'DOKUMEN_TERBIT', catatan: noDok + ' · ' + noTt, darurat: false, waktu: sekarang_() }]);
    return 'ok';
  });
}

/* ---------- Aksi ---------- */
A['dokumen.list'] = ({ fn: function (ctx, p) {
  var pt = wajibPt_(ctx);
  return DB.where('Dokumen', 'id_perusahaan', pt).map(function (d) {
    var r = DB.get(TABEL_AJU[d.tipe], d.id_pengajuan) || {};
    return { id: d.id, tipe: d.tipe, no_dok: d.no_dok, no_tt: d.no_tt, no_pengajuan: r.no, id_pengajuan: d.id_pengajuan, penerima: d.penerima, nilai: angka_(d.nilai), status: d.status, terbit: d.terbit, id_proyek: r.id_proyek, kode: d.kode };
  }).filter(function (d) { return !ctx.pr || String(d.id_proyek) === ctx.pr; }).sort(function (a, b) { return String(b.terbit).localeCompare(String(a.terbit)); });
} });

A['dokumen.ambil'] = ({ fn: function (ctx, p) {
  var d = DB.get('Dokumen', p.id); if (!d) throw galat_('NOT_FOUND', 'Dokumen tidak ditemukan.');
  if (!aksesPerusahaan_(ctx.u, d.id_perusahaan)) throw galat_('FORBIDDEN', 'Dokumen milik perusahaan lain.');
  var b = DriveApp.getFileById(d.file_id).getBlob();
  return { nama: b.getName(), mime: 'application/pdf', data: Utilities.base64Encode(b.getBytes()) };
} });

A['dokumen.terbitkan'] = ({ roles: ['keuangan', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var r = ajuMilik_(ctx, p.tipe || 'SK', p.id);
  if (r.status !== 'DIBAYAR') throw galat_('VALIDATION', 'Dokumen hanya bisa diterbitkan untuk pengajuan berstatus Dibayar.');
  var hasil = buatDokumen_(p.tipe || 'SK', r.id);
  return { hasil: hasil };
} });

/* Cetak form pengajuan subkon kapan saja (tanda tangan terisi sesuai langkah yang sudah disetujui) */
A['pengajuan.cetak'] = ({ fn: function (ctx, p) {
  var r = ajuMilik_(ctx, 'SK', p.id);
  var html = '<html><head><meta charset="utf-8"><style>' + CSS_PDF + '</style></head><body>' + htmlFormSK_(r) + '</body></html>';
  var b = Utilities.newBlob(html, 'text/html', r.no + '.html').getAs('application/pdf');
  return { nama: 'Pengajuan ' + r.no + '.pdf', mime: 'application/pdf', data: Utilities.base64Encode(b.getBytes()) };
} });

/* Verifikasi publik: hanya data minimum yang dibuka */
A['dokumen.verifikasi'] = ({ publik: true, fn: function (ctx, p) {
  var kode = String(p.kode || ''), bag = kode.split('.');
  if (bag[0] === 'T' && bag.length === 3) {
    var s = DB.get('Persetujuan', bag[1]);
    if (!s || kodeTtd_(s) !== kode) return { ttd: true, sah: false, pesan: 'Kode tanda tangan tidak dikenal atau telah diubah.' };
    var aj = DB.get(TABEL_AJU[s.tipe] || 'PengajuanSK', s.id_pengajuan) || {}, ptT = DB.get('Perusahaan', aj.id_perusahaan) || {}, kT = aj.id_kontrak ? DB.get('Kontrak', aj.id_kontrak) || {} : {}, sbT = kT.id_subkon ? DB.get('Subkon', kT.id_subkon) || {} : {};
    var JAB = { 1: 'Pelaksana', 2: 'Admin Proyek', 3: 'Manager', 4: 'Cost Control', 5: 'Pimpinan', 6: 'Keuangan' };
    return { ttd: true, sah: aj.status !== 'BATAL', status: STATUS_LABEL[aj.status] || aj.status, nama: s.nama || s.email, jabatan: JAB[s.langkah] || s.peran, aksi: s.aksi, waktu: s.waktu, darurat: aktif_(s.darurat),
      no_pengajuan: aj.no, perusahaan: ptT.nama, penerima: sbT.nama || '', nilai: angka_(aj.bayar_bruto || aj.total_bruto) };
  }
  var d = bag.length === 2 ? DB.get('Dokumen', bag[0]) : null;
  if (!d || d.kode !== kode || tandaDok_(d.id, d.no_dok, d.nilai) !== bag[1]) return { sah: false, pesan: 'Kode tidak dikenal. Dokumen ini tidak diterbitkan oleh aplikasi atau telah diubah.' };
  var pt = DB.get('Perusahaan', d.id_perusahaan) || {}, r = DB.get(TABEL_AJU[d.tipe], d.id_pengajuan) || {};
  return { sah: d.status === 'sah', status: d.status, no_dok: d.no_dok, no_tt: d.no_tt, no_pengajuan: r.no, perusahaan: pt.nama, penerima: d.penerima, nilai: angka_(d.nilai), terbit: d.terbit,
    jenis: d.tipe === 'SK' ? JENIS_PENGAJUAN[r.jenis] || 'Pembayaran subkontraktor' : 'Upah pekerja harian', tgl_transfer: r.tgl_transfer };
} });
