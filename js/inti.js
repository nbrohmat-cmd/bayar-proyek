/* inti.js — mesin klien: format angka/tanggal, klien API (POST text/plain tanpa preflight, ulang otomatis untuk baca),
   lapisan data SWR + dedupe + batch per tik + prefetch + sessionStorage, sesi & boot, router instan, dan komponen UI. */
'use strict';
var CFG = window.CONFIG || {};

/* ===================== Format ===================== */
var F = {
  esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
  ang: function (n, d) { n = Number(n) || 0; d = d == null ? 0 : d; var s = Math.abs(n).toFixed(d).split('.'); return (n < 0 && Math.abs(n) >= Math.pow(10, -d) / 2 ? '-' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (s[1] && /[1-9]/.test(s[1]) ? ',' + s[1] : (d && s[1] ? ',' + s[1] : '')); },
  angP: function (n, d) { n = Number(n) || 0; var s = n.toFixed(d == null ? 2 : d); if (s.indexOf('.') > -1) s = s.replace(/\.?0+$/, ''); var b = s.split('.'); return b[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (b[1] ? ',' + b[1] : ''); },
  rp: function (n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
  rpS: function (n) { n = Number(n) || 0; var a = Math.abs(n); if (a >= 1e9) return 'Rp ' + F.angP(n / 1e9, 2) + ' M'; if (a >= 1e6) return 'Rp ' + F.angP(n / 1e6, 1) + ' Jt'; if (a >= 1e3) return 'Rp ' + F.angP(n / 1e3, 0) + ' Rb'; return F.rp(n); },
  pct: function (n, d) { return (Number(n) || 0).toFixed(d == null ? 2 : d).replace('.', ',') + '%'; },
  BLN: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  tgl: function (s) { if (!s) return '-'; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/); if (!m) return F.esc(s); return m[3] + ' ' + F.BLN[+m[2] - 1] + ' ' + m[1] + (m[4] ? ', ' + m[4] : ''); },
  tglP: function (s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + ' ' + F.BLN[+m[2] - 1] : '-'; },
  hariIni: function () { var d = new Date(Date.now() + 7 * 3600000); return d.toISOString().slice(0, 10); },
  tambahHari: function (ymd, n) { var d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); },
  inisial: function (s) { return String(s || '?').replace(/^(PT|CV|UD)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(); },
  angka: function (v) { if (typeof v === 'number') return v; var s = String(v == null ? '' : v).trim(); if (!s) return 0; if (/,\d{1,6}$/.test(s) || /\.\d{3}(\.|$)/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); return Number(s) || 0; }
};
function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function hashData(d) { var s = JSON.stringify(d), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }

/* ===================== Bilah muat ===================== */
var Muat = { n: 0, el: null,
  mulai: function () { this.el = this.el || $('#muat'); if (this.n++ === 0 && this.el) { this.el.className = ''; void this.el.offsetWidth; this.el.className = 'jalan'; } },
  selesai: function () { if (--this.n <= 0) { this.n = 0; if (this.el) this.el.className = 'selesai'; } } };

/* ===================== API ===================== */
var BACA = {};
function aksiBaca(daftar) { daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; }); }
aksiBaca('auth.konfig auth.boot dash.data kontrak.list kontrak.detail progres.periode progres.rekap pengajuan.list pengajuan.detail pengajuan.pratinjau persetujuan.list ' +
  'harian.pekerja harian.absensi harian.list harian.detail harian.pratinjau laporan.data master.data admin.data pengaturan.data dokumen.list dokumen.ambil dokumen.verifikasi pengajuan.cetak ' +
  'notif.antrean migrasi.pindai migrasi.daftarSheet');
function ApiError(code, message, fields) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; }
ApiError.prototype = Object.create(Error.prototype);

