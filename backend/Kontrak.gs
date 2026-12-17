/* Kontrak.gs — kontrak subkontraktor (SPK), item pekerjaan (manual / impor template), bobot otomatis,
   addendum kerja tambah/kurang, dan rencana kurva S. */
var A = A || {};


function kontrakMilik_(ctx, id) {
  var k = DB.get('Kontrak', id);
  if (!k) throw galat_('NOT_FOUND', 'Kontrak tidak ditemukan.');
  if (!aksesPerusahaan_(ctx.u, k.id_perusahaan)) throw galat_('FORBIDDEN', 'Kontrak milik perusahaan lain.');
  return k;
}
function itemKontrak_(idK) {
  return DB.where('Item', 'id_kontrak', idK).filter(function (r) { return aktif_(r.aktif); })
    .sort(function (a, b) { return angka_(a.urut) - angka_(b.urut); });
}
function hitungUlangBobot_(idK) {
  var items = itemKontrak_(idK).map(function (r) { return { id: r.id, jenis: r.jenis, volume: angka_(r.volume), harga: angka_(r.harga) }; });
  var total = Hitung.bobotItem(items);
  items.forEach(function (it) { DB.update('Item', it.id, { jumlah: it.jumlah, bobot: it.bobot }); });
  return total;
}
function periodeKontrak_(idK) {
  return DB.where('Periode', 'id_kontrak', idK).sort(function (a, b) { return angka_(a.minggu_awal) - angka_(b.minggu_awal); });
}
function ringkasKontrak_(k) {
  var per = periodeKontrak_(k.id), akhir = per[per.length - 1];
  var aj = DB.where('PengajuanSK', 'id_kontrak', k.id).filter(function (r) { return r.status !== 'BATAL'; });
  var dibayar = 0, terminAkhir = '';
  aj.forEach(function (r) { if (r.status === 'DIBAYAR' || r.status === 'DOKUMEN_TERBIT') dibayar += angka_(r.bayar_bruto); });
  var termin = aj.filter(function (r) { return r.jenis === 'TERMIN'; });
  if (termin.length) terminAkhir = 'Termin ' + termin.length;
  var sub = DB.get('Subkon', k.id_subkon) || {}, pr = DB.get('Proyek', k.id_proyek) || {};
  var progres = akhir ? angka_(akhir.progres_kum) : 0, rencana = json2_(k.rencana, []), mingguIni = akhir ? angka_(akhir.minggu_akhir) : 0;
  var target = rencana.length && mingguIni ? angka_(rencana[Math.min(rencana.length, mingguIni) - 1]) : null;
  return {
    id: k.id, no_spk: k.no_spk, uraian: k.uraian, nilai: angka_(k.nilai), id_proyek: k.id_proyek, proyek: pr.nama || '', id_subkon: k.id_subkon,
    subkon: sub.nama || '', jenis_pph: sub.jenis_pph || '', status: k.status, progres: progres, nilai_kum: akhir ? angka_(akhir.nilai_kum) : 0,
    minggu: mingguIni, dibayar: dibayar, termin: terminAkhir, jml_pengajuan: aj.length,
    kesehatan: target === null ? 'Lancar' : (progres + 5 < target ? 'Terlambat' : 'Lancar'), target: target,
    periode_status: akhir ? akhir.status : ''
  };
}

A['kontrak.list'] = ({ fn: function (ctx, p) {
  var pt = wajibPt_(ctx);
  return DB.where('Kontrak', 'id_perusahaan', pt).filter(function (k) { return !ctx.pr || String(k.id_proyek) === ctx.pr; })
    .map(ringkasKontrak_);
} });

A['kontrak.detail'] = ({ fn: function (ctx, p) {
  var k = kontrakMilik_(ctx, p.id);
  var items = itemKontrak_(k.id);
  var total = 0; items.forEach(function (it) { if (it.jenis !== 'judul') total += angka_(it.jumlah); });
  var per = periodeKontrak_(k.id).map(function (r) { return { id: r.id, minggu_awal: r.minggu_awal, minggu_akhir: r.minggu_akhir, tgl_mulai: r.tgl_mulai, tgl_selesai: r.tgl_selesai, panjang: r.panjang, status: r.status, progres_ini: angka_(r.progres_ini), progres_kum: angka_(r.progres_kum), nilai_kum: angka_(r.nilai_kum) }; });
  var aj = DB.where('PengajuanSK', 'id_kontrak', k.id).map(function (r) { return { id: r.id, no: r.no, jenis: r.jenis, status: r.status, bayar_bruto: angka_(r.bayar_bruto), ditransfer: angka_(r.ditransfer), dibuat: r.dibuat, id_periode: r.id_periode }; });
  var o = {}; for (var x in k) o[x] = k[x];
  o.rencana = json2_(k.rencana, []);
  var sbk = DB.get('Subkon', k.id_subkon) || {};
  return { kontrak: o, ringkas: ringkasKontrak_(k), subkon: sbk, pph_label: (pengaturan_(k.id_perusahaan).tarif_pph[sbk.jenis_pph] || {}).label || '', proyek: DB.get('Proyek', k.id_proyek), items: items, total_item: total, periode: per, pengajuan: aj };
} });

