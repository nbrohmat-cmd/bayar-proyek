/* Pengajuan.gs — pengajuan pembayaran subkontraktor (DP, termin, pelepasan retensi), rumus 12 komponen,
   alur persetujuan 6 langkah (dipakai juga oleh upah harian), aturan dua langkah berurutan, dan catat transfer. */
var A = A || {};


var TABEL_AJU = { SK: 'PengajuanSK', HR: 'PengajuanHR' };

function ajuMilik_(ctx, tipe, id) {
  var t = TABEL_AJU[tipe]; if (!t) throw galat_('VALIDATION', 'Tipe pengajuan tidak dikenal.');
  var r = DB.get(t, id); if (!r) throw galat_('NOT_FOUND', 'Pengajuan tidak ditemukan.');
  if (!aksesPerusahaan_(ctx.u, r.id_perusahaan)) throw galat_('FORBIDDEN', 'Pengajuan milik perusahaan lain.');
  return r;
}
function riwayat_(id) { return DB.where('Persetujuan', 'id_pengajuan', id).sort(function (a, b) { return String(a.waktu).localeCompare(String(b.waktu)) || angka_(a.langkah) - angka_(b.langkah); }); }
function catatSetuju_(ctx, id, tipe, langkah, peran, aksiNama, catatan, darurat, emailLain, namaLain) {
  DB.insert('Persetujuan', [{ id: uuid_(), id_pengajuan: id, tipe: tipe, langkah: langkah, peran: peran, email: emailLain || ctx.u.email, nama: namaLain || ctx.u.nama,
    aksi: aksiNama, catatan: teks_(catatan, 500), darurat: !!darurat, waktu: sekarang_() }]);
}
function modeDarurat_(ctx, idPt) { return !!(ctx.u.peran.indexOf('superadmin') > -1 && pengaturan_(idPt).mode_darurat === true); }

/* Tindakan yang boleh dilakukan pengguna ini pada pengajuan r */
function tindakanBoleh_(ctx, r, tipe) {
  var al = ALUR[r.status], darurat = modeDarurat_(ctx, r.id_perusahaan), hasil = [];
  var riw = riwayat_(r.id), akhir = riw[riw.length - 1];
  var berurutan = akhir && String(akhir.email).toLowerCase() === String(ctx.u.email).toLowerCase() && akhir.aksi !== 'KEMBALIKAN';
  if (al && (ctx.u.peran.indexOf(al.peran) > -1 || darurat)) {
    if (berurutan && !darurat) return { daftar: [], alasan: 'Anda sudah mengisi langkah sebelumnya pada pengajuan ini. Langkah berikutnya harus orang lain.' };
    hasil.push(r.status === 'DISETUJUI' ? 'transfer' : 'teruskan');
    if (r.status !== 'DISETUJUI') hasil.push('kembalikan');
  }
  if (r.status === 'DIKEMBALIKAN' && punyaPeran_(ctx.u, ['admin', 'superadmin'])) { hasil.push('ajukanUlang'); hasil.push('batal'); }
  if (r.status === 'DIBAYAR' && punyaPeran_(ctx.u, ['keuangan', 'superadmin'])) hasil.push('terbitkan');
  return { daftar: hasil, darurat: darurat };
}