var API = {
  token: '', putus: false, lastMs: 0, versiServer: '',
  panggil: function (action, payload, o) {
    o = o || {};
    var self = this, req = { action: action, token: this.token, payload: payload || {} };
    if (o.sesudah) req.payload._sesudah = o.sesudah;
    if (!o.diam) Muat.mulai();
    return this._kirim(req, o, 0).then(function (res) {
      if (!o.diam) Muat.selesai();
      if (res.tokenBaru) { self.token = res.tokenBaru; Sesi.simpanToken(res.tokenBaru); }
      if (res.ms != null) self.lastMs = res.ms;
      if (res.v) { self.versiServer = res.v; if (window.App && App.cekVersi) App.cekVersi(res.v); }
      if (res.nq > 0) kurasNotif();
      if (!res.ok) {
        var er = res.error || {};
        if (er.code === 'AUTH_REQUIRED' && action.indexOf('auth.') !== 0) Sesi.berakhir(er.message);
        throw new ApiError(er.code, er.message, er.fields);
      }
      if (!BACA[action] && action !== 'batch' && !o.bukanTulis) Data.setelahTulis(o.sesudah, res.sesudah);
      return o.lengkap ? res : res.data;
    }, function (err) {
      if (!o.diam) Muat.selesai();
      throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
    });
  },
  _kirim: function (req, o, coba) {
    var self = this, ctrl = window.AbortController ? new AbortController() : null;
    if (!CFG.GAS_API_URL || /GANTI|TEMPEL/.test(CFG.GAS_API_URL)) return Promise.reject(new ApiError('CONFIG', 'Konfigurasi belum lengkap: isi GAS_API_URL di js/config.js.'));
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
    var bolehUlang = BACA[req.action] || req.action === 'batch';
    return fetch(CFG.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Server membalas tidak valid. Periksa URL /exec dan akses "Siapa saja".'); } })
      .then(function (res) {
        self.setPutus(false);
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2) return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        self.setPutus(true);
        throw new ApiError('JARINGAN', err && err.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : (err && /tidak valid/.test(err.message) ? err.message : 'Tidak dapat terhubung ke server. Periksa internet.'));
      });
  },
  setPutus: function (v) { if (this.putus === v) return; this.putus = v; var e = $('#offline'); if (e) e.hidden = !v; },
  hangatkan: function (lingkup) {
    try { var k = 'warm_' + lingkup, t = +sessionStorage.getItem(k) || 0; if (Date.now() - t < 240000 || !CFG.GAS_API_URL) return;
      sessionStorage.setItem(k, Date.now()); fetch(CFG.GAS_API_URL + '?w=' + lingkup, { mode: 'no-cors' }).catch(function () { }); } catch (e) { }
  }
};
/* Kuras antrean notifikasi di latar. Bukan perubahan data yang dilihat pengguna, jadi cache halaman TIDAK dibuang
   (v1.5.x membuang semua cache di sini sehingga setiap menu memuat ulang setelah ada notifikasi). */
var kurasNotif = debounce(function () { API.panggil('notif.kuras', {}, { diam: true, bukanTulis: true }).then(function (r) { if (r && r.pdf) Data.tandaiBasi(); }).catch(function () { }); }, 600);

