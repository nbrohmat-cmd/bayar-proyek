/* Master.gs — data induk: perusahaan, pengguna & akses (super admin), proyek dan subkontraktor (admin proyek).
   Setiap baris membawa id_perusahaan dan server hanya mengirim data sesuai lingkup pengguna. */
var A = A || {};


/* Simpan baris generik: tambah bila id kosong, ubah bila ada. Kolom di luar daftar dibuang. */
function simpanBaris_(tabel, p, kolom, tetap) {
  var data = {};
  kolom.forEach(function (k) { if (p[k] !== undefined) data[k] = typeof p[k] === 'string' ? teks_(p[k], 1000) : p[k]; });
  Object.keys(tetap || {}).forEach(function (k) { data[k] = tetap[k]; });
  if (p.id) {
    var lama = DB.get(tabel, p.id);
    if (!lama) throw galat_('NOT_FOUND', 'Data tidak ditemukan.');
    if (tetap && tetap.id_perusahaan && String(lama.id_perusahaan) !== String(tetap.id_perusahaan)) throw galat_('FORBIDDEN', 'Data milik perusahaan lain.');
    return DB.update(tabel, p.id, data);
  }
  data.id = uuid_(); data.dibuat = sekarang_();
  if (data.aktif === undefined && TABEL[tabel].indexOf('aktif') > -1) data.aktif = true;
  DB.insert(tabel, [data]);
  return data;
}

/* ---------- Proyek & Subkon (lingkup perusahaan aktif) ---------- */
A['master.data'] = ({ fn: function (ctx, p) {
  var pt = wajibPt_(ctx);
  return {
    proyek: DB.where('Proyek', 'id_perusahaan', pt),
    subkon: DB.where('Subkon', 'id_perusahaan', pt)
  };
} });

A['master.simpanProyek'] = ({ roles: ['administrator', 'admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var pt = wajibPt_(ctx); wajib_(p, ['nama']);
  return kunci_(function () {
    var r = simpanBaris_('Proyek', p, ['nama', 'lokasi', 'tgl_mulai', 'aktif'], { id_perusahaan: pt });
    catatLog_(ctx, p.id ? 'UBAH_PROYEK' : 'TAMBAH_PROYEK', r.id, r.nama);
    return r;
  });
} });

A['master.simpanSubkon'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var pt = wajibPt_(ctx); wajib_(p, ['nama', 'jenis', 'jenis_pph']);
  if (['badan', 'pribadi'].indexOf(p.jenis) < 0) throw galat_('VALIDATION', 'Jenis subkon harus badan atau pribadi.');
  if (!PENGATURAN_BAWAAN.tarif_pph[p.jenis_pph]) throw galat_('VALIDATION', 'Jenis PPh tidak dikenal.');
  if (p.hp) p.hp = String(p.hp).replace(/[^0-9+]/g, '');
  return kunci_(function () {
    var r = simpanBaris_('Subkon', p, ['nama', 'jenis', 'npwp', 'pkp', 'sertifikat', 'jenis_pph', 'hp', 'email', 'rekening', 'aktif'], { id_perusahaan: pt });
    catatLog_(ctx, p.id ? 'UBAH_SUBKON' : 'TAMBAH_SUBKON', r.id, r.nama);
    return r;
  });
} });

/* ---------- Super admin: perusahaan, pengguna, log ---------- */
/* Peran "Admin" (administrator): boleh menambah/mengubah pengguna biasa, tetapi tidak boleh menyentuh
   Super Admin, tidak boleh mengangkat Super Admin, dan hanya untuk perusahaan dalam lingkupnya. */
function superAdmin_(u) { return u.peran.indexOf('superadmin') > -1; }
function barisSuper_(r) { return String(r.peran || '').split(',').map(function (s) { return s.trim(); }).indexOf('superadmin') > -1; }

A['admin.data'] = ({ roles: ['administrator', 'superadmin'], fn: function (ctx, p) {
  var sa = superAdmin_(ctx.u), peran = {};
  for (var k in PERAN) if (sa || k !== 'superadmin') peran[k] = PERAN[k];
  var log = [];
  if (sa) { log = DB.all('Log'); log = log.slice(Math.max(0, log.length - 300)).reverse(); }
  return {
    perusahaan: sa ? DB.all('Perusahaan') : daftarPerusahaanUser_(ctx.u),
    pengguna: DB.all('Pengguna').map(function (r) {
      var o = {}; for (var k in r) o[k] = r[k];
      o.punya_sandi = !!r.sandi_hash; delete o.sandi_hash;     /* hash kata sandi tidak pernah dikirim ke browser */
      if (!sa && barisSuper_(r)) o.terkunci = true;          /* Admin hanya bisa melihat, tidak bisa mengubah */
      return o;
    }),
    log: log,
    peran: peran,
    penuh: sa
  };
} });