/* ---------- Hitung rekap pengajuan subkon (tanpa menyimpan) ---------- */
function hitungPengajuanSK_(k, jenis, per, kecualiId) {
  var sub = DB.get('Subkon', k.id_subkon) || {}, set = pengaturan_(k.id_perusahaan);
  var tarifObj = set.tarif_pph[sub.jenis_pph] || { tarif: 0 }, tarif = angka_(tarifObj.tarif), kelipatan = angka_(set.pembulatan.transfer, 1000);
  var aju = DB.where('PengajuanSK', 'id_kontrak', k.id).filter(function (r) { return r.status !== 'BATAL' && r.id !== kecualiId; });
  var oleh = Hitung.pphOleh(k.pph_ditanggung);
  var dasar = { pph_jenis: sub.jenis_pph || 'NONE', pph_ditanggung: oleh, k: angka_(k.nilai), dp_persen: angka_(k.dp_persen), retensi_persen: angka_(k.retensi_persen) };
  if (jenis === 'TERMIN') {
    if (!per) throw galat_('VALIDATION', 'Periode wajib untuk pengajuan termin.');
    var semua = periodeKontrak_(k.id), urutPer = {}; semua.forEach(function (x, i) { urutPer[x.id] = i; });
    var sebelum = aju.filter(function (r) { return r.jenis === 'TERMIN' && urutPer[r.id_periode] < urutPer[per.id]; })
      .sort(function (a, b) { return urutPer[a.id_periode] - urutPer[b.id_periode]; });
    var sudah = 0; sebelum.forEach(function (r) { sudah += angka_(r.bayar_bruto); });
    var kdLalu = sebelum.length ? angka_(sebelum[sebelum.length - 1].kembali_dp) : 0;
    /* Bila DP sudah dibayar dengan nilai realisasi berbeda, pengembalian DP mengikuti DP yang benar-benar dibayar. */
    var dpBayar = aju.filter(function (r) { return r.jenis === 'DP' && (r.status === 'DIBAYAR' || r.status === 'DOKUMEN_TERBIT') && angka_(r.bruto_hitung) > 0; })[0];
    var dpP = dpBayar && angka_(k.nilai) > 0 ? Hitung.r6(angka_(dpBayar.bayar_bruto) / angka_(k.nilai) * 100) : k.dp_persen;
    var h = Hitung.termin({ k: k.nilai, dp_persen: dpP, retensi_persen: k.retensi_persen, p: per.progres_kum, sudah_dibayar: sudah, kembali_dp_lalu: kdLalu, pph_tarif: tarif, bulat_ke: kelipatan, pph_ditanggung: oleh });
    h.pph_jenis = dasar.pph_jenis;
    if (h.bayar_bruto <= 0) h.peringatan = 'Bayar periode ini nol atau negatif (progres tidak bertambah).';
    return h;
  }
  if (jenis === 'DP') {
    if (!(angka_(k.dp_persen) > 0)) throw galat_('VALIDATION', 'Kontrak ini tanpa uang muka (DP 0%).');
    if (aju.some(function (r) { return r.jenis === 'DP'; })) throw galat_('VALIDATION', 'Pengajuan uang muka untuk kontrak ini sudah ada.');
    var s = Hitung.sekaligus(angka_(k.dp_persen) / 100 * angka_(k.nilai), tarif, kelipatan, oleh);
    return gabung_(dasar, gabung_(s, { dp_nilai: s.bayar_bruto, p: 0, nilai_progres: 0, kembali_dp: 0, retensi: 0, hak_bayar: s.bayar_bruto, sudah_dibayar: 0, kembali_dp_ini: 0 }));
  }
  if (jenis === 'RETENSI') {
    if (aju.some(function (r) { return r.jenis === 'RETENSI'; })) throw galat_('VALIDATION', 'Pelepasan retensi untuk kontrak ini sudah diajukan.');
    var termin = aju.filter(function (r) { return r.jenis === 'TERMIN'; }), pers = periodeKontrak_(k.id), akhir = pers[pers.length - 1];
    if (!akhir || angka_(akhir.progres_kum) < 100) throw galat_('VALIDATION', 'Retensi baru bisa dilepas setelah progres 100%.');
    if (termin.some(function (r) { return ['DIBAYAR', 'DOKUMEN_TERBIT'].indexOf(r.status) < 0; })) throw galat_('VALIDATION', 'Masih ada termin yang belum dibayar.');
    var bolehTgl = tambahHari_(akhir.tgl_selesai, angka_(k.masa_pelihara_hari));
    if (hariIni_() < bolehTgl) throw galat_('VALIDATION', 'Masa pemeliharaan berakhir ' + bolehTgl + '. Retensi belum bisa dilepas.');
    var ret = termin.length ? angka_(termin[termin.length - 1].retensi) : 0;
    var s2 = Hitung.sekaligus(ret, tarif, kelipatan, oleh);
    return gabung_(dasar, gabung_(s2, { dp_nilai: 0, p: 100, nilai_progres: angka_(k.nilai), kembali_dp: 0, retensi: ret, hak_bayar: ret, sudah_dibayar: 0, kembali_dp_ini: 0 }));
  }
  throw galat_('VALIDATION', 'Jenis pengajuan tidak dikenal.');
}