/* ===================== Lapisan data (SWR + batch + prefetch) ===================== */
var Data = {
  c: {}, inflight: {}, epoch: 0, dipakai: {}, antre: null, SEGAR: 30000,
  kunci: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
  ambil: function (a, p, o) {
    o = o || {}; var k = this.kunci(a, p), e = this.c[k], segar = o.ttl == null ? this.SEGAR : o.ttl;
    this.dipakai[k] = Date.now(); Router.dipakaiKini[k] = 1;
    if (e && !o.paksa && !e.tulis) { if (e.basi || Date.now() - e.t > segar) this._jaringan(a, p, k, true); return Promise.resolve(e.d); }
    if (this.inflight[k]) this.inflight[k].ditunggu = true;      // halaman menunggu hasil ini: tidak perlu render ulang diam-diam
    return this._jaringan(a, p, k, false);
  },
  _jaringan: function (a, p, k, latar) {
    var self = this, ep = this.epoch;
    if (this.inflight[k]) return this.inflight[k];
    var pr = this._antre(a, p, latar).then(function (d) {
      delete self.inflight[k];
      if (ep !== self.epoch && latar) return d;
      var lama = self.c[k], h = hashData(d);
      self.c[k] = { d: d, t: Date.now(), h: h };
      self.simpanSesi();
      if (latar && !pr.ditunggu && lama && lama.h !== h && Router.dipakaiKini[k]) Router.segarkanDiam();   // hanya bila data halaman yang sedang tampil berubah
      return d;
    }, function (er) { delete self.inflight[k]; if (latar) return null; throw er; });
    this.inflight[k] = pr; return pr;
  },
  _antre: function (a, p, diam) {
    var self = this;
    return new Promise(function (ok, gagal) {
      if (!self.antre) { self.antre = []; setTimeout(function () { self._kirimAntre(); }, 0); }
      self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
    });
  },
  _kirimAntre: function () {
    var q = this.antre; this.antre = null;
    while (q && q.length) {
      var paket = q.splice(0, 10);
      if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); continue; }
      (function (paket) {
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) })
          .then(function (hasil) {
            paket.forEach(function (j, i) {
              var r = hasil[i] || {};
              if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.simpanToken(r.tokenBaru); }
              if (r.ok) j.ok(r.data);
              else { if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message); j.gagal(new ApiError((r.error || {}).code, (r.error || {}).message, (r.error || {}).fields)); }
            });
          }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(paket);
    }
  },
  setelahTulis: function (minta, hasil) {
    this.epoch++; var c = this.c, self = this;
    Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
    (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q) self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) }; });
    this.segarkanTerakhir();
  },
  /* Segarkan di latar menu yang baru DIBUKA pengguna (maks. 8, 1 batch) agar saat dibuka lagi langsung tampil tanpa loading.
     Ditunda 250 ms: beberapa simpan beruntun (mis. 3 foto) cukup 1 kali, dan data halaman yang sedang dimuat ulang tidak diambil dua kali. */
  segarkanTerakhir: debounce(function () {
    var c = Data.c, pakai = Data.dipakai, kini = Date.now(), lewati = /^(dokumen\.ambil|dokumen\.verifikasi|pengajuan\.cetak|pengajuan\.pratinjau|harian\.pratinjau|migrasi\.|notif\.antrean|auth\.konfig)/;
    Object.keys(c).filter(function (k) { return c[k].tulis && !Data.inflight[k] && kini - (pakai[k] || 0) < 900000 && !lewati.test(k); })
      .sort(function (a, b) { return pakai[b] - pakai[a]; }).slice(0, 8)
      .forEach(function (k) { var i = k.indexOf('|'), p; try { p = JSON.parse(k.slice(i + 1)); } catch (e) { return; } Data._jaringan(k.slice(0, i), p, k, true).catch(function () { }); });
  }, 250),
  /* Tandai basi tanpa memaksa menunggu: tampil dari cache, disegarkan di latar */
  tandaiBasi: function () { var c = this.c; Object.keys(c).forEach(function (k) { c[k].basi = true; }); },
  hapusSemua: function () { this.c = {}; this.inflight = {}; this.epoch++; try { sessionStorage.removeItem('swr_' + Sesi.uid()); } catch (e) { } },
  prefetch: function (daftar, segera) {
    var self = this, f = function () { daftar.forEach(function (x) { var k = self.kunci(x[0], x[1]); if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true).catch(function () { }); }); };
    if (segera) f(); else if (window.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 900);
  },
  simpanSesi: debounce(function () { try { var o = {}; Object.keys(Data.c).filter(function (k) { return !Data.c[k].tulis && k.indexOf('dokumen.ambil') !== 0; }).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) { o[k] = Data.c[k]; }); sessionStorage.setItem('swr_' + Sesi.uid(), JSON.stringify(o)); } catch (e) { } }, 1200),
  pulihkanSesi: function () { try { var o = JSON.parse(sessionStorage.getItem('swr_' + Sesi.uid()) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; }); } catch (e) { } }
};
/* Payload dengan lingkup perusahaan & proyek aktif */
/* pt (opsional): perusahaan pemilik data yang sedang diubah; dipakai saat navbar memilih "Semua perusahaan" */
function L(o, pt) { var x = { _pt: (Sesi.semua() && pt) ? String(pt) : (Sesi.pt || '') }; if (Sesi.pr) x._pr = Sesi.pr; for (var k in o) x[k] = o[k]; return x; }
function Q(a, p, o) { return Data.ambil(a, p, o); }
function T(a, p, o) { return API.panggil(a, p, o); }

