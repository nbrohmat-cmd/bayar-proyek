/* hal-kontrak.js — daftar kontrak, detail kontrak & item pekerjaan (manual / impor template / addendum), rencana kurva S. */
'use strict';
var Kontrak = {
  JENIS_PPH: null,
  opsiPph: function () { var t = (Sesi.boot.set || {}).tarif_pph || {}; return Object.keys(t).map(function (k) { return [k, t[k].label + ' (' + F.angP(t[k].tarif) + '%)']; }); },
  form: function (k, master) {
    k = k || {};
    var ptK = k.id_perusahaan || Sesi.pt, milikPt = function (x) { return !x.id_perusahaan || String(x.id_perusahaan) === String(ptK); };
    master = { proyek: master.proyek.filter(milikPt), subkon: master.subkon.filter(milikPt) };
    var prs = master.proyek.filter(function (p) { return p.aktif === true || p.aktif === 'TRUE' || p.aktif === 'true' || p.id === k.id_proyek; });
    var sbs = master.subkon.filter(function (s) { return s.aktif === true || s.aktif === 'TRUE' || s.aktif === 'true' || s.id === k.id_subkon; });
    if (!prs.length || !sbs.length) { Toast.tampil('Tambahkan proyek dan subkontraktor dulu di menu Proyek & Subkon.', 'galat'); Router.ke('#/master'); return; }
    Modal.form({ judul: k.id ? 'Ubah Kontrak' : 'Kontrak Baru', lebar: true,
      isi: '<div class="form-grid">' +
        Form.f({ n: 'id_proyek', l: 'Proyek', t: 'select', w: 1, v: k.id_proyek || Sesi.pr, op: prs.map(function (p) { return [p.id, p.nama]; }) }) +
        Form.f({ n: 'id_subkon', l: 'Subkontraktor', t: 'select', w: 1, v: k.id_subkon, op: sbs.map(function (s) { return [s.id, s.nama]; }) }) +
        Form.f({ n: 'no_spk', l: 'No. SPK', w: 1, v: k.no_spk, ph: 'SPK-001/ABC/2026' }) + Form.f({ n: 'tgl_spk', l: 'Tanggal SPK', t: 'date', v: k.tgl_spk }) +
        Form.f({ n: 'uraian', l: 'Jenis pekerjaan', v: k.uraian, ph: 'Struktur baja', penuh: 1 }) +
        Form.f({ n: 'nilai', l: 'Nilai kontrak (Rp)', w: 1, v: k.nilai ? F.ang(k.nilai) : '', angka: 1, help: 'Termasuk addendum. Bisa disesuaikan dengan total item saat impor.' }) +
        Form.f({ n: 'periode_default', l: 'Periode progres default', t: 'select', v: k.periode_default || 1, op: [[1, '1 minggu'], [2, '2 minggu']] }) +
        Form.f({ n: 'dp_persen', l: 'Uang muka / DP (%)', v: k.dp_persen != null ? k.dp_persen : 0, angka: 1, help: 'Isi 0 bila tanpa DP. DP dikembalikan proporsional terhadap progres.' }) +
        Form.f({ n: 'retensi_persen', l: 'Retensi (%)', v: k.retensi_persen != null ? k.retensi_persen : (Sesi.boot.set.retensi_bawaan || 5), angka: 1 }) +
        Form.f({ n: 'masa_pelihara_hari', l: 'Masa pemeliharaan (hari)', v: k.masa_pelihara_hari || 180, angka: 1 }) +
        Form.f({ n: 'pph_ditanggung', l: 'PPh ditanggung oleh', t: 'select', v: k.pph_ditanggung === 'pemilik' ? 'pemilik' : 'subkon', op: [['subkon', 'Subkontraktor (PPh dipotong dari pembayaran)'], ['pemilik', 'Pemilik pekerjaan (subkon terima penuh nilai kontrak)']], penuh: 1, help: 'Berlaku untuk pengajuan yang dibuat setelah disimpan. Pengajuan lama tidak berubah.' }) +
        '<div class="field penuh" id="pratPph" aria-live="polite"></div></div>',
      siap: function (m) {
        var tp = (Sesi.boot.set || {}).tarif_pph || {}, el = function (n) { return $('[name="' + n + '"]', m.isi); };
        var f = function () {
          var nilai = F.angka(el('nilai').value) || 0, sb = sbs.filter(function (s) { return s.id === el('id_subkon').value; })[0] || {};
          var t = +((tp[sb.jenis_pph] || {}).tarif) || 0, pph = Math.round(nilai * t / 100), pemilik = el('pph_ditanggung').value === 'pemilik';
          $('#pratPph', m.isi).innerHTML = !nilai ? '' : '<div class="catatan-box ' + (pemilik ? 'ok' : 'info') + '">' + ikon(pemilik ? 'cek' : 'info', 's') + '<span>' + (pemilik
            ? 'Subkon menerima <b>penuh ' + F.rp(nilai) + '</b> sesuai nilai kontrak. PPh ' + F.angP(t, 2) + '% ≈ <b>' + F.rp(pph) + '</b> ditanggung pemilik pekerjaan (di luar nilai kontrak, tidak dipotong).'
            : 'Subkon menerima ±<b>' + F.rp(nilai - pph) + '</b> setelah PPh ' + F.angP(t, 2) + '% ≈ ' + F.rp(pph) + ' dipotong dari pembayaran. Nilai kontrak tetap ' + F.rp(nilai) + '.') + '</span></div>';
        };
        ['nilai', 'id_subkon', 'pph_ditanggung'].forEach(function (n) { el(n).addEventListener('input', f); el(n).addEventListener('change', f); });
        f();
      },
      kirim: function (d) { d.id = k.id; return T('kontrak.simpan', L(d, k.id_perusahaan)).then(function (r) { Toast.tampil('Kontrak tersimpan', 'ok'); if (!k.id) Router.ke('#/kontrak/' + r.id); else Router.muatUlang(); }); } });
  },
  formItem: function (idK, it, addendum) {
    it = it || {};
    Modal.form({ judul: (addendum ? 'Addendum · ' : '') + (it.id ? 'Ubah Item' : 'Tambah Item'),
      isi: (addendum ? '<div class="catatan-box warn">' + ikon('awas', 's') + '<span>Kontrak sudah punya progres. Perubahan dicatat sebagai addendum: nilai kontrak menjadi total item baru dan bobot dihitung ulang. Progres yang sudah ada tetap dalam volume.</span></div>' : '') +
        '<div class="form-grid">' + Form.f({ n: 'kode', l: 'Kode', w: 1, v: it.kode, ph: '1.1' }) + Form.f({ n: 'jenis', l: 'Jenis baris', t: 'select', v: it.jenis === 'judul' ? 'judul' : 'pokok', op: [['pokok', 'Item pekerjaan'], ['judul', 'Judul kelompok']] }) +
        Form.f({ n: 'uraian', l: 'Uraian pekerjaan', w: 1, v: it.uraian, penuh: 1 }) + Form.f({ n: 'satuan', l: 'Satuan', v: it.satuan, ph: 'm², m³, kg, ls' }) +
        Form.f({ n: 'volume', l: 'Volume kontrak', v: it.volume ? F.angP(it.volume, 4) : '', angka: 1 }) + Form.f({ n: 'harga', l: 'Harga satuan (Rp)', v: it.harga ? F.ang(it.harga) : '', angka: 1 }) + '</div>',
      kirim: function (d) { d.id = it.id; d.id_kontrak = idK; d.addendum = !!addendum; return T('kontrak.simpanItem', d).then(function () { Toast.tampil('Item tersimpan', 'ok'); Router.muatUlang(); }); } });
  },
  unduhTemplate: function (kode) {
    var kepala = ['Kode', 'Uraian Pekerjaan', 'Satuan', 'Volume Kontrak', 'Harga Satuan', 'Jumlah', 'Bobot %'];
    Berkas.ekspor('template-item-kontrak.xlsx', kepala, [['I', 'PEKERJAAN PERSIAPAN', '', '', '', '', ''], ['1.1', 'Pembersihan lahan', 'm²', 500, 15000, '', ''], ['1.2', 'Pagar sementara', 'm', 120, 175000, '', ''],
      ['II', 'PEKERJAAN STRUKTUR', '', '', '', '', ''], ['2.1', 'Beton K-300 kolom', 'm³', 45, 1350000, '', '']], 'Item Kontrak').catch(Toast.galat);
  },
  /* Impor: baca di browser → pratinjau + validasi → ringkasan → simpan bertahap 500 baris */
  impor: function (k, total) {
    Berkas.pilih('.xlsx,.xls,.csv').then(function (file) {
      if (!file) return;
      Muat.mulai();
      Promise.all([Berkas.bacaTabel(file), file.size < 4e6 ? Berkas.base64(file) : Promise.resolve(null)]).then(function (h) {
        Muat.selesai();
        var aoa = h[0], iKepala = aoa.findIndex(function (r) { var s = r.join('|').toLowerCase(); return s.indexOf('kode') > -1 && s.indexOf('uraian') > -1; });
        if (iKepala < 0) throw new Error('Baris judul kolom (Kode, Uraian Pekerjaan, …) tidak ditemukan. Gunakan template.');
        var kep = aoa[iKepala].map(function (x) { return String(x).toLowerCase(); }), cari = function (kata) { return kep.findIndex(function (x) { return x.indexOf(kata) > -1; }); };
        var ix = { kode: cari('kode'), uraian: cari('uraian'), satuan: cari('satuan'), volume: cari('volume'), harga: cari('harga') };
        if (ix.volume < 0 || ix.harga < 0) throw new Error('Kolom Volume Kontrak / Harga Satuan tidak ditemukan.');
        var kode = {}, rows = [], salah = 0, totalImpor = 0, nItem = 0;
        aoa.slice(iKepala + 1).forEach(function (r, i) {
          var o = { kode: String(r[ix.kode] == null ? '' : r[ix.kode]).trim(), uraian: String(r[ix.uraian] || '').trim(), satuan: ix.satuan > -1 ? String(r[ix.satuan] || '').trim() : '', volume: F.angka(r[ix.volume]), harga: F.angka(r[ix.harga]), baris: iKepala + i + 2 };
          if (!o.kode && !o.uraian) return;
          var judul = !o.volume && !o.harga && String(r[ix.volume]).trim() === '' && String(r[ix.harga]).trim() === '';
          o.judul = judul;
          if (!o.uraian) o.galat = 'Uraian kosong';
          else if (!judul) {
            if (!o.kode) o.galat = 'Kode kosong';
            else if (kode[o.kode]) o.galat = 'Kode ganda';
            else if (!(o.volume > 0)) o.galat = 'Volume kosong/0';
            else if (!(o.harga > 0)) o.galat = 'Harga bukan angka';
            else if (!o.satuan) o.galat = 'Satuan kosong';
            kode[o.kode] = 1;
            if (!o.galat) { totalImpor += Math.round(o.volume * o.harga); nItem++; }
          }
          if (o.galat) salah++;
          rows.push(o);
        });
        var selisih = totalImpor - k.nilai;
        Modal.buka({ judul: 'Pratinjau Impor · ' + file.name, lebar: true,
          isi: '<div class="grid g3" style="margin-bottom:14px"><div class="kartu kpi"><span class="redup">Item pekerjaan</span><span class="nilai">' + nItem + '</span></div><div class="kartu kpi"><span class="redup">Total nilai item</span><span class="nilai" style="font-size:20px">' + F.rp(totalImpor) + '</span></div>' +
            '<div class="kartu kpi"><span class="redup">Selisih vs nilai SPK</span><span class="nilai ' + (selisih ? 'oranye' : 'hijau') + '" style="font-size:20px">' + F.rp(selisih) + '</span></div></div>' +
            (salah ? '<div class="catatan-box bahaya" style="margin-bottom:12px">' + ikon('awas', 's') + '<span>' + salah + ' baris salah (ditandai merah). Perbaiki file lalu impor ulang.</span></div>' : '') +
            (selisih && !salah ? '<div class="catatan-box warn" style="margin-bottom:12px">' + ikon('awas', 's') + '<span>Total item ≠ nilai kontrak di SPK (' + F.rp(k.nilai) + ').</span></div><label class="cek" style="margin-bottom:12px"><input type="checkbox" id="sesuaikan" checked> Sesuaikan nilai kontrak menjadi ' + F.rp(totalImpor) + '</label>' : '') +
            (total ? '<div class="catatan-box info" style="margin-bottom:12px">' + ikon('info', 's') + '<span>Item lama akan diganti seluruhnya.</span></div>' : '') +
            '<div class="tbl-bungkus" style="max-height:50vh"><table class="tbl"><thead><tr><th>Baris</th><th>Kode</th><th>Uraian</th><th>Sat</th><th class="n">Volume</th><th class="n">Harga</th><th class="n">Jumlah</th><th>Cek</th></tr></thead><tbody>' +
            rows.map(function (o) { return '<tr' + (o.judul ? ' class="judul-kel"' : '') + (o.galat ? ' style="background:#FEF2F2"' : '') + '><td class="redup">' + o.baris + '</td><td>' + F.esc(o.kode) + '</td><td>' + F.esc(o.uraian) + '</td><td>' + F.esc(o.satuan) + '</td><td class="n">' + (o.judul ? '' : F.angP(o.volume, 4)) + '</td><td class="n">' + (o.judul ? '' : F.ang(o.harga)) + '</td><td class="n">' + (o.judul ? '' : F.ang(o.volume * o.harga)) + '</td><td>' + (o.galat ? '<span class="merah kecil tebal">' + o.galat + '</span>' : (o.judul ? '<span class="redup kecil">judul</span>' : ikon('cek', 's hijau'))) + '</td></tr>'; }).join('') + '</tbody></table></div>',
          tombol: [{ label: 'Batal' }, { label: 'Simpan ' + rows.length + ' baris', kelas: 'utama', fn: function (m) {
            if (salah) { Toast.tampil('Masih ada baris salah.', 'galat'); return false; }
            var sesuai = $('#sesuaikan', m.el) ? $('#sesuaikan', m.el).checked : false, kirim = rows.map(function (o) { return { kode: o.kode, uraian: o.uraian, satuan: o.satuan, volume: o.judul ? '' : o.volume, harga: o.judul ? '' : o.harga }; });
            var bag = []; for (var i = 0; i < kirim.length; i += 500) bag.push(kirim.slice(i, i + 500));
            var jalan = bag.reduce(function (pr, b, i) { return pr.then(function () { return T('kontrak.impor', { id_kontrak: k.id, rows: b, lanjut: i > 0, akhir: i === bag.length - 1, sesuaikanNilai: sesuai, arsip: i === 0 && h[1] ? { nama: file.name, data: h[1], mime: file.type } : null }); }); }, Promise.resolve());
            return jalan.then(function () { Toast.tampil('Impor selesai: ' + nItem + ' item', 'ok'); Router.muatUlang(); });
          } }] });
      }).catch(function (er) { Muat.selesai(); Toast.galat(er); });
    });
  },
  rencana: function (k) {
    var r = (k.rencana || []).slice(); while (r.length < 6) r.push('');
    var isi = function () { return r.map(function (v, i) { return '<div class="field"><label>Minggu ' + (i + 1) + ' (%)</label><input name="m' + i + '" value="' + (v === '' ? '' : F.angP(v)) + '" inputmode="decimal"></div>'; }).join(''); };
    var m = Modal.buka({ judul: 'Rencana Kurva S (% kumulatif)', lebar: true, isi: '<p class="redup" style="margin-top:0">Isi persentase rencana <b>kumulatif</b> per minggu (harus naik sampai 100%).</p><div class="form-grid" id="gridRen" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">' + isi() + '</div><button class="btn kecil" id="tambahMg" style="margin-top:10px">' + ikon('tambah', 's') + ' Tambah minggu</button><div class="galat-umum"></div>',
      tombol: [{ label: 'Batal' }, { label: 'Simpan', kelas: 'utama', fn: function (m) { var v = $$('#gridRen input', m.el).map(function (e) { return e.value.trim(); }).filter(String).map(F.angka); return T('kontrak.simpanRencana', { id: k.id, rencana: v }).then(function () { Toast.tampil('Rencana tersimpan', 'ok'); Router.muatUlang(); }); } }] });
    $('#tambahMg', m.el).onclick = function () { r = $$('#gridRen input', m.el).map(function (e) { return e.value; }); r.push(''); $('#gridRen', m.el).innerHTML = isi(); };
  }
};

