/* Auth.gs — login email + kata sandi (dibuat Super Admin/Admin), login Google opsional (ID token diverifikasi server), akses darurat super admin, boot (1 panggilan
   untuk seluruh kerangka aplikasi), menu sesuai peran, dan pembacaan pengaturan (global + per perusahaan). */
var A = A || {};


var MENU = [
  { id: 'dashboard',   label: 'Dashboard',      ikon: 'dashboard', roles: null },
  { id: 'kontrak',     label: 'Kontrak',        ikon: 'kontrak',   roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'superadmin'] },
  { id: 'progres',     label: 'Progres',        ikon: 'progres',   roles: ['administrator', 'pelaksana', 'admin', 'manager', 'costcontrol', 'pimpinan', 'superadmin'] },
  { id: 'pengajuan',   label: 'Pengajuan',      ikon: 'pengajuan', roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'] },
  { id: 'persetujuan', label: 'Persetujuan',    ikon: 'setuju',    roles: ['administrator', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'] },
  { id: 'harian',      label: 'Pekerja Harian', ikon: 'pekerja',   roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'] },
  { id: 'absensi',     label: 'Absensi',        ikon: 'absensi',   roles: ['administrator', 'pelaksana', 'admin', 'superadmin'] },
  { id: 'laporan',     label: 'Laporan',        ikon: 'laporan',   roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'] },
  { id: 'dokumen',     label: 'Dokumen',        ikon: 'dokumen',   roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'] },
  { id: 'master',      label: 'Proyek & Subkon', ikon: 'master',   roles: ['administrator', 'admin', 'superadmin'] },
  { id: 'pengaturan',  label: 'Pengaturan',     ikon: 'pengaturan', roles: ['administrator', 'superadmin'] }
];

/* ---------- Pengaturan: bawaan ← global (sheet) ← per perusahaan (sheet) ---------- */
function pengaturan_(idPt) {
  var hasil = JSON.parse(JSON.stringify(PENGATURAN_BAWAAN));
  var rows = DB.all('Pengaturan');
  [ '', String(idPt || '') ].forEach(function (lingkup, i) {
    if (i === 1 && !lingkup) return;
    rows.forEach(function (r) {
      if (String(r.id_perusahaan || '') !== lingkup) return;
      var v = json2_(r.nilai, r.nilai);
      if (v === 'true') v = true; if (v === 'false') v = false;
      hasil[r.kunci] = (v && typeof v === 'object' && !Array.isArray(v) && hasil[r.kunci] && typeof hasil[r.kunci] === 'object') ? gabung_(hasil[r.kunci], v) : v;
    });
  });
  return hasil;
}
function gabung_(a, b) { var o = JSON.parse(JSON.stringify(a)); Object.keys(b).forEach(function (k) { o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object') ? gabung_(o[k], b[k]) : b[k]; }); return o; }

/* ---------- Konfigurasi publik untuk layar masuk ---------- */
A['auth.konfig'] = ({ publik: true, fn: function () {
  return { googleClientId: prop_('GOOGLE_CLIENT_ID'), loginSandi: true, app: APP_NAMA, versi: APP_VERSION, siap: !!prop_('SPREADSHEET_ID') };
} });

/* ---------- Masuk dengan Google ---------- */
A['auth.google'] = ({ publik: true, tulis: true, fn: function (ctx, p) {
  var cid = prop_('GOOGLE_CLIENT_ID');
  if (!cid) throw galat_('CONFIG', 'Login Google belum diaktifkan. Masuk dengan akses darurat lalu isi Client ID di Pengaturan.');
  if (!p.credential) throw galat_('VALIDATION', 'Token Google kosong.');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(p.credential), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw galat_('AUTH_REQUIRED', 'Token Google tidak valid atau kedaluwarsa. Coba lagi.');
  var info = JSON.parse(res.getContentText());
  if (info.aud !== cid) throw galat_('AUTH_REQUIRED', 'Token Google bukan untuk aplikasi ini.');
  if (String(info.email_verified) !== 'true') throw galat_('AUTH_REQUIRED', 'Email Google belum terverifikasi.');
  var email = String(info.email).toLowerCase();
  return kunci_(function () {
    var r = DB.by('Pengguna', 'email', email) || DB.all('Pengguna').filter(function (x) { return String(x.email).toLowerCase() === email; })[0];
    if (!r || !aktif_(r.aktif)) throw galat_('FORBIDDEN', 'Akun ' + email + ' belum terdaftar atau tidak aktif. Hubungi super admin.');
    DB.update('Pengguna', r.id, { login_terakhir: sekarang_(), nama: r.nama || info.name || email });
    catatLog_({ u: { email: email } }, 'LOGIN', 'google');
    return { token: buatToken_(r.id), me: { id: r.id, nama: r.nama, email: email } };
  });
} });

/* ---------- Akses darurat (super admin) ---------- */
A['auth.darurat'] = ({ publik: true, tulis: true, fn: function (ctx, p) {
  var c = CacheService.getScriptCache(), kGagal = 'gagal_darurat', gagal = +(c.get(kGagal) || 0);
  if (gagal >= 5) throw galat_('FORBIDDEN', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  var hash = prop_('DARURAT_HASH'), salt = prop_('APP_SALT');
  if (!hash) throw galat_('CONFIG', 'Akses darurat belum dibuat. Jalankan setup() di Apps Script.');
  if (String(p.username || '').trim().toLowerCase() !== 'darurat' || hashSandi_(salt, String(p.sandi || '')) !== hash) {
    c.put(kGagal, String(gagal + 1), 900);
    throw galat_('AUTH_REQUIRED', 'Nama pengguna atau kata sandi salah.');
  }
  c.remove(kGagal);
  catatLog_({ u: { email: 'darurat' } }, 'LOGIN', 'darurat');
  return { token: buatToken_('darurat'), me: { id: 'darurat', nama: 'Akses Darurat', email: 'darurat' } };
} });
/* ---------- Masuk dengan email + kata sandi (akun dibuat Super Admin / Admin) ---------- */
A['auth.masuk'] = ({ publik: true, tulis: true, fn: function (ctx, p) {
  var email = String(p.email || '').trim().toLowerCase(), sandi = String(p.sandi || '');
  if (!email || !sandi) throw galat_('VALIDATION', 'Isi email dan kata sandi.');
  var c = CacheService.getScriptCache(), kGagal = 'gagal_' + hashSandi_('', email).slice(0, 24), gagal = +(c.get(kGagal) || 0);
  if (gagal >= 5) throw galat_('FORBIDDEN', 'Terlalu banyak percobaan salah. Coba lagi 15 menit lagi.');
  var r = DB.all('Pengguna').filter(function (x) { return String(x.email).toLowerCase() === email; })[0];
  if (!r || !r.sandi_hash || !cocokSandi_(r, sandi)) {
    c.put(kGagal, String(gagal + 1), 900);
    if (r && !r.sandi_hash && aktif_(r.aktif)) throw galat_('AUTH_REQUIRED', 'Akun ini belum punya kata sandi. Minta Super Admin / Admin membuatkan kata sandi.');
    throw galat_('AUTH_REQUIRED', 'Email atau kata sandi salah.');
  }
  if (!aktif_(r.aktif)) throw galat_('FORBIDDEN', 'Akun ini tidak aktif. Hubungi Super Admin.');
  c.remove(kGagal);
  return kunci_(function () {
    DB.update('Pengguna', r.id, { login_terakhir: sekarang_() });
    catatLog_({ u: { email: email } }, 'LOGIN', 'sandi');
    return { token: buatToken_(r.id), me: { id: r.id, nama: r.nama, email: email } };
  });
} });
function hashPengguna_(id, sandi) { return 'v1$' + hashSandi_(prop_('APP_SALT') + ':' + id + ':', sandi); }
function cocokSandi_(r, sandi) { return String(r.sandi_hash) === hashPengguna_(r.id, sandi); }
function cekSandiBaru_(s) { if (String(s).length < 6) throw galat_('VALIDATION', 'Kata sandi minimal 6 karakter.', { sandi: 'Minimal 6 karakter' }); }

/* Pengguna mengganti kata sandinya sendiri */
A['auth.gantiSandi'] = ({ tulis: true, fn: function (ctx, p) {
  if (ctx.u.darurat) throw galat_('VALIDATION', 'Akses darurat memakai menu Pengaturan → Keamanan.');
  var baru = String(p.baru || '');
  cekSandiBaru_(baru);
  return kunci_(function () {
    pastikanKolom_('Pengguna', 'sandi_hash');
    var r = DB.get('Pengguna', ctx.u.id);
    if (r.sandi_hash && !cocokSandi_(r, String(p.lama || ''))) throw galat_('VALIDATION', 'Kata sandi lama salah.', { lama: 'Salah' });
    DB.update('Pengguna', r.id, { sandi_hash: hashPengguna_(r.id, baru) });
    catatLog_(ctx, 'GANTI_SANDI', r.id);
    return true;
  });
} });

function hashSandi_(salt, sandi) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + sandi).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

A['auth.gantiSandiDarurat'] = ({ roles: ['superadmin'], tulis: true, fn: function (ctx, p) {
  var s = String(p.sandi || '');
  if (s.length < 10) throw galat_('VALIDATION', 'Kata sandi minimal 10 karakter.');
  return kunci_(function () { setProp_('DARURAT_HASH', hashSandi_(prop_('APP_SALT'), s)); catatLog_(ctx, 'GANTI_SANDI_DARURAT', ''); return true; });
} });

/* ---------- Boot: satu panggilan untuk seluruh kerangka ---------- */
A['auth.boot'] = ({ fn: function (ctx, p) {
  var u = ctx.u, pts = daftarPerusahaanUser_(u);
  var idPts = pts.map(function (x) { return String(x.id); });
  var proyek = DB.all('Proyek').filter(function (r) { return idPts.indexOf(String(r.id_perusahaan)) > -1 && aktif_(r.aktif); })
    .map(function (r) { return { id: r.id, id_perusahaan: r.id_perusahaan, nama: r.nama, lokasi: r.lokasi, tgl_mulai: r.tgl_mulai }; });
  var set = pengaturan_('');
  return {
    me: { id: u.id, nama: u.nama, email: u.email, peran: u.peran, peranLabel: u.peran.map(function (x) { return PERAN[x] || x; }), darurat: !!u.darurat },
    perusahaan: pts.map(function (x) { return { id: x.id, nama: x.nama, logo: x.logo, aktif: aktif_(x.aktif), npwp: x.npwp, alamat: x.alamat }; }),
    proyek: proyek,
    menu: MENU.filter(function (m) { return punyaPeran_(u, m.roles); }).map(function (m) { return { id: m.id, label: m.label, ikon: m.ikon }; }),
    badge: hitungBadge_(u, idPts),
    peran: PERAN,
    statusLabel: STATUS_LABEL,
    set: { lembur: set.lembur, ter_harian: set.ter_harian, pembulatan: set.pembulatan, tarif_pph: set.tarif_pph, retensi_bawaan: set.retensi_bawaan, mode_darurat: set.mode_darurat, url_frontend: set.url_frontend },
    versi: APP_VERSION
  };
} });

/* Jumlah pengajuan yang menunggu tindakan pengguna ini */
function hitungBadge_(u, idPts) {
  var n = 0, hr = 0;
  var cek = function (r) {
    if (idPts.indexOf(String(r.id_perusahaan)) < 0) return false;
    var al = ALUR[r.status]; return al && u.peran.indexOf(al.peran) > -1;
  };
  DB.all('PengajuanSK').forEach(function (r) { if (cek(r)) n++; });
  DB.all('PengajuanHR').forEach(function (r) { if (cek(r)) hr++; });
  var dikembalikan = 0;
  if (u.peran.indexOf('admin') > -1) {
    DB.all('PengajuanSK').concat(DB.all('PengajuanHR')).forEach(function (r) { if (r.status === 'DIKEMBALIKAN' && idPts.indexOf(String(r.id_perusahaan)) > -1) dikembalikan++; });
  }
  return { persetujuan: n + hr, pengajuan: dikembalikan };
}