/* ===================== Sesi ===================== */
var Sesi = {
  boot: null, me: null, pt: '', pr: '',
  uid: function () { return (this.me && this.me.id) || 'anon'; },
  tokenTersimpan: function () { try { return localStorage.getItem('bp_token') || ''; } catch (e) { return ''; } },
  simpanToken: function (t) { try { localStorage.setItem('bp_token', t); } catch (e) { } },
  simpan: function (token, me) { API.token = token; this.me = me; this.simpanToken(token); try { localStorage.setItem('bp_me', JSON.stringify(me)); } catch (e) { } },
  pulihkan: function () { API.token = this.tokenTersimpan(); try { this.me = JSON.parse(localStorage.getItem('bp_me') || 'null'); } catch (e) { this.me = null; } return !!(API.token && this.me); },
  bootTersimpan: function () { try { return JSON.parse(sessionStorage.getItem('boot_' + this.uid()) || 'null'); } catch (e) { return null; } },
  terapkanBoot: function (b) {
    this.boot = b; this.me = b.me;
    try { sessionStorage.setItem('boot_' + this.uid(), JSON.stringify(b)); localStorage.setItem('bp_me', JSON.stringify(b.me)); } catch (e) { }
    var simpanPt = localStorage.getItem('bp_pt_' + this.uid()) || '', simpanPr = localStorage.getItem('bp_pr_' + this.uid()) || '';
    var ids = b.perusahaan.map(function (x) { return x.id; });
    this.pt = ids.indexOf(simpanPt) > -1 || (simpanPt === '@semua' && ids.length > 1) ? simpanPt : (ids[0] || '');
    var prs = this.proyekPt().map(function (x) { return x.id; });
    this.pr = simpanPr === '' || prs.indexOf(simpanPr) > -1 ? simpanPr : '';
  },
  muatBoot: function () { return T('auth.boot', {}).then(function (b) { Sesi.terapkanBoot(b); return b; }); },
  pilih: function (pt, pr) {
    this.pt = pt; this.pr = pr || '';
    try { localStorage.setItem('bp_pt_' + this.uid(), this.pt); localStorage.setItem('bp_pr_' + this.uid(), this.pr); } catch (e) { }
  },
  punya: function (peran) { var p = (this.me && this.me.peran) || []; return peran.split(' ').some(function (x) { return p.indexOf(x) > -1; }); },
  hapus: function () {
    Data.hapusSemua();
    try { sessionStorage.removeItem('boot_' + this.uid()); localStorage.removeItem('bp_token'); localStorage.removeItem('bp_me'); } catch (e) { }
    API.token = ''; this.boot = null; this.me = null;
  },
  berakhir: function (pesan) { if (!this.me) return; this.hapus(); Toast.tampil(pesan || 'Sesi berakhir. Silakan masuk lagi.', 'galat'); App.layarMasuk(); },
  semua: function () { return this.pt === '@semua'; },
  /* Menambah data baru butuh satu perusahaan; saat "Semua perusahaan" minta pengguna memilih dulu */
  perluPt: function () { if (!this.semua()) return true; Toast.tampil('Pilih satu perusahaan dulu di bagian atas untuk menambah data baru.', 'galat'); var s = document.getElementById('pilihPt'); if (s) s.focus(); return false; },
  /* Nama perusahaan kecil di bawah baris tabel, hanya saat "Semua perusahaan" */
  labelPt: function (nama) { return this.semua() && nama ? '<div class="redup kecil">🏢 ' + F.esc(nama) + '</div>' : ''; },
  namaPt: function (id) { if (!id && this.semua()) return 'Semua perusahaan'; var p = (this.boot && this.boot.perusahaan || []).filter(function (x) { return x.id === (id || Sesi.pt); })[0]; return p ? p.nama : ''; },
  namaPr: function (id) { var p = (this.boot && this.boot.proyek || []).filter(function (x) { return x.id === (id || Sesi.pr); })[0]; return p ? p.nama : ''; },
  proyekPt: function () { return (this.boot && this.boot.proyek || []).filter(function (x) { return Sesi.semua() || x.id_perusahaan === Sesi.pt; }); }
};

/* ===================== Router ===================== */
var Halaman = {}, HST = {};
var Router = {
  seq: 0, kini: null, tSkel: null,
  daftar: function (id, def) { Halaman[id] = def; },
  urai: function () {
    var h = location.hash.replace(/^#\/?/, ''), bag = h.split('?'), jalur = bag[0].split('/').filter(String), q = {};
    (bag[1] || '').split('&').forEach(function (x) { if (!x) return; var kv = x.split('='); q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' ')); });
    return { id: jalur[0] || 'dashboard', prm: jalur.slice(1), q: q };
  },
  ke: function (hash) { if (location.hash === hash) Router.tampilkan(); else location.hash = hash; },
  bolehMenu: function (id) { var m = (Sesi.boot && Sesi.boot.menu) || []; return Halaman[id] && (Halaman[id].bebas || m.some(function (x) { return x.id === (Halaman[id].menu || id); })); },
  tampilkan: function (opsi) {
    opsi = opsi || {};
    var r = this.urai(), def = Halaman[r.id], isi = $('#isi'), self = this, seq = ++this.seq;
    if (!def || !this.bolehMenu(r.id)) { def = Halaman.dashboard; r = { id: 'dashboard', prm: [], q: {} }; if (location.hash && location.hash !== '#/dashboard') history.replaceState(null, '', '#/dashboard'); }
    this.kini = r; this.tahan = null; this.dipakaiKini = {};
    App.tandaiMenu(def.menu || r.id);
    var el = document.createElement('div'); el.className = 'isi-hal';
    var ctx = { el: el, q: r.q, prm: r.prm, id: r.id, aksiFn: {},
      basi: function () { return seq !== self.seq; },
      aksi: function (nama, fn) { this.aksiFn[nama] = fn; },
      nanti: function (fn) { setTimeout(function () { if (!ctx.basi()) fn(); }, 0); },
      judul: function (j, sub) { App.judul(j, sub); } };
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-aksi]'); if (!t || !el.contains(t)) return;
      var fn = ctx.aksiFn[t.getAttribute('data-aksi')]; if (fn) { e.preventDefault(); fn(t, e); }
    });
    el.addEventListener('change', function (e) { var t = e.target.closest('[data-ubah]'); if (t) { var fn = ctx.aksiFn[t.getAttribute('data-ubah')]; if (fn) fn(t, e); } });
    el.addEventListener('input', function (e) { var t = e.target.closest('[data-ketik]'); if (t) { var fn = ctx.aksiFn[t.getAttribute('data-ketik')]; if (fn) fn(t, e); } });
    clearTimeout(this.tSkel);
    var lama = isi.firstElementChild;
    if (opsi.diam && lama) { } else if (opsi.redup && lama) lama.classList.add('redup-muat');
    else this.tSkel = setTimeout(function () { if (seq === self.seq) isi.innerHTML = '<div class="isi-hal"><div class="kerangka-muat"><div></div><div style="height:240px"></div><div></div></div></div>'; }, 90);
    App.judul(def.judul || '', Sesi.namaPt());
    var gulir = opsi.diam ? window.scrollY : 0;
    Promise.resolve().then(function () { return def.render(ctx); }).then(function () {
      if (ctx.basi()) return;
      clearTimeout(self.tSkel);
      if (opsi.diam) el.style.animation = 'none';
      isi.innerHTML = ''; isi.appendChild(el);
      window.scrollTo(0, gulir);
    }, function (er) {
      if (ctx.basi()) return;
      clearTimeout(self.tSkel);
      isi.innerHTML = '<div class="isi-hal"><div class="kartu kartu-isi"><div class="kosong">' + ikon('awas') + '<b>Gagal memuat</b><span>' + F.esc(er.message || er) + '</span><button class="btn" onclick="Router.tampilkan()">' + ikon('segarkan', 's') + ' Coba lagi</button></div></div></div>';
    });
  },
  /* Halaman boleh menahan render ulang diam-diam (mis. ada isian belum disimpan atau foto sedang diunggah) */
  tahan: null,
  dipakaiKini: {},          // kunci data yang dibaca halaman yang sedang tampil
  segarkanDiam: debounce(function () { if (Sesi.boot && !$('.lapis') && !(Router.tahan && Router.tahan())) Router.tampilkan({ diam: true }); }, 120),
  muatUlang: function () { Router.tampilkan({ redup: true }); }
};
/* Kembali ke tab aplikasi setelah > 20 detik: data ditandai basi lalu halaman disegarkan diam-diam
   (mis. Cost Control membiarkan aplikasi terbuka, lalu Manager meneruskan pengajuan). */