A['pengajuan.pratinjau'] = ({ roles: ['admin', 'superadmin'], fn: function (ctx, p) {
  var per = p.id_periode ? periodeMilik_(ctx, p.id_periode) : null;
  var k = kontrakMilik_(ctx, per ? per.id_kontrak : p.id_kontrak);
  var aktif = per ? DB.where('PengajuanSK', 'id_periode', per.id).filter(function (r) { return r.status !== 'BATAL'; })[0] : null;
  return { hitung: hitungPengajuanSK_(k, per ? 'TERMIN' : p.jenis, per, aktif && aktif.id), periode: per ? salinPeriode_(per) : null, sudahAda: aktif ? aktif.id : null };
} });

A['pengajuan.buat'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var jenis = p.id_periode ? 'TERMIN' : p.jenis;
  return kunci_(function () {
    var per = p.id_periode ? periodeMilik_(ctx, p.id_periode) : null;
    var k = kontrakMilik_(ctx, per ? per.id_kontrak : p.id_kontrak), darurat = modeDarurat_(ctx, k.id_perusahaan);
    if (per) {
      if (per.status !== 'SIAP') throw galat_('VALIDATION', 'Progres periode ini belum dikirim pelaksana (status ' + (STATUS_PERIODE[per.status] || per.status) + ').');
      if (DB.where('PengajuanSK', 'id_periode', per.id).some(function (r) { return r.status !== 'BATAL'; })) throw galat_('VALIDATION', 'Periode ini sudah punya pengajuan.');
      if (String(per.dibuat_oleh).toLowerCase() === ctx.u.email && !darurat) throw galat_('FORBIDDEN', 'Anda yang mengisi progres periode ini. Pengajuan harus dibuat orang lain (aturan dua langkah berurutan).');
    }
    pastikanKolom_('PengajuanSK', 'pph_ditanggung');
    var h = hitungPengajuanSK_(k, jenis, per, null), th = hariIni_().slice(0, 4);
    var no = 'PGJ-' + th + '-' + ('000' + nomorUrut_('SK_' + th)).slice(-4);
    var r = gabung_(h, { id: uuid_(), no: no, id_perusahaan: k.id_perusahaan, id_proyek: k.id_proyek, id_kontrak: k.id, id_periode: per ? per.id : '', jenis: jenis,
      status: 'DIAJUKAN', dibuat_oleh: ctx.u.email, dibuat: sekarang_(), diubah: sekarang_(), catatan: teks_(p.catatan, 500) });
    delete r.peringatan;
    DB.insert('PengajuanSK', [r]);
    if (per) {
      DB.update('Periode', per.id, { status: 'DIAJUKAN' });
      catatSetuju_(ctx, r.id, 'SK', 1, 'pelaksana', 'ISI_PROGRES', 'Progres ' + angka_(per.progres_kum).toFixed(2) + '%', false, per.dibuat_oleh, per.dibuat_oleh);
    }
    catatSetuju_(ctx, r.id, 'SK', 2, 'admin', 'AJUKAN', p.catatan, darurat);
    catatLog_(ctx, 'BUAT_PENGAJUAN', r.id, no + ' · ' + jenis + ' · ' + r.bayar_bruto);
    var sub = DB.get('Subkon', k.id_subkon) || {};
    notifPeran_(k.id_perusahaan, 'manager', 'Pengajuan ' + no + ' menunggu pemeriksaan', JENIS_PENGAJUAN[jenis] + ' ' + sub.nama + ' sebesar ' + rupiah_(r.bayar_bruto) + ' menunggu pemeriksaan Anda.', r.id);
    return { id: r.id, no: no };
  });
} });

