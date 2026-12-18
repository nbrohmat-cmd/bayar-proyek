/* hal-harian.js — pekerja harian: data pekerja, absensi & lembur (mobile-first), pengajuan upah per periode + detail. */
'use strict';
var Harian = {
  formPekerja: function (w) {
    w = w || {};
    Modal.form({ judul: w.id ? 'Ubah Pekerja' : 'Tambah Pekerja', isi: '<div class="form-grid">' + Form.f({ n: 'nama', l: 'Nama', w: 1, v: w.nama, penuh: 1 }) + Form.f({ n: 'nik', l: 'NIK (16 digit)', v: w.nik, attr: ' inputmode="numeric" maxlength="16"' }) +
      Form.f({ n: 'kelompok', l: 'Kelompok / mandor', v: w.kelompok }) + Form.f({ n: 'gaji_harian', l: 'Gaji pokok per hari (Rp)', w: 1, v: w.gaji_harian ? F.ang(w.gaji_harian) : '', angka: 1, help: 'Lembur per jam = gaji per hari ÷ 8' }) +
      Form.f({ n: 'uang_makan', l: 'Uang makan per hari (Rp)', v: w.uang_makan ? F.ang(w.uang_makan) : '', angka: 1 }) + Form.f({ n: 'hp', l: 'No. HP', v: w.hp, t: 'tel' }) +
      '<div class="field" style="align-self:end">' + Form.f({ n: 'npwp_ada', l: 'Punya NPWP / NIK terdaftar', t: 'cek', v: w.npwp_ada === true || w.npwp_ada === 'TRUE' || w.npwp_ada === 'true' }) + Form.f({ n: 'aktif', l: 'Aktif', t: 'cek', v: w.id ? (w.aktif === true || w.aktif === 'TRUE' || w.aktif === 'true') : true }) + '</div></div>',
      kirim: function (d) { d.id = w.id; return T('harian.simpanPekerja', L(d, w.id_perusahaan)).then(function () { Toast.tampil('Pekerja tersimpan', 'ok'); Router.muatUlang(); }); } });
  },
  imporPekerja: function () {
    Modal.buka({ judul: 'Impor Data Pekerja', isi: '<p style="margin-top:0">Kolom: <b>Nama, NIK, NPWP (Ya/Tidak), Gaji Harian, Uang Makan, Kelompok, HP</b>. Pekerja dengan NIK yang sama akan diperbarui.</p>',
      tombol: [{ label: ikon('unduh', 's') + ' Template', fn: function () { Berkas.ekspor('template-pekerja.xlsx', ['Nama', 'NIK', 'NPWP', 'Gaji Harian', 'Uang Makan', 'Kelompok', 'HP'], [['Andi Saputra', '3201010101900001', 'Ya', 150000, 25000, 'Mandor Joko', '081234567890']], 'Pekerja'); return false; } },
        { label: ikon('impor', 's') + ' Pilih file', kelas: 'utama', fn: function () {
          return Berkas.pilih().then(function (f) {
            if (!f) return false;
            return Berkas.bacaTabel(f).then(function (aoa) {
              var kep = (aoa[0] || []).map(function (x) { return String(x).toLowerCase(); }), i = function (k) { return kep.findIndex(function (x) { return x.indexOf(k) > -1; }); };
              var ix = { nama: i('nama'), nik: i('nik'), npwp: i('npwp'), gaji: i('gaji'), makan: i('makan'), kel: i('kelompok') > -1 ? i('kelompok') : i('mandor'), hp: i('hp') };
              var rows = aoa.slice(1).filter(function (r) { return String(r[ix.nama] || '').trim(); }).map(function (r) { return { nama: r[ix.nama], nik: ix.nik > -1 ? String(r[ix.nik]) : '', npwp_ada: ix.npwp > -1 ? r[ix.npwp] : '', gaji_harian: F.angka(r[ix.gaji]), uang_makan: ix.makan > -1 ? F.angka(r[ix.makan]) : 0, kelompok: ix.kel > -1 ? r[ix.kel] : '', hp: ix.hp > -1 ? String(r[ix.hp]) : '' }; });
              return T('harian.imporPekerja', L({ rows: rows })).then(function (h) { Toast.tampil(h.tambah + ' baru, ' + h.ubah + ' diperbarui, ' + h.lewat + ' dilewati', 'ok'); Router.muatUlang(); });
            });
          });
        } }] });
  },
  buat: function () {
    var prs = Sesi.proyekPt(); if (!prs.length) { Toast.tampil('Belum ada proyek.', 'galat'); return; }
    var akhir = F.hariIni(), awal = F.tambahHari(akhir, -6);
    var m = Modal.buka({ judul: 'Pengajuan Upah Harian', lebar: true,
      isi: '<div class="form-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))" id="fPrev">' + Form.f({ n: 'id_proyek', l: 'Proyek', t: 'select', v: Sesi.pr, op: prs.map(function (p) { return [p.id, p.nama]; }) }) +
        Form.f({ n: 'tgl_mulai', l: 'Dari tanggal', t: 'date', v: awal }) + Form.f({ n: 'tgl_selesai', l: 'Sampai tanggal', t: 'date', v: akhir }) + Form.f({ n: 'kelompok', l: 'Kelompok (opsional)', ph: 'Semua kelompok' }) + '</div>' +
        '<div class="baris" style="margin:12px 0"><button class="btn" id="btnHitung">' + ikon('segarkan', 's') + ' Hitung dari absensi</button></div><div id="hasilPrev" class="redup">Tekan Hitung untuk melihat rincian upah per pekerja.</div><div class="galat-umum"></div>',
      tombol: [{ label: 'Batal' }, { label: ikon('kirim', 's') + ' Ajukan ke Manager', kelas: 'utama', fn: function (m) { var f = Form.baca($('#fPrev', m.el)); return T('harian.buat', f).then(function (r) { Toast.tampil('Pengajuan ' + r.no + ' dibuat', 'ok'); Router.ke('#/harian/' + r.id); }); } }] });
    var hitung = function () {
      var f = Form.baca($('#fPrev', m.el)), w = $('#hasilPrev', m.el); w.innerHTML = '<div class="kerangka-muat"><div></div></div>';
      T('harian.pratinjau', f).then(function (h) {
        var t = h.total;
        w.innerHTML = (h.bentrok.length ? '<div class="catatan-box bahaya" style="margin-bottom:10px">' + ikon('awas', 's') + '<span>Bertumpuk dengan: ' + F.esc(h.bentrok.join(', ')) + '</span></div>' : '') +
          (t.tinjau ? '<div class="catatan-box warn" style="margin-bottom:10px">' + ikon('awas', 's') + '<span>' + t.tinjau + ' pekerja ditandai untuk ditinjau konsultan pajak (bruto harian > Rp2,5 jt atau bulanan melewati batas).</span></div>' : '') +
          Harian.tabelRincian(h.rincian, t);
      }, function (er) { w.innerHTML = '<div class="catatan-box bahaya">' + F.esc(er.message) + '</div>'; });
    };
    $('#btnHitung', m.el).onclick = hitung; hitung();
  },
  tabelRincian: function (rows, t) {
    if (!rows.length) return UI.kosong('Tidak ada absensi pada periode ini');
    var kel = null;
    return '<div class="grid g4" style="margin-bottom:12px"><div class="kartu kpi"><span class="redup">Pekerja</span><span class="nilai">' + t.jml_pekerja + '</span><span class="ket">' + F.angP(t.total_hari, 1) + ' hari kerja · ' + F.angP(t.total_lembur, 1) + ' jam lembur</span></div>' +
      '<div class="kartu kpi"><span class="redup">Total bruto</span><span class="nilai" style="font-size:20px">' + F.rp(t.total_bruto) + '</span></div><div class="kartu kpi"><span class="redup">Total PPh 21</span><span class="nilai" style="font-size:20px">' + F.rp(t.total_pph) + '</span></div>' +
      '<div class="kartu kpi" style="border:2px solid var(--oranye);background:var(--oranye-soft)"><span class="tebal" style="color:#C2410C">Total diterima</span><span class="nilai" style="font-size:20px">' + F.rp(t.total_diterima) + '</span></div></div>' +
      '<div class="tbl-bungkus" style="max-height:52vh"><table class="tbl"><thead><tr><th>Nama</th><th class="n">Hari</th><th class="n">Lembur</th><th class="n">Upah pokok</th><th class="n">Uang makan</th><th class="n">Upah lembur</th><th class="n">Bruto</th><th class="n">PPh 21</th><th class="n">Diterima</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var h = '';
        if ((r.kelompok || '') !== kel) { kel = r.kelompok || ''; h = '<tr class="judul-kel"><td colspan="9">' + F.esc(kel || 'Tanpa kelompok') + '</td></tr>'; }
        return h + '<tr><td>' + F.esc(r.nama) + (r.tinjau === true || r.tinjau === 'TRUE' ? ' <span class="pill kuning">tinjau</span>' : '') + '</td><td class="n">' + F.angP(r.hari, 1) + '</td><td class="n">' + F.angP(r.jam_lembur, 1) + '</td><td class="n">' + F.ang(r.upah_pokok) + '</td><td class="n">' + F.ang(r.uang_makan) + '</td><td class="n">' + F.ang(r.upah_lembur) + '</td><td class="n">' + F.ang(r.bruto) + '</td><td class="n">' + F.ang(r.pph) + '</td><td class="n tebal">' + F.ang(r.diterima) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td>Total</td><td class="n">' + F.angP(t.total_hari, 1) + '</td><td class="n">' + F.angP(t.total_lembur, 1) + '</td><td class="n">' + F.ang(t.total_pokok) + '</td><td class="n">' + F.ang(t.total_makan) + '</td><td class="n">' + F.ang(t.total_upah_lembur) + '</td><td class="n">' + F.ang(t.total_bruto) + '</td><td class="n">' + F.ang(t.total_pph) + '</td><td class="n">' + F.ang(t.total_diterima) + '</td></tr></tfoot></table></div>';
  }
};