(function () { var tSembunyi = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { tSembunyi = Date.now(); return; }
    if (Sesi.boot && tSembunyi && Date.now() - tSembunyi > 20000) { Data.tandaiBasi(); Router.segarkanDiam(); }
  });
})();
window.addEventListener('hashchange', function () { if (Sesi.boot || Router.urai().id === 'verifikasi') App.rute(); });

/* ===================== UI: toast, modal, form ===================== */
var Toast = {
  tampil: function (pesan, jenis, ms) {
    var w = $('#toast'), t = document.createElement('div'); t.className = 'toast ' + (jenis || '');
    t.innerHTML = ikon(jenis === 'galat' ? 'awas' : jenis === 'ok' ? 'cekBulat' : 'info', 's') + '<span></span>'; t.querySelector('span').textContent = pesan;
    w.appendChild(t); setTimeout(function () { t.remove(); }, ms || (jenis === 'galat' ? 5000 : 2600));
  },
  galat: function (er) { Toast.tampil((er && er.message) || String(er), 'galat'); }
};
var Modal = {
  buka: function (o) {
    var l = document.createElement('div'); l.className = 'lapis';
    l.innerHTML = '<div class="modal' + (o.lebar ? ' lebar' : '') + '" role="dialog" aria-modal="true"><div class="modal-kepala"><h3></h3><button class="tutup" aria-label="Tutup">' + ikon('silang') + '</button></div><div class="modal-isi"></div>' + (o.kaki === false ? '' : '<div class="modal-kaki"></div>') + '</div>';
    $('h3', l).textContent = o.judul || ''; $('.modal-isi', l).innerHTML = o.isi || '';
    var m = { el: l, isi: $('.modal-isi', l), tutup: function () { l.remove(); document.removeEventListener('keydown', esc); if (o.saatTutup) o.saatTutup(); } };
    var esc = function (e) { if (e.key === 'Escape') m.tutup(); };
    document.addEventListener('keydown', esc);
    $('.tutup', l).onclick = m.tutup;
    l.addEventListener('mousedown', function (e) { if (e.target === l) m.tutup(); });
    var kaki = $('.modal-kaki', l);
    (o.tombol || []).forEach(function (b) {
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn ' + (b.kelas || ''); btn.innerHTML = b.label;
      btn.onclick = function () {
        if (!b.fn) return m.tutup();
        var hasil = b.fn(m, btn);
        if (hasil && hasil.then) { btn.classList.add('sibuk'); hasil.then(function (x) { btn.classList.remove('sibuk'); if (x !== false) m.tutup(); }, function (er) { btn.classList.remove('sibuk'); Form.galat(m.isi, er); }); }
        else if (hasil !== false) m.tutup();
      };
      kaki.appendChild(btn);
    });
    document.body.appendChild(l);
    var f = $('input:not([type=hidden]),select,textarea', m.isi); if (f && !o.tanpaFokus) setTimeout(function () { f.focus(); }, 50);
    if (o.siap) o.siap(m);
    return m;
  },
  konfirmasi: function (judul, pesan, label, kelas) {
    return new Promise(function (ok) {
      Modal.buka({ judul: judul, isi: '<p style="margin:0">' + pesan + '</p>', saatTutup: function () { ok(false); },
        tombol: [{ label: 'Batal' }, { label: label || 'Ya, lanjutkan', kelas: kelas || 'utama', fn: function (m) { m.el.remove(); ok(true); return false; } }] });
    });
  },
  form: function (o) {
    return Modal.buka({ judul: o.judul, lebar: o.lebar, isi: '<form class="form" onsubmit="return false">' + o.isi + '<div class="galat-umum"></div></form>', siap: o.siap,
      tombol: [{ label: 'Batal' }, { label: o.label || 'Simpan', kelas: o.kelas || 'utama', fn: function (m) { var d = Form.baca(m.isi); Form.bersih(m.isi); return o.kirim(d, m); } }] });
  }
};
var Form = {
  baca: function (root) {
    var d = {};
    $$('[name]', root).forEach(function (el) {
      var n = el.name;
      if (el.type === 'checkbox') { if (el.hasAttribute('data-multi')) { d[n] = d[n] || []; if (el.checked) d[n].push(el.value); } else d[n] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) d[n] = el.value; }
      else d[n] = el.getAttribute('data-angka') != null ? F.angka(el.value) : el.value.trim();
    });
    return d;
  },
  bersih: function (root) { $$('.galat', root).forEach(function (e) { e.remove(); }); $$('.salah', root).forEach(function (e) { e.classList.remove('salah'); }); var g = $('.galat-umum', root); if (g) g.innerHTML = ''; },
  galat: function (root, er) {
    var umum = $('.galat-umum', root), ada = false;
    if (er && er.fields) Object.keys(er.fields).forEach(function (k) {
      var el = $('[name="' + k + '"]', root); if (!el) return; ada = true; el.classList.add('salah');
      var s = document.createElement('span'); s.className = 'galat'; s.textContent = er.fields[k]; el.parentNode.appendChild(s);
    });
    if (umum) umum.innerHTML = '<div class="catatan-box bahaya">' + ikon('awas', 's') + '<span>' + F.esc(er.message || er) + '</span></div>';
    else Toast.galat(er);
  },
  f: function (o) {   // satu field: {n, l, t, v, w(ajib), op(sions), ph, help, penuh, angka, attr}
    var v = o.v == null ? '' : o.v, id = 'f_' + o.n + '_' + Math.random().toString(36).slice(2, 7), inp;
    if (o.t === 'select') inp = '<select id="' + id + '" name="' + o.n + '"' + (o.attr || '') + '>' + (o.op || []).map(function (x) { var val = Array.isArray(x) ? x[0] : x, lbl = Array.isArray(x) ? x[1] : x; return '<option value="' + F.esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + F.esc(lbl) + '</option>'; }).join('') + '</select>';
    else if (o.t === 'textarea') inp = '<textarea id="' + id + '" name="' + o.n + '" placeholder="' + F.esc(o.ph || '') + '"' + (o.attr || '') + '>' + F.esc(v) + '</textarea>';
    else if (o.t === 'cek') return '<label class="cek' + (o.penuh ? ' field penuh' : '') + '"><input type="checkbox" name="' + o.n + '"' + (v ? ' checked' : '') + (o.attr || '') + '> ' + F.esc(o.l) + '</label>';
    else inp = '<input id="' + id + '" name="' + o.n + '" type="' + (o.t || 'text') + '" value="' + F.esc(v) + '" placeholder="' + F.esc(o.ph || '') + '"' + (o.angka ? ' data-angka inputmode="decimal"' : '') + (o.attr || '') + '>';
    return '<div class="field' + (o.penuh ? ' penuh' : '') + '"><label for="' + id + '">' + F.esc(o.l) + (o.w ? ' <span class="wajib">*</span>' : '') + '</label>' + inp + (o.help ? '<small>' + o.help + '</small>' : '') + '</div>';
  }
};