/* ---------- Alur persetujuan (SK & HR) ---------- */
A['pengajuan.aksi'] = ({ tulis: true, fn: function (ctx, p) {
  var tipe = p.tipe || 'SK';
  if (['teruskan', 'kembalikan'].indexOf(p.aksi) < 0) throw galat_('VALIDATION', 'Aksi tidak dikenal.');
  if (p.aksi === 'kembalikan' && !teks_(p.catatan)) throw galat_('VALIDATION', 'Catatan wajib diisi saat mengembalikan.', { catatan: 'Wajib diisi' });
  return kunci_(function () {
    var r = ajuMilik_(ctx, tipe, p.id), boleh = tindakanBoleh_(ctx, r, tipe);
    if (boleh.daftar.indexOf(p.aksi) < 0) throw galat_('FORBIDDEN', boleh.alasan || 'Tindakan ini tidak tersedia untuk Anda pada status ' + (STATUS_LABEL[r.status] || r.status) + '.');
    var al = ALUR[r.status], tabel = TABEL_AJU[tipe];
    if (p.aksi === 'teruskan') {
      DB.update(tabel, r.id, { status: al.lanjut, diubah: sekarang_() });
      catatSetuju_(ctx, r.id, tipe, al.langkah, al.peran, al.lanjut === 'DISETUJUI' ? 'SETUJUI' : 'TERUSKAN', p.catatan, boleh.darurat);
      if (al.lanjut === 'DISETUJUI' && tipe === 'SK' && r.id_periode) DB.update('Periode', r.id_periode, { status: 'TERKUNCI' });
      var berikut = ALUR[al.lanjut];
      if (berikut) notifPeran_(r.id_perusahaan, berikut.peran, 'Pengajuan ' + r.no + ' menunggu Anda', 'Pengajuan ' + r.no + ' (' + rupiah_(tipe === 'SK' ? r.bayar_bruto : r.total_bruto) + ') sudah ' + (STATUS_LABEL[al.lanjut] || al.lanjut).toLowerCase() + ' dan menunggu tindakan Anda.', r.id);
    } else {
      DB.update(tabel, r.id, { status: 'DIKEMBALIKAN', diubah: sekarang_() });
      catatSetuju_(ctx, r.id, tipe, al.langkah, al.peran, 'KEMBALIKAN', p.catatan, boleh.darurat);
      if (tipe === 'SK' && r.id_periode && p.keLapangan) {
        var semua = periodeKontrak_(r.id_kontrak);
        if (semua[semua.length - 1].id === r.id_periode) DB.update('Periode', r.id_periode, { status: 'DIKEMBALIKAN' });
      }
      notifPeran_(r.id_perusahaan, 'admin', 'Pengajuan ' + r.no + ' dikembalikan', 'Pengajuan ' + r.no + ' dikembalikan oleh ' + ctx.u.nama + ': ' + teks_(p.catatan, 300), r.id);
    }
    catatLog_(ctx, p.aksi === 'teruskan' ? 'TERUSKAN' : 'KEMBALIKAN', r.id, r.no + (boleh.darurat ? ' [MODE DARURAT]' : ''));
    return { status: DB.get(tabel, r.id).status };
  });
} });

A['pengajuan.ajukanUlang'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var tipe = p.tipe || 'SK';
  return kunci_(function () {
    var r = ajuMilik_(ctx, tipe, p.id);
    if (r.status !== 'DIKEMBALIKAN') throw galat_('VALIDATION', 'Hanya pengajuan yang dikembalikan yang bisa diajukan ulang.');
    var patch = { status: 'DIAJUKAN', diubah: sekarang_() };
    if (tipe === 'SK') {
      var k = DB.get('Kontrak', r.id_kontrak), per = r.id_periode ? DB.get('Periode', r.id_periode) : null;
      if (per && per.status === 'DIKEMBALIKAN') throw galat_('VALIDATION', 'Progres sedang diperbaiki pelaksana. Tunggu sampai dikirim ulang.');
      var h = hitungPengajuanSK_(k, r.jenis, per, r.id); delete h.peringatan;
      patch = gabung_(h, patch);
      if (per) DB.update('Periode', per.id, { status: 'DIAJUKAN' });
    } else {
      patch = gabung_(hitungUlangHR_(r), patch);
    }
    DB.update(TABEL_AJU[tipe], r.id, patch);
    catatSetuju_(ctx, r.id, tipe, 2, 'admin', 'AJUKAN_ULANG', p.catatan, modeDarurat_(ctx, r.id_perusahaan));
    notifPeran_(r.id_perusahaan, 'manager', 'Pengajuan ' + r.no + ' diajukan ulang', 'Pengajuan ' + r.no + ' sudah diperbaiki dan menunggu pemeriksaan Anda.', r.id);
    catatLog_(ctx, 'AJUKAN_ULANG', r.id, r.no);
    return { status: 'DIAJUKAN' };
  });
} });