A['kontrak.simpan'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var pt = wajibPt_(ctx); wajib_(p, ['id_proyek', 'id_subkon', 'no_spk', 'nilai']);
  var nilai = angka_(p.nilai); if (nilai <= 0) throw galat_('VALIDATION', 'Nilai kontrak harus lebih dari 0.', { nilai: 'Harus > 0' });
  var dp = angka_(p.dp_persen), ret = p.retensi_persen === '' || p.retensi_persen == null ? pengaturan_(pt).retensi_bawaan : angka_(p.retensi_persen);
  if (dp < 0 || dp > 50) throw galat_('VALIDATION', '% DP harus 0–50.', { dp_persen: '0–50' });
  if (ret < 0 || ret > 10) throw galat_('VALIDATION', '% retensi harus 0–10.', { retensi_persen: '0–10' });
  var per = String(p.periode_default) === '2' ? 2 : 1;
  return kunci_(function () {
    pastikanKolom_('Kontrak', 'pph_ditanggung'); pastikanKolom_('PengajuanSK', 'pph_ditanggung');
    var pr = DB.get('Proyek', p.id_proyek), sb = DB.get('Subkon', p.id_subkon);
    if (!pr || String(pr.id_perusahaan) !== pt) throw galat_('VALIDATION', 'Proyek tidak valid.');
    if (!sb || String(sb.id_perusahaan) !== pt) throw galat_('VALIDATION', 'Subkontraktor tidak valid.');
    var dupe = DB.where('Kontrak', 'id_perusahaan', pt).filter(function (k) { return String(k.no_spk).toLowerCase() === String(p.no_spk).trim().toLowerCase() && k.id !== p.id; });
    if (dupe.length) throw galat_('VALIDATION', 'No. SPK sudah dipakai.', { no_spk: 'Sudah dipakai' });
    if (p.id) {
      var lama = kontrakMilik_(ctx, p.id);
      var adaAju = DB.where('PengajuanSK', 'id_kontrak', p.id).filter(function (r) { return r.status !== 'BATAL'; }).length;
      if (adaAju && (angka_(lama.dp_persen) !== dp || angka_(lama.retensi_persen) !== ret || angka_(lama.nilai) !== nilai))
        throw galat_('VALIDATION', 'Kontrak sudah punya pengajuan. Ubah nilai lewat Addendum; % DP dan retensi tidak bisa diubah.');
    }
    var r = simpanBaris_('Kontrak', {
      id: p.id, id_proyek: p.id_proyek, id_subkon: p.id_subkon, no_spk: teks_(p.no_spk, 80), uraian: teks_(p.uraian, 300), tgl_spk: p.tgl_spk || '',
      nilai: nilai, dp_persen: dp, retensi_persen: ret, masa_pelihara_hari: angka_(p.masa_pelihara_hari, 180), periode_default: per, pph_ditanggung: Hitung.pphOleh(p.pph_ditanggung)
    }, ['id_proyek', 'id_subkon', 'no_spk', 'uraian', 'tgl_spk', 'nilai', 'dp_persen', 'retensi_persen', 'masa_pelihara_hari', 'periode_default', 'pph_ditanggung'],
      { id_perusahaan: pt, diubah: sekarang_() });
    if (!p.id) DB.update('Kontrak', r.id, { status: 'aktif', addendum_ke: 0, rencana: '[]' });
    catatLog_(ctx, p.id ? 'UBAH_KONTRAK' : 'TAMBAH_KONTRAK', r.id, r.no_spk);
    return { id: r.id };
  });
} });

function adaProgres_(idK) { return DB.where('Periode', 'id_kontrak', idK).length > 0; }