/* ===================== Komponen tampilan ===================== */
var UI = {
  WARNA_STATUS: { DIAJUKAN: 'kuning', DIPERIKSA_MANAGER: 'kuning', DIPERIKSA_CC: 'kuning', DISETUJUI: 'biru', DIBAYAR: 'hijau', DOKUMEN_TERBIT: 'hijau', DIKEMBALIKAN: 'merah', BATAL: '',
    DRAF: '', SIAP: 'biru', TERKUNCI: 'hijau', Lancar: 'hijau', Terlambat: 'kuning', aktif: 'hijau', selesai: 'biru', batal: '' },
  LABEL_PER: { DRAF: 'Draf', SIAP: 'Siap diajukan', DIAJUKAN: 'Diajukan', DIKEMBALIKAN: 'Dikembalikan', TERKUNCI: 'Terkunci' },
  status: function (s, label) { var lbl = label || (Sesi.boot && Sesi.boot.statusLabel[s]) || UI.LABEL_PER[s] || s; return '<span class="pill dot ' + (UI.WARNA_STATUS[s] || '') + '">' + F.esc(lbl) + '</span>'; },
  statusPer: function (s) { return UI.status(s, UI.LABEL_PER[s]); },
  bilah: function (p, kls) { return '<div class="bilah"><i class="' + (kls || '') + '" style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>'; },
  kosong: function (judul, ket, tombol) { return '<div class="kosong">' + ikon('dokumen') + '<b>' + F.esc(judul) + '</b>' + (ket ? '<span>' + ket + '</span>' : '') + (tombol || '') + '</div>'; },
  kartu: function (judul, sub, isi, aksi, kls) { return '<section class="kartu ' + (kls || '') + '"><div class="kartu-kepala"><div><h3>' + judul + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (aksi || '') + '</div>' + isi + '</section>'; },
  JENIS: { DP: 'Uang Muka', TERMIN: 'Termin', RETENSI: 'Pelepasan Retensi', HARIAN: 'Upah Harian' },
  /* Grafik batang SVG */
  batang: function (data, o) {
    o = o || {}; if (!data.length) return UI.kosong('Belum ada data');
    var W = 640, H = 230, pb = 34, pt = 30, maks = Math.max.apply(null, data.map(function (d) { return d.nilai; })) || 1, lebar = W / data.length, bw = Math.min(64, lebar * .5);
    var g = [0, .25, .5, .75, 1].map(function (f) { var y = pt + (H - pt - pb) * (1 - f); return '<line x1="0" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="#E2E8F0" stroke-dasharray="4 4"/>'; }).join('');
    var b = data.map(function (d, i) {
      var h = (H - pt - pb) * d.nilai / maks, x = i * lebar + (lebar - bw) / 2, y = H - pb - h, akhir = i === data.length - 1 && o.sorotAkhir;
      return '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(1, h) + '" rx="6" fill="' + (akhir ? '#F26B1D' : '#1B2A41') + '"><title>' + F.esc(d.ket || d.label) + ': ' + F.rp(d.nilai) + '</title></rect>' +
        '<text x="' + (x + bw / 2) + '" y="' + (y - 8) + '" text-anchor="middle" style="font-weight:600;fill:' + (akhir ? '#C2410C' : '#1E293B') + '">' + F.esc(F.rpS(d.nilai)) + '</text>' +
        '<text x="' + (x + bw / 2) + '" y="' + (H - 12) + '" text-anchor="middle"' + (akhir ? ' style="fill:#C2410C;font-weight:600"' : '') + '>' + F.esc(d.label) + '</text>';
    }).join('');
    return '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik batang">' + g + '<line x1="0" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '" stroke="#CBD5E1"/>' + b + '</svg></div>';
  },
  /* Kurva S: rencana vs realisasi (% kumulatif per minggu) */
  kurvaS: function (rencana, realisasi) {
    var n = Math.max(rencana.length, realisasi.length ? realisasi[realisasi.length - 1].m : 0, 4), W = 640, H = 260, pl = 40, pr = 12, pt = 14, pb = 32;
    var x = function (m) { return pl + (W - pl - pr) * m / n; }, y = function (p) { return pt + (H - pt - pb) * (1 - p / 100); };
    var g = [0, 25, 50, 75, 100].map(function (p) { return '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(p) + '" y2="' + y(p) + '" stroke="#E2E8F0" stroke-dasharray="4 4"/><text x="' + (pl - 8) + '" y="' + (y(p) + 4) + '" text-anchor="end">' + p + '%</text>'; }).join('');
    var step = Math.ceil(n / 12), sx = ''; for (var m = 0; m <= n; m += step) sx += '<text x="' + x(m) + '" y="' + (H - 10) + '" text-anchor="middle">' + (m ? 'M' + m : '0') + '</text>';
    var jalur = function (pts) { return pts.map(function (p, i) { return (i ? 'L' : 'M') + x(p.m).toFixed(1) + ' ' + y(p.p).toFixed(1); }).join(' '); };
    var ren = [{ m: 0, p: 0 }].concat(rencana.map(function (p, i) { return { m: i + 1, p: +p }; }));
    var rea = [{ m: 0, p: 0 }].concat(realisasi);
    var titik = realisasi.map(function (p) { return '<circle cx="' + x(p.m) + '" cy="' + y(p.p) + '" r="4" fill="#F26B1D" stroke="#fff" stroke-width="2"><title>Minggu ' + p.m + ': ' + F.pct(p.p) + '</title></circle>'; }).join('');
    return '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Kurva S">' + g + sx +
      (rencana.length ? '<path d="' + jalur(ren) + '" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="6 5"/>' : '') +
      '<path d="' + jalur(rea) + '" fill="none" stroke="#F26B1D" stroke-width="3"/>' + titik + '</svg></div>' +
      '<div class="legenda"><span><i style="background:#94A3B8"></i>Rencana</span><span><i style="background:#F26B1D"></i>Realisasi</span></div>';
  }
};

/* ===================== Berkas: baca Excel/CSV, ekspor, kompres foto ===================== */
var Berkas = {
  muatXlsx: function () {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (Berkas._p) return Berkas._p;
    Berkas._p = new Promise(function (ok, gagal) { var s = document.createElement('script'); s.src = 'js/vendor/xlsx.mini.min.js'; s.onload = function () { ok(window.XLSX); }; s.onerror = function () { Berkas._p = null; gagal(new Error('Gagal memuat pembaca Excel.')); }; document.head.appendChild(s); });
    return Berkas._p;
  },
  pilih: function (accept) {
    return new Promise(function (ok) { var i = document.createElement('input'); i.type = 'file'; i.accept = accept || '.xlsx,.xls,.csv'; i.onchange = function () { ok(i.files[0] || null); }; i.click(); });
  },
  pilihBanyak: function (accept) {
    return new Promise(function (ok) { var i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = accept || 'image/*'; i.onchange = function () { ok(Array.prototype.slice.call(i.files || [])); }; i.click(); });
  },
  /* Jalankan daftar fungsi-promise dengan maks. n sekaligus */
  paralel: function (kerja, n) {
    var i = 0, jalan = function () { if (i >= kerja.length) return Promise.resolve(); var f = kerja[i++]; return Promise.resolve().then(f).catch(function () { }).then(jalan); };
    var p = []; for (var j = 0; j < Math.min(n, kerja.length); j++) p.push(jalan()); return Promise.all(p);
  },
  /* Pratinjau lokal foto yang baru diunggah (Drive butuh beberapa detik untuk membuat thumbnail) */
  lokal: {},
  bacaTabel: function (file) {
    return Berkas.muatXlsx().then(function (X) {
      return file.arrayBuffer().then(function (buf) {
        var wb = X.read(buf, { type: 'array' }), sh = wb.Sheets[wb.SheetNames[0]];
        return X.utils.sheet_to_json(sh, { header: 1, defval: '', raw: true });
      });
    });
  },
  base64: function (file) { return new Promise(function (ok, gagal) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = gagal; r.readAsDataURL(file); }); },
  /* Kompres → Blob JPEG. createImageBitmap mengurai gambar di luar thread utama (HP tidak tersendat). */
  kompresBlob: function (file, maks, kualitas) {
    maks = maks || 1280; kualitas = kualitas || .7;
    var gambar = function (src) {
      var s = Math.min(1, maks / Math.max(src.width, src.height)), c = document.createElement('canvas');
      c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
      if (src.close) src.close();
      return new Promise(function (ok, gagal) { c.toBlob(function (b) { b ? ok(b) : gagal(new Error('Gagal mengompres foto.')); }, 'image/jpeg', kualitas); });
    };
    var lewatImg = function () {
      return new Promise(function (ok, gagal) { var img = new Image(), url = URL.createObjectURL(file); img.onload = function () { URL.revokeObjectURL(url); ok(img); }; img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Berkas bukan gambar atau formatnya tidak didukung.')); }; img.src = url; }).then(gambar);
    };
    if (window.createImageBitmap) return createImageBitmap(file, { imageOrientation: 'from-image' }).then(gambar, lewatImg);
    return lewatImg();
  },
  keDataUrl: function (blob) { return new Promise(function (ok, gagal) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = gagal; r.readAsDataURL(blob); }); },
  kompres: function (file, maks, kualitas) {
    maks = maks || 1280; kualitas = kualitas || .72;
    return new Promise(function (ok, gagal) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, maks / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', kualitas));
      };
      img.onerror = function () { gagal(new Error('Berkas bukan gambar.')); };
      img.src = url;
    });
  },
  ekspor: function (nama, kepala, baris, judulSheet) {
    return Berkas.muatXlsx().then(function (X) {
      var ws = X.utils.aoa_to_sheet([kepala].concat(baris));
      ws['!cols'] = kepala.map(function (h, i) { var w = String(h).length; baris.slice(0, 200).forEach(function (r) { w = Math.max(w, String(r[i] == null ? '' : r[i]).length); }); return { wch: Math.min(48, w + 2) }; });
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, (judulSheet || 'Data').slice(0, 30)); X.writeFile(wb, nama);
    });
  },
  bukaPdf: function (b64, nama) {
    var bin = atob(b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' })), a = document.createElement('a');
    a.href = url; a.download = nama || 'dokumen.pdf'; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  },
  thumb: function (id, sz) { if (Berkas.lokal[id]) return Berkas.lokal[id]; return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (sz || 400); }
};
