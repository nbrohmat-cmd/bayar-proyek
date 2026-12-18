/* Versi frontend (dinaikkan setiap rilis; tidak perlu mengubah config.js). */
var VERSI_APP = '1.7.0';
/* Versi backend minimal yang dibutuhkan frontend ini. Bila server lebih lama, admin melihat peringatan. */
var SERVER_MIN = '1.7.0';
/* app.js — kerangka aplikasi: layar masuk (Google + akses darurat), sidebar & navigasi bawah sesuai peran,
   pemilih perusahaan/proyek, boot tanpa menunggu saat F5, prefetch per peran & per niat, polling adaptif, PWA. */
'use strict';
var App = {
  /* ---------- mulai ---------- */
  mulai: function () {
    var r = Router.urai();
    if (r.id === 'verifikasi') return App.halamanPublik();
    if (Sesi.pulihkan()) {
      var bootLama = Sesi.bootTersimpan();
      if (bootLama) {                                                   // F5: 0 menunggu
        Sesi.terapkanBoot(bootLama); Data.pulihkanSesi(); App.pasangShell(); Router.tampilkan(); App.setelahMasuk();
        API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
          if (hashData(b) !== hashData(bootLama)) { Sesi.terapkanBoot(b); App.gambarMenu(); App.isiPemilih(); }
        }).catch(function (er) { if (er.code === 'AUTH_REQUIRED') Sesi.berakhir(er.message); });
      } else {
        App.pasangShell(true);
        Sesi.muatBoot().then(function () { App.pasangShell(); Router.tampilkan(); App.setelahMasuk(); }, function (er) { if (er.code !== 'AUTH_REQUIRED') { Toast.galat(er); App.layarMasuk(); } });
      }
    } else App.layarMasuk();
  },
  rute: function () { if (Router.urai().id === 'verifikasi' && !Sesi.boot) return App.halamanPublik(); Router.tampilkan(); App.tutupLaci(); },

  /* ---------- layar masuk ---------- */
  layarMasuk: function () {
    document.title = 'Masuk · Bayar Proyek';
    $('#root').innerHTML =
      '<div class="masuk"><div class="masuk-kiri"><div class="logo"><div class="logo-ikon">' + ikon('helm') + '</div><div><b>Bayar Proyek</b><small>Manajemen Pembayaran Konstruksi</small></div></div>' +
      '<div style="position:relative;z-index:1"><h1>Bayar tepat. Proyek lancar.</h1><p>Progres mingguan, pengajuan subkontraktor, upah pekerja harian, dan persetujuan berjenjang dalam satu aplikasi.</p></div>' +
      '<div class="fitur" style="position:relative;z-index:1;display:flex;gap:18px;color:#B8C7E5;font-size:13px">' + ikon('perisai', 's') + ' Data terpisah per perusahaan · Alur 6 langkah · Dokumen ber-QR</div></div>' +
      '<div class="masuk-kanan"><div class="kartu-masuk"><h2>Masuk</h2><p class="redup" style="margin:0">Gunakan email dan kata sandi yang dibuat Super Admin / Admin.</p>' +
      '<div id="statusServer"></div>' +
      '<form class="form" id="formMasuk">' + Form.f({ n: 'email', l: 'Email', t: 'email', ph: 'nama@perusahaan.com', attr: ' autocomplete="username" inputmode="email" autocapitalize="off"' }) +
      Form.f({ n: 'sandi', l: 'Kata sandi', t: 'password', attr: ' autocomplete="current-password"' }) + '<div class="galat-umum"></div><button class="btn utama lebar" type="submit">Masuk</button></form>' +
      '<div id="blokGoogle" hidden><div class="pemisah">atau</div><div id="tombolGoogle"></div></div>' +
      '<p class="redup kecil tengah" style="margin:0">Lupa kata sandi? Minta Super Admin / Admin membuatkan yang baru.</p>' +
      '<div class="pemisah"></div>' +
      '<details id="darurat"><summary class="redup kecil" style="cursor:pointer">Masuk dengan akses darurat (super admin)</summary>' +
      '<form class="form" id="formDarurat" style="margin-top:12px">' + Form.f({ n: 'username', l: 'Nama pengguna', v: 'darurat', attr: ' autocomplete="username"' }) +
      Form.f({ n: 'sandi', l: 'Kata sandi', t: 'password', attr: ' autocomplete="current-password"' }) + '<div class="galat-umum"></div><button class="btn utama lebar" type="submit">Masuk</button></form></details>' +
      '<p class="redup kecil" style="margin:18px 0 0">Versi ' + F.esc(VERSI_APP) + '</p></div></div></div>' +
      '<div id="toast"></div>';
    $('#toast') || document.body.insertAdjacentHTML('beforeend', '<div id="toast"></div>');
    if (location.hash === '#darurat' || location.hash === '#/darurat') $('#darurat').open = true;
    API.hangatkan('masuk');
    $('#formMasuk').onsubmit = function (e) {
      e.preventDefault(); var f = e.target, d = Form.baca(f), b = $('button', f); Form.bersih(f);
      if (!d.email || !d.sandi) { Form.galat(f, { message: 'Isi email dan kata sandi.' }); return; }
      b.classList.add('sibuk');
      App.masuk('auth.masuk', { email: d.email, sandi: d.sandi }).catch(function (er) { b.classList.remove('sibuk'); Form.galat(f, er); });
    };
    $('#formDarurat').onsubmit = function (e) {
      e.preventDefault(); var f = e.target, d = Form.baca(f), b = $('button', f); Form.bersih(f); b.classList.add('sibuk');
      App.masuk('auth.darurat', { username: d.username, sandi: d.sandi }).catch(function (er) { b.classList.remove('sibuk'); Form.galat(f, er); });
    };
    Q('auth.konfig', {}, { ttl: 600000 }).then(function (k) {
      var w = $('#statusServer'); if (!w) return;
      if (!k.siap) { w.innerHTML = '<div class="catatan-box warn">' + ikon('awas', 's') + '<span>Server belum disiapkan. Jalankan <b>setup()</b> di Apps Script.</span></div>'; return; }
      if (!k.loginSandi) w.innerHTML = '<div class="catatan-box warn">' + ikon('awas', 's') + '<span>Backend masih versi ' + F.esc(k.versi || 'lama') + ': login kata sandi belum aktif. Masuk dengan akses darurat lalu perbarui backend.</span></div>';
      if (k.googleClientId) { $('#blokGoogle').hidden = false; App.pasangGoogle(k.googleClientId); }
    }).catch(function (er) { var w = $('#statusServer'); if (w) w.innerHTML = '<div class="catatan-box bahaya">' + ikon('awas', 's') + '<span>' + F.esc(er.message) + '</span></div>'; });
  },
  pasangGoogle: function (cid) {
    var jalan = function () {
      google.accounts.id.initialize({ client_id: cid, callback: function (r) {
        $('#tombolGoogle').innerHTML = '<span class="redup">Memeriksa akun…</span>';
        App.masuk('auth.google', { credential: r.credential }).catch(function (er) { Toast.galat(er); App.pasangGoogle(cid); });
      }, ux_mode: 'popup', auto_select: false });
      google.accounts.id.renderButton($('#tombolGoogle'), { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', width: 320, locale: 'id' });
    };
    if (window.google && google.accounts && google.accounts.id) return jalan();
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = jalan;
    s.onerror = function () { $('#tombolGoogle').innerHTML = '<span class="merah kecil">Tombol Google gagal dimuat. Periksa internet.</span>'; };
    document.head.appendChild(s);
  },
  /* Login → boot → dashboard dalam 1 panggilan (_sesudah) */
  masuk: function (aksi, payload) {
    Data.hapusSemua();
    var ptAkhir = localStorage.getItem('bp_pt_akhir') || '@awal', prAkhir = localStorage.getItem('bp_pr_akhir') || '';
    var dash = { _pt: ptAkhir }; if (prAkhir) dash._pr = prAkhir;
    return T(aksi, payload, { lengkap: true, sesudah: [['auth.boot', {}], ['dash.data', dash]] }).then(function (res) {
      Sesi.simpan(res.data.token, res.data.me);
      var boot = res.sesudah && res.sesudah[0], d = res.sesudah && res.sesudah[1];
      var lanjut = function () {
        if (d && d.ok && d.data.pt === Sesi.pt && (d.data.pr || '') === (Sesi.pr || '')) Data.c[Data.kunci('dash.data', L({}))] = { d: d.data, t: Date.now(), h: hashData(d.data) };
        App.pasangShell(); if (location.hash.indexOf('#/') !== 0) history.replaceState(null, '', '#/dashboard'); Router.tampilkan(); App.setelahMasuk();
      };
      if (!boot || !boot.ok) return Sesi.muatBoot().then(lanjut);
      Sesi.terapkanBoot(boot.data); lanjut();
    });
  },
  keluar: function () {
    Modal.konfirmasi('Keluar', 'Keluar dari aplikasi di perangkat ini?', 'Keluar', 'bahaya').then(function (ya) {
      if (!ya) return; try { if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); } catch (e) { }
      Sesi.hapus(); history.replaceState(null, '', '#/'); App.layarMasuk();
    });
  },

  /* ---------- kerangka ---------- */
  /* Peringatan bila backend (Apps Script) masih versi lama: hanya untuk Super Admin & Admin yang bisa memperbaikinya. */
  cekVersi: function (v) {
    var e = $('#peringatanVersi'); if (!e || !v) return;
    var angka = function (x) { return String(x).split('.').map(function (n) { return +n || 0; }); };
    var a = angka(v), b = angka(SERVER_MIN), lama = false;
    for (var i = 0; i < 3; i++) { if (a[i] !== b[i]) { lama = a[i] < b[i]; break; } }
    var boleh = Sesi.punya && Sesi.punya('superadmin administrator'), idServer = ((CFG.GAS_API_URL || '').match(/\/s\/([^/]+)\/exec/) || [, CFG.GAS_API_URL || '?'])[1];
    e.hidden = !(lama && boleh);
    if (!e.hidden) e.innerHTML = ikon('awas', 's') + '<span><b>Backend masih versi ' + F.esc(v) + '</b>, sedangkan tampilan ini butuh minimal versi ' + SERVER_MIN + '. Fitur baru (mis. login kata sandi) belum aktif. Ganti berkas backend di Apps Script, lalu <b>Deploy → Kelola deployment → ikon pensil → Versi baru → Deploy</b>. Aplikasi ini terhubung ke server berakhiran <b>…' + F.esc(idServer.slice(-8)) + '</b>: pastikan sama dengan ID Penerapan di Kelola deployment.</span>';
  },
  pasangShell: function (memuat) {
    var me = Sesi.me || {};
    $('#root').innerHTML =
      '<div class="app" id="app"><aside class="sidebar"><div class="logo"><div class="logo-ikon">' + ikon('helm') + '</div><div><b>Bayar Proyek</b><small>Manajemen Pembayaran Konstruksi</small></div></div>' +
      '<nav class="nav" id="nav"></nav><div class="sidebar-kaki"><div id="infoProyek"></div><div style="margin-top:6px">Bayar tepat. Proyek lancar.</div></div></aside>' +
      '<div class="kolom-utama"><div class="peringatan-versi" id="peringatanVersi" hidden></div><div class="offline" id="offline" hidden>Koneksi terputus. Data yang tampil mungkin belum terbaru.</div>' +
      '<header class="topbar"><button class="ikon-btn menu-btn" id="btnLaci" aria-label="Menu">' + ikon('menu') + '</button>' +
      '<div class="judul"><h1 id="judulHal">' + (memuat ? 'Memuat…' : '') + '</h1></div>' +
      '<div class="pemilih-bungkus baris" style="flex-wrap:nowrap"><label class="pemilih" title="Perusahaan">' + ikon('gedung', 's') + '<select id="pilihPt" aria-label="Perusahaan"></select></label>' +
      '<label class="pemilih" title="Proyek">' + ikon('proyek', 's') + '<select id="pilihPr" aria-label="Proyek"></select></label></div>' +
      '<a class="ikon-btn" href="#/persetujuan" id="btnLonceng" aria-label="Persetujuan">' + ikon('lonceng') + '<span class="titik" id="titikLonceng" hidden></span></a>' +
      '<button class="pengguna" id="btnPengguna"><span class="avatar">' + F.esc(F.inisial(me.nama)) + '</span><div><b>' + F.esc(me.nama || '') + '</b><small id="peranSaya"></small></div></button></header>' +
      '<main id="isi"></main></div><nav class="navbawah" id="navbawah"></nav></div><div id="toast"></div>';
    $('#btnLaci').onclick = function () { $('#app').classList.toggle('laci'); };
    $('#app').addEventListener('click', function (e) { if (e.target.id === 'app') App.tutupLaci(); });
    $('#btnPengguna').onclick = App.menuPengguna;
    $('#pilihPt').onchange = function () { var pt = this.value; Sesi.pilih(pt, ''); App.ingatPilihan(); App.isiPemilih(); Router.tampilkan(); App.prefetchPeran(); };
    $('#pilihPr').onchange = function () { Sesi.pilih(Sesi.pt, this.value); App.ingatPilihan(); Router.tampilkan(); App.prefetchPeran(); };
    if (!memuat) { App.gambarMenu(); App.isiPemilih(); }
  },
  ingatPilihan: function () { try { localStorage.setItem('bp_pt_akhir', Sesi.pt); localStorage.setItem('bp_pr_akhir', Sesi.pr); } catch (e) { } },
  isiPemilih: function () {
    var b = Sesi.boot; if (!b) return;
    var sp = $('#pilihPt'), sr = $('#pilihPr');
    sp.innerHTML = (b.perusahaan.length > 1 ? '<option value="@semua"' + (Sesi.semua() ? ' selected' : '') + '>Semua perusahaan</option>' : '') + (b.perusahaan.length ? b.perusahaan.map(function (p) { return '<option value="' + F.esc(p.id) + '"' + (p.id === Sesi.pt ? ' selected' : '') + '>' + F.esc(p.nama) + (p.aktif ? '' : ' (nonaktif)') + '</option>'; }).join('') : '<option value="">Belum ada perusahaan</option>');
    sr.innerHTML = '<option value="">Semua proyek</option>' + Sesi.proyekPt().map(function (p) { return '<option value="' + F.esc(p.id) + '"' + (p.id === Sesi.pr ? ' selected' : '') + '>' + F.esc(p.nama) + '</option>'; }).join('');
    $('#infoProyek').innerHTML = Sesi.pr ? '<small>Proyek aktif</small><div style="color:#fff;font-weight:600">' + F.esc(Sesi.namaPr()) + '</div>' : '';
    $('#peranSaya').textContent = (b.me.peranLabel || []).join(', ');
    App.ingatPilihan();
  },
  gambarMenu: function () {
    var b = Sesi.boot; if (!b) return;
    var badge = function (id) { var n = id === 'persetujuan' ? b.badge.persetujuan : id === 'pengajuan' ? b.badge.pengajuan : 0; return n ? '<span class="badge">' + n + '</span>' : ''; };
    $('#nav').innerHTML = b.menu.map(function (m) { return '<a href="#/' + m.id + '" data-menu="' + m.id + '">' + ikon(m.ikon) + '<span>' + F.esc(m.label) + '</span>' + badge(m.id) + '</a>'; }).join('') +
      '<a href="javascript:void 0" id="navKeluar" style="margin-top:12px">' + ikon('keluar') + '<span>Keluar</span></a>';
    $('#navKeluar').onclick = App.keluar;
    var utama = ['dashboard', 'progres', 'absensi', 'persetujuan', 'pengajuan', 'harian', 'kontrak'].filter(function (id) { return b.menu.some(function (m) { return m.id === id; }); }).slice(0, 4);
    $('#navbawah').innerHTML = utama.map(function (id) { var m = b.menu.filter(function (x) { return x.id === id; })[0]; return '<a href="#/' + id + '" data-menu="' + id + '">' + ikon(m.ikon) + '<span>' + F.esc(m.label.split(' ')[0]) + '</span>' + badge(id) + '</a>'; }).join('') +
      '<a href="javascript:void 0" id="navLainnya">' + ikon('menu') + '<span>Lainnya</span></a>';
    $('#navLainnya').onclick = function () { $('#app').classList.add('laci'); };
    $('#titikLonceng').hidden = !b.badge.persetujuan;
    $('#btnLonceng').style.display = b.menu.some(function (m) { return m.id === 'persetujuan'; }) ? '' : 'none';
    if (Router.kini) App.tandaiMenu((Halaman[Router.kini.id] || {}).menu || Router.kini.id);
  },
  tandaiMenu: function (id) { $$('[data-menu]').forEach(function (a) { a.classList.toggle('aktif', a.getAttribute('data-menu') === id); }); },
  tutupLaci: function () { var a = $('#app'); if (a) a.classList.remove('laci'); },
  judul: function (j) { var h = $('#judulHal'); if (h) { h.textContent = j; h.title = j; } document.title = j + ' · Bayar Proyek'; },
  menuPengguna: function () {
    var me = Sesi.me || {}, b = Sesi.boot || {};
    Modal.buka({ judul: 'Akun', isi: '<div class="baris"><span class="avatar">' + F.esc(F.inisial(me.nama)) + '</span><div><b>' + F.esc(me.nama) + '</b><div class="redup">' + F.esc(me.email) + '</div></div></div>' +
      '<p class="redup kecil">Peran: ' + F.esc((b.me && b.me.peranLabel || []).join(', ')) + '</p>' +
      '<p class="redup kecil">Aplikasi v' + F.esc(VERSI_APP) + ' · server v' + F.esc(API.versiServer || b.versi || '-') + ' · respons terakhir ' + API.lastMs + ' ms</p>' +
      ((b.me || {}).darurat || me.id === 'darurat' ? '' : '<button class="btn lebar" id="btnSandi" style="margin-bottom:8px">' + ikon('kunci', 's') + ' Ganti kata sandi</button>') +
      (App.pasang ? '<button class="btn lebar" id="btnPasang">' + ikon('unduh', 's') + ' Pasang aplikasi di perangkat ini</button>' : ''),
      tombol: [{ label: ikon('segarkan', 's') + ' Muat ulang data', fn: function () { Data.hapusSemua(); Sesi.muatBoot().then(function () { App.gambarMenu(); App.isiPemilih(); Router.tampilkan(); }); } }, { label: ikon('keluar', 's') + ' Keluar', kelas: 'bahaya', fn: function (m) { m.tutup(); App.keluar(); return false; } }],
      siap: function (m) { var bp = $('#btnPasang', m.el); if (bp) bp.onclick = function () { App.pasang.prompt(); App.pasang = null; m.tutup(); }; var bs = $('#btnSandi', m.el); if (bs) bs.onclick = function () { m.tutup(); App.gantiSandi(); }; } });
  },
  gantiSandi: function () {
    Modal.form({ judul: 'Ganti kata sandi', label: 'Simpan kata sandi',
      isi: Form.f({ n: 'lama', l: 'Kata sandi sekarang', t: 'password', attr: ' autocomplete="current-password"', help: 'Kosongkan bila akun Anda belum pernah punya kata sandi.' }) +
        Form.f({ n: 'baru', l: 'Kata sandi baru', t: 'password', w: 1, attr: ' autocomplete="new-password"', help: 'Minimal 6 karakter.' }) +
        Form.f({ n: 'ulang', l: 'Ulangi kata sandi baru', t: 'password', w: 1, attr: ' autocomplete="new-password"' }),
      kirim: function (d) {
        if (d.baru !== d.ulang) return Promise.reject(new ApiError('VALIDATION', 'Kata sandi baru dan ulangannya tidak sama.', { ulang: 'Tidak sama' }));
        return T('auth.gantiSandi', { lama: d.lama, baru: d.baru }).then(function () { Toast.tampil('Kata sandi diganti. Pakai kata sandi baru saat masuk berikutnya.', 'ok'); });
      } });
  },

  /* ---------- setelah masuk: prefetch, polling, hangatkan ---------- */
  setelahMasuk: function () {
    App.prefetchPeran();
    if (App._poll) return;
    var aktif = Date.now();
    ['click', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { aktif = Date.now(); }, { passive: true }); });
    var cek = function () {
      clearTimeout(App._poll);
      var jeda2 = Date.now() - aktif > 120000 ? 180000 : 60000;
      App._poll = setTimeout(function () {
        if (document.visibilityState === 'visible' && Sesi.boot) API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
          if (hashData(b.badge) !== hashData(Sesi.boot.badge) || hashData(b.menu) !== hashData(Sesi.boot.menu)) { Sesi.terapkanBoot(b); App.gambarMenu(); }
        }).catch(function () { });
        cek();
      }, jeda2);
    };
    cek();
    var niat = {};
    ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#/"],[data-pf]'); if (!a || !Sesi.boot) return;
        var href = a.getAttribute('data-pf') || a.getAttribute('href'), r = href.slice(2).split('?'), jalur = r[0].split('/'), id = jalur[0], d = Halaman[id];
        if (!d || !d.muat || Date.now() - (niat[href] || 0) < 30000) return;
        niat[href] = Date.now(); Data.prefetch(d.muat({}, jalur.slice(1)), true);
      }, { passive: true });
    });
  },
  prefetchPeran: function () {
    if (!Sesi.boot || !Sesi.pt) return;
    Data.prefetch(Sesi.boot.menu.slice(0, 12).reduce(function (a, m) { var d = Halaman[m.id]; return d && d.muat ? a.concat(d.muat({}, [])) : a; }, []));
  },
  segarkanBoot: function () { return API.panggil('auth.boot', { _fresh: true }, { diam: true }).then(function (b) { Sesi.terapkanBoot(b); App.gambarMenu(); App.isiPemilih(); }); },

  /* ---------- halaman publik (verifikasi QR) ---------- */
  halamanPublik: function () {
    var k = Router.urai().q.k || '';
    $('#root').innerHTML = '<div class="verif"><div class="logo" style="margin-bottom:20px"><div class="logo-ikon">' + ikon('helm') + '</div><div><b>Bayar Proyek</b><small class="redup">Verifikasi Dokumen Pembayaran</small></div></div><div class="kartu kartu-isi" id="hasilVerif"><div class="kerangka-muat"><div></div></div></div>' +
      '<p class="redup kecil tengah" style="margin-top:16px"><a href="#/">Masuk ke aplikasi</a></p></div><div id="toast"></div>';
    if (!k) { $('#hasilVerif').innerHTML = UI.kosong('Kode verifikasi tidak ada', 'Pindai QR pada tanda terima.'); return; }
    T('dokumen.verifikasi', { kode: k }).then(function (d) {
      if (d.ttd) {
        $('#hasilVerif').innerHTML = (d.sah ? '<div class="cap-sah ya">' + ikon('cekBulat') + '<div><b style="font-size:18px">Tanda tangan SAH</b><div>Persetujuan ini benar tercatat di aplikasi Bayar Proyek.</div></div></div>'
          : '<div class="cap-sah tidak">' + ikon('awas') + '<div><b style="font-size:18px">Tanda tangan TIDAK SAH</b><div>' + F.esc(d.pesan || 'Pengajuan dibatalkan.') + '</div></div></div>') +
          (d.nama ? '<dl class="dl" style="margin-top:18px"><dt>Ditandatangani oleh</dt><dd><b>' + F.esc(d.nama) + '</b></dd><dt>Jabatan</dt><dd>' + F.esc(d.jabatan) + '</dd><dt>Waktu</dt><dd>' + F.esc(String(d.waktu).slice(0, 16)) + (d.darurat ? ' (mode darurat)' : '') + '</dd><dt>Perusahaan</dt><dd>' + F.esc(d.perusahaan || '') + '</dd><dt>No. pengajuan</dt><dd>' + F.esc(d.no_pengajuan || '') + '</dd>' + (d.penerima ? '<dt>Subkontraktor</dt><dd>' + F.esc(d.penerima) + '</dd>' : '') + '<dt>Nilai diajukan (bruto)</dt><dd>' + F.rp(d.nilai) + '</dd><dt>Status pengajuan</dt><dd>' + F.esc(d.status || '') + '</dd></dl>' : '');
        return;
      }
      $('#hasilVerif').innerHTML = (d.sah ? '<div class="cap-sah ya">' + ikon('cekBulat') + '<div><b style="font-size:18px">Dokumen SAH</b><div>Diterbitkan oleh aplikasi Bayar Proyek dan tidak diubah.</div></div></div>'
        : '<div class="cap-sah tidak">' + ikon('awas') + '<div><b style="font-size:18px">Dokumen TIDAK SAH</b><div>' + F.esc(d.pesan || 'Dokumen dibatalkan.') + '</div></div></div>') +
        (d.no_dok ? '<dl class="dl" style="margin-top:18px"><dt>Penerbit</dt><dd>' + F.esc(d.perusahaan) + '</dd><dt>No. dokumen</dt><dd>' + F.esc(d.no_dok) + '</dd><dt>No. tanda terima</dt><dd>' + F.esc(d.no_tt) + '</dd><dt>No. pengajuan</dt><dd>' + F.esc(d.no_pengajuan) + '</dd><dt>Jenis</dt><dd>' + F.esc(d.jenis) + '</dd><dt>Penerima</dt><dd>' + F.esc(d.penerima) + '</dd><dt>Nilai ditransfer</dt><dd><b>' + F.rp(d.nilai) + '</b></dd><dt>Tanggal transfer</dt><dd>' + F.tgl(d.tgl_transfer) + '</dd><dt>Terbit</dt><dd>' + F.tgl(d.terbit) + '</dd></dl>' : '');
    }).catch(function (er) { $('#hasilVerif').innerHTML = '<div class="catatan-box bahaya">' + F.esc(er.message) + '</div>'; });
  }
};

/* PWA: service worker + tombol pasang */
/* Service worker + muat ulang otomatis sekali saat versi baru mengambil alih (tidak perlu tutup-buka aplikasi setelah update) */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  var punyaSwLama = !!navigator.serviceWorker.controller, sudahMuatUlang = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (!punyaSwLama || sudahMuatUlang) return; sudahMuatUlang = true; location.reload(); });
  window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').then(function (reg) { reg.update().catch(function () { }); }).catch(function () { }); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.update().catch(function () { }); }); });
}
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); App.pasang = e; });
document.addEventListener('DOMContentLoaded', App.mulai);
