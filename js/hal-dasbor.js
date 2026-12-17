/* hal-dasbor.js — Dashboard (eksekutif + antrean tugas) dan antrean Persetujuan. */
'use strict';
Router.daftar('dashboard', {
  judul: 'Dashboard', bebas: true,
  muat: function () { return Sesi.pt ? [['dash.data', L({})]] : []; },
  render: function (ctx) {
    if (!Sesi.pt) { ctx.el.innerHTML = '<div class="kartu kartu-isi">' + UI.kosong('Belum ada perusahaan', Sesi.punya('superadmin') ? 'Tambahkan perusahaan di <a href="#/pengaturan?tab=perusahaan">Pengaturan</a>.' : 'Minta super admin memberi akses perusahaan.') + '</div>'; return; }
    return Q('dash.data', L({})).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Dashboard', Sesi.namaPt() + (Sesi.pr ? ' · ' + Sesi.namaPr() : ''));
      var k = d.kpi, peran = (Sesi.me.peran || []), sayaStep = peran.indexOf('manager') > -1 ? 'manager' : peran.indexOf('costcontrol') > -1 ? 'cc' : peran.indexOf('pimpinan') > -1 ? 'pimpinan' : peran.indexOf('keuangan') > -1 ? 'keuangan' : peran.indexOf('admin') > -1 ? 'draf' : '';
      var langkah = [['draf', 'Siap diajukan'], ['manager', 'Manager'], ['cc', 'Cost Control'], ['pimpinan', 'Pimpinan'], ['keuangan', 'Keuangan'], ['dikembalikan', 'Dikembalikan']];
      var labelSaya = { manager: 'Manager', cc: 'Cost Control', pimpinan: 'Pimpinan', keuangan: 'Keuangan', draf: 'Admin Proyek' }[sayaStep];
      ctx.el.innerHTML =
        '<div class="grid g-1-2" style="margin-bottom:20px"><div class="grid" style="gap:20px">' +
          '<section class="kartu kartu-gelap"><div class="kartu-kepala"><h3>Kontrak Aktif</h3>' + ikon('kontrak', 's') + '</div><div class="kpi"><div class="baris antara"><span class="nilai">' + k.kontrak_aktif + '</span><span class="pill biru">Aktif berjalan</span></div>' +
            '<div class="baris antara redup"><span>Progres keseluruhan (tertimbang nilai)</span><b class="num" style="color:var(--tinta)">' + F.pct(k.progres_rata, 0) + '</b></div>' + UI.bilah(k.progres_rata) + '</div></section>' +
          '<section class="kartu kartu-gelap"><div class="kartu-kepala"><h3>Dibayar Bulan Ini</h3>' + ikon('cekBulat', 's') + '</div><div class="kpi"><span class="nilai">' + F.rp(k.dibayar_bulan) + '</span>' +
            '<div class="baris antara ket"><span><span class="dot" style="display:inline-block"></span> ' + k.n_bayar_bulan + ' pembayaran ditransfer</span><span>' + F.BLN[+k.bulan.slice(5) - 1] + ' ' + k.bulan.slice(0, 4) + '</span></div></div></section>' +
        '</div>' +
        UI.kartu('Pembayaran per Termin', 'Nilai bruto pengajuan yang sudah disetujui/dibayar (8 terakhir)', '<div class="kartu-isi">' + UI.batang(d.termin.map(function (t) { return { label: t.label, nilai: t.nilai, ket: t.subkon + ' · ' + UI.JENIS[t.jenis] }; }), { sorotAkhir: true }) + '</div>',
          '<div class="legenda"><span><i style="background:#1B2A41"></i>Sebelumnya</span><span><i style="background:#F26B1D"></i>Terbaru</span></div>') +
        '</div>' +
        '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,2fr);margin-bottom:20px" id="baris2">' +
          '<a class="kartu kpi" href="#/persetujuan" style="color:inherit"><div class="lbl"><span>Pengajuan Menunggu</span><span class="ik">' + ikon('jam', 's') + '</span></div><span class="nilai">' + k.menunggu + '</span>' +
            '<span class="ket" style="color:#C2410C"><span class="dot" style="background:var(--oranye)"></span>' + k.menunggu_saya + ' menunggu tindakan Anda</span></a>' +
          '<a class="kartu kpi" href="#/harian" style="color:inherit"><div class="lbl"><span>Upah Harian Periode Terakhir</span><span class="ik b">' + ikon('pekerja', 's') + '</span></div><span class="nilai">' + F.rp(k.upah_berjalan) + '</span>' +
            '<span class="ket">' + (k.upah_periode ? F.esc(k.upah_periode) + ' · ' : '') + k.pekerja_aktif + ' pekerja hadir bulan ini</span></a>' +
          '<section class="kartu"><div class="kartu-kepala" style="border:0;padding-bottom:4px"><h3>Pengajuan Menunggu per Langkah</h3>' + (labelSaya ? '<span class="pill oranye">Posisi Anda: ' + labelSaya + '</span>' : '') + '</div>' +
            '<div class="kartu-isi" style="padding-top:8px"><div class="langkah">' + langkah.map(function (l) { return '<div class="' + (l[0] === sayaStep ? 'saya' : '') + '"><span>' + (l[0] === sayaStep ? '● ' : '') + l[1] + '</span><b>' + (d.langkah[l[0]] || 0) + '</b></div>'; }).join('') + '</div></div></section>' +
        '</div>' +
        UI.kartu('Progres per Kontrak', 'Pantauan progres fisik & nilai termin subkontraktor', d.kontrak.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Subkontraktor</th><th class="sembunyi-hp">Jenis Pekerjaan</th><th>Progres</th><th class="n sembunyi-hp">Nilai s.d. Ini</th><th class="sembunyi-hp">Termin Terakhir</th><th>Status</th><th></th></tr></thead><tbody>' +
          d.kontrak.map(function (r, i) { return '<tr class="klik" data-aksi="buka" data-id="' + r.id + '" data-pf="#/kontrak/' + r.id + '"><td><div class="sel-nama"><span class="inisial' + (i % 2 ? ' o' : '') + '">' + F.esc(F.inisial(r.subkon)) + '</span><div><b>' + F.esc(r.subkon) + '</b><div class="redup kecil hanya-hp">' + F.esc(r.uraian) + '</div></div></div></td><td class="sembunyi-hp">' + F.esc(r.uraian) + '</td>' +
            '<td style="min-width:150px"><div class="baris" style="flex-wrap:nowrap">' + UI.bilah(r.progres, r.kesehatan === 'Terlambat' ? 'o' : '') + '<span class="num kecil tebal">' + F.pct(r.progres, 0) + '</span></div></td><td class="n sembunyi-hp">' + F.rp(r.nilai_kum) + '</td><td class="sembunyi-hp">' + F.esc(r.termin || '-') + '</td><td>' + UI.status(r.kesehatan) + '</td><td>' + ikon('kanan', 's') + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.kosong('Belum ada kontrak aktif', Sesi.punya('admin superadmin') ? '<a href="#/kontrak">Buat kontrak pertama</a>' : ''), '<a href="#/kontrak" class="tebal">Lihat semua</a>');
      if (window.innerWidth < 1100) { var b2 = $('#baris2', ctx.el); if (b2) b2.style.gridTemplateColumns = window.innerWidth < 760 ? 'minmax(0,1fr)' : 'repeat(2,minmax(0,1fr))'; }
      ctx.aksi('buka', function (el) { Router.ke('#/kontrak/' + el.getAttribute('data-id')); });
    });
  }
});