Router.daftar('kontrak', {
  judul: 'Kontrak',
  muat: function (q, prm) { return prm && prm[0] ? [['kontrak.detail', { id: prm[0] }]] : [['kontrak.list', L({})], ['master.data', L({})]]; },
  render: function (ctx) { return ctx.prm[0] ? this.detail(ctx) : this.daftar(ctx); },
  daftar: function (ctx) {
    var st = HST.kontrak = HST.kontrak || { cari: '', status: 'aktif' };
    var admin = Sesi.punya('admin superadmin');
    return Promise.all([Q('kontrak.list', L({})), admin ? Q('master.data', L({})) : Promise.resolve(null)]).then(function (h) {
      if (ctx.basi()) return;
      var semua = h[0], master = h[1];
      var gambar = function () {
        var c = st.cari.toLowerCase(), rows = semua.filter(function (r) { return (st.status === 'semua' || r.status === st.status) && (!c || (r.no_spk + ' ' + r.subkon + ' ' + r.uraian + ' ' + r.proyek).toLowerCase().indexOf(c) > -1); });
        $('#tblKontrak', ctx.el).innerHTML = rows.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Subkontraktor / SPK</th><th class="sembunyi-hp">Proyek</th><th class="n">Nilai Kontrak</th><th>Progres</th><th class="n sembunyi-hp">Dibayar</th><th>Status</th></tr></thead><tbody>' +
          rows.map(function (r, i) { return '<tr class="klik" data-aksi="buka" data-id="' + r.id + '" data-pf="#/kontrak/' + r.id + '"><td><div class="sel-nama"><span class="inisial' + (i % 2 ? ' o' : '') + '">' + F.esc(F.inisial(r.subkon)) + '</span><div><b>' + F.esc(r.subkon) + '</b><div class="redup kecil">' + F.esc(r.no_spk) + ' · ' + F.esc(r.uraian) + '</div></div></div></td><td class="sembunyi-hp">' + F.esc(r.proyek) + Sesi.labelPt(r.perusahaan) + '</td><td class="n">' + F.rp(r.nilai) + '</td>' +
            '<td style="min-width:140px"><div class="baris" style="flex-wrap:nowrap">' + UI.bilah(r.progres) + '<span class="num kecil tebal">' + F.pct(r.progres, 1) + '</span></div><div class="redup kecil">' + (r.minggu ? 'Minggu ke-' + r.minggu : 'Belum ada progres') + '</div></td><td class="n sembunyi-hp">' + F.rp(r.dibayar) + '</td><td>' + UI.status(r.status === 'aktif' ? r.kesehatan : r.status, r.status === 'aktif' ? null : r.status) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.kosong('Tidak ada kontrak', admin ? 'Klik <b>Kontrak baru</b> untuk mulai.' : '');
      };
      ctx.el.innerHTML = '<div class="baris antara" style="margin-bottom:16px"><div class="baris" style="flex:1"><label class="cari">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari SPK, subkon, pekerjaan…" value="' + F.esc(st.cari) + '"></label>' +
        '<div class="segmen">' + ['aktif', 'selesai', 'semua'].map(function (s) { return '<button data-aksi="status" data-s="' + s + '" class="' + (st.status === s ? 'aktif' : '') + '">' + s.charAt(0).toUpperCase() + s.slice(1) + '</button>'; }).join('') + '</div></div>' +
        (admin ? '<button class="btn utama" data-aksi="baru">' + ikon('tambah', 's') + ' Kontrak baru</button>' : '') + '</div><section class="kartu" id="tblKontrak"></section>';
      gambar();
      ctx.aksi('cari', debounce(function (el) { st.cari = el.value; gambar(); }, 150));
      ctx.aksi('status', function (el) { st.status = el.getAttribute('data-s'); $$('.segmen button', ctx.el).forEach(function (b) { b.classList.toggle('aktif', b === el); }); gambar(); });
      ctx.aksi('buka', function (el) { Router.ke('#/kontrak/' + el.getAttribute('data-id')); });
      ctx.aksi('baru', function () { if (Sesi.perluPt()) Kontrak.form(null, master); });
    });
  },
  detail: function (ctx) {
    var id = ctx.prm[0], admin = Sesi.punya('admin superadmin'), tab = ctx.q.tab || 'item';
    return Promise.all([Q('kontrak.detail', { id: id }), admin ? Q('master.data', L({})) : Promise.resolve(null)]).then(function (h) {
      if (ctx.basi()) return;
      var d = h[0], k = d.kontrak, rk = d.ringkas, items = d.items, punyaProgres = d.periode.length > 0;
      App.judul(rk.subkon + ' — ' + k.no_spk, 'Kontrak · ' + (d.proyek || {}).nama);
      var selisih = d.total_item - (+k.nilai);
      var kepala = '<div class="baris antara" style="margin-bottom:16px"><a href="#/kontrak" class="btn kecil">' + ikon('kembali', 's') + ' Kontrak</a><div class="baris">' +
        '<a class="btn" href="#/progres?k=' + k.id + '">' + ikon('progres', 's') + ' Progres</a>' +
        (admin ? (!d.pengajuan.some(function (p) { return ['BATAL', 'DIKEMBALIKAN'].indexOf(p.status) < 0; }) ? '<button class="btn bahaya" data-aksi="hapusK" title="Hapus kontrak salah entri">' + ikon('hapus', 's') + ' Hapus</button>' : '') + '<button class="btn" data-aksi="edit">' + ikon('edit', 's') + ' Ubah</button>' + (+k.dp_persen > 0 && !d.pengajuan.some(function (p) { return p.jenis === 'DP' && p.status !== 'BATAL'; }) ? '<button class="btn aksen" data-aksi="ajuDp">' + ikon('uang', 's') + ' Ajukan uang muka</button>' : '') +
          (rk.progres >= 100 && !d.pengajuan.some(function (p) { return p.jenis === 'RETENSI' && p.status !== 'BATAL'; }) ? '<button class="btn" data-aksi="ajuRet">' + ikon('uang', 's') + ' Lepas retensi</button>' : '') : '') + '</div></div>';
      var info = '<div class="grid g4" style="margin-bottom:20px">' +
        '<div class="kartu kpi"><span class="redup">Nilai kontrak' + (+k.addendum_ke ? ' (addendum ' + k.addendum_ke + ')' : '') + '</span><span class="nilai" style="font-size:22px">' + F.rp(k.nilai) + '</span><span class="ket"><span>DP ' + F.angP(k.dp_persen) + '% · Retensi ' + F.angP(k.retensi_persen) + '% · ' + F.esc(d.pph_label || (d.subkon || {}).jenis_pph || '') + (k.pph_ditanggung === 'pemilik' ? ' · <b>PPh ≈ ' + F.rp(Math.round(+k.nilai * (+(((Sesi.boot.set || {}).tarif_pph || {})[(d.subkon || {}).jenis_pph] || {}).tarif || 0) / 100)) + ' ditanggung pemilik</b>, subkon terima penuh' : ' · PPh dipotong dari pembayaran') + '</span></span></div>' +
        '<div class="kartu kpi"><span class="redup">Progres s.d. ini</span><span class="nilai" style="font-size:22px">' + F.pct(rk.progres) + '</span>' + UI.bilah(rk.progres) + '</div>' +
        '<div class="kartu kpi"><span class="redup">Nilai progres</span><span class="nilai" style="font-size:22px">' + F.rp(rk.nilai_kum) + '</span><span class="ket">' + (rk.minggu ? 'Minggu ke-' + rk.minggu : 'Belum ada progres') + '</span></div>' +
        '<div class="kartu kpi"><span class="redup">Dibayar (bruto)</span><span class="nilai" style="font-size:22px">' + F.rp(rk.dibayar) + '</span><span class="ket">' + d.pengajuan.length + ' pengajuan</span></div></div>';
      var tabs = '<div class="tabs">' + [['item', 'Item Pekerjaan (' + items.filter(function (i) { return i.jenis !== 'judul'; }).length + ')'], ['periode', 'Periode Progres (' + d.periode.length + ')'], ['pengajuan', 'Pengajuan (' + d.pengajuan.length + ')'], ['info', 'Info Kontrak']]
        .map(function (t) { return '<button data-aksi="tab" data-t="' + t[0] + '" class="' + (tab === t[0] ? 'aktif' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
      var isi = '';
      if (tab === 'item') {
        isi = UI.kartu('Item Pekerjaan', 'Bobot dihitung otomatis dari harga satuan (total 100%).' + (selisih ? ' <span class="oranye tebal">Total item ' + F.rp(d.total_item) + ' ≠ nilai kontrak.</span>' : ''),
          items.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Kode</th><th>Uraian Pekerjaan</th><th>Sat</th><th class="n">Volume</th><th class="n">Harga Satuan</th><th class="n">Jumlah</th><th class="n">Bobot</th>' + (admin ? '<th></th>' : '') + '</tr></thead><tbody>' +
            items.map(function (it) {
              if (it.jenis === 'judul') return '<tr class="judul-kel"><td>' + F.esc(it.kode) + '</td><td colspan="' + (admin ? 6 : 6) + '">' + F.esc(it.uraian) + '</td>' + (admin ? '<td class="n">' + (punyaProgres ? '' : '<button class="btn kecil" data-aksi="ubahItem" data-id="' + it.id + '">' + ikon('edit', 's') + '</button>') + '</td>' : '') + '</tr>';
              return '<tr><td>' + F.esc(it.kode) + (it.jenis === 'tambah' ? ' <span class="pill biru">tambah</span>' : '') + '</td><td>' + F.esc(it.uraian) + '</td><td>' + F.esc(it.satuan) + '</td><td class="n">' + F.angP(it.volume, 4) + '</td><td class="n">' + F.ang(it.harga) + '</td><td class="n">' + F.ang(it.jumlah) + '</td><td class="n">' + F.pct(it.bobot, 2) + '</td>' +
                (admin ? '<td class="n" style="white-space:nowrap"><button class="btn kecil" data-aksi="ubahItem" data-id="' + it.id + '" title="Ubah">' + ikon('edit', 's') + '</button>' + (punyaProgres ? '' : ' <button class="btn kecil bahaya" data-aksi="hapusItem" data-id="' + it.id + '" title="Hapus">' + ikon('hapus', 's') + '</button>') + '</td>' : '') + '</tr>';
            }).join('') + '</tbody><tfoot><tr><td colspan="5">Total</td><td class="n">' + F.ang(d.total_item) + '</td><td class="n">100%</td>' + (admin ? '<td></td>' : '') + '</tr></tfoot></table></div>'
            : UI.kosong('Belum ada item pekerjaan', admin ? 'Tambah manual atau impor dari template Excel.' : ''),
          admin ? '<div class="baris"><button class="btn kecil" data-aksi="template">' + ikon('unduh', 's') + ' Template</button>' + (punyaProgres ? '<button class="btn kecil aksen" data-aksi="addendum">' + ikon('tambah', 's') + ' Addendum item</button>' :
            '<button class="btn kecil" data-aksi="impor">' + ikon('impor', 's') + ' Impor</button><button class="btn kecil utama" data-aksi="tambahItem">' + ikon('tambah', 's') + ' Tambah item</button>') + '</div>' : '');
      } else if (tab === 'periode') {
        isi = UI.kartu('Periode Progres', 'Rekap progres mingguan dan kurva S', d.periode.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Minggu</th><th>Tanggal</th><th class="n">Progres periode</th><th class="n">Kumulatif</th><th class="n">Nilai s.d. ini</th><th>Status</th></tr></thead><tbody>' +
          d.periode.map(function (p) { return '<tr class="klik" data-aksi="bukaPer" data-id="' + p.id + '"><td><b>' + p.minggu_awal + (+p.panjang === 2 ? '–' + p.minggu_akhir : '') + '</b></td><td>' + F.tglP(p.tgl_mulai) + ' – ' + F.tgl(p.tgl_selesai) + '</td><td class="n">' + F.pct(p.progres_ini) + '</td><td class="n">' + F.pct(p.progres_kum) + '</td><td class="n">' + F.rp(p.nilai_kum) + '</td><td>' + UI.statusPer(p.status) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada periode progres', '<a href="#/progres?k=' + k.id + '">Buka input progres</a>'),
          '<div class="baris"><a class="btn kecil" href="#/progres?k=' + k.id + '&v=rekap">' + ikon('laporan', 's') + ' Kurva S</a>' + (admin ? '<button class="btn kecil" data-aksi="rencana">' + ikon('kalender', 's') + ' Rencana kurva S</button>' : '') + '</div>');
      } else if (tab === 'pengajuan') {
        isi = UI.kartu('Pengajuan Pembayaran', 'Uang muka, termin, dan pelepasan retensi', d.pengajuan.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No.</th><th>Jenis</th><th class="n">Bruto</th><th class="n">Ditransfer</th><th>Status</th><th class="sembunyi-hp">Dibuat</th></tr></thead><tbody>' +
          d.pengajuan.map(function (p) { return '<tr class="klik" data-aksi="bukaAju" data-id="' + p.id + '"><td><b>' + F.esc(p.no) + '</b></td><td>' + UI.JENIS[p.jenis] + '</td><td class="n">' + F.rp(p.bayar_bruto) + '</td><td class="n">' + F.rp(p.ditransfer) + '</td><td>' + UI.status(p.status) + '</td><td class="sembunyi-hp">' + F.tgl(p.dibuat) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada pengajuan'));
      } else {
        var s = d.subkon || {};
        isi = '<div class="grid g2">' + UI.kartu('Kontrak', '', '<div class="kartu-isi"><dl class="dl"><dt>No. SPK</dt><dd>' + F.esc(k.no_spk) + '</dd><dt>Tanggal SPK</dt><dd>' + F.tgl(k.tgl_spk) + '</dd><dt>Pekerjaan</dt><dd>' + F.esc(k.uraian) + '</dd><dt>Proyek</dt><dd>' + F.esc((d.proyek || {}).nama) + '</dd><dt>Periode default</dt><dd>' + k.periode_default + ' minggu</dd><dt>Masa pemeliharaan</dt><dd>' + k.masa_pelihara_hari + ' hari</dd><dt>Status</dt><dd>' + UI.status(k.status, k.status) + (admin ? ' <button class="btn kecil" data-aksi="ubahStatus">Ubah</button>' : '') + '</dd></dl></div>') +
          UI.kartu('Subkontraktor', '', '<div class="kartu-isi"><dl class="dl"><dt>Nama</dt><dd>' + F.esc(s.nama) + '</dd><dt>Jenis</dt><dd>' + (s.jenis === 'pribadi' ? 'Orang pribadi' : 'Badan usaha') + '</dd><dt>NPWP</dt><dd>' + F.esc(s.npwp || '-') + '</dd><dt>Sertifikat</dt><dd>' + F.esc(s.sertifikat || '-') + '</dd><dt>Rekening</dt><dd>' + F.esc(s.rekening || '-') + '</dd><dt>PPh</dt><dd>' + F.esc(d.pph_label || s.jenis_pph) + '</dd></dl></div>') + '</div>';
      }
      ctx.el.innerHTML = kepala + info + tabs + isi;
      var cariItem = function (iid) { return items.filter(function (x) { return x.id === iid; })[0]; };
      ctx.aksi('tab', function (el) { Router.ke('#/kontrak/' + id + '?tab=' + el.getAttribute('data-t')); });
      ctx.aksi('edit', function () { Kontrak.form(k, h[1]); });
      ctx.aksi('hapusK', function (b) {
        Modal.konfirmasi('Hapus kontrak', 'Hapus kontrak <b>' + F.esc(k.no_spk) + '</b> beserta ' + [items.filter(function (i) { return i.jenis !== 'judul'; }).length + ' item pekerjaan', d.periode.length ? d.periode.length + ' periode progres' : '', d.pengajuan.length ? d.pengajuan.length + ' pengajuan yang ditolak/batal (' + d.pengajuan.map(function (p) { return F.esc(p.no); }).join(', ') + ')' : ''].filter(String).join(', ') + '? Gunakan ini hanya untuk kontrak yang salah entri atau dobel. Data yang dihapus tidak bisa dikembalikan.', 'Hapus kontrak', 'bahaya').then(function (ya) {
          if (!ya) return; b.classList.add('sibuk');
          T('kontrak.hapus', { id: k.id }).then(function () { Toast.tampil('Kontrak ' + k.no_spk + ' dihapus.', 'ok'); Router.ke('#/kontrak'); }, function (er) { b.classList.remove('sibuk'); Toast.galat(er); });
        });
      });
      ctx.aksi('tambahItem', function () { Kontrak.formItem(id, null, false); });
      ctx.aksi('addendum', function () { Kontrak.formItem(id, null, true); });
      ctx.aksi('ubahItem', function (el) { Kontrak.formItem(id, cariItem(el.getAttribute('data-id')), punyaProgres); });
      ctx.aksi('hapusItem', function (el) { var it = cariItem(el.getAttribute('data-id')); Modal.konfirmasi('Hapus item', 'Hapus item <b>' + F.esc(it.kode + ' ' + it.uraian) + '</b>?', 'Hapus', 'bahaya').then(function (y) { if (y) T('kontrak.hapusItem', { id: it.id }).then(function () { Router.muatUlang(); }, Toast.galat); }); });
      ctx.aksi('template', function () { Kontrak.unduhTemplate(); });
      ctx.aksi('impor', function () { Kontrak.impor({ id: id, nilai: +k.nilai }, items.length); });
      ctx.aksi('rencana', function () { Kontrak.rencana(k); });
      ctx.aksi('bukaPer', function (el) { Router.ke('#/progres?k=' + id + '&p=' + el.getAttribute('data-id')); });
      ctx.aksi('bukaAju', function (el) { Router.ke('#/pengajuan/' + el.getAttribute('data-id')); });
      ctx.aksi('ubahStatus', function () { Modal.form({ judul: 'Status kontrak', isi: Form.f({ n: 'status', l: 'Status', t: 'select', v: k.status, op: [['aktif', 'Aktif'], ['selesai', 'Selesai'], ['batal', 'Batal']] }), kirim: function (f) { return T('kontrak.status', { id: id, status: f.status }).then(function () { Router.muatUlang(); }); } }); });
      ctx.aksi('ajuDp', function () { Pengajuan.buatSekaligus(id, 'DP'); });
      ctx.aksi('ajuRet', function () { Pengajuan.buatSekaligus(id, 'RETENSI'); });
    });
  }
});
