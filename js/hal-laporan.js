/* hal-laporan.js — Laporan: rekap pembayaran per kontrak, upah harian, PPh dipotong, progres. Semua bisa diekspor ke Excel. */
'use strict';
var Laporan = {
  TAB: [['pembayaran', 'Pembayaran Subkon'], ['harian', 'Upah Harian'], ['pph', 'PPh Subkon & Harian'], ['progres', 'Progres Kontrak']],
  saring: function () { return HST.lap = HST.lap || { dari: F.tambahHari(F.hariIni(), -90), sampai: F.hariIni(), masa: '' }; },
  payload: function (jenis) {
    var s = Laporan.saring(), p = { jenis: jenis };
    if (jenis === 'harian') { p.dari = s.dari; p.sampai = s.sampai; }
    if (jenis === 'pph' && s.masa) p.masa = s.masa;
    return L(p);
  },
  kpi: function (daftar) {
    return '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));margin-bottom:20px">' + daftar.map(function (k) {
      return '<div class="kartu kpi"><div class="lbl"><span>' + k[0] + '</span></div><span class="nilai" style="font-size:22px">' + k[1] + '</span>' + (k[2] ? '<span class="ket">' + k[2] + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  },
  jumlah: function (rows, f) { return rows.reduce(function (a, r) { return a + (Number(r[f]) || 0); }, 0); }
};

Router.daftar('laporan', {
  judul: 'Laporan',
  muat: function (q) { return [['laporan.data', Laporan.payload(q.tab || HST.lapTab || 'pembayaran')]]; },
  render: function (ctx) {
    var tab = ctx.q.tab || HST.lapTab || 'pembayaran', s = Laporan.saring(), self = this;
    return Q('laporan.data', Laporan.payload(tab)).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Laporan', Sesi.namaPt() + (Sesi.pr ? ' · ' + Sesi.namaPr() : ' · semua proyek'));
      var saringHtml = '';
      if (tab === 'harian') saringHtml = '<div class="baris"><label class="kecil redup">Dari</label><input type="date" data-ubah="dari" value="' + s.dari + '" class="inp-kecil"><label class="kecil redup">s.d.</label><input type="date" data-ubah="sampai" value="' + s.sampai + '" class="inp-kecil"></div>';
      if (tab === 'pph') saringHtml = '<div class="baris"><label class="kecil redup">Masa pajak</label><input type="month" data-ubah="masa" value="' + s.masa + '" class="inp-kecil">' + (s.masa ? '<button class="btn kecil" data-aksi="semuaMasa">Semua masa</button>' : '') + '</div>';
      var isi = self[tab](d);
      ctx.el.innerHTML = '<div class="tabs">' + Laporan.TAB.map(function (t) { return '<button data-aksi="tab" data-t="' + t[0] + '" class="' + (t[0] === tab ? 'aktif' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<div class="baris antara" style="margin-bottom:16px">' + (saringHtml || '<span class="redup kecil">' + (Sesi.pr ? 'Proyek: ' + F.esc(Sesi.namaPr()) : 'Semua proyek di ' + F.esc(Sesi.namaPt())) + '. Ganti proyek dari pemilih di atas.</span>') +
        '<div class="baris"><button class="btn kecil" data-aksi="segarkan">' + ikon('segarkan', 's') + ' Segarkan</button><button class="btn kecil utama" data-aksi="xls"' + (isi.ekspor ? '' : ' disabled') + '>' + ikon('unduh', 's') + ' Ekspor Excel</button></div></div>' + isi.html;
      ctx.aksi('tab', function (el) { HST.lapTab = el.getAttribute('data-t'); Router.ke('#/laporan?tab=' + HST.lapTab); });
      ctx.aksi('dari', function (el) { s.dari = el.value; Router.tampilkan({ redup: true }); });
      ctx.aksi('sampai', function (el) { s.sampai = el.value; Router.tampilkan({ redup: true }); });
      ctx.aksi('masa', function (el) { s.masa = el.value; Router.tampilkan({ redup: true }); });
      ctx.aksi('semuaMasa', function () { s.masa = ''; Router.tampilkan({ redup: true }); });
      ctx.aksi('segarkan', function () { Q('laporan.data', Object.assign({ _fresh: true }, Laporan.payload(tab)), { paksa: true }).then(function () { Router.tampilkan({ diam: true }); }, Toast.galat); });
      ctx.aksi('xls', function (el) { if (!isi.ekspor) return; el.classList.add('sibuk'); var e = isi.ekspor; Berkas.ekspor(e[0], e[1], e[2], e[3]).then(function () { el.classList.remove('sibuk'); }, function (er) { el.classList.remove('sibuk'); Toast.galat(er); }); });
      ctx.aksi('buka', function (el) { Router.ke(el.getAttribute('data-href')); });
      Data.prefetch(Laporan.TAB.map(function (t) { return ['laporan.data', Laporan.payload(t[0])]; }));   // tab lain siap sebelum diklik
    });
  },
  pembayaran: function (d) {
    if (!d.length) return { html: '<section class="kartu kartu-isi">' + UI.kosong('Belum ada kontrak', 'Laporan terisi setelah kontrak dibuat dan pembayaran dilakukan.') + '</section>' };
    var J = function (f) { return Laporan.jumlah(d, f); };
    var html = Laporan.kpi([['Nilai kontrak', F.rpS(J('nilai')), d.length + ' kontrak'], ['Dibayar (bruto)', F.rpS(J('dibayar_bruto')), F.pct(J('nilai') ? J('dibayar_bruto') / J('nilai') * 100 : 0, 1) + ' dari nilai kontrak'],
      ['Ditransfer', F.rpS(J('ditransfer')), 'PPh ' + F.rpS(J('pph'))], ['Sisa kontrak', F.rpS(J('sisa_kontrak')), 'Retensi tertahan ' + F.rpS(J('retensi_tertahan'))]]) +
      UI.kartu('Rekap Pembayaran per Kontrak', 'Hanya pengajuan yang sudah ditransfer (Dibayar / Dokumen terbit) yang dihitung', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No. SPK / Subkon</th><th class="sembunyi-hp">Proyek</th><th class="n">Nilai Kontrak</th><th class="n">Progres</th><th class="n sembunyi-hp">Termin</th><th class="n">Dibayar Bruto</th><th class="n sembunyi-hp">PPh</th><th class="n sembunyi-hp">Ditransfer</th><th class="n sembunyi-hp">Sisa DP</th><th class="n sembunyi-hp">Retensi</th><th class="n">Sisa Kontrak</th></tr></thead><tbody>' +
        d.map(function (r) { return '<tr><td><b>' + F.esc(r.no_spk) + '</b><div class="redup kecil">' + F.esc(r.subkon) + '</div></td><td class="sembunyi-hp">' + F.esc(r.proyek) + '</td><td class="n">' + F.rp(r.nilai) + '</td><td class="n">' + F.pct(r.progres, 1) + '</td><td class="n sembunyi-hp">' + r.termin + '</td><td class="n">' + F.rp(r.dibayar_bruto) + '</td><td class="n sembunyi-hp">' + F.rp(r.pph) + '</td><td class="n sembunyi-hp">' + F.rp(r.ditransfer) + '</td><td class="n sembunyi-hp">' + F.rp(r.dp_tersisa) + '</td><td class="n sembunyi-hp">' + F.rp(r.retensi_tertahan) + '</td><td class="n tebal">' + F.rp(r.sisa_kontrak) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th>Total</th><th class="sembunyi-hp"></th><th class="n">' + F.rp(J('nilai')) + '</th><th></th><th class="sembunyi-hp"></th><th class="n">' + F.rp(J('dibayar_bruto')) + '</th><th class="n sembunyi-hp">' + F.rp(J('pph')) + '</th><th class="n sembunyi-hp">' + F.rp(J('ditransfer')) + '</th><th class="n sembunyi-hp">' + F.rp(J('dp_tersisa')) + '</th><th class="n sembunyi-hp">' + F.rp(J('retensi_tertahan')) + '</th><th class="n">' + F.rp(J('sisa_kontrak')) + '</th></tr></tfoot></table></div>');
    var baris = [];
    d.forEach(function (r) { (r.rincian.length ? r.rincian : [{}]).forEach(function (x) { baris.push([r.no_spk, r.subkon, r.proyek, r.nilai, r.progres, x.no || '', x.jenis ? UI.JENIS[x.jenis] : '', x.status ? (Sesi.boot.statusLabel[x.status] || x.status) : '', x.bruto || 0, x.pph || 0, x.ditransfer || 0, x.tgl_transfer || '', r.sisa_kontrak]); }); });
    return { html: html, ekspor: ['Laporan-Pembayaran-' + F.hariIni() + '.xlsx', ['No. SPK', 'Subkontraktor', 'Proyek', 'Nilai Kontrak', 'Progres %', 'No. Pengajuan', 'Jenis', 'Status', 'Bruto', 'PPh', 'Ditransfer', 'Tgl Transfer', 'Sisa Kontrak'], baris, 'Pembayaran'] };
  },
  harian: function (d) {
    if (!d.periode.length) return { html: '<section class="kartu kartu-isi">' + UI.kosong('Tidak ada pengajuan upah pada rentang ini', 'Ubah rentang tanggal di atas.') + '</section>' };
    var P = function (f) { return Laporan.jumlah(d.periode, f); }, W = function (f) { return Laporan.jumlah(d.pekerja, f); };
    var html = Laporan.kpi([['Periode upah', d.periode.length, F.tglP(Laporan.saring().dari) + ' – ' + F.tgl(Laporan.saring().sampai)], ['Pekerja', d.pekerja.length, F.ang(W('hari')) + ' hari kerja'], ['Total bruto', F.rpS(W('bruto')), 'Lembur ' + F.angP(W('jam_lembur'), 1) + ' jam'], ['PPh 21 dipotong', F.rpS(W('pph')), 'Diterima ' + F.rpS(W('diterima'))]]) +
      '<div class="grid" style="gap:20px">' +
      UI.kartu('Per Periode', '', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No.</th><th>Periode</th><th class="n sembunyi-hp">Pekerja</th><th class="n sembunyi-hp">Upah Pokok</th><th class="n sembunyi-hp">Uang Makan</th><th class="n sembunyi-hp">Lembur</th><th class="n">Bruto</th><th class="n sembunyi-hp">PPh</th><th>Status</th></tr></thead><tbody>' +
        d.periode.map(function (r) { return '<tr class="klik" data-aksi="buka" data-href="#/harian/' + r.id + '"><td><b>' + F.esc(r.no) + '</b><div class="redup kecil">' + F.esc(r.proyek) + '</div></td><td>' + F.tglP(r.tgl_mulai) + ' – ' + F.tgl(r.tgl_selesai) + '</td><td class="n sembunyi-hp">' + r.jml_pekerja + '</td><td class="n sembunyi-hp">' + F.rp(r.total_pokok) + '</td><td class="n sembunyi-hp">' + F.rp(r.total_makan) + '</td><td class="n sembunyi-hp">' + F.rp(r.total_upah_lembur) + '</td><td class="n">' + F.rp(r.bayar_bruto) + '</td><td class="n sembunyi-hp">' + F.rp(r.pph) + '</td><td>' + UI.status(r.status) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="2">Total</th><th class="sembunyi-hp"></th><th class="n sembunyi-hp">' + F.rp(P('total_pokok')) + '</th><th class="n sembunyi-hp">' + F.rp(P('total_makan')) + '</th><th class="n sembunyi-hp">' + F.rp(P('total_upah_lembur')) + '</th><th class="n">' + F.rp(P('bayar_bruto')) + '</th><th class="n sembunyi-hp">' + F.rp(P('pph')) + '</th><th></th></tr></tfoot></table></div>') +
      UI.kartu('Per Pekerja', 'Akumulasi semua periode pada rentang', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama</th><th class="sembunyi-hp">Kelompok</th><th class="n">Hari</th><th class="n sembunyi-hp">Jam Lembur</th><th class="n sembunyi-hp">Upah Pokok</th><th class="n sembunyi-hp">Makan</th><th class="n sembunyi-hp">Lembur</th><th class="n">Bruto</th><th class="n sembunyi-hp">PPh</th><th class="n">Diterima</th></tr></thead><tbody>' +
        d.pekerja.map(function (w) { return '<tr><td><b>' + F.esc(w.nama) + '</b></td><td class="sembunyi-hp">' + F.esc(w.kelompok || '-') + '</td><td class="n">' + F.angP(w.hari, 1) + '</td><td class="n sembunyi-hp">' + F.angP(w.jam_lembur, 1) + '</td><td class="n sembunyi-hp">' + F.rp(w.upah_pokok) + '</td><td class="n sembunyi-hp">' + F.rp(w.uang_makan) + '</td><td class="n sembunyi-hp">' + F.rp(w.upah_lembur) + '</td><td class="n">' + F.rp(w.bruto) + '</td><td class="n sembunyi-hp">' + F.rp(w.pph) + '</td><td class="n tebal">' + F.rp(w.diterima) + '</td></tr>'; }).join('') +
        '</tbody></table></div>') + '</div>';
    return { html: html, ekspor: ['Laporan-Upah-Harian-' + F.hariIni() + '.xlsx', ['Nama', 'Kelompok', 'Hari', 'Jam Lembur', 'Upah Pokok', 'Uang Makan', 'Upah Lembur', 'Bruto', 'PPh 21', 'Diterima'],
      d.pekerja.map(function (w) { return [w.nama, w.kelompok, w.hari, w.jam_lembur, w.upah_pokok, w.uang_makan, w.upah_lembur, w.bruto, w.pph, w.diterima]; }), 'Upah per pekerja'] };
  },
  pph: function (d) {
    if (!d.length) return { html: '<section class="kartu kartu-isi">' + UI.kosong('Belum ada PPh', 'PPh tercatat saat pengajuan sudah ditransfer.') + '</section>' };
    var perMasa = {};
    d.forEach(function (b) { var m = perMasa[b.masa] = perMasa[b.masa] || { dpp: 0, pph: 0, n: 0 }; m.dpp += b.dpp; m.pph += b.pph; m.n++; });
    var html = Laporan.kpi([['Bukti potong', d.length, Object.keys(perMasa).length + ' masa pajak'], ['DPP (bruto)', F.rpS(Laporan.jumlah(d, 'dpp')), ''], ['Total PPh', F.rpS(Laporan.jumlah(d, 'pph')), 'Untuk disetor & dilaporkan' + (d.some(function (b) { return b.ditanggung === 'Pemilik pekerjaan'; }) ? ' · ditanggung pemilik ' + F.rpS(Laporan.jumlah(d.filter(function (b) { return b.ditanggung === 'Pemilik pekerjaan'; }), 'pph')) : '')]]) +
      UI.kartu('Rincian PPh', 'Subkon: tarif sesuai jenis PPh, dipotong atau ditanggung pemilik sesuai kontrak. Pekerja harian: PPh 21 TER harian per orang.', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Masa</th><th>No. Pengajuan</th><th>Penerima</th><th class="sembunyi-hp">NPWP / NIK</th><th class="sembunyi-hp">Jenis PPh</th><th class="n sembunyi-hp">Tarif</th><th class="sembunyi-hp">Ditanggung</th><th class="n">DPP</th><th class="n">PPh</th></tr></thead><tbody>' +
        d.map(function (b) { return '<tr><td>' + F.esc(b.masa) + '</td><td>' + F.esc(b.no) + '</td><td><b>' + F.esc(b.penerima) + '</b></td><td class="sembunyi-hp">' + F.esc(b.npwp || '-') + '</td><td class="sembunyi-hp kecil">' + F.esc(b.jenis_pph) + '</td><td class="n sembunyi-hp">' + (b.tarif === '' ? '-' : F.angP(b.tarif, 2) + '%') + '</td><td class="sembunyi-hp kecil">' + (b.ditanggung === 'Pemilik pekerjaan' ? '<span class="pill oranye">Pemilik</span>' : F.esc(b.ditanggung || 'Dipotong')) + '</td><td class="n">' + F.rp(b.dpp) + '</td><td class="n tebal">' + F.rp(b.pph) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><th colspan="3">Total</th><th class="sembunyi-hp" colspan="4"></th><th class="n">' + F.rp(Laporan.jumlah(d, 'dpp')) + '</th><th class="n">' + F.rp(Laporan.jumlah(d, 'pph')) + '</th></tr></tfoot></table></div>');
    return { html: html, ekspor: ['Laporan-PPh-' + (Laporan.saring().masa || 'semua') + '.xlsx', ['Masa', 'No. Pengajuan', 'Tgl Transfer', 'Penerima', 'NPWP/NIK', 'Jenis PPh', 'Tarif %', 'Ditanggung', 'DPP', 'PPh'],
      d.map(function (b) { return [b.masa, b.no, b.tgl, b.penerima, b.npwp, b.jenis_pph, b.tarif, b.ditanggung || 'Dipotong', b.dpp, b.pph]; }), 'PPh'] };
  },
  progres: function (d) {
    if (!d.length) return { html: '<section class="kartu kartu-isi">' + UI.kosong('Belum ada kontrak', '') + '</section>' };
    var html = UI.kartu('Progres Fisik per Kontrak', 'Progres kumulatif periode terakhir yang tercatat', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No. SPK / Subkon</th><th class="sembunyi-hp">Pekerjaan</th><th class="n sembunyi-hp">Nilai</th><th>Progres</th><th class="n sembunyi-hp">Nilai s.d. Ini</th><th class="sembunyi-hp">Termin</th><th>Kondisi</th></tr></thead><tbody>' +
      d.map(function (r) { return '<tr class="klik" data-aksi="buka" data-href="#/kontrak/' + r.id + '"><td><b>' + F.esc(r.no_spk) + '</b><div class="redup kecil">' + F.esc(r.subkon) + '</div></td><td class="sembunyi-hp">' + F.esc(r.uraian) + '</td><td class="n sembunyi-hp">' + F.rp(r.nilai) + '</td><td style="min-width:140px"><div class="baris" style="flex-wrap:nowrap">' + UI.bilah(r.progres, r.kesehatan === 'Terlambat' ? 'o' : '') + '<span class="num kecil tebal">' + F.pct(r.progres, 1) + '</span></div></td><td class="n sembunyi-hp">' + F.rp(r.nilai_kum) + '</td><td class="sembunyi-hp">' + F.esc(r.termin || '-') + '</td><td>' + UI.status(r.kesehatan || r.status) + '</td></tr>'; }).join('') + '</tbody></table></div>');
    return { html: html, ekspor: ['Laporan-Progres-' + F.hariIni() + '.xlsx', ['No. SPK', 'Subkontraktor', 'Proyek', 'Pekerjaan', 'Nilai', 'Progres %', 'Nilai s.d. Ini', 'Termin Terakhir', 'Kondisi'],
      d.map(function (r) { return [r.no_spk, r.subkon, r.proyek, r.uraian, r.nilai, r.progres, r.nilai_kum, r.termin, r.kesehatan || r.status]; }), 'Progres'] };
  }
});