/* Satu item (tambah/ubah). Setelah ada progres, perubahan volume/harga hanya lewat addendum. */
A['kontrak.simpanItem'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  wajib_(p, ['id_kontrak', 'kode', 'uraian']);
  var judul = p.jenis === 'judul';
  if (!judul) { wajib_(p, ['satuan', 'volume', 'harga']); if (angka_(p.volume) <= 0 || angka_(p.harga) <= 0) throw galat_('VALIDATION', 'Volume dan harga harus > 0.'); }
  return kunci_(function () {
    var k = kontrakMilik_(ctx, p.id_kontrak), items = itemKontrak_(k.id), progres = adaProgres_(k.id);
    if (items.some(function (i) { return String(i.kode) === String(p.kode).trim() && i.id !== p.id; })) throw galat_('VALIDATION', 'Kode sudah dipakai di kontrak ini.', { kode: 'Kode ganda' });
    if (progres && !p.addendum) throw galat_('VALIDATION', 'Kontrak sudah punya progres. Gunakan tombol Addendum untuk menambah atau mengubah item.');
    var versi = angka_(k.addendum_ke) + (p.addendum ? 1 : 0);
    var data = { id_kontrak: k.id, id_perusahaan: k.id_perusahaan, kode: teks_(p.kode, 30), uraian: teks_(p.uraian, 300), satuan: judul ? '' : teks_(p.satuan, 20),
      volume: judul ? '' : angka_(p.volume), harga: judul ? '' : angka_(p.harga), jenis: judul ? 'judul' : (p.addendum && !p.id ? 'tambah' : (p.jenis || 'pokok')), aktif: true };
    if (p.id) {
      var lama = DB.get('Item', p.id); if (!lama || lama.id_kontrak !== k.id) throw galat_('NOT_FOUND', 'Item tidak ditemukan.');
      if (progres) {
        var kum = volumeTerpasang_(k.id)[p.id] || 0;
        if (!judul && angka_(p.volume) < kum) throw galat_('VALIDATION', 'Volume baru lebih kecil dari volume terpasang (' + kum + ').');
        data.versi = versi;
      }
      DB.update('Item', p.id, data);
    } else {
      data.id = uuid_(); data.urut = items.length ? angka_(items[items.length - 1].urut) + 1 : 1; data.versi = versi;
      DB.insert('Item', [data]);
    }
    var total = hitungUlangBobot_(k.id);
    if (p.addendum) DB.update('Kontrak', k.id, { addendum_ke: versi, nilai: p.nilai_baru ? angka_(p.nilai_baru) : total, diubah: sekarang_() });
    catatLog_(ctx, p.addendum ? 'ADDENDUM_ITEM' : 'SIMPAN_ITEM', k.id, data.kode);
    return { total: total };
  });
} });

A['kontrak.hapusItem'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  return kunci_(function () {
    var it = DB.get('Item', p.id); if (!it) throw galat_('NOT_FOUND', 'Item tidak ditemukan.');
    var k = kontrakMilik_(ctx, it.id_kontrak);
    if (adaProgres_(k.id)) throw galat_('VALIDATION', 'Item tidak bisa dihapus karena kontrak sudah punya progres. Kurangi volumenya lewat Addendum.');
    DB.remove('Item', it.id);
    hitungUlangBobot_(k.id);
    catatLog_(ctx, 'HAPUS_ITEM', k.id, it.kode);
    return true;
  });
} });