A['admin.simpanPerusahaan'] = ({ roles: ['superadmin'], tulis: true, fn: function (ctx, p) {
  wajib_(p, ['nama']);
  return kunci_(function () {
    var r = simpanBaris_('Perusahaan', p, ['nama', 'alamat', 'npwp', 'logo', 'aktif']);
    catatLog_(ctx, p.id ? 'UBAH_PERUSAHAAN' : 'TAMBAH_PERUSAHAAN', r.id, r.nama);
    return r;
  });
} });

A['admin.simpanPengguna'] = ({ roles: ['administrator', 'superadmin'], tulis: true, fn: function (ctx, p) {
  wajib_(p, ['email', 'nama', 'peran']);
  var email = String(p.email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw galat_('VALIDATION', 'Format email salah.', { email: 'Format email salah' });
  var peran = (Array.isArray(p.peran) ? p.peran : String(p.peran).split(',')).map(function (x) { return String(x).trim(); }).filter(function (x) { return PERAN[x]; });
  if (!peran.length) throw galat_('VALIDATION', 'Pilih minimal satu peran.');
  var sa = superAdmin_(ctx.u);
  if (!sa && peran.indexOf('superadmin') > -1) throw galat_('FORBIDDEN', 'Hanya Super Admin yang dapat memberi peran Super Admin.');
  var cakupan = p.cakupan === 'semua' ? 'semua' : 'pilih';
  return kunci_(function () {
    if (!sa && p.id) {
      var lama = DB.get('Pengguna', p.id);
      if (lama && barisSuper_(lama)) throw galat_('FORBIDDEN', 'Akun Super Admin tidak dapat diubah atau dinonaktifkan oleh Admin.');
    }
    if (!sa) {
      var surel = DB.all('Pengguna').filter(function (r) { return String(r.email).toLowerCase() === email && barisSuper_(r); });
      if (surel.length) throw galat_('FORBIDDEN', 'Email ini milik Super Admin.');
    }
    var dup = DB.all('Pengguna').filter(function (r) { return String(r.email).toLowerCase() === email && r.id !== p.id; });
    if (dup.length) throw galat_('VALIDATION', 'Email sudah terdaftar.', { email: 'Sudah terdaftar' });
    /* "Semua perusahaan" = semua perusahaan yang ada SAAT INI. Perusahaan baru tetap diberikan manual. */
    var daftar = cakupan === 'semua' ? DB.all('Perusahaan').map(function (x) { return x.id; }) : (Array.isArray(p.perusahaan) ? p.perusahaan : String(p.perusahaan || '').split(','));
    daftar = daftar.map(String).filter(function (id) { return id && DB.get('Perusahaan', id) && (sa || aksesPerusahaan_(ctx.u, id)); });
    if (!daftar.length) throw galat_('VALIDATION', 'Pilih minimal satu perusahaan.');
    var sandi = String(p.sandi || '');
    if (sandi) cekSandiBaru_(sandi);
    else if (!p.id && !prop_('GOOGLE_CLIENT_ID')) throw galat_('VALIDATION', 'Isi kata sandi untuk pengguna baru.', { sandi: 'Wajib diisi' });
    pastikanKolom_('Pengguna', 'sandi_hash');
    var r = simpanBaris_('Pengguna', { id: p.id, email: email, nama: p.nama, hp: String(p.hp || '').replace(/[^0-9+]/g, ''), aktif: p.aktif !== false },
      ['email', 'nama', 'hp', 'aktif'], { peran: peran.join(','), cakupan: cakupan, perusahaan: daftar.join(',') });
    if (sandi) DB.update('Pengguna', r.id, { sandi_hash: hashPengguna_(r.id, sandi) });
    catatLog_(ctx, p.id ? 'UBAH_PENGGUNA' : 'TAMBAH_PENGGUNA', r.id, email + ' · ' + peran.join(',') + (sandi ? ' · sandi diatur' : ''));
    var o = {}; for (var k in r) o[k] = r[k]; o.punya_sandi = !!o.sandi_hash; delete o.sandi_hash;
    return o;
  });
} });
