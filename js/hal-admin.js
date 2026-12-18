/* hal-admin.js — Dokumen terbit, data induk (Proyek & Subkon), dan Pengaturan super admin
   (aturan hitung, keamanan, perusahaan, pengguna & akses, log, antrean notifikasi, migrasi data). */
'use strict';
function benar(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1 || v === '1'; }

/* ============================ DOKUMEN ============================ */
Router.daftar('dokumen', {
  judul: 'Dokumen',
  muat: function () { return [['dokumen.list', L({})]]; },
  render: function (ctx) {
    var st = HST.dok = HST.dok || { cari: '', tipe: '' };
    return Q('dokumen.list', L({})).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Dokumen Pembayaran', 'Bukti pembayaran & tanda terima ber-QR · ' + Sesi.namaPt());
      var c = st.cari.toLowerCase(), rows = d.filter(function (x) { return (!st.tipe || x.tipe === st.tipe) && (!c || (x.no_dok + ' ' + x.no_tt + ' ' + x.no_pengajuan + ' ' + x.penerima).toLowerCase().indexOf(c) > -1); });
      ctx.el.innerHTML = '<div class="baris antara" style="margin-bottom:14px"><label class="cari">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari nomor dokumen, pengajuan, penerima…" value="' + F.esc(st.cari) + '"></label>' +
        '<div class="segmen">' + [['', 'Semua'], ['SK', 'Subkon'], ['HR', 'Harian']].map(function (t) { return '<button data-aksi="tipe" data-t="' + t[0] + '" class="' + (st.tipe === t[0] ? 'aktif' : '') + '">' + t[1] + '</button>'; }).join('') + '</div></div>' +
        '<section class="kartu">' + (rows.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No. Dokumen</th><th class="sembunyi-hp">No. Tanda Terima</th><th>Penerima</th><th class="sembunyi-hp">Pengajuan</th><th class="n">Nilai</th><th class="sembunyi-hp">Terbit</th><th>Status</th><th></th></tr></thead><tbody>' +
          rows.map(function (x) { return '<tr><td><b>' + F.esc(x.no_dok) + '</b><div class="redup kecil">' + (x.tipe === 'SK' ? 'Subkontraktor' : 'Pekerja harian') + '</div></td><td class="sembunyi-hp">' + F.esc(x.no_tt) + '</td><td>' + F.esc(x.penerima) + '</td><td class="sembunyi-hp"><a href="' + (x.tipe === 'HR' ? '#/harian/' : '#/pengajuan/') + x.id_pengajuan + '">' + F.esc(x.no_pengajuan) + '</a></td><td class="n">' + F.rp(x.nilai) + '</td><td class="sembunyi-hp">' + F.tgl(x.terbit) + '</td><td>' + (x.status === 'sah' ? '<span class="pill hijau dot">Sah</span>' : '<span class="pill merah dot">' + F.esc(x.status) + '</span>') + '</td>' +
            '<td><div class="baris" style="flex-wrap:nowrap"><button class="btn kecil" data-aksi="pdf" data-id="' + x.id + '" data-nama="' + F.esc(x.no_dok) + '">' + ikon('unduh', 's') + ' PDF</button><a class="btn kecil sembunyi-hp" target="_blank" rel="noopener" href="#/verifikasi?k=' + encodeURIComponent(x.kode) + '" title="Halaman verifikasi QR">' + ikon('qr', 's') + '</a></div></td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.kosong(d.length ? 'Tidak ada yang cocok' : 'Belum ada dokumen terbit', 'Dokumen dibuat otomatis setelah Keuangan mencatat transfer.')) + '</section>';
      ctx.aksi('cari', debounce(function (el) { st.cari = el.value; Router.tampilkan({ diam: true }); }, 250));
      ctx.aksi('tipe', function (el) { st.tipe = el.getAttribute('data-t'); Router.tampilkan({ diam: true }); });
      ctx.aksi('pdf', function (el) { el.classList.add('sibuk'); Q('dokumen.ambil', { id: el.getAttribute('data-id') }).then(function (f) { el.classList.remove('sibuk'); Berkas.bukaPdf(f.data, f.nama || el.getAttribute('data-nama') + '.pdf'); }, function (er) { el.classList.remove('sibuk'); Toast.galat(er); }); });
    });
  }
});

/* ============================ MASTER: PROYEK & SUBKON ============================ */
var Master = {
  JENIS_PPH: function () { var t = (Sesi.boot.set && Sesi.boot.set.tarif_pph) || {}; return Object.keys(t).map(function (k) { return [k, t[k].label + ' (' + F.angP(t[k].tarif, 2) + '%)']; }); },
  simpan: function (aksi, d, segarBoot, pt) {
    return T(aksi, L(d, pt), { sesudah: [['master.data', L({})]] }).then(function () {
      Toast.tampil('Tersimpan.', 'ok'); Router.muatUlang(); if (segarBoot) App.segarkanBoot();
    });
  },
  formProyek: function (r) {
    r = r || { aktif: true };
    Modal.form({ judul: r.id ? 'Ubah Proyek' : 'Tambah Proyek', isi: '<div class="form-grid">' +
      Form.f({ n: 'nama', l: 'Nama proyek', v: r.nama, w: 1, penuh: 1, ph: 'mis. Gedung Kantor Pusat' }) + Form.f({ n: 'lokasi', l: 'Lokasi', v: r.lokasi }) + Form.f({ n: 'tgl_mulai', l: 'Tanggal mulai', t: 'date', v: r.tgl_mulai }) +
      Form.f({ n: 'aktif', l: 'Proyek aktif', t: 'cek', v: r.id ? benar(r.aktif) : true, penuh: 1 }) + '</div>' + Master.tombolHapus(r, 'proyek'),
      siap: function (m) { Master.pasangHapus(m, r, 'proyek', 'master.hapusProyek', true); },
      kirim: function (d) { d.id = r.id || ''; return Master.simpan('master.simpanProyek', d, true, r.id_perusahaan); } });
  },
  formSubkon: function (r) {
    r = r || { jenis: 'badan', jenis_pph: 'KONS_KECIL', aktif: true };
    Modal.form({ judul: r.id ? 'Ubah Subkontraktor' : 'Tambah Subkontraktor', lebar: true, isi: '<div class="form-grid">' +
      Form.f({ n: 'nama', l: 'Nama subkontraktor', v: r.nama, w: 1, penuh: 1, ph: 'PT / CV / nama perorangan' }) +
      Form.f({ n: 'jenis', l: 'Jenis', t: 'select', v: r.jenis, op: [['badan', 'Badan usaha'], ['pribadi', 'Orang pribadi']], w: 1 }) +
      Form.f({ n: 'jenis_pph', l: 'Jenis PPh dipotong', t: 'select', v: r.jenis_pph, op: Master.JENIS_PPH(), w: 1, help: 'Menentukan tarif PPh di setiap pengajuan.' }) +
      Form.f({ n: 'npwp', l: 'NPWP', v: r.npwp, ph: '00.000.000.0-000.000' }) + Form.f({ n: 'sertifikat', l: 'Sertifikat badan usaha (SBU/SKK)', v: r.sertifikat }) +
      Form.f({ n: 'hp', l: 'No. WhatsApp', v: r.hp, t: 'tel', ph: '08…', help: 'Untuk notifikasi pembayaran.' }) + Form.f({ n: 'email', l: 'Email', t: 'email', v: r.email }) +
      Form.f({ n: 'rekening', l: 'Rekening bank', v: r.rekening, penuh: 1, ph: 'Bank · No. rekening · a.n.' }) +
      Form.f({ n: 'pkp', l: 'PKP (Pengusaha Kena Pajak)', t: 'cek', v: benar(r.pkp) }) + Form.f({ n: 'aktif', l: 'Aktif', t: 'cek', v: r.id ? benar(r.aktif) : true }) + '</div>' + Master.tombolHapus(r, 'subkontraktor'),
      siap: function (m) { Master.pasangHapus(m, r, 'subkontraktor', 'master.hapusSubkon'); },
      kirim: function (d) { d.id = r.id || ''; return Master.simpan('master.simpanSubkon', d, false, r.id_perusahaan); } });
  },
  /* Tombol hapus di form ubah: untuk data salah entri / dobel. Server menolak bila data sudah dipakai. */
  tombolHapus: function (r, jenis) {
    return r.id ? '<div class="baris antara" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--garis)"><span class="redup kecil">Salah entri atau dobel? Hapus bisa dilakukan selama belum dipakai.</span><button type="button" class="btn kecil bahaya" data-hapus="1">' + ikon('hapus', 's') + ' Hapus ' + jenis + '</button></div>' : '';
  },
  pasangHapus: function (m, r, jenis, aksi, segarBoot) {
    var b = $('[data-hapus]', m.el); if (!b) return;
    b.onclick = function () {
      Modal.konfirmasi('Hapus ' + jenis, 'Hapus <b>' + F.esc(r.nama) + '</b>? Data yang dihapus tidak bisa dikembalikan.', 'Hapus', 'bahaya').then(function (ya) {
        if (!ya) return; b.classList.add('sibuk');
        T(aksi, L({ id: r.id }, r.id_perusahaan), { sesudah: [['master.data', L({})]] }).then(function () { m.tutup(); Toast.tampil(jenis.charAt(0).toUpperCase() + jenis.slice(1) + ' dihapus.', 'ok'); Router.muatUlang(); if (segarBoot) App.segarkanBoot(); },
          function (er) { b.classList.remove('sibuk'); Toast.galat(er); });
      });
    };
  }
};

Router.daftar('master', {
  judul: 'Proyek & Subkon',
  muat: function () { return [['master.data', L({})]]; },
  render: function (ctx) {
    var tab = ctx.q.tab || HST.masterTab || 'proyek', st = HST.master = HST.master || { cari: '' }, bolehSk = Sesi.punya('admin superadmin');
    return Q('master.data', L({})).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Proyek & Subkontraktor', 'Data induk ' + Sesi.namaPt());
      var c = st.cari.toLowerCase(), cocok = function (s) { return !c || s.toLowerCase().indexOf(c) > -1; }, isi, tp = (Sesi.boot.set && Sesi.boot.set.tarif_pph) || {};
      if (tab === 'proyek') {
        var pr = d.proyek.filter(function (r) { return cocok(r.nama + ' ' + r.lokasi); });
        isi = pr.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama Proyek</th><th>Lokasi</th><th class="sembunyi-hp">Mulai</th><th>Status</th></tr></thead><tbody>' +
          pr.map(function (r) { return '<tr class="klik" data-aksi="ubahPr" data-id="' + r.id + '"><td><b>' + F.esc(r.nama) + '</b>' + Sesi.labelPt(r.perusahaan) + '</td><td>' + F.esc(r.lokasi || '-') + '</td><td class="sembunyi-hp">' + F.tgl(r.tgl_mulai) + '</td><td>' + (benar(r.aktif) ? '<span class="pill hijau dot">Aktif</span>' : '<span class="pill dot">Nonaktif</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
          : UI.kosong('Belum ada proyek', 'Tambahkan proyek agar kontrak dan pekerja harian bisa dicatat.');
      } else {
        var sk = d.subkon.filter(function (r) { return cocok(r.nama + ' ' + r.npwp + ' ' + r.hp); });
        isi = sk.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama</th><th class="sembunyi-hp">Jenis</th><th class="sembunyi-hp">NPWP</th><th>Jenis PPh</th><th class="sembunyi-hp">WhatsApp</th><th>Status</th></tr></thead><tbody>' +
          sk.map(function (r) { var t = tp[r.jenis_pph] || {}; return '<tr' + (bolehSk ? ' class="klik" data-aksi="ubahSk" data-id="' + r.id + '"' : '') + '><td><div class="sel-nama"><span class="inisial">' + F.esc(F.inisial(r.nama)) + '</span><div><b>' + F.esc(r.nama) + '</b>' + Sesi.labelPt(r.perusahaan) + '</div></div></td><td class="sembunyi-hp">' + (r.jenis === 'pribadi' ? 'Orang pribadi' : 'Badan usaha') + (benar(r.pkp) ? ' · PKP' : '') + '</td><td class="sembunyi-hp">' + F.esc(r.npwp || '-') + '</td><td><span class="pill biru">' + F.angP(t.tarif || 0, 2) + '%</span> <span class="kecil redup sembunyi-hp">' + F.esc(r.jenis_pph) + '</span></td><td class="sembunyi-hp">' + F.esc(r.hp || '-') + '</td><td>' + (benar(r.aktif) ? '<span class="pill hijau dot">Aktif</span>' : '<span class="pill dot">Nonaktif</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
          : UI.kosong('Belum ada subkontraktor', 'Tambahkan subkontraktor sebelum membuat kontrak.');
      }
      ctx.el.innerHTML = '<div class="tabs"><button data-aksi="tab" data-t="proyek" class="' + (tab === 'proyek' ? 'aktif' : '') + '">Proyek (' + d.proyek.length + ')</button><button data-aksi="tab" data-t="subkon" class="' + (tab === 'subkon' ? 'aktif' : '') + '">Subkontraktor (' + d.subkon.length + ')</button></div>' +
        '<div class="baris antara" style="margin-bottom:14px"><label class="cari">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari…" value="' + F.esc(st.cari) + '"></label>' + (tab === 'proyek' || bolehSk ? '<button class="btn utama" data-aksi="tambah">' + ikon('tambah', 's') + (tab === 'proyek' ? ' Tambah proyek' : ' Tambah subkon') + '</button>' : '') + '</div>' +
        '<section class="kartu">' + isi + '</section>';
      var cari = function (arr, id) { return arr.filter(function (x) { return x.id === id; })[0]; };
      ctx.aksi('tab', function (el) { HST.masterTab = el.getAttribute('data-t'); Router.ke('#/master?tab=' + HST.masterTab); });
      ctx.aksi('cari', debounce(function (el) { st.cari = el.value; Router.tampilkan({ diam: true }); }, 250));
      ctx.aksi('tambah', function () { if (!Sesi.perluPt()) return; if (tab === 'proyek') Master.formProyek(); else Master.formSubkon(); });
      ctx.aksi('ubahPr', function (el) { Master.formProyek(cari(d.proyek, el.getAttribute('data-id'))); });
      ctx.aksi('ubahSk', function (el) { Master.formSubkon(cari(d.subkon, el.getAttribute('data-id'))); });
    });
  }
});

/* ============================ PENGATURAN (SUPER ADMIN) ============================ */
var Atur = {
  tab: function (q) { var t = q.tab || HST.aturTab || 'aturan'; return Sesi.punya('superadmin') ? t : 'pengguna'; },
  TAB: [['aturan', 'Aturan Hitung'], ['keamanan', 'Keamanan & Notifikasi'], ['perusahaan', 'Perusahaan'], ['pengguna', 'Pengguna & Akses'], ['antrean', 'Antrean Notifikasi'], ['log', 'Log Aktivitas'], ['migrasi', 'Migrasi Data']],
  lingkup: function () { return HST.aturLingkup || ''; },
  simpan: function (kunci, nilai, hapus) {
    return T('pengaturan.simpan', { kunci: kunci, nilai: nilai, id_perusahaan: kunci === 'mode_darurat' ? '' : Atur.lingkup(), hapus: !!hapus }, { sesudah: [['pengaturan.data', { id_perusahaan: Atur.lingkup() }]] })
      .then(function () { Toast.tampil(hapus ? 'Kembali memakai pengaturan global.' : 'Pengaturan tersimpan.', 'ok'); Router.muatUlang(); App.segarkanBoot(); });
  },
  kotak: function (judul, sub, kunci, isi, d) {
    var override = Atur.lingkup() && d.override.indexOf(kunci) > -1;
    return UI.kartu(judul, sub, '<form class="form kartu-isi" data-k="' + kunci + '" onsubmit="return false">' + isi + '<div class="galat-umum"></div><div class="baris" style="justify-content:flex-end;margin-top:6px">' +
      (override ? '<button class="btn kecil" data-aksi="pakaiGlobal" data-k="' + kunci + '">Pakai pengaturan global</button>' : '') +
      '<button class="btn utama kecil" data-aksi="simpanK" data-k="' + kunci + '">Simpan</button></div></form>', Atur.lingkup() ? (override ? '<span class="pill oranye">Khusus perusahaan ini</span>' : '<span class="pill">Ikut global</span>') : '');
  },
  aturan: function (d) {
    var v = d.nilai, a = function (x, dd) { return F.angP(x, dd == null ? 4 : dd); };
    var html = '<div class="catatan-box info" style="margin-bottom:16px">' + ikon('info', 's') + '<span>Perubahan berlaku untuk pengajuan <b>baru</b>. Pengajuan yang sudah dibuat tetap memakai angka saat dibuat. ' +
      'Lingkup: <select data-ubah="lingkup" style="height:30px;border-radius:8px;border:1px solid var(--garis);padding:0 6px"><option value="">Global (semua perusahaan)</option>' + (Sesi.boot.perusahaan || []).map(function (p) { return '<option value="' + p.id + '"' + (p.id === Atur.lingkup() ? ' selected' : '') + '>' + F.esc(p.nama) + '</option>'; }).join('') + '</select></span></div><div class="grid g2" style="align-items:start">';
    html += Atur.kotak('Tarif PPh Subkontraktor', 'Persen dari nilai bruto pembayaran', 'tarif_pph', '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Kode</th><th>Keterangan</th><th class="n" style="width:90px">Tarif %</th></tr></thead><tbody>' +
      Object.keys(v.tarif_pph).map(function (k) { return '<tr><td class="kecil tebal">' + k + '</td><td><input name="lbl_' + k + '" value="' + F.esc(v.tarif_pph[k].label) + '" style="width:100%;min-width:180px"></td><td><input name="tr_' + k + '" data-angka inputmode="decimal" value="' + a(v.tarif_pph[k].tarif, 2) + '" class="kanan" style="width:80px"></td></tr>'; }).join('') + '</tbody></table></div>', d);
    html += '<div class="tumpuk" style="gap:20px">' + Atur.kotak('PPh 21 Pekerja Harian (TER harian)', 'Dihitung per orang per hari', 'ter_harian', '<div class="form-grid">' +
      Form.f({ n: 'batas_bebas', l: 'Batas tidak dipotong / hari (Rp)', v: a(v.ter_harian.batas_bebas, 0), angka: 1 }) + Form.f({ n: 'tarif', l: 'Tarif di atas batas (%)', v: a(v.ter_harian.tarif), angka: 1 }) +
      Form.f({ n: 'tambahan_tanpa_npwp', l: 'Tambahan tanpa NPWP (%)', v: a(v.ter_harian.tambahan_tanpa_npwp), angka: 1, help: 'Dari PPh, mis. 20 = PPh × 120%' }) + Form.f({ n: 'batas_atas', l: 'Tandai bila upah/hari di atas (Rp)', v: a(v.ter_harian.batas_atas, 0), angka: 1 }) +
      Form.f({ n: 'batas_bulanan_tinjau', l: 'Tandai bila total periode di atas (Rp)', v: a(v.ter_harian.batas_bulanan_tinjau, 0), angka: 1, penuh: 1 }) + '</div>', d) +
      Atur.kotak('Lembur Pekerja Harian', 'Upah lembur per jam = gaji pokok per hari ÷ jam kerja per hari', 'lembur', '<div class="form-grid">' +
      Form.f({ n: 'mode', l: 'Cara hitung', t: 'select', v: v.lembur.mode, op: [['datar', 'Datar: jam × (gaji ÷ jam kerja)'], ['kepmenaker', 'Kepmenaker: jam ke-1 × faktor 1, berikutnya × faktor 2']], penuh: 1 }) +
      Form.f({ n: 'jam_per_hari', l: 'Jam kerja per hari', v: a(v.lembur.jam_per_hari), angka: 1 }) + Form.f({ n: 'faktor_jam1', l: 'Faktor jam ke-1', v: a(v.lembur.faktor_jam1), angka: 1 }) + Form.f({ n: 'faktor_berikut', l: 'Faktor jam berikutnya', v: a(v.lembur.faktor_berikut), angka: 1 }) + '</div>', d) + '</div>';
    html += Atur.kotak('Pembulatan & Retensi', '', 'pembulatan', '<div class="form-grid">' +
      Form.f({ n: 'transfer', l: 'Bulatkan nilai transfer ke bawah ke kelipatan', t: 'select', v: v.pembulatan.transfer, op: [[1, 'Rp 1 (tanpa pembulatan)'], [100, 'Rp 100'], [1000, 'Rp 1.000']] }) +
      Form.f({ n: 'retensi_bawaan', l: 'Retensi bawaan kontrak baru (%)', v: a(v.retensi_bawaan, 2), angka: 1 }) + '</div>', d);
    html += Atur.kotak('Alamat Aplikasi & Notifikasi', 'Alamat dipakai untuk QR verifikasi di PDF dan tautan di email/WA', 'url_frontend', '<div class="form-grid">' +
      Form.f({ n: 'url_frontend', l: 'Alamat aplikasi (GitHub Pages)', v: v.url_frontend, penuh: 1, ph: 'https://username.github.io/bayar-proyek', help: location.origin.indexOf('http') === 0 ? 'Alamat yang sedang dibuka: <a href="#" data-aksi="pakaiUrl">' + F.esc(location.origin + location.pathname.replace(/index\.html$/, '').replace(/\/$/, '')) + '</a>' : '' }) +
      Form.f({ n: 'notif_email', l: 'Kirim notifikasi email ke penyetuju berikutnya', t: 'cek', v: v.notif_email, penuh: 1 }) + Form.f({ n: 'notif_wa', l: 'Kirim notifikasi WhatsApp (perlu token gateway)', t: 'cek', v: v.notif_wa, penuh: 1 }) + '</div>', d);
    return html + '</div>';
  },
  bacaKotak: function (form, kunci, d) {
    var f = Form.baca(form), v = d.nilai;
    if (kunci === 'tarif_pph') { var o = {}; Object.keys(v.tarif_pph).forEach(function (k) { o[k] = { label: f['lbl_' + k], tarif: f['tr_' + k] }; }); return [['tarif_pph', o]]; }
    if (kunci === 'ter_harian') return [['ter_harian', f]];
    if (kunci === 'lembur') return [['lembur', f]];
    if (kunci === 'pembulatan') return [['pembulatan', { transfer: Number(f.transfer) }], ['retensi_bawaan', f.retensi_bawaan]];
    if (kunci === 'url_frontend') return [['url_frontend', String(f.url_frontend || '').replace(/\/+$/, '')], ['notif_email', f.notif_email], ['notif_wa', f.notif_wa]];
    return [];
  },
  keamanan: function (d) {
    var k = d.keamanan, darurat = d.nilai.mode_darurat;
    return '<div class="grid g2" style="align-items:start"><div class="tumpuk" style="gap:20px">' +
      UI.kartu('Login Google', 'Client ID OAuth dari Google Cloud Console', '<form class="form kartu-isi" onsubmit="return false">' + Form.f({ n: 'googleClientId', l: 'Client ID', v: k.googleClientId, ph: '1234567890-xxxx.apps.googleusercontent.com', help: k.googleClientId ? 'Login Google aktif.' : 'Kosong: hanya akses darurat yang bisa masuk.' }) +
        '<div class="galat-umum"></div><div class="baris" style="justify-content:flex-end"><button class="btn utama kecil" data-aksi="simpanCid">Simpan</button></div></form>') +
      UI.kartu('WhatsApp Gateway', 'Token disimpan di Script Properties dan tidak pernah dikirim balik ke browser', '<form class="form kartu-isi" onsubmit="return false"><div class="form-grid">' +
        Form.f({ n: 'waProvider', l: 'Penyedia', t: 'select', v: k.waProvider, op: [['fonnte', 'Fonnte (api.fonnte.com)']] }) +
        Form.f({ n: 'waToken', l: 'Token', t: 'password', ph: k.waTerisi ? '•••••• (terisi, kosongkan bila tidak diganti)' : 'Tempel token dari dashboard Fonnte', attr: ' autocomplete="new-password"' }) +
        Form.f({ n: 'noTes', l: 'Nomor untuk tes', t: 'tel', ph: '08…', penuh: 1 }) + '</div><div class="galat-umum"></div><div class="baris" style="justify-content:flex-end"><button class="btn kecil" data-aksi="tesWa">' + ikon('kirim', 's') + ' Kirim tes</button><button class="btn utama kecil" data-aksi="simpanWa">Simpan</button></div></form>') +
      '</div><div class="tumpuk" style="gap:20px">' +
      UI.kartu('Akses Darurat', 'Pengguna "darurat" = super admin. Pakai bila login Google bermasalah.', '<form class="form kartu-isi" onsubmit="return false"><div class="form-grid">' +
        Form.f({ n: 'sandi', l: 'Kata sandi baru', t: 'password', attr: ' autocomplete="new-password"', help: 'Minimal 10 karakter.' }) + Form.f({ n: 'sandi2', l: 'Ulangi kata sandi', t: 'password', attr: ' autocomplete="new-password"' }) + '</div><div class="galat-umum"></div><div class="baris" style="justify-content:flex-end"><button class="btn utama kecil" data-aksi="gantiSandi">Ganti sandi darurat</button></div></form>') +
      UI.kartu('Mode Darurat Persetujuan', 'Super admin boleh melompati urutan persetujuan. Setiap tindakan tercatat di log.', '<div class="kartu-isi"><div class="baris antara"><span>' + (darurat ? '<span class="pill merah dot">AKTIF</span>' : '<span class="pill dot">Nonaktif</span>') + '</span><button class="btn kecil ' + (darurat ? '' : 'bahaya') + '" data-aksi="darurat">' + (darurat ? 'Matikan' : 'Aktifkan') + '</button></div></div>') +
      UI.kartu('Performa Server', '', '<div class="kartu-isi tumpuk" style="gap:12px"><div class="baris antara"><span>Jaga cache tetap hangat (pemicu tiap menit)</span><div class="segmen"><button data-aksi="hangat" data-v="on" class="' + (k.keepWarm !== 'off' ? 'aktif' : '') + '">Aktif</button><button data-aksi="hangat" data-v="off" class="' + (k.keepWarm === 'off' ? 'aktif' : '') + '">Mati</button></div></div>' +
        '<div class="baris antara"><span class="redup kecil">Edit langsung di Google Sheets? Segarkan cache agar langsung terlihat.</span><button class="btn kecil" data-aksi="segarCache">' + ikon('segarkan', 's') + ' Segarkan cache</button></div></div>') +
      '</div></div>';
  },
  formPerusahaan: function (r) {
    r = r || {};
    Modal.form({ judul: r.id ? 'Ubah Perusahaan' : 'Tambah Perusahaan', isi: '<div class="form-grid">' + Form.f({ n: 'nama', l: 'Nama perusahaan', v: r.nama, w: 1, penuh: 1 }) + Form.f({ n: 'npwp', l: 'NPWP', v: r.npwp }) +
      Form.f({ n: 'logo', l: 'URL logo (opsional)', v: r.logo, ph: 'https://…' }) + Form.f({ n: 'alamat', l: 'Alamat', t: 'textarea', v: r.alamat, penuh: 1 }) + Form.f({ n: 'aktif', l: 'Aktif', t: 'cek', v: r.id ? benar(r.aktif) : true, penuh: 1 }) + '</div>',
      kirim: function (d) { d.id = r.id || ''; return T('admin.simpanPerusahaan', d, { sesudah: [['admin.data', {}]] }).then(function () { Toast.tampil('Perusahaan tersimpan.', 'ok'); Router.muatUlang(); App.segarkanBoot(); }); } });
  },
  formPengguna: function (r, d) {
    r = r || { peran: '', cakupan: 'pilih', perusahaan: Sesi.semua() ? '' : (Sesi.pt || ''), aktif: true };
    var punya = String(r.peran || '').split(','), ptPunya = String(r.perusahaan || '').split(',');
    Modal.form({ judul: r.id ? 'Ubah Pengguna' : 'Tambah Pengguna', lebar: true, isi: '<div class="form-grid">' +
      Form.f({ n: 'email', l: 'Email (untuk masuk)', t: 'email', v: r.email, w: 1, help: 'Dipakai sebagai nama pengguna saat masuk.' }) + Form.f({ n: 'nama', l: 'Nama', v: r.nama, w: 1 }) +
      Form.f({ n: 'sandi', l: r.id ? 'Kata sandi baru' : 'Kata sandi', w: r.id ? 0 : 1, ph: r.id ? 'Kosongkan bila tidak diganti' : 'Minimal 6 karakter', attr: ' autocomplete="new-password" autocapitalize="off" spellcheck="false" data-sandi',
        help: (r.id ? (r.punya_sandi ? 'Sudah punya kata sandi. Isi hanya untuk mereset.' : '<b class="oranye">Belum punya kata sandi</b>: isi agar bisa masuk.') + ' ' : '') + '<a href="#" data-acak>Buat acak</a> · sampaikan kata sandi ini ke pengguna.' }) +
      Form.f({ n: 'hp', l: 'No. WhatsApp', t: 'tel', v: r.hp, ph: '08…' }) +
      Form.f({ n: 'aktif', l: 'Aktif (boleh masuk)', t: 'cek', v: r.id ? benar(r.aktif) : true }) +
      '<div class="field penuh"><label>Peran <span class="wajib">*</span></label><div class="cek-grid">' + Object.keys(d.peran).map(function (k) { return '<label class="cek"><input type="checkbox" name="peran" value="' + k + '" data-multi' + (punya.indexOf(k) > -1 ? ' checked' : '') + '> ' + F.esc(d.peran[k]) + '</label>'; }).join('') + '</div><small>Satu orang boleh punya beberapa peran, tetapi tidak boleh menyetujui dua langkah berurutan pada pengajuan yang sama.</small></div>' +
      Form.f({ n: 'cakupan', l: 'Akses perusahaan', t: 'select', v: r.cakupan, op: [['pilih', 'Perusahaan tertentu'], ['semua', 'Semua perusahaan yang ada']], penuh: 1, attr: ' data-cakupan' }) +
      '<div class="field penuh" id="ptPilih"><label>Perusahaan</label><div class="cek-grid">' + d.perusahaan.map(function (p) { return '<label class="cek"><input type="checkbox" name="perusahaan" value="' + p.id + '" data-multi' + (ptPunya.indexOf(p.id) > -1 ? ' checked' : '') + '> ' + F.esc(p.nama) + '</label>'; }).join('') + '</div></div></div>',
      siap: function (m) {
        var s = $('[data-cakupan]', m.isi), f = function () { $('#ptPilih', m.isi).hidden = s.value === 'semua'; }; s.onchange = f; f();
        $('[data-acak]', m.isi).onclick = function (e) { e.preventDefault(); var h = 'abcdefghjkmnpqrstuvwyz23456789', a = new Uint32Array(8), t = ''; crypto.getRandomValues(a); for (var i = 0; i < 8; i++) t += h[a[i] % h.length]; $('[data-sandi]', m.isi).value = t; };
      },
      kirim: function (x) { x.id = r.id || ''; if (!x.sandi) delete x.sandi; return T('admin.simpanPengguna', x, { sesudah: [['admin.data', {}]] }).then(function () { Toast.tampil('Pengguna tersimpan.', 'ok'); Router.muatUlang(); }); } });
  },
  migrasi: function () {
    var m = HST.migrasi = HST.migrasi || { sumber: '', sheet: null, tabel: 'Subkon', namaSheet: '', pt: Sesi.semua() ? '' : (Sesi.pt || ''), hasil: null };
    var tabel = ['Perusahaan', 'Pengguna', 'Proyek', 'Subkon', 'Pekerja', 'Kontrak', 'Item'];
    var perluPt = ['Proyek', 'Subkon', 'Pekerja', 'Kontrak'].indexOf(m.tabel) > -1;
    var h = m.hasil;
    return '<div class="catatan-box info" style="margin-bottom:16px">' + ikon('info', 's') + '<span>Spreadsheet lama <b>hanya dibaca</b>, tidak pernah diubah. Baris dicocokkan lewat kunci alami (nama, email, NIK, No. SPK), jadi impor boleh diulang tanpa data ganda. Selalu <b>Pindai</b> dulu sebelum <b>Jalankan</b>.</span></div>' +
      '<div class="grid g2" style="align-items:start">' +
      UI.kartu('1. Sumber data', 'Spreadsheet aplikasi lama (akun Google yang sama)', '<form class="form kartu-isi" onsubmit="return false">' + Form.f({ n: 'sumber', l: 'ID atau URL spreadsheet lama', v: m.sumber, ph: 'https://docs.google.com/spreadsheets/d/…' }) +
        '<div class="galat-umum"></div><div class="baris" style="justify-content:flex-end"><button class="btn kecil" data-aksi="bacaSheet">' + ikon('cari', 's') + ' Baca daftar sheet</button></div>' +
        (m.sheet ? '<div class="redup kecil" style="margin-top:10px"><b>' + F.esc(m.sheet.nama) + '</b>: ' + m.sheet.sheet.map(function (s) { return F.esc(s.nama) + ' (' + s.baris + ')'; }).join(', ') + '</div>' : '') + '</form>') +
      UI.kartu('2. Pemetaan', 'Judul kolom dibaca berdasarkan nama, bukan posisi', '<form class="form kartu-isi" onsubmit="return false"><div class="form-grid">' +
        Form.f({ n: 'tabel', l: 'Tabel tujuan', t: 'select', v: m.tabel, op: tabel, attr: ' data-ubah="migTabel"' }) +
        Form.f({ n: 'namaSheet', l: 'Sheet sumber', t: m.sheet ? 'select' : 'text', v: m.namaSheet || m.tabel, op: m.sheet ? m.sheet.sheet.map(function (s) { return s.nama; }) : null, ph: m.tabel }) +
        (perluPt ? Form.f({ n: 'pt', l: 'Perusahaan tujuan', t: 'select', v: m.pt, op: (Sesi.boot.perusahaan || []).map(function (p) { return [p.id, p.nama]; }), penuh: 1, help: 'Dipakai bila sheet lama tidak punya kolom id_perusahaan.' }) : '') +
        '</div><div class="galat-umum"></div><div class="baris" style="justify-content:flex-end"><button class="btn kecil" data-aksi="pindai">' + ikon('cari', 's') + ' Pindai (dry-run)</button><button class="btn utama kecil" data-aksi="jalankan"' + (h && !h.selesai ? '' : ' disabled') + '>' + ikon('impor', 's') + ' Jalankan impor</button></div></form>') +
      '</div>' + (h ? UI.kartu(h.selesai ? 'Hasil impor' : 'Hasil pindai (belum ada yang ditulis)', F.esc(m.tabel) + ' ← ' + F.esc(m.namaSheet), '<div class="kartu-isi">' +
        Laporan.kpi([['Baris baru', h.tambah], ['Diperbarui', h.ubah], ['Dilewati', h.lewati, 'sama / kunci kosong / ganda']]) +
        '<p class="kecil"><b>Kolom dikenali:</b> ' + (h.kolomDikenali.length ? h.kolomDikenali.map(F.esc).join(', ') : '<span class="oranye">tidak ada — periksa judul kolom</span>') + '</p>' +
        (h.salah.length ? '<div class="catatan-box warn">' + ikon('awas', 's') + '<span>' + h.salah.slice(0, 10).map(F.esc).join('<br>') + (h.salah.length > 10 ? '<br>… ' + (h.salah.length - 10) + ' lagi' : '') + '</span></div>' : '') +
        (h.contoh.length ? '<p class="kecil redup">Contoh baris baru:</p><div class="tbl-bungkus"><table class="tbl"><tbody>' + h.contoh.map(function (o) { return '<tr><td class="kecil">' + Object.keys(o).filter(function (k) { return k !== 'id' && o[k] !== ''; }).slice(0, 8).map(function (k) { return '<b>' + F.esc(k) + '</b>: ' + F.esc(o[k]); }).join(' · ') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') + '</div>') : '');
  }
};

Router.daftar('pengaturan', {
  judul: 'Pengaturan',
  muat: function (q) { var t = Atur.tab(q); return t === 'aturan' || t === 'keamanan' ? [['pengaturan.data', { id_perusahaan: Atur.lingkup() }]] : t === 'antrean' ? [['notif.antrean', {}]] : t === 'migrasi' ? [] : [['admin.data', {}]]; },
  render: function (ctx) {
    var tab = Atur.tab(ctx.q), sa = Sesi.punya('superadmin');
    var muat = this.muat({ tab: tab });
    return Promise.all(muat.map(function (x) { return Q(x[0], x[1]); })).then(function (h) {
      if (ctx.basi()) return;
      var d = h[0], isi = '';
      App.judul('Pengaturan', sa ? 'Khusus Super Admin' : 'Pengguna & Akses (Admin)');
      if (tab === 'aturan') isi = Atur.aturan(d);
      else if (tab === 'keamanan') isi = Atur.keamanan(d);
      else if (tab === 'perusahaan') isi = '<div class="baris" style="justify-content:flex-end;margin-bottom:14px"><button class="btn utama" data-aksi="tambahPt">' + ikon('tambah', 's') + ' Tambah perusahaan</button></div><section class="kartu">' +
        (d.perusahaan.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama</th><th class="sembunyi-hp">NPWP</th><th class="sembunyi-hp">Alamat</th><th>Status</th></tr></thead><tbody>' + d.perusahaan.map(function (p) { return '<tr class="klik" data-aksi="ubahPt" data-id="' + p.id + '"><td><div class="sel-nama"><span class="inisial o">' + F.esc(F.inisial(p.nama)) + '</span><b>' + F.esc(p.nama) + '</b></div></td><td class="sembunyi-hp">' + F.esc(p.npwp || '-') + '</td><td class="sembunyi-hp">' + F.esc(p.alamat || '-') + '</td><td>' + (benar(p.aktif) ? '<span class="pill hijau dot">Aktif</span>' : '<span class="pill dot">Nonaktif</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada perusahaan', 'Tambahkan perusahaan pertama.')) + '</section>';
      else if (tab === 'pengguna') {
        var namaPt = {}; d.perusahaan.forEach(function (p) { namaPt[p.id] = p.nama; });
        isi = '<div class="catatan-box info" style="margin-bottom:14px">' + ikon('info', 's') + '<span>Pengguna masuk dengan <b>email + kata sandi</b> yang dibuat di sini (tekan baris pengguna untuk membuat atau mengganti kata sandi). Bila Login Google diaktifkan, email yang sama juga bisa masuk lewat Google.' + (sa ? '' : ' Sebagai Admin, Anda bisa menambah dan mengubah pengguna, tetapi akun Super Admin terkunci dan peran Super Admin tidak bisa diberikan.') + '</span></div>' +
          '<div class="baris" style="justify-content:flex-end;margin-bottom:14px"><button class="btn utama" data-aksi="tambahU">' + ikon('tambah', 's') + ' Tambah pengguna</button></div><section class="kartu">' +
          (d.pengguna.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama / Email</th><th>Peran</th><th class="sembunyi-hp">Perusahaan</th><th class="sembunyi-hp">Login terakhir</th><th>Status</th></tr></thead><tbody>' +
            d.pengguna.map(function (u) { return '<tr' + (u.terkunci ? ' title="Akun Super Admin hanya bisa diubah oleh Super Admin"' : ' class="klik" data-aksi="ubahU" data-id="' + u.id + '"') + '><td><b>' + F.esc(u.nama) + '</b><div class="redup kecil">' + F.esc(u.email) + '</div>' + (u.punya_sandi ? '' : '<span class="pill oranye" style="margin-top:3px">Belum ada kata sandi</span>') + '</td><td>' + String(u.peran || '').split(',').filter(String).map(function (p) { return '<span class="pill ' + (p === 'superadmin' ? 'oranye' : 'biru') + '" style="margin:1px">' + F.esc(d.peran[p] || (p === 'superadmin' ? 'Super Admin' : p)) + '</span>'; }).join(' ') + (u.terkunci ? ' ' + ikon('kunci', 's') : '') + '</td>' +
              '<td class="sembunyi-hp kecil">' + (u.cakupan === 'semua' ? 'Semua perusahaan' : String(u.perusahaan || '').split(',').filter(String).map(function (id) { return F.esc(namaPt[id] || id); }).join(', ') || '-') + '</td><td class="sembunyi-hp kecil">' + F.tgl(u.login_terakhir) + '</td><td>' + (benar(u.aktif) ? '<span class="pill hijau dot">Aktif</span>' : '<span class="pill dot">Nonaktif</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada pengguna', '')) + '</section>';
      } else if (tab === 'log') isi = UI.kartu('Log Aktivitas', '300 kejadian terakhir', d.log.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th class="sembunyi-hp">Detail</th></tr></thead><tbody>' +
          d.log.map(function (l) { return '<tr><td class="kecil" style="white-space:nowrap">' + F.tgl(l.waktu) + '</td><td class="kecil">' + F.esc(l.email) + '</td><td><span class="pill ' + (/DARURAT/.test(l.aksi) ? 'merah' : '') + '">' + F.esc(l.aksi) + '</span></td><td class="sembunyi-hp kecil redup">' + F.esc(String(l.detail || l.ref || '').slice(0, 140)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada log', ''));
      else if (tab === 'antrean') isi = UI.kartu('Antrean Notifikasi', 'Email, WhatsApp, dan pembuatan PDF diproses di latar (pemicu tiap menit)', d.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Dibuat</th><th>Kanal</th><th>Tujuan</th><th class="sembunyi-hp">Pesan</th><th>Status</th><th></th></tr></thead><tbody>' +
          d.map(function (a) { var w = a.status === 'Terkirim' ? 'hijau' : a.status === 'Gagal' ? 'merah' : 'kuning'; return '<tr><td class="kecil" style="white-space:nowrap">' + F.tgl(a.dibuat) + '</td><td><span class="pill">' + F.esc(a.kanal) + '</span></td><td class="kecil">' + F.esc(a.tujuan) + '</td><td class="sembunyi-hp kecil redup">' + F.esc(a.subjek || a.pesan) + (a.error ? '<div class="merah">' + F.esc(String(a.error).slice(0, 120)) + '</div>' : '') + '</td><td><span class="pill dot ' + w + '">' + F.esc(a.status) + '</span>' + (a.coba ? '<div class="kecil redup">' + a.coba + '× coba</div>' : '') + '</td><td>' + (a.status === 'Gagal' ? '<button class="btn kecil" data-aksi="ulangN" data-id="' + a.id + '">Ulang</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Antrean kosong', ''),
          '<button class="btn kecil" data-aksi="kuras">' + ikon('kirim', 's') + ' Proses sekarang</button>');
      else if (tab === 'migrasi') isi = Atur.migrasi();
      ctx.el.innerHTML = '<div class="tabs" style="overflow-x:auto">' + Atur.TAB.filter(function (t) { return sa || t[0] === 'pengguna'; }).map(function (t) { return '<button data-aksi="tab" data-t="' + t[0] + '" class="' + (t[0] === tab ? 'aktif' : '') + '" style="white-space:nowrap">' + t[1] + '</button>'; }).join('') + '</div>' + isi;
      var cari = function (arr, id) { return arr.filter(function (x) { return x.id === id; })[0]; };
      var formDari = function (el) { return el.closest('form'); };
      var tulis = function (el, pr) { var f = formDari(el); if (f) Form.bersih(f); el.classList.add('sibuk'); return pr.then(function (x) { el.classList.remove('sibuk'); return x; }, function (er) { el.classList.remove('sibuk'); if (f) Form.galat(f, er); else Toast.galat(er); }); };
      ctx.aksi('tab', function (el) { HST.aturTab = el.getAttribute('data-t'); Router.ke('#/pengaturan?tab=' + HST.aturTab); });
      Data.prefetch(sa ? [['pengaturan.data', { id_perusahaan: Atur.lingkup() }], ['admin.data', {}], ['notif.antrean', {}]] : [['admin.data', {}]]);
      /* aturan hitung */
      ctx.aksi('lingkup', function (el) { HST.aturLingkup = el.value; Router.tampilkan({ redup: true }); });
      ctx.aksi('simpanK', function (el) {
        var k = el.getAttribute('data-k'), daftar = Atur.bacaKotak(formDari(el), k, d), i = 0;
        var lanjut = function () { if (i >= daftar.length) return Promise.resolve(); var x = daftar[i++]; return T('pengaturan.simpan', { kunci: x[0], nilai: x[1], id_perusahaan: Atur.lingkup() }).then(lanjut); };
        tulis(el, lanjut().then(function () { Toast.tampil('Pengaturan tersimpan.', 'ok'); Router.muatUlang(); App.segarkanBoot(); }));
      });
      ctx.aksi('pakaiGlobal', function (el) {
        var k = el.getAttribute('data-k'), kunci = Atur.bacaKotak(formDari(el), k, d).map(function (x) { return x[0]; }), i = 0;
        var lanjut = function () { if (i >= kunci.length) return Promise.resolve(); var kk = kunci[i++]; return d.override.indexOf(kk) > -1 ? T('pengaturan.simpan', { kunci: kk, nilai: '', id_perusahaan: Atur.lingkup(), hapus: true }).then(lanjut) : lanjut(); };
        tulis(el, lanjut().then(function () { Toast.tampil('Kembali memakai pengaturan global.', 'ok'); Router.muatUlang(); App.segarkanBoot(); }));
      });
      ctx.aksi('pakaiUrl', function (el) { var inp = $('[name=url_frontend]', ctx.el); if (inp) inp.value = el.textContent; });
      /* keamanan */
      ctx.aksi('simpanCid', function (el) { var f = Form.baca(formDari(el)); tulis(el, T('pengaturan.keamanan', { googleClientId: f.googleClientId }).then(function () { Toast.tampil('Client ID tersimpan. Tombol Google muncul di layar masuk.', 'ok'); Router.muatUlang(); })); });
      ctx.aksi('simpanWa', function (el) { var f = Form.baca(formDari(el)), p = { waProvider: f.waProvider }; if (f.waToken) p.waToken = f.waToken; tulis(el, T('pengaturan.keamanan', p).then(function () { Toast.tampil('Pengaturan WhatsApp tersimpan.', 'ok'); Router.muatUlang(); })); });
      ctx.aksi('tesWa', function (el) { var f = Form.baca(formDari(el)); if (!f.noTes) return Toast.tampil('Isi nomor untuk tes.', 'galat'); tulis(el, T('notif.tesWa', { no: f.noTes }).then(function () { Toast.tampil('Pesan tes terkirim. Periksa WhatsApp.', 'ok'); })); });
      ctx.aksi('gantiSandi', function (el) { var f = Form.baca(formDari(el)); if (f.sandi !== f.sandi2) return Form.galat(formDari(el), { message: 'Kedua kata sandi tidak sama.', fields: { sandi2: 'Tidak sama' } }); tulis(el, T('auth.gantiSandiDarurat', { sandi: f.sandi }).then(function () { Toast.tampil('Kata sandi darurat diganti. Simpan di tempat aman.', 'ok'); formDari(el).reset(); })); });
      ctx.aksi('darurat', function (el) {
        var aktif = !d.nilai.mode_darurat;
        Modal.konfirmasi(aktif ? 'Aktifkan mode darurat?' : 'Matikan mode darurat?', aktif ? 'Super admin akan bisa meneruskan pengajuan di langkah mana pun. Gunakan hanya saat penyetuju berhalangan. Semua tindakan ditandai <b>DARURAT</b> di log dan riwayat.' : 'Persetujuan kembali mengikuti urutan 6 langkah normal.', aktif ? 'Aktifkan' : 'Matikan', aktif ? 'bahaya' : 'utama')
          .then(function (ya) { if (ya) tulis(el, Atur.simpan('mode_darurat', aktif)); });
      });
      ctx.aksi('hangat', function (el) { tulis(el, T('pengaturan.keamanan', { keepWarm: el.getAttribute('data-v') }).then(function () { Router.muatUlang(); })); });
      ctx.aksi('segarCache', function (el) { tulis(el, T('sistem.segarkan', {}).then(function () { Data.hapusSemua(); Toast.tampil('Cache server dibersihkan. Data terbaru dimuat.', 'ok'); App.segarkanBoot(); })); });
      /* perusahaan & pengguna */
      ctx.aksi('tambahPt', function () { Atur.formPerusahaan(); });
      ctx.aksi('ubahPt', function (el) { Atur.formPerusahaan(cari(d.perusahaan, el.getAttribute('data-id'))); });
      ctx.aksi('tambahU', function () { Atur.formPengguna(null, d); });
      ctx.aksi('ubahU', function (el) { Atur.formPengguna(cari(d.pengguna, el.getAttribute('data-id')), d); });
      /* antrean */
      ctx.aksi('ulangN', function (el) { tulis(el, T('notif.ulang', { id: el.getAttribute('data-id') }, { sesudah: [['notif.antrean', {}]] }).then(function () { Router.muatUlang(); })); });
      ctx.aksi('kuras', function (el) { tulis(el, T('notif.kuras', {}, { sesudah: [['notif.antrean', {}]] }).then(function () { Router.muatUlang(); })); });
      /* migrasi */
      var m = HST.migrasi;
      var bacaMig = function () { $$('form', ctx.el).forEach(function (f) { var x = Form.baca(f); if (x.sumber !== undefined) m.sumber = x.sumber; if (x.tabel) m.tabel = x.tabel; if (x.namaSheet !== undefined) m.namaSheet = x.namaSheet; if (x.pt) m.pt = x.pt; }); };
      var payloadMig = function () { bacaMig(); return { sumber: m.sumber, tabel: m.tabel, sheet: m.namaSheet || m.tabel, id_perusahaan: m.pt }; };
      ctx.aksi('migTabel', function () { bacaMig(); m.namaSheet = m.sheet && m.sheet.sheet.some(function (s) { return s.nama === m.tabel; }) ? m.tabel : m.namaSheet; m.hasil = null; Router.tampilkan({ diam: true }); });
      ctx.aksi('bacaSheet', function (el) { bacaMig(); tulis(el, Q('migrasi.daftarSheet', { sumber: m.sumber }, { paksa: true }).then(function (r) { if (!r) return; m.sheet = r; m.hasil = null; Router.tampilkan({ diam: true }); })); });
      ctx.aksi('pindai', function (el) { var p = payloadMig(); tulis(el, Q('migrasi.pindai', p, { paksa: true }).then(function (r) { if (!r) return; m.hasil = r; Router.tampilkan({ diam: true }); })); });
      ctx.aksi('jalankan', function (el) {
        var p = payloadMig(), h = m.hasil;
        Modal.konfirmasi('Jalankan impor ' + p.tabel + '?', h.tambah + ' baris baru ditambahkan dan ' + h.ubah + ' baris diperbarui di aplikasi ini. Spreadsheet lama tidak diubah. Impor aman diulang.', 'Jalankan impor')
          .then(function (ya) { if (ya) tulis(el, T('migrasi.jalankan', p).then(function (r) { m.hasil = r; r.selesai = true; Toast.tampil('Impor selesai: ' + r.tambah + ' baru, ' + r.ubah + ' diperbarui.', 'ok'); Router.tampilkan({ diam: true }); App.segarkanBoot(); })); });
      });
    });
  }
});