Router.daftar('harian', {
  judul: 'Pekerja Harian',
  muat: function (q, prm) { return prm && prm[0] ? [['harian.detail', { id: prm[0] }]] : [['harian.list', L({})], ['harian.pekerja', L({})]]; },
  render: function (ctx) { return ctx.prm[0] ? this.detail(ctx) : this.daftar(ctx); },
  daftar: function (ctx) {
    var tab = ctx.q.tab || HST.harianTab || 'upah', admin = Sesi.punya('admin superadmin');
    return Promise.all([Q('harian.list', L({})), Q('harian.pekerja', L({}))]).then(function (h) {
      if (ctx.basi()) return;
      App.judul('Pekerja Harian', Sesi.namaPt() + (Sesi.pr ? ' · ' + Sesi.namaPr() : ''));
      var aju = h[0], pk = h[1], st = HST.pekerja = HST.pekerja || { cari: '' };
      var isi;
      if (tab === 'upah') {
        isi = UI.kartu('Pengajuan Upah Harian', 'Upah pokok + uang makan + lembur (gaji/8 per jam), PPh 21 TER harian', aju.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No.</th><th class="sembunyi-hp">Proyek</th><th>Periode</th><th class="n sembunyi-hp">Pekerja</th><th class="n">Bruto</th><th class="n sembunyi-hp">PPh</th><th class="n sembunyi-hp">Diterima</th><th>Status</th></tr></thead><tbody>' +
          aju.map(function (r) { return '<tr class="klik" data-aksi="buka" data-id="' + r.id + '" data-pf="#/harian/' + r.id + '"><td><b>' + F.esc(r.no) + '</b><div class="redup kecil">' + F.esc(r.subkon) + '</div></td><td class="sembunyi-hp">' + F.esc(r.proyek) + Sesi.labelPt(r.perusahaan) + '</td><td>' + F.tglP(r.tgl_mulai) + ' – ' + F.tgl(r.tgl_selesai) + '</td><td class="n sembunyi-hp">' + r.jml_pekerja + '</td><td class="n">' + F.rp(r.bayar_bruto) + '</td><td class="n sembunyi-hp">' + F.rp(r.pph) + '</td><td class="n sembunyi-hp">' + F.rp(r.ditransfer) + '</td><td>' + UI.status(r.status) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada pengajuan upah', admin ? 'Isi absensi dulu, lalu klik <b>Buat pengajuan</b>.' : ''),
          admin ? '<button class="btn utama kecil" data-aksi="buat">' + ikon('tambah', 's') + ' Buat pengajuan</button>' : '');
      } else {
        var c = st.cari.toLowerCase(), rows = pk.filter(function (w) { return !c || (w.nama + ' ' + w.kelompok + ' ' + w.nik).toLowerCase().indexOf(c) > -1; });
        isi = '<div class="baris antara" style="margin-bottom:14px"><label class="cari">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari nama, kelompok, NIK…" value="' + F.esc(st.cari) + '"></label>' + (admin ? '<div class="baris"><button class="btn" data-aksi="impor">' + ikon('impor', 's') + ' Impor</button><button class="btn utama" data-aksi="tambah">' + ikon('tambah', 's') + ' Tambah pekerja</button></div>' : '') + '</div>' +
          '<section class="kartu">' + (rows.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Nama</th><th>Kelompok</th><th class="sembunyi-hp">NIK</th><th class="sembunyi-hp">NPWP</th><th class="n">Gaji/hari</th><th class="n sembunyi-hp">Makan/hari</th><th class="n sembunyi-hp">Lembur/jam</th><th>Status</th></tr></thead><tbody>' +
            rows.map(function (w) { var akt = w.aktif === true || w.aktif === 'TRUE' || w.aktif === 'true'; return '<tr class="' + (admin ? 'klik' : '') + '" data-aksi="ubah" data-id="' + w.id + '"><td><b>' + F.esc(w.nama) + '</b></td><td>' + F.esc(w.kelompok || '-') + '</td><td class="sembunyi-hp">' + F.esc(w.nik || '-') + '</td><td class="sembunyi-hp">' + (w.npwp_ada === true || w.npwp_ada === 'TRUE' ? 'Ada' : '<span class="oranye">Tidak (+20%)</span>') + '</td><td class="n">' + F.rp(w.gaji_harian) + '</td><td class="n sembunyi-hp">' + F.rp(w.uang_makan) + '</td><td class="n sembunyi-hp">' + F.rp(Hitung.upahLembur(w.gaji_harian, 1, Sesi.boot.set.lembur)) + '</td><td>' + UI.status(akt ? 'aktif' : 'batal', akt ? 'Aktif' : 'Nonaktif') + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada pekerja')) + '</section>';
      }
      ctx.el.innerHTML = '<div class="tabs"><button data-aksi="tab" data-t="upah" class="' + (tab === 'upah' ? 'aktif' : '') + '">Pengajuan Upah (' + aju.length + ')</button><button data-aksi="tab" data-t="pekerja" class="' + (tab === 'pekerja' ? 'aktif' : '') + '">Data Pekerja (' + pk.length + ')</button><a href="#/absensi" class="btn kecil" style="margin-left:auto;align-self:center">' + ikon('absensi', 's') + ' Absensi</a></div>' + isi;
      ctx.aksi('tab', function (el) { HST.harianTab = el.getAttribute('data-t'); Router.ke('#/harian?tab=' + HST.harianTab); });
      ctx.aksi('buka', function (el) { Router.ke('#/harian/' + el.getAttribute('data-id')); });
      ctx.aksi('buat', function () { if (Sesi.perluPt()) Harian.buat.apply(this, arguments); });
      ctx.aksi('tambah', function () { if (Sesi.perluPt()) Harian.formPekerja(); });
      ctx.aksi('impor', function () { if (Sesi.perluPt()) Harian.imporPekerja.apply(this, arguments); });
      ctx.aksi('ubah', function (el) { if (admin) Harian.formPekerja(pk.filter(function (w) { return w.id === el.getAttribute('data-id'); })[0]); });
      ctx.aksi('cari', debounce(function (el) { st.cari = el.value; Router.tampilkan({ diam: true }); }, 250));
    });
  },
  detail: function (ctx) {
    return Q('harian.detail', { id: ctx.prm[0] }).then(function (d) {
      if (ctx.basi()) return;
      var p = d.pengajuan, t = { jml_pekerja: p.jml_pekerja, total_hari: p.total_hari, total_lembur: p.total_lembur, total_pokok: p.total_pokok, total_makan: p.total_makan, total_upah_lembur: p.total_upah_lembur, total_bruto: p.total_bruto, total_pph: p.total_pph, total_diterima: p.total_diterima };
      App.judul('Upah Harian ' + F.tglP(p.tgl_mulai) + ' – ' + F.tgl(p.tgl_selesai), 'Pengajuan No. ' + p.no + ' · ' + (d.proyek || {}).nama);
      ctx.el.innerHTML = '<div class="baris antara" style="margin-bottom:16px"><a class="btn kecil" href="#/harian">' + ikon('kembali', 's') + ' Pekerja Harian</a><div class="baris">' + UI.status(p.status) + '<button class="btn kecil" data-aksi="xls">' + ikon('unduh', 's') + ' Excel</button></div></div>' +
        '<div class="grid g-2-1"><div>' + UI.kartu('Rincian Upah per Pekerja', (p.kelompok ? 'Kelompok ' + F.esc(p.kelompok) + ' · ' : '') + 'Lembur per jam = gaji pokok per hari ÷ 8', '<div class="kartu-isi">' + Harian.tabelRincian(d.rincian, t) + (p.catatan ? '<div class="catatan-box info" style="margin-top:12px">' + ikon('info', 's') + '<span>' + F.esc(p.catatan) + '</span></div>' : '') + '</div>') + '</div>' +
        '<div class="tumpuk" style="gap:20px;align-content:start">' + UI.kartu('Alur Persetujuan (6 Langkah)', '', '<div class="kartu-isi">' + Pengajuan.lini(d.riwayat, p.status) + '</div>') +
        UI.kartu('Tindakan', '', '<div class="kartu-isi">' + Pengajuan.tindakanHtml(d.tindakan, p.status, 'HR') + '</div>') + Pengajuan.dokumenHtml(d.dokumen) + '</div></div>';
      Pengajuan.pasangTindakan(ctx, 'HR', p.id, p.no);
      ctx.aksi('xls', function () { Berkas.ekspor('upah-' + p.no + '.xlsx', ['Nama', 'Kelompok', 'Hari', 'Jam lembur', 'Upah pokok', 'Uang makan', 'Upah lembur', 'Bruto', 'PPh 21', 'Diterima', 'Tanda tangan'], d.rincian.map(function (r) { return [r.nama, r.kelompok, +r.hari, +r.jam_lembur, +r.upah_pokok, +r.uang_makan, +r.upah_lembur, +r.bruto, +r.pph, +r.diterima, '']; }), 'Upah').catch(Toast.galat); });
    });
  }
});

Router.daftar('absensi', {
  judul: 'Absensi & Lembur',
  muat: function (q) { var pr = (q && q.pr) || Sesi.pr || (Sesi.proyekPt()[0] || {}).id; return pr ? [['harian.absensi', { id_proyek: pr, tanggal: (q && q.t) || F.hariIni() }]] : []; },
  render: function (ctx) {
    var prs = Sesi.proyekPt(), pr = ctx.q.pr || Sesi.pr || (prs[0] || {}).id, tgl = ctx.q.t || F.hariIni();
    if (!pr) { ctx.el.innerHTML = '<div class="kartu kartu-isi">' + UI.kosong('Belum ada proyek', 'Admin proyek perlu menambahkan proyek.') + '</div>'; return; }
    return Q('harian.absensi', { id_proyek: pr, tanggal: tgl }).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Absensi & Lembur', d.proyek.nama);
      var st = HST.absensi = HST.absensi || { kel: '' }, kunci = d.terkunci && d.terkunci.status !== 'DIKEMBALIKAN', bisa = Sesi.punya('pelaksana admin superadmin') && !kunci;
      var data = {}; d.baris.forEach(function (b) { data[b.id_pekerja] = { h: b.hadir, j: b.jam_lembur }; });
      var kels = []; d.baris.forEach(function (b) { if (b.kelompok && kels.indexOf(b.kelompok) < 0) kels.push(b.kelompok); });
      var ringkas = function () {
        var hadir = 0, setengah = 0, absen = 0, lembur = 0, upah = 0;
        d.baris.forEach(function (b) { var x = data[b.id_pekerja]; if (x.h === 1) hadir++; else if (x.h === 0.5) setengah++; else if (x.h === 0) absen++; lembur += x.j || 0;
          upah += (x.h || 0) * (b.gaji_harian + b.uang_makan) + Hitung.upahLembur(b.gaji_harian, x.j, Sesi.boot.set.lembur); });
        $('#ringkasAbs', ctx.el).innerHTML = '<span class="pill hijau">Hadir ' + hadir + '</span><span class="pill kuning">½ hari ' + setengah + '</span><span class="pill merah">Absen ' + absen + '</span><span class="pill">Lembur ' + F.angP(lembur, 1) + ' jam</span><span class="pill biru">± ' + F.rp(upah) + '</span>';
      };
      var baris = function (b) {
        var x = data[b.id_pekerja], seg = [[1, '1', 'on1'], [0.5, '½', 'on05'], [0, '0', 'on0']].map(function (s) { return '<button data-aksi="hadir" data-id="' + b.id_pekerja + '" data-v="' + s[0] + '" class="' + (x.h === s[0] ? s[2] : '') + '"' + (bisa ? '' : ' disabled') + '>' + s[1] + '</button>'; }).join('');
        return '<div class="absen" data-kel="' + F.esc(b.kelompok || '') + '"><div><b>' + F.esc(b.nama) + '</b><div class="redup kecil">' + F.esc(b.kelompok || '-') + ' · ' + F.rpS(b.gaji_harian) + '/hari</div></div><div class="seg3">' + seg + '</div>' +
          '<div class="lembur" title="Jam lembur"><span class="redup kecil">Lembur</span><button data-aksi="lembur" data-id="' + b.id_pekerja + '" data-v="-0.5"' + (bisa ? '' : ' disabled') + '>−</button><span id="j_' + b.id_pekerja + '">' + F.angP(x.j || 0, 1) + '</span><button data-aksi="lembur" data-id="' + b.id_pekerja + '" data-v="0.5"' + (bisa ? '' : ' disabled') + '>+</button></div></div>';
      };
      var hari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
      var minggu = []; for (var i = 6; i >= 0; i--) { var t = F.tambahHari(tgl, -i); minggu.push(t); }
      ctx.el.innerHTML = '<section class="kartu kartu-isi" style="margin-bottom:14px;display:grid;gap:12px"><div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">' +
        Form.f({ n: 'pr', l: 'Proyek', t: 'select', v: pr, op: prs.map(function (p) { return [p.id, p.nama]; }), attr: ' data-ubah="proyek"' }) +
        '<div class="field"><label>Tanggal</label><div class="baris" style="flex-wrap:nowrap"><button class="btn kecil" data-aksi="geser" data-v="-1" aria-label="Sebelumnya">‹</button><input type="date" data-ubah="tgl" value="' + tgl + '" max="' + F.hariIni() + '" style="height:36px;border:1px solid var(--garis-2);border-radius:8px;padding:0 8px;flex:1;min-width:0"><button class="btn kecil" data-aksi="geser" data-v="1" aria-label="Berikutnya"' + (tgl >= F.hariIni() ? ' disabled' : '') + '>›</button></div></div>' +
        (kels.length ? Form.f({ n: 'kel', l: 'Kelompok', t: 'select', v: st.kel, op: [['', 'Semua kelompok']].concat(kels.map(function (k) { return [k, k]; })), attr: ' data-ubah="kel"' }) : '') + '</div>' +
        '<div class="baris" style="gap:6px;overflow-x:auto;flex-wrap:nowrap">' + minggu.map(function (t) { var dd = new Date(t + 'T00:00:00Z'); return '<button class="btn kecil ' + (t === tgl ? 'utama' : '') + '" data-aksi="hari" data-t="' + t + '" style="flex-direction:column;height:auto;padding:6px 10px;gap:0"><span class="kecil">' + hari[dd.getUTCDay()] + ' ' + t.slice(8) + '</span><b>' + (d.rekapMinggu[t] != null ? F.angP(d.rekapMinggu[t], 1) : '–') + '</b></button>'; }).join('') + '</div>' +
        '<div class="baris" id="ringkasAbs"></div></section>' +
        (kunci ? '<div class="catatan-box warn" style="margin-bottom:14px">' + ikon('kunci', 's') + '<span>Tanggal ini sudah masuk pengajuan <b>' + F.esc(d.terkunci.no) + '</b> dan terkunci.</span></div>' : '') +
        '<section class="kartu"><div class="kartu-kepala"><h3>Daftar Pekerja (' + d.baris.length + ')</h3>' + (bisa ? '<button class="btn kecil" data-aksi="semua">' + ikon('cek', 's') + ' Semua hadir</button>' : '') + '</div><div id="daftarAbs">' + (d.baris.length ? d.baris.map(baris).join('') : UI.kosong('Belum ada pekerja aktif', Sesi.punya('admin superadmin') ? '<a href="#/harian?tab=pekerja">Tambah pekerja</a>' : '')) + '</div></section>' +
        (bisa ? '<div class="bilah-kaki"><div><small>' + F.tgl(tgl) + '</small><b>' + F.esc(d.proyek.nama) + '</b></div><button class="btn aksen" data-aksi="simpan">' + ikon('cek', 's') + ' Simpan</button></div>' : '');
      var saring = function () { $$('.absen', ctx.el).forEach(function (r) { r.hidden = st.kel && r.getAttribute('data-kel') !== st.kel; }); };
      ctx.nanti(function () { ringkas(); saring(); });
      var ke = function (t, p) { Router.ke('#/absensi?pr=' + (p || pr) + '&t=' + t); };
      ctx.aksi('proyek', function (el) { ke(tgl, el.value); });
      ctx.aksi('tgl', function (el) { if (el.value) ke(el.value); });
      ctx.aksi('geser', function (el) { var t = F.tambahHari(tgl, +el.getAttribute('data-v')); if (t <= F.hariIni()) ke(t); });
      ctx.aksi('hari', function (el) { ke(el.getAttribute('data-t')); });
      ctx.aksi('kel', function (el) { st.kel = el.value; saring(); });
      ctx.aksi('hadir', function (el) { var id = el.getAttribute('data-id'), v = +el.getAttribute('data-v'); data[id].h = v; $$('[data-aksi="hadir"][data-id="' + id + '"]', ctx.el).forEach(function (b) { var bv = +b.getAttribute('data-v'); b.className = bv === v ? (v === 1 ? 'on1' : v === 0.5 ? 'on05' : 'on0') : ''; }); if (v === 0) { data[id].j = 0; $('#j_' + id, ctx.el).textContent = '0'; } ringkas(); });
      ctx.aksi('lembur', function (el) { var id = el.getAttribute('data-id'), j = Math.max(0, Math.min(12, (data[id].j || 0) + +el.getAttribute('data-v'))); data[id].j = j; $('#j_' + id, ctx.el).textContent = F.angP(j, 1); ringkas(); });
      ctx.aksi('semua', function () { d.baris.forEach(function (b) { if (!st.kel || b.kelompok === st.kel) { if (data[b.id_pekerja].h == null) data[b.id_pekerja].h = 1; } }); $('#daftarAbs', ctx.el).innerHTML = d.baris.map(baris).join(''); saring(); ringkas(); });
      ctx.aksi('simpan', function (b) {
        var rows = d.baris.filter(function (x) { return data[x.id_pekerja].h != null || data[x.id_pekerja].j; }).map(function (x) { return { id_pekerja: x.id_pekerja, hadir: data[x.id_pekerja].h || 0, jam_lembur: data[x.id_pekerja].j || 0 }; });
        if (!rows.length) { Toast.tampil('Belum ada yang diisi.', 'galat'); return; }
        b.classList.add('sibuk');
        T('harian.simpanAbsensi', { id_proyek: pr, tanggal: tgl, rows: rows }, { sesudah: [['harian.absensi', { id_proyek: pr, tanggal: tgl }]] }).then(function (r) { b.classList.remove('sibuk'); Toast.tampil('Absensi ' + r.jumlah + ' pekerja tersimpan', 'ok'); Router.tampilkan({ diam: true }); }, function (er) { b.classList.remove('sibuk'); Toast.galat(er); });
      });
    });
  }
});