/* Impor template item. Validasi diulang di server. Bertahap per 500 baris: bagian pertama mengganti, berikutnya menambah. */
A['kontrak.impor'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var rows = p.rows || [];
  if (!rows.length) throw galat_('VALIDATION', 'Tidak ada baris untuk diimpor.');
  if (rows.length > 500) throw galat_('VALIDATION', 'Maksimal 500 baris per kiriman.');
  return kunci_(function () {
    var k = kontrakMilik_(ctx, p.id_kontrak);
    if (adaProgres_(k.id)) throw galat_('VALIDATION', 'Kontrak sudah punya progres. Impor ulang tidak diizinkan; gunakan Addendum.');
    var lama = itemKontrak_(k.id);
    if (!p.lanjut) lama.forEach(function (it) { DB.remove('Item', it.id); });
    var sisa = p.lanjut ? itemKontrak_(k.id) : [];
    var kode = {}; sisa.forEach(function (it) { kode[it.kode] = 1; });
    var urut = sisa.length ? angka_(sisa[sisa.length - 1].urut) : 0, salah = [], baru = [];
    rows.forEach(function (r, i) {
      var kd = teks_(r.kode, 30), ur = teks_(r.uraian, 300), judul = !angka_(r.volume) && !angka_(r.harga);
      if (!kd && !ur) return;
      if (!ur) { salah.push((i + 1) + ': uraian kosong'); return; }
      if (!judul) {
        if (!kd) { salah.push((i + 1) + ': kode kosong'); return; }
        if (kode[kd]) { salah.push((i + 1) + ': kode ganda ' + kd); return; }
        if (!(angka_(r.volume) > 0) || !(angka_(r.harga) > 0)) { salah.push((i + 1) + ': volume/harga harus > 0'); return; }
        if (!teks_(r.satuan)) { salah.push((i + 1) + ': satuan kosong'); return; }
        kode[kd] = 1;
      }
      urut++;
      baru.push({ id: uuid_(), id_kontrak: k.id, id_perusahaan: k.id_perusahaan, urut: urut, kode: kd, uraian: ur, satuan: judul ? '' : teks_(r.satuan, 20),
        volume: judul ? '' : angka_(r.volume), harga: judul ? '' : angka_(r.harga), jenis: judul ? 'judul' : 'pokok', versi: 0, aktif: true });
    });
    if (salah.length) throw galat_('VALIDATION', 'Ada ' + salah.length + ' baris salah: ' + salah.slice(0, 5).join('; '));
    DB.insert('Item', baru);
    var total = hitungUlangBobot_(k.id);
    if (p.sesuaikanNilai && p.akhir) DB.update('Kontrak', k.id, { nilai: total, diubah: sekarang_() });
    if (p.arsip && p.arsip.data && !p.lanjut) {
      try { arsipBerkas_(k.id_perusahaan, k.id_proyek, 'impor', p.arsip.nama || 'impor.xlsx', p.arsip.data, p.arsip.mime); } catch (e) { console.warn('arsip impor gagal', e); }
    }
    catatLog_(ctx, 'IMPOR_ITEM', k.id, baru.length + ' baris');
    return { jumlah: baru.length, total: total };
  });
} });

A['kontrak.addendum'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  return kunci_(function () {
    var k = kontrakMilik_(ctx, p.id);
    var total = hitungUlangBobot_(k.id), nilai = p.nilai ? angka_(p.nilai) : total;
    var ke = angka_(k.addendum_ke) + 1;
    DB.update('Kontrak', k.id, { nilai: nilai, addendum_ke: ke, diubah: sekarang_() });
    catatLog_(ctx, 'ADDENDUM', k.id, 'Addendum ' + ke + ' · nilai ' + nilai);
    return { addendum_ke: ke, nilai: nilai };
  });
} });

/* Rencana kurva S: daftar % kumulatif per minggu (minggu 1..n) */
A['kontrak.simpanRencana'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  var r = (p.rencana || []).map(function (x) { return Math.max(0, Math.min(100, angka_(x))); });
  for (var i = 1; i < r.length; i++) if (r[i] < r[i - 1]) throw galat_('VALIDATION', 'Rencana harus naik (kumulatif). Minggu ' + (i + 1) + ' lebih kecil dari minggu ' + i + '.');
  return kunci_(function () {
    var k = kontrakMilik_(ctx, p.id);
    DB.update('Kontrak', k.id, { rencana: JSON.stringify(r), diubah: sekarang_() });
    catatLog_(ctx, 'RENCANA_KURVA_S', k.id, r.length + ' minggu');
    return true;
  });
} });

A['kontrak.status'] = ({ roles: ['admin', 'superadmin'], tulis: true, fn: function (ctx, p) {
  if (['aktif', 'selesai', 'batal'].indexOf(p.status) < 0) throw galat_('VALIDATION', 'Status tidak dikenal.');
  return kunci_(function () { var k = kontrakMilik_(ctx, p.id); DB.update('Kontrak', k.id, { status: p.status, diubah: sekarang_() }); catatLog_(ctx, 'STATUS_KONTRAK', k.id, p.status); return true; });
} });

/* Volume terpasang terakhir per item (dari periode terakhir) */
function volumeTerpasang_(idK) {
  var per = periodeKontrak_(idK), akhir = per[per.length - 1], hasil = {};
  if (!akhir) return hasil;
  DB.where('ProgresItem', 'id_periode', akhir.id).forEach(function (r) { hasil[r.id_item] = angka_(r.vol_kum); });
  return hasil;
}
