/* hal-pengajuan.js — daftar & detail pengajuan subkontraktor: rekap 12 komponen, alur 6 langkah, tindakan sesuai peran,
   catat transfer + bukti, dokumen PDF. Komponen alur & tindakan dipakai ulang oleh upah harian. */
'use strict';
var Pengajuan = {
  rekapHtml: function (p) {
    var r = function (no, lbl, v, kls) { return '<div class="r ' + (kls || '') + '"><span>' + no + '. ' + lbl + '</span><span>' + v + '</span></div>'; };
    var neg = function (v) { return v ? '-' + F.rp(v) : F.rp(0); }, pemilik = p.pph_ditanggung === 'pemilik';
    var pphR = function (no) { return pemilik ? r(no, 'PPh (' + F.angP(p.pph_tarif) + '%) <span class="pill oranye">ditanggung pemilik</span>', F.rp(p.pph)) : r(no, 'PPh (' + F.angP(p.pph_tarif) + '%)', neg(p.pph), 'min'); };
    var ket = pemilik ? 'Bruto tanpa potongan PPh (PPh dibayar pemilik pekerjaan)' : null;
    var real = +p.ditransfer_hitung > 0 ? '<div class="catatan-box info" style="margin-top:10px">' + ikon('info', 's') + '<span><b>Realisasi pembayaran.</b> Hasil hitung: ditransfer ' + F.rp(p.ditransfer_hitung) + ' (bruto ' + F.rp(p.bruto_hitung) + ', PPh ' + F.rp(p.pph_hitung) + '). Dibayar ' + F.rp(p.ditransfer) + ', sehingga bruto, PPh, dan sisa kontrak disesuaikan.</span></div>' : '';
    if (p.jenis !== 'TERMIN') {
      return '<div class="rekap">' + r(1, 'Nilai kontrak', F.rp(p.k)) + (p.jenis === 'DP' ? r(2, 'Uang muka (DP ' + F.angP(p.dp_persen) + '%)', F.rp(p.dp_nilai)) : r(2, 'Retensi tertahan (' + F.angP(p.retensi_persen) + '%)', F.rp(p.retensi))) +
        '<div class="r sorot"><span>Bayar (bruto)</span><span>' + F.rp(p.bayar_bruto) + '</span></div>' + pphR(3) +
        '<div class="transfer"><div><small>DITRANSFER (DIBULATKAN)</small><span class="redup kecil">' + (ket || 'Netto siap transfer') + '</span></div><b>' + F.rp(p.ditransfer) + '</b></div></div>' + real;
    }
    return '<div class="rekap">' + r(1, 'Nilai kontrak', F.rp(p.k)) + r(2, 'Uang muka (DP ' + F.angP(p.dp_persen) + '%)', F.rp(p.dp_nilai)) + r(3, 'Progres s.d. periode ini', F.pct(p.p)) +
      r(4, 'Nilai progres s.d. ini', F.rp(p.nilai_progres)) + r(5, 'Pengembalian DP s.d. ini', neg(p.kembali_dp), 'min') + r(6, 'Retensi s.d. ini (' + F.angP(p.retensi_persen) + '%)', neg(p.retensi), 'min') +
      r(7, '<b>Hak bayar s.d. ini</b>', F.rp(p.hak_bayar)) + r(8, 'Sudah dibayar (termin sebelumnya)', F.rp(p.sudah_dibayar)) +
      '<div class="r sorot"><span>9. Bayar periode ini (bruto)</span><span>' + F.rp(p.bayar_bruto) + '</span></div>' +
      r(10, 'Pengembalian DP periode ini', F.rp(p.kembali_dp_ini)) + pphR(11) +
      '<div class="transfer"><div><small>12. DITRANSFER (DIBULATKAN)</small><span class="redup kecil">' + (ket || 'Netto siap transfer ke rekening penerima') + '</span></div><b>' + F.rp(p.ditransfer) + '</b></div></div>' + real;
  },
  LANGKAH: [[1, 'Pelaksana', 'pelaksana'], [2, 'Admin Proyek', 'admin'], [3, 'Manager Proyek', 'manager'], [4, 'Cost Control', 'costcontrol'], [5, 'Pimpinan', 'pimpinan'], [6, 'Keuangan', 'keuangan']],
  STEP_STATUS: { DIAJUKAN: 3, DIPERIKSA_MANAGER: 4, DIPERIKSA_CC: 5, DISETUJUI: 6, DIBAYAR: 6, DOKUMEN_TERBIT: 7, DIKEMBALIKAN: 2, BATAL: 0 },
  lini: function (riw, status) {
    var kini = Pengajuan.STEP_STATUS[status] || 0, akhir = {}, balik = null;
    riw.forEach(function (r) { if (r.aksi === 'KEMBALIKAN') balik = r; akhir[r.langkah] = r; });
    var aksiLbl = { ISI_PROGRES: 'Progres dikirim', ISI_ABSENSI: 'Absensi dicatat', AJUKAN: 'Diajukan', AJUKAN_ULANG: 'Diajukan ulang', TERUSKAN: 'Diteruskan', SETUJUI: 'Disetujui', TRANSFER: 'Transfer dicatat', DOKUMEN_TERBIT: 'Dokumen terbit', KEMBALIKAN: 'Dikembalikan', BATAL: 'Dibatalkan' };
    return '<div class="lini">' + Pengajuan.LANGKAH.map(function (l) {
      var r = akhir[l[0]], kls = '', ket = 'Menunggu';
      if (r && r.aksi === 'KEMBALIKAN') { kls = 'balik'; ket = 'Dikembalikan · ' + F.tgl(r.waktu); }
      else if (l[0] < kini || (l[0] === 6 && status === 'DOKUMEN_TERBIT') || (l[0] === 6 && status === 'DIBAYAR')) { kls = 'ok'; ket = (r ? aksiLbl[r.aksi] || 'Selesai' : 'Selesai') + (r ? ' · ' + F.tgl(r.waktu) : ''); }
      else if (l[0] === kini && status !== 'DIKEMBALIKAN') { kls = 'kini'; ket = 'Sedang diperiksa'; }
      if (status === 'DIKEMBALIKAN' && l[0] === 2) { kls = 'kini'; ket = 'Perlu diperbaiki & diajukan ulang'; }
      return '<div class="l ' + kls + '"><div class="b">' + (kls === 'ok' ? ikon('cek', 's') : kls === 'balik' ? ikon('putar', 's') : kls === 'kini' ? '' : l[0]) + '</div><div><b>' + l[0] + '. ' + l[1] + (r && r.nama ? ' <span class="redup" style="font-weight:400">(' + F.esc(r.nama) + ')</span>' : '') + '</b><small>' + ket + (r && r.darurat === true ? ' · MODE DARURAT' : '') + '</small>' +
        (r && r.catatan && r.aksi !== 'ISI_PROGRES' ? '<div class="catatan">' + F.esc(r.catatan) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>' + (balik && status === 'DIKEMBALIKAN' ? '<div class="catatan-box bahaya" style="margin-top:6px">' + ikon('putar', 's') + '<span><b>Dikembalikan oleh ' + F.esc(balik.nama) + ':</b> ' + F.esc(balik.catatan) + '</span></div>' : '');
  },
  LABEL_TERUS: { DIAJUKAN: 'Teruskan ke Cost Control', DIPERIKSA_MANAGER: 'Teruskan ke Pimpinan', DIPERIKSA_CC: 'Setujui pembayaran' },
  /* Siapa yang ditunggu di langkah ini (atau peringatan bila tidak ada yang bisa) */
  menungguHtml: function (m) {
    if (!m) return '';
    if (!m.orang.length) return '<div class="catatan-box bahaya" style="margin-bottom:10px">' + ikon('awas', 's') + '<span><b>Pengajuan macet.</b> ' + F.esc(m.pesan) + '</span></div>';
    return '<p class="redup kecil" style="margin:0 0 10px">Menunggu ' + F.esc(m.label) + ': <b>' + F.esc(m.orang.join(', ')) + '</b></p>';
  },
  tindakanHtml: function (t, status, tipe) {
    return Pengajuan.menungguHtml(t.menunggu) + Pengajuan._tindakanHtml(t, status, tipe);
  },
  _tindakanHtml: function (t, status, tipe) {
    var d = t.daftar || [];
    if (!d.length) return t.alasan ? '<div class="catatan-box warn">' + ikon('awas', 's') + '<span>' + F.esc(t.alasan) + '</span></div>' : '<p class="redup" style="margin:0">Tidak ada tindakan untuk Anda pada status ini.</p>';
    var h = (t.darurat ? '<div class="catatan-box bahaya" style="margin-bottom:10px">' + ikon('awas', 's') + '<span>MODE DARURAT aktif: tindakan Anda dicatat khusus di log.</span></div>' : '') + '<div class="tumpuk" style="gap:10px">';
    if (d.indexOf('teruskan') > -1) h += '<p class="redup kecil" style="margin:0">Pastikan seluruh komponen perhitungan dan dokumentasi sesuai sebelum meneruskan.</p><button class="btn utama lebar" data-aksi="teruskan">' + ikon('cekBulat', 's') + ' ' + (Pengajuan.LABEL_TERUS[status] || 'Teruskan') + '</button>';
    if (d.indexOf('kembalikan') > -1) h += '<button class="btn bahaya lebar" data-aksi="kembalikan">' + ikon('putar', 's') + ' Kembalikan</button>';
    if (d.indexOf('transfer') > -1) h += '<button class="btn hijau lebar" data-aksi="transfer">' + ikon('uang', 's') + ' Catat pembayaran</button>';
    if (d.indexOf('terbitkan') > -1) h += '<button class="btn lebar" data-aksi="terbitkan">' + ikon('dokumen', 's') + ' Terbitkan dokumen sekarang</button><small class="redup">Dokumen dibuat otomatis dalam ±1 menit setelah transfer dicatat.</small>';
    if (d.indexOf('ajukanUlang') > -1) h += '<button class="btn utama lebar" data-aksi="ajukanUlang">' + ikon('kirim', 's') + ' Hitung ulang & ajukan ulang</button>';
    if (d.indexOf('batal') > -1) h += '<button class="btn bahaya lebar" data-aksi="batal">' + ikon('silang', 's') + ' Batalkan pengajuan</button>';
    return h + '</div>';
  },
  pasangTindakan: function (ctx, tipe, id, no, nilaiHitung) {
    var jalankan = function (aksi, data, pesan) { return T(aksi, Object.assign({ id: id, tipe: tipe }, data)).then(function () { Toast.tampil(pesan, 'ok'); Router.muatUlang(); App.segarkanBoot().catch(function () { }); }); };
    ctx.aksi('teruskan', function (b) { Modal.form({ judul: 'Teruskan ' + no, label: 'Teruskan', isi: Form.f({ n: 'catatan', l: 'Catatan (opsional)', t: 'textarea' }), kirim: function (f) { return jalankan('pengajuan.aksi', { aksi: 'teruskan', catatan: f.catatan }, 'Pengajuan diteruskan'); } }); });
    ctx.aksi('kembalikan', function () {
      Modal.form({ judul: 'Kembalikan ' + no, label: 'Kembalikan', kelas: 'bahaya', isi: Form.f({ n: 'catatan', l: 'Alasan / catatan perbaikan', t: 'textarea', w: 1 }) + (tipe === 'SK' ? Form.f({ n: 'keLapangan', l: 'Buka kembali input progres untuk pelaksana (volume perlu diperbaiki)', t: 'cek' }) : ''),
        kirim: function (f) { return jalankan('pengajuan.aksi', { aksi: 'kembalikan', catatan: f.catatan, keLapangan: !!f.keLapangan }, 'Pengajuan dikembalikan'); } });
    });
    ctx.aksi('transfer', function () {
      Modal.form({ judul: 'Catat pembayaran ' + no, label: 'Catat pembayaran', kelas: 'hijau', isi: Form.f({ n: 'metode', l: 'Cara bayar', t: 'select', v: 'transfer', w: 1, op: [['transfer', 'Transfer bank (unggah bukti transfer)'], ['tunai', 'Tunai (tanda terima ttd basah subkon & keuangan)']] }) +
        Form.f({ n: 'tgl_transfer', l: 'Tanggal bayar', t: 'date', v: F.hariIni(), w: 1 }) +
        (tipe === 'SK' && nilaiHitung ? Form.f({ n: 'nilai_transfer', l: 'Nilai yang benar-benar dibayar (Rp)', v: F.ang(nilaiHitung), angka: 1, w: 1, help: 'Hasil hitung ' + F.rp(nilaiHitung) + '. Bila dibayar berbeda (mis. dibulatkan), isi nilai sebenarnya: bruto, PPh, dan sisa kontrak menyesuaikan.' }) : '') +
        '<div class="field" id="fldBukti"><label>Bukti transfer (foto/PDF) <span class="wajib">*</span></label><input type="file" id="buktiTf" accept="image/*,application/pdf"><small class="redup">Bukti transfer menggantikan tanda tangan basah dan ikut dilampirkan di dokumen pembayaran.</small></div>' +
        '<div class="catatan-box info" id="infoTunai" hidden>' + ikon('info', 's') + '<span>Setelah dicatat, cetak <b>Tanda Terima</b> dari dokumen pembayaran untuk ditandatangani basah oleh subkon dan keuangan.</span></div>' +
        Form.f({ n: 'catatan', l: 'Catatan (no. referensi bank, dll.)' }),
        siap: function (m) {
          var sel = $('[name="metode"]', m.el), atur = function () { var tf = sel.value === 'transfer'; $('#fldBukti', m.el).hidden = !tf; $('#infoTunai', m.el).hidden = tf; };
          sel.addEventListener('change', atur); atur();
        },
        kirim: function (f, m) {
          var file = f.metode === 'transfer' ? $('#buktiTf', m.el).files[0] : null;
          if (f.metode === 'transfer' && !file) return Promise.reject(new ApiError('VALIDATION', 'Unggah bukti transfer dulu.', { bukti: 'Wajib diunggah' }));
          var siap = !file ? Promise.resolve(null) : (/^image\//.test(file.type) ? Berkas.kompres(file, 1600, .8).then(function (d) { return { data: d, mime: 'image/jpeg', ext: 'jpg' }; }) : Berkas.base64(file).then(function (d) { return { data: d, mime: file.type, ext: 'pdf' }; }));
          return siap.then(function (b) { f.bukti = b; return jalankan('pengajuan.transfer', f, 'Pembayaran dicatat. Dokumen sedang dibuat…'); });
        } });
    });
    ctx.aksi('terbitkan', function (b) { b.classList.add('sibuk'); T('dokumen.terbitkan', { id: id, tipe: tipe }, { batasMs: 90000 }).then(function () { Toast.tampil('Dokumen terbit', 'ok'); Router.muatUlang(); }, function (er) { b.classList.remove('sibuk'); Toast.galat(er); }); });
    ctx.aksi('ajukanUlang', function () { Modal.form({ judul: 'Ajukan ulang ' + no, label: 'Ajukan ulang', isi: '<p class="redup" style="margin-top:0">Angka dihitung ulang dari data terbaru (progres/absensi).</p>' + Form.f({ n: 'catatan', l: 'Catatan perbaikan', t: 'textarea' }), kirim: function (f) { return jalankan('pengajuan.ajukanUlang', { catatan: f.catatan }, 'Pengajuan diajukan ulang'); } }); });
    ctx.aksi('batal', function () { Modal.form({ judul: 'Batalkan ' + no, label: 'Batalkan', kelas: 'bahaya', isi: Form.f({ n: 'catatan', l: 'Alasan pembatalan', t: 'textarea', w: 1 }), kirim: function (f) { return jalankan('pengajuan.batal', { catatan: f.catatan }, 'Pengajuan dibatalkan'); } }); });
    ctx.aksi('unduhDok', function (el) { el.classList.add('sibuk'); T('dokumen.ambil', { id: el.getAttribute('data-id') }).then(function (d) { el.classList.remove('sibuk'); Berkas.bukaPdf(d.data, d.nama); }, function (er) { el.classList.remove('sibuk'); Toast.galat(er); }); });
  },
  dokumenHtml: function (dok) {
    if (!dok.length) return '';
    return UI.kartu('Dokumen Pembayaran', 'PDF paket pengajuan + tanda terima ber-QR', '<div class="kartu-isi tumpuk">' + dok.map(function (d) {
      return '<div class="baris antara"><div><b>' + F.esc(d.no_dok) + '</b><div class="redup kecil">' + F.esc(d.no_tt) + ' · ' + F.tgl(d.terbit) + '</div></div><div class="baris"><a class="btn kecil" target="_blank" rel="noopener" href="#/verifikasi?k=' + encodeURIComponent(d.kode) + '">' + ikon('qr', 's') + ' Verifikasi</a><button class="btn kecil utama" data-aksi="unduhDok" data-id="' + d.id + '">' + ikon('unduh', 's') + ' PDF</button></div></div>';
    }).join('') + '</div>');
  },
  /* Buat pengajuan termin dari periode berstatus SIAP: pratinjau 12 komponen → konfirmasi */
  buatTermin: function (idPer) {
    Muat.mulai();
    T('pengajuan.pratinjau', { id_periode: idPer }).then(function (d) {
      Muat.selesai();
      if (d.sudahAda) { Router.ke('#/pengajuan/' + d.sudahAda); return; }
      Pengajuan._modalBuat('Pengajuan Termin · Minggu ke-' + d.periode.minggu_awal, Object.assign({ jenis: 'TERMIN' }, d.hitung), { id_periode: idPer });
    }, function (er) { Muat.selesai(); Toast.galat(er); });
  },
  buatSekaligus: function (idK, jenis) {
    Muat.mulai();
    T('pengajuan.pratinjau', { id_kontrak: idK, jenis: jenis }).then(function (d) { Muat.selesai(); Pengajuan._modalBuat('Pengajuan ' + UI.JENIS[jenis], Object.assign({ jenis: jenis }, d.hitung), { id_kontrak: idK, jenis: jenis }); }, function (er) { Muat.selesai(); Toast.galat(er); });
  },
  _modalBuat: function (judul, h, payload) {
    Modal.buka({ judul: judul, lebar: false, isi: (h.peringatan ? '<div class="catatan-box warn" style="margin-bottom:10px">' + ikon('awas', 's') + '<span>' + F.esc(h.peringatan) + '</span></div>' : '') + Pengajuan.rekapHtml(h) + '<div class="form" style="margin-top:14px">' + Form.f({ n: 'catatan', l: 'Catatan untuk pemeriksa (opsional)', t: 'textarea' }) + '<div class="galat-umum"></div></div>',
      tombol: [{ label: 'Batal' }, { label: ikon('kirim', 's') + ' Ajukan ke Manager', kelas: 'utama', fn: function (m) { var f = Form.baca(m.isi); return T('pengajuan.buat', L(Object.assign({ catatan: f.catatan }, payload))).then(function (r) { Toast.tampil('Pengajuan ' + r.no + ' dibuat', 'ok'); Router.ke('#/pengajuan/' + r.id); }); } }] });
  }
};

Router.daftar('pengajuan', {
  judul: 'Pengajuan',
  muat: function (q, prm) { return prm && prm[0] ? [['pengajuan.detail', { id: prm[0] }]] : [['pengajuan.list', L({})], ['kontrak.list', L({})]]; },
  render: function (ctx) { return ctx.prm[0] ? this.detail(ctx) : this.daftar(ctx); },
  daftar: function (ctx) {
    var st = HST.pengajuan = HST.pengajuan || { status: 'proses', cari: '' }, admin = Sesi.punya('admin superadmin');
    return Promise.all([Q('pengajuan.list', L({})), Q('kontrak.list', L({}))]).then(function (h) {
      if (ctx.basi()) return;
      App.judul('Pengajuan Subkontraktor', Sesi.namaPt() + (Sesi.pr ? ' · ' + Sesi.namaPr() : ''));
      var rows = h[0], siap = h[1].filter(function (k) { return k.periode_status === 'SIAP'; });
      var grup = { proses: ['DIAJUKAN', 'DIPERIKSA_MANAGER', 'DIPERIKSA_CC', 'DISETUJUI'], kembali: ['DIKEMBALIKAN'], bayar: ['DIBAYAR', 'DOKUMEN_TERBIT'], semua: null };
      var hitungG = function (g) { return rows.filter(function (r) { return !grup[g] || grup[g].indexOf(r.status) > -1; }).length; };
      var gambar = function () {
        var c = st.cari.toLowerCase(), f = rows.filter(function (r) { return (!grup[st.status] || grup[st.status].indexOf(r.status) > -1) && (!c || (r.no + ' ' + r.subkon + ' ' + r.no_spk).toLowerCase().indexOf(c) > -1); });
        $('#tblAju', ctx.el).innerHTML = f.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No. Pengajuan</th><th>Subkontraktor</th><th class="sembunyi-hp">Periode</th><th class="n">Bayar (bruto)</th><th class="n sembunyi-hp">Ditransfer</th><th>Status</th></tr></thead><tbody>' +
          f.map(function (r) { return '<tr class="klik" data-aksi="buka" data-id="' + r.id + '" data-pf="#/pengajuan/' + r.id + '"><td><b>' + F.esc(r.no) + '</b><div class="redup kecil">' + UI.JENIS[r.jenis] + ' · ' + F.tgl(r.dibuat) + '</div></td><td>' + F.esc(r.subkon) + '<div class="redup kecil">' + F.esc(r.no_spk) + '</div>' + Sesi.labelPt(r.perusahaan) + '</td><td class="sembunyi-hp">' + F.esc(r.periode) + '</td><td class="n">' + F.rp(r.bayar_bruto) + '</td><td class="n sembunyi-hp">' + F.rp(r.ditransfer) + '</td><td>' + UI.status(r.status) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Tidak ada pengajuan', '');
      };
      ctx.el.innerHTML = (admin && siap.length ? UI.kartu('Progres Siap Diajukan', 'Pelaksana sudah mengirim progres. Buat pengajuan termin.', '<div class="tbl-bungkus"><table class="tbl"><tbody>' + siap.map(function (k) { return '<tr><td><b>' + F.esc(k.subkon) + '</b><div class="redup kecil">' + F.esc(k.no_spk) + ' · minggu ke-' + k.minggu + '</div></td><td class="n">' + F.pct(k.progres) + '</td><td class="n"><button class="btn kecil aksen" data-aksi="buatTermin" data-k="' + k.id + '">' + ikon('tambah', 's') + ' Buat pengajuan</button></td></tr>'; }).join('') + '</tbody></table></div>', '', 'kartu') + '<div style="height:20px"></div>' : '') +
        '<div class="tabs">' + [['proses', 'Dalam proses'], ['kembali', 'Dikembalikan'], ['bayar', 'Dibayar'], ['semua', 'Semua']].map(function (t) { return '<button data-aksi="tab" data-t="' + t[0] + '" class="' + (st.status === t[0] ? 'aktif' : '') + '">' + t[1] + ' (' + hitungG(t[0]) + ')</button>'; }).join('') + '</div>' +
        '<div class="baris" style="margin-bottom:14px"><label class="cari">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari nomor, subkon, SPK…" value="' + F.esc(st.cari) + '"></label></div><section class="kartu" id="tblAju"></section>';
      gambar();
      ctx.aksi('tab', function (el) { st.status = el.getAttribute('data-t'); $$('.tabs button', ctx.el).forEach(function (b) { b.classList.toggle('aktif', b === el); }); gambar(); });
      ctx.aksi('cari', debounce(function (el) { st.cari = el.value; gambar(); }, 150));
      ctx.aksi('buka', function (el) { Router.ke('#/pengajuan/' + el.getAttribute('data-id')); });
      ctx.aksi('buatTermin', function (el) { el.classList.add('sibuk'); Q('progres.periode', { id_kontrak: el.getAttribute('data-k') }).then(function (d) { el.classList.remove('sibuk'); Pengajuan.buatTermin(d.periode.id); }, function (er) { el.classList.remove('sibuk'); Toast.galat(er); }); });
    });
  },
  detail: function (ctx) {
    var id = ctx.prm[0];
    return Q('pengajuan.detail', { id: id }).then(function (d) {
      if (ctx.basi()) return;
      var p = d.pengajuan, per = d.periode, sub = d.subkon || {};
      App.judul(sub.nama + (per ? ' — Minggu ke-' + per.minggu_awal + (+per.panjang === 2 ? '–' + per.minggu_akhir : '') : ' — ' + UI.JENIS[p.jenis]), 'Pengajuan ' + UI.JENIS[p.jenis] + ' · No. ' + p.no);
      var rincian = d.rincian.length ? '<details class="kartu" open style="margin-top:20px"><summary class="kartu-kepala" style="cursor:pointer;list-style:none"><h3>' + ikon('laporan', 's') + ' Rincian Progres per Item</h3><span class="redup kecil">' + d.rincian.length + ' item</span></summary><div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Uraian Pekerjaan</th><th class="n">Bobot</th><th class="n">s.d. Lalu</th><th class="n">Periode Ini</th><th class="n">s.d. Ini</th><th class="n sembunyi-hp">Nilai s.d. Ini</th></tr></thead><tbody>' +
        d.rincian.map(function (x) { var w = function (v) { return F.pct(x.volume ? v / x.volume * x.bobot : 0); }; return '<tr><td>' + F.esc(x.kode) + ' · ' + F.esc(x.uraian) + '<div class="redup kecil">' + F.angP(x.vol_kum, 4) + ' / ' + F.angP(x.volume, 4) + ' ' + F.esc(x.satuan) + '</div></td><td class="n">' + F.pct(x.bobot) + '</td><td class="n">' + w(x.vol_lalu) + '</td><td class="n">+' + w(x.vol_ini) + '</td><td class="n tebal">' + F.pct(x.tertimbang) + '</td><td class="n sembunyi-hp">' + F.rp(x.nilai_kum) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td>Total</td><td class="n">100%</td><td class="n">' + F.pct(per.progres_lalu) + '</td><td class="n">+' + F.pct(per.progres_ini) + '</td><td class="n">' + F.pct(per.progres_kum) + '</td><td class="n sembunyi-hp">' + F.rp(per.nilai_kum) + '</td></tr></tfoot></table></div></details>' : '';
      var foto = per && per.foto.length ? '<details class="kartu" open style="margin-top:20px"><summary class="kartu-kepala" style="cursor:pointer;list-style:none"><h3>' + ikon('foto', 's') + ' Galeri Foto Dokumentasi (' + per.foto.length + ' foto)</h3></summary><div class="kartu-isi"><div class="foto-grid">' +
        per.foto.map(function (f) { return '<a class="f" href="https://drive.google.com/file/d/' + encodeURIComponent(f.id) + '/view" target="_blank" rel="noopener"><img loading="lazy" src="' + Berkas.thumb(f.id, 400) + '" alt="' + F.esc(f.ket) + '"></a>'; }).join('') + '</div></div></details>' : '';
      ctx.el.innerHTML = '<div class="baris antara" style="margin-bottom:16px"><a class="btn kecil" href="#/pengajuan">' + ikon('kembali', 's') + ' Pengajuan</a><div class="baris">' + UI.status(p.status) + '<button class="btn kecil" data-aksi="cetakForm">' + ikon('unduh', 's') + ' Cetak pengajuan</button><a class="btn kecil" href="#/kontrak/' + d.kontrak.id + '">' + ikon('kontrak', 's') + ' ' + F.esc(d.kontrak.no_spk) + '</a></div></div>' +
        '<div class="grid g-2-1"><div>' + UI.kartu('Rekap Perhitungan ' + (p.jenis === 'TERMIN' ? '12 Komponen' : UI.JENIS[p.jenis]), (per ? 'Periode: ' + F.tgl(per.tgl_mulai) + ' – ' + F.tgl(per.tgl_selesai) + ' · ' : '') + F.esc(d.kontrak.uraian || '') + ' · ' + F.esc(d.pph_label || ''),
          '<div class="kartu-isi">' + Pengajuan.rekapHtml(p) + (p.catatan ? '<div class="catatan-box info" style="margin-top:12px">' + ikon('info', 's') + '<span>' + F.esc(p.catatan) + '</span></div>' : '') + (p.tgl_transfer ? '<p class="redup kecil">' + (p.metode_bayar === 'tunai' ? 'Dibayar tunai ' : 'Ditransfer ') + F.tgl(p.tgl_transfer) + (p.bukti_transfer ? ' · <a target="_blank" rel="noopener" href="https://drive.google.com/file/d/' + encodeURIComponent(p.bukti_transfer) + '/view">lihat bukti</a>' : '') + '</p>' : '') + '</div>',
          '<span class="pill biru">' + (+d.kontrak.nilai ? 'Kontrak ' + F.rpS(d.kontrak.nilai) : '') + '</span>') + rincian + foto + '</div>' +
        '<div class="tumpuk" style="gap:20px;align-content:start">' + UI.kartu('Alur Persetujuan (6 Langkah)', '', '<div class="kartu-isi">' + Pengajuan.lini(d.riwayat, p.status) + '</div>') +
          UI.kartu('Tindakan', '', '<div class="kartu-isi">' + Pengajuan.tindakanHtml(d.tindakan, p.status, 'SK') + '</div>') + Pengajuan.dokumenHtml(d.dokumen) + '</div></div>';
      Pengajuan.pasangTindakan(ctx, 'SK', p.id, p.no, p.ditransfer);
      ctx.aksi('cetakForm', function (el) { el.classList.add('sibuk'); Toast.tampil('Menyiapkan PDF pengajuan (berisi QR tanda tangan & lampiran foto)…'); API.panggil('pengajuan.cetak', { id: p.id }, { batasMs: 90000 }).then(function (f) { el.classList.remove('sibuk'); Berkas.bukaPdf(f.data, f.nama); }, function (er) { el.classList.remove('sibuk'); Toast.galat(er); }); });
    });
  }
});