Router.daftar('persetujuan', {
  judul: 'Persetujuan',
  muat: function () { return [['persetujuan.list', {}]]; },
  render: function (ctx) {
    var tab = ctx.q.tab || HST.persetujuanTab || 'saya';
    return Q('persetujuan.list', {}).then(function (d) {
      if (ctx.basi()) return;
      App.judul('Persetujuan', 'Antrean pengajuan semua perusahaan Anda');
      var daftar = tab === 'saya' ? d.saya : d.lain;
      ctx.el.innerHTML = '<div class="tabs"><button data-aksi="tab" data-t="saya" class="' + (tab === 'saya' ? 'aktif' : '') + '">Perlu tindakan saya<span class="badge">' + d.saya.length + '</span></button>' +
        '<button data-aksi="tab" data-t="lain" class="' + (tab === 'lain' ? 'aktif' : '') + '">Dalam proses lain (' + d.lain.length + ')</button></div>' +
        '<section class="kartu">' + (daftar.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>No. / Jenis</th><th>Penerima</th><th class="sembunyi-hp">Proyek</th><th class="sembunyi-hp">Periode</th><th class="n">Bruto</th><th>Status</th></tr></thead><tbody>' +
          daftar.map(function (r) { return '<tr class="klik" data-aksi="buka" data-t="' + r.tipe + '" data-id="' + r.id + '" data-pf="' + (r.tipe === 'HR' ? '#/harian/' : '#/pengajuan/') + r.id + '"><td><b>' + F.esc(r.no) + '</b><div class="redup kecil">' + F.esc(UI.JENIS[r.jenis]) + ' · ' + F.esc(r.perusahaan) + '</div></td><td>' + F.esc(r.subkon) + '</td><td class="sembunyi-hp">' + F.esc(r.proyek) + '</td><td class="sembunyi-hp">' + F.esc(r.periode) + '</td><td class="n">' + F.rp(r.bayar_bruto) + '</td><td>' + UI.status(r.status) + '<div class="redup kecil">' + F.esc(r.menunggu) + (r.penyetuju && r.penyetuju.length ? ': ' + F.esc(r.penyetuju.join(', ')) : '') + '</div>' + (r.macet ? '<div class="merah kecil tebal" title="' + F.esc(r.macet) + '">⚠ Tidak ada penyetuju untuk perusahaan ini</div>' : '') + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.kosong(tab === 'saya' ? 'Tidak ada yang menunggu Anda' : 'Tidak ada pengajuan lain dalam proses', 'Pengajuan baru akan muncul di sini dan dikirim lewat email/WA.')) + '</section>';
      ctx.aksi('tab', function (el) { HST.persetujuanTab = el.getAttribute('data-t'); Router.ke('#/persetujuan?tab=' + HST.persetujuanTab); });
      ctx.aksi('buka', function (el) { Router.ke(el.getAttribute('data-t') === 'HR' ? '#/harian/' + el.getAttribute('data-id') : '#/pengajuan/' + el.getAttribute('data-id')); });
    });
  }
});