A['pengajuan.batal'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var tipe = p.tipe || 'SK';
  if (!teks_(p.catatan)) throw galat_('VALIDATION', 'Alasan pembatalan wajib diisi.');
  return kunci_(function () {
    var r = ajuMilik_(ctx, tipe, p.id);
    if (r.status !== 'DIKEMBALIKAN') throw galat_('VALIDATION', 'Hanya pengajuan yang dikembalikan yang bisa dibatalkan.');
    DB.update(TABEL_AJU[tipe], r.id, { status: 'BATAL', diubah: sekarang_() });
    if (tipe === 'SK' && r.id_periode) { var per = DB.get('Periode', r.id_periode); if (per && per.status === 'DIAJUKAN') DB.update('Periode', per.id, { status: 'SIAP' }); }
    catatSetuju_(ctx, r.id, tipe, 2, 'admin', 'BATAL', p.catatan, false);
    catatLog_(ctx, 'BATAL_PENGAJUAN', r.id, r.no);
    return { status: 'BATAL' };
  });
} });

/* Keuangan mencatat transfer → Dibayar. Dokumen PDF dibuat lewat antrean (di luar waktu tunggu). */
A['pengajuan.transfer'] = ({ roles: ['keuangan', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var tipe = p.tipe || 'SK'; wajib_(p, ['id', 'tgl_transfer']);
  var r0 = ajuMilik_(ctx, tipe, p.id), boleh = tindakanBoleh_(ctx, r0, tipe);
  if (boleh.daftar.indexOf('transfer') < 0) throw galat_('FORBIDDEN', boleh.alasan || 'Pengajuan belum disetujui pimpinan atau Anda bukan keuangan.');
  var bukti = '';
  if (p.bukti && p.bukti.data) bukti = arsipBerkas_(r0.id_perusahaan, r0.id_proyek, 'bukti', 'bukti_' + r0.no + '.' + (p.bukti.ext || 'jpg'), p.bukti.data, p.bukti.mime || 'image/jpeg', true).id;
  return kunci_(function () {
    var r = ajuMilik_(ctx, tipe, p.id);
    if (r.status !== 'DISETUJUI') throw galat_('VALIDATION', 'Status pengajuan sudah berubah. Muat ulang halaman.');
    var ubah = { status: 'DIBAYAR', tgl_transfer: tanggal_(p.tgl_transfer), bukti_transfer: bukti, diubah: sekarang_() }, ketReal = '';
    /* Realisasi: Keuangan boleh mencatat nilai transfer yang berbeda; bruto, PPh, dan sisa kontrak mengikuti nilai ini. */
    if (tipe === 'SK' && p.nilai_transfer !== undefined && p.nilai_transfer !== '' && p.nilai_transfer !== null) {
      var nt = angka_(p.nilai_transfer);
      if (!(nt > 0)) throw galat_('VALIDATION', 'Nilai yang ditransfer harus lebih dari 0.', { nilai_transfer: 'Harus > 0' });
      if (nt !== angka_(r.ditransfer)) {
        ['bruto_hitung', 'pph_hitung', 'ditransfer_hitung'].forEach(function (c) { pastikanKolom_('PengajuanSK', c); });
        var re = Hitung.realisasi(nt, r.pph_tarif, r.pph_ditanggung);
        ubah.bruto_hitung = angka_(r.bayar_bruto); ubah.pph_hitung = angka_(r.pph); ubah.ditransfer_hitung = angka_(r.ditransfer);
        ubah.bayar_bruto = re.bayar_bruto; ubah.pph = re.pph; ubah.ditransfer = re.ditransfer;
        ketReal = ' · realisasi ' + nt + ' (hitung ' + angka_(r.ditransfer) + ')';
      }
    }
    DB.update(TABEL_AJU[tipe], r.id, ubah);
    catatSetuju_(ctx, r.id, tipe, 6, 'keuangan', 'TRANSFER', p.catatan || ('Transfer ' + p.tgl_transfer), boleh.darurat);
    antreanTambah_('PDF', '', 'Dokumen ' + r.no, JSON.stringify({ tipe: tipe, id: r.id }), r.id);
    catatLog_(ctx, 'CATAT_TRANSFER', r.id, r.no + ' · ' + p.tgl_transfer + ketReal);
    return { status: 'DIBAYAR' };
  });
} });

/* ---------- Daftar & detail ---------- */
function barisSK_(r) {
  var k = DB.get('Kontrak', r.id_kontrak) || {}, sub = DB.get('Subkon', k.id_subkon) || {}, per = r.id_periode ? DB.get('Periode', r.id_periode) : null, pr = DB.get('Proyek', r.id_proyek) || {};
  return { tipe: 'SK', id: r.id, no: r.no, jenis: r.jenis, status: r.status, subkon: sub.nama || '', no_spk: k.no_spk || '', proyek: pr.nama || '', id_proyek: r.id_proyek,
    periode: per ? ('Minggu ke-' + per.minggu_awal + (angka_(per.panjang) === 2 ? '–' + per.minggu_akhir : '')) : JENIS_PENGAJUAN[r.jenis],
    bayar_bruto: angka_(r.bayar_bruto), ditransfer: angka_(r.ditransfer), pph: angka_(r.pph), p: angka_(r.p), dibuat: r.dibuat, diubah: r.diubah, tgl_transfer: r.tgl_transfer, id_perusahaan: r.id_perusahaan };
}

A['pengajuan.list'] = ({ fn: function (ctx, p) {
  var pt = wajibPt_(ctx);
  return DB.where('PengajuanSK', 'id_perusahaan', pt).filter(function (r) { return !ctx.pr || String(r.id_proyek) === ctx.pr; })
    .map(barisSK_).sort(function (a, b) { return String(b.dibuat).localeCompare(String(a.dibuat)); });
} });

/* Antrean persetujuan: SK + HR yang menunggu tindakan saya (semua perusahaan dalam lingkup) */
A['persetujuan.list'] = ({ fn: function (ctx, p) {
  var idPts = daftarPerusahaanUser_(ctx.u).map(function (x) { return String(x.id); }), saya = [], lain = [];
  var namaPt = {}; DB.all('Perusahaan').forEach(function (x) { namaPt[x.id] = x.nama; });
  var olah = function (r, tipe) {
    if (idPts.indexOf(String(r.id_perusahaan)) < 0 || !ALUR[r.status]) return;
    var b = tipe === 'SK' ? barisSK_(r) : barisHR_(r); b.perusahaan = namaPt[r.id_perusahaan] || '';
    var t = tindakanBoleh_(ctx, r, tipe);
    b.menunggu = ALUR[r.status].label; b.bisa = t.daftar.length > 0;
    (b.bisa ? saya : lain).push(b);
  };
  DB.all('PengajuanSK').forEach(function (r) { olah(r, 'SK'); });
  DB.all('PengajuanHR').forEach(function (r) { olah(r, 'HR'); });
  var urut = function (a, b) { return String(a.diubah).localeCompare(String(b.diubah)); };
  return { saya: saya.sort(urut), lain: lain.sort(urut) };
} });

A['pengajuan.detail'] = ({ fn: function (ctx, p) {
  var r = ajuMilik_(ctx, 'SK', p.id), k = DB.get('Kontrak', r.id_kontrak) || {}, sub = DB.get('Subkon', k.id_subkon) || {};
  var per = r.id_periode ? DB.get('Periode', r.id_periode) : null, rincian = [];
  if (per) {
    var it = {}; itemKontrak_(k.id).forEach(function (x) { it[x.id] = x; });
    rincian = DB.where('ProgresItem', 'id_periode', per.id).map(function (x) {
      var i = it[x.id_item] || {};
      return { kode: i.kode, uraian: i.uraian, satuan: i.satuan, volume: angka_(i.volume), bobot: angka_(i.bobot), vol_lalu: angka_(x.vol_lalu), vol_ini: angka_(x.vol_ini), vol_kum: angka_(x.vol_kum), persen_item: angka_(x.persen_item), tertimbang: angka_(x.tertimbang), nilai_kum: angka_(x.nilai_kum), urut: angka_(i.urut) };
    }).sort(function (a, b) { return a.urut - b.urut; });
  }
  var o = {}; for (var x in r) o[x] = r[x];
  var set = pengaturan_(r.id_perusahaan);
  return {
    pengajuan: o, kontrak: { id: k.id, no_spk: k.no_spk, uraian: k.uraian, nilai: angka_(k.nilai) }, subkon: sub, proyek: DB.get('Proyek', r.id_proyek),
    perusahaan: DB.get('Perusahaan', r.id_perusahaan), periode: per ? salinPeriode_(per) : null, rincian: rincian,
    riwayat: riwayat_(r.id), tindakan: tindakanBoleh_(ctx, r, 'SK'), dokumen: DB.where('Dokumen', 'id_pengajuan', r.id),
    pph_label: (set.tarif_pph[r.pph_jenis] || {}).label || r.pph_jenis
  };
} });
