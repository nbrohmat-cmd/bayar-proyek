/* hal-progres.js — input progres mingguan (mobile-first, hitung langsung), impor progres, foto dokumentasi, rekap & kurva S. */
'use strict';
Router.daftar('progres', {
  judul: 'Progres',
  muat: function (q) {
    if (!q || !q.k) return [['kontrak.list', L({})]];
    return q.v === 'rekap' ? [['progres.rekap', { id_kontrak: q.k }]] : [['progres.periode', q.p ? { id_kontrak: q.k, id_periode: q.p } : { id_kontrak: q.k }]];
  },
  render: function (ctx) {
    if (!ctx.q.k) return this.daftar(ctx);
    return ctx.q.v === 'rekap' ? this.rekap(ctx) : this.input(ctx);
  },
  daftar: function (ctx) {
    return Q('kontrak.list', L({})).then(function (rows) {
      if (ctx.basi()) return;
      App.judul('Progres Mingguan', Sesi.namaPt() + (Sesi.pr ? ' · ' + Sesi.namaPr() : ''));
      rows = rows.filter(function (r) { return r.status === 'aktif'; });
      ctx.el.innerHTML = rows.length ? '<div class="grid g3">' + rows.map(function (r) {
        return '<a class="kartu kartu-isi" style="color:inherit;display:grid;gap:10px" href="#/progres?k=' + r.id + '"><div class="baris antara"><span class="pill biru">' + F.esc(r.no_spk) + '</span>' + (r.periode_status ? UI.statusPer(r.periode_status) : '<span class="pill">Belum mulai</span>') + '</div>' +
          '<div><b style="font-size:16px">' + F.esc(r.subkon) + '</b><div class="redup">' + F.esc(r.uraian) + ' · ' + F.esc(r.proyek) + '</div></div>' +
          '<div class="baris antara"><span class="redup kecil">' + (r.minggu ? 'Minggu ke-' + r.minggu : 'Belum ada periode') + '</span><b class="num">' + F.pct(r.progres) + '</b></div>' + UI.bilah(r.progres, 'o') + '</a>';
      }).join('') + '</div>' : '<div class="kartu kartu-isi">' + UI.kosong('Belum ada kontrak aktif', 'Admin proyek perlu membuat kontrak dan item pekerjaan terlebih dahulu.') + '</div>';
    });
  },
  input: function (ctx) {
    var payload = ctx.q.p ? { id_kontrak: ctx.q.k, id_periode: ctx.q.p } : { id_kontrak: ctx.q.k };
    return Q('progres.periode', payload).then(function (d) {
      if (ctx.basi()) return;
      var k = d.kontrak, per = d.periode, items = d.items, set = Sesi.boot.set;
      App.judul('Input Progres', k.subkon + ' · ' + k.no_spk);
      var akhir = d.daftar[d.daftar.length - 1], perAkhir = per && akhir && akhir.id === per.id;
      var bisaIsi = Sesi.punya('pelaksana admin superadmin');
      var boleh = per && perAkhir && bisaIsi && ['DRAF', 'DIKEMBALIKAN', 'SIAP'].indexOf(per.status) > -1;
      var nilai = {}; items.forEach(function (it) { nilai[it.id] = { v: it.vol_ini, c: it.catatan || '' }; });
      var kotor = false;   // ada isian yang belum disimpan → jangan render ulang diam-diam
      var st = HST.progres = HST.progres || { cari: '' };
      var pilihPer = '<div class="baris" style="gap:6px;overflow-x:auto;flex-wrap:nowrap;padding-bottom:4px">' + d.daftar.map(function (p) { return '<a class="pill ' + (per && p.id === per.id ? 'oranye' : '') + '" href="#/progres?k=' + k.id + '&p=' + p.id + '">M' + p.minggu_awal + (p.minggu_akhir !== p.minggu_awal ? '–' + p.minggu_akhir : '') + '</a>'; }).join('') + '</div>';
      var kepala = '<div class="baris antara" style="margin-bottom:14px"><a class="btn kecil" href="#/progres">' + ikon('kembali', 's') + ' Daftar</a><div class="baris"><a class="btn kecil" href="#/progres?k=' + k.id + '&v=rekap">' + ikon('laporan', 's') + ' Rekap & kurva S</a>' + (Sesi.punya('admin superadmin manager costcontrol pimpinan') ? '<a class="btn kecil sembunyi-hp" href="#/kontrak/' + k.id + '">' + ikon('kontrak', 's') + ' Kontrak</a>' : '') + '</div></div>' +
        '<section class="kartu kartu-isi" style="margin-bottom:14px;display:grid;gap:10px"><div><small class="redup tebal" style="letter-spacing:.06em">SUBKONTRAKTOR & KONTRAK</small><div style="font-size:17px;font-weight:600">' + F.esc(k.subkon) + ' · ' + F.esc(k.no_spk) + '</div></div>' +
        (per ? '<div class="baris"><span class="pill oranye">' + ikon('kalender', 's') + ' Minggu ke-' + per.minggu_awal + (+per.panjang === 2 ? '–' + per.minggu_akhir : '') + ' · ' + F.tglP(per.tgl_mulai) + '–' + F.tgl(per.tgl_selesai) + '</span>' + UI.statusPer(per.status) + '</div>' : '') + (d.daftar.length > 1 ? pilihPer : '') + '</section>';
      /* Belum ada periode terbuka → buat baru */
      var usul = '';
      if (d.usulan && bisaIsi && (!per || !boleh)) {
        var u = d.usulan;
        usul = '<section class="kartu kartu-isi" style="margin-bottom:14px;display:grid;gap:12px;border:2px dashed var(--garis-2)"><b>Buat periode baru: minggu ke-' + u.minggu_awal + '</b>' +
          '<div class="baris"><div class="segmen" id="segPj"><button data-aksi="pj" data-v="1" class="' + (u.panjang === 1 ? 'aktif' : '') + '">1 Minggu</button><button data-aksi="pj" data-v="2" class="' + (u.panjang === 2 ? 'aktif' : '') + '">2 Minggu</button></div>' +
          (u.bebasTanggal ? '<label class="field" style="max-width:200px"><input type="date" id="tglMulai" value="' + F.esc(u.tgl_mulai) + '"></label>' : '<span class="redup">mulai ' + F.tgl(u.tgl_mulai) + ' (menyambung periode lalu)</span>') + '</div>' +
          '<div><button class="btn utama" data-aksi="buatPer">' + ikon('tambah', 's') + ' Buat periode</button></div></section>';
      }
      if (!per) { ctx.el.innerHTML = kepala + usul + (usul ? '' : '<div class="kartu kartu-isi">' + UI.kosong('Belum ada periode progres') + '</div>'); Progres.pasangUmum(ctx, d); return; }
      if (per.status === 'DIKEMBALIKAN') kepala += '<div class="catatan-box bahaya" style="margin-bottom:14px">' + ikon('awas', 's') + '<span>Periode ini dikembalikan untuk diperbaiki. Lihat catatan di pengajuan, perbaiki volume, lalu kirim ulang.</span></div>';
      if (per.status === 'SIAP') kepala += '<div class="catatan-box info" style="margin-bottom:14px">' + ikon('info', 's') + '<span>Progres sudah dikirim ke admin proyek. Masih bisa diubah sampai pengajuan dibuat.' + (Sesi.punya('admin superadmin') ? ' <a href="javascript:void 0" data-aksi="ajukan"><b>Buat pengajuan termin →</b></a>' : '') + '</span></div>';
      var tabelHp = function () {
        var c = st.cari.toLowerCase();
        return items.filter(function (it) { return !c || (it.kode + ' ' + it.uraian).toLowerCase().indexOf(c) > -1; }).map(function (it) {
          if (it.jenis === 'judul') return '<div class="redup tebal kecil" style="padding:6px 2px">' + F.esc(it.kode + ' ' + it.uraian) + '</div>';
          return '<div class="item-p" data-item="' + it.id + '"><div class="baris antara" style="flex-wrap:nowrap"><span class="kode">' + F.esc(it.kode) + '</span><span class="sat">' + F.esc(it.satuan) + '</span></div><div class="tebal">' + F.esc(it.uraian) + '</div>' +
            '<div class="dua"><div><small>Volume kontrak</small><b class="num">' + F.angP(it.volume, 4) + '</b></div><div><small>s.d. lalu</small><b class="num">' + F.angP(it.vol_lalu, 4) + '</b></div></div>' +
            '<label class="redup kecil tebal">Periode ini' + (boleh ? ' <span class="merah">*</span>' : '') + '</label><input class="vol" inputmode="decimal" data-ketik="vol" data-id="' + it.id + '" value="' + (nilai[it.id].v ? F.angP(nilai[it.id].v, 4) : '') + '" placeholder="0"' + (boleh ? '' : ' disabled') + '>' +
            '<div class="galat-item merah kecil tebal" hidden></div><div class="baris antara kecil"><span class="sdini">s.d. ini: -</span><b class="persen num">-</b></div>' + UI.bilah(0, 'o') + '</div>';
        }).join('');
      };
      ctx.el.innerHTML = kepala + usul +
        '<div class="baris antara" style="margin-bottom:12px"><label class="cari" style="max-width:none">' + ikon('cari', 's') + '<input data-ketik="cari" placeholder="Cari kode atau uraian pekerjaan…" value="' + F.esc(st.cari) + '"></label>' +
        (boleh ? '<div class="baris"><button class="btn kecil" data-aksi="tplProg">' + ikon('unduh', 's') + ' Template</button><button class="btn kecil" data-aksi="imporProg">' + ikon('impor', 's') + ' Impor</button></div>' : '') + '</div>' +
        '<div class="hanya-hp tumpuk" id="daftarHp">' + tabelHp() + '</div>' +
        '<section class="kartu sembunyi-hp"><div class="tbl-bungkus"><table class="tbl" id="tblProg"><thead><tr><th>Kode</th><th>Uraian</th><th>Sat</th><th class="n">Vol. kontrak</th><th class="n">Bobot</th><th class="n">s.d. lalu</th><th class="n">Periode ini</th><th class="n">s.d. ini</th><th class="n">% item</th><th class="n">Tertimbang</th></tr></thead><tbody>' +
          items.map(function (it) {
            if (it.jenis === 'judul') return '<tr class="judul-kel"><td>' + F.esc(it.kode) + '</td><td colspan="9">' + F.esc(it.uraian) + '</td></tr>';
            return '<tr data-item="' + it.id + '" data-cari="' + F.esc((it.kode + ' ' + it.uraian).toLowerCase()) + '"><td>' + F.esc(it.kode) + '</td><td>' + F.esc(it.uraian) + '<div class="galat-item merah kecil tebal" hidden></div></td><td>' + F.esc(it.satuan) + '</td><td class="n">' + F.angP(it.volume, 4) + '</td><td class="n">' + F.pct(it.bobot) + '</td><td class="n">' + F.angP(it.vol_lalu, 4) + '</td>' +
              '<td class="n"><input class="vol" inputmode="decimal" data-ketik="vol" data-id="' + it.id + '" value="' + (nilai[it.id].v ? F.angP(nilai[it.id].v, 4) : '') + '" placeholder="0"' + (boleh ? '' : ' disabled') + '></td><td class="n sdini">-</td><td class="n persen">-</td><td class="n tertimbang">-</td></tr>';
          }).join('') + '</tbody></table></div></section>' +
        '<section class="kartu" style="margin-top:14px"><div class="kartu-kepala"><h3>Foto Dokumentasi</h3><span class="redup kecil" id="jmlFoto">' + per.foto.length + '/10 foto</span></div><div class="kartu-isi"><div class="foto-grid" id="fotoGrid">' +
          per.foto.map(function (f) { return '<div class="f"><img loading="lazy" src="' + Berkas.thumb(f.id, 300) + '" alt="' + F.esc(f.ket || 'foto') + '" onerror="this.style.opacity=.2">' + (boleh ? '<button data-aksi="hapusFoto" data-id="' + f.id + '" aria-label="Hapus">×</button>' : '') + '</div>'; }).join('') +
          (boleh ? '<button class="tambah" data-aksi="foto"' + (per.foto.length >= 10 ? ' hidden' : '') + '>' + ikon('kamera') + '<span>+ Foto</span><small class="redup">bisa pilih beberapa</small></button>' : '') + '</div>' +
          '<div class="field" style="margin-top:14px"><label>Catatan periode</label><textarea id="catPer" data-ketik="catPer"' + (boleh ? '' : ' disabled') + ' placeholder="Kendala lapangan, cuaca, dll.">' + F.esc(per.catatan || '') + '</textarea></div></div></section>' +
        '<div class="bilah-kaki"><div><small id="kakiProg">Progres s.d. ini -</small><b id="kakiNilai">Nilai -</b></div>' + (boleh ? '<div class="baris" style="flex-wrap:nowrap"><button class="btn" data-aksi="simpan" style="background:transparent;color:#fff;border-color:#475569">Simpan draf</button><button class="btn aksen" data-aksi="kirim">' + ikon('kirim', 's') + ' Kirim</button></div>' : '') + '</div>';
      /* Hitung langsung di browser (rumus sama dengan server) */
      var hitung = function () {
        var tot = 0, nil = 0, salah = 0;
        items.forEach(function (it) {
          if (it.jenis === 'judul') return;
          var h = Hitung.progresItem(it, it.vol_lalu, nilai[it.id].v), pesan = h.lebih ? 'Melebihi volume kontrak' : h.vol_kum < 0 ? 'Volume s.d. ini negatif' : (nilai[it.id].v < 0 && !nilai[it.id].c ? 'Volume negatif: isi catatan koreksi' : '');
          tot += h.tertimbang; nil += h.nilai_kum; if (pesan) salah++;
          $$('[data-item="' + it.id + '"]', ctx.el).forEach(function (el) {
            el.classList.toggle('salah', !!pesan); var g = $('.galat-item', el); if (g) { g.hidden = !pesan; g.textContent = pesan ? '⚠ ' + pesan : ''; }
            var inp = $('input.vol', el); if (inp) inp.classList.toggle('salah', !!pesan);
            var sd = $('.sdini', el); if (sd) sd.textContent = (el.tagName === 'TR' ? '' : 's.d. ini: ') + F.angP(h.vol_kum, 4);
            var ps = $('.persen', el); if (ps) ps.textContent = F.pct(h.persen_item, 1);
            var tw = $('.tertimbang', el); if (tw) tw.textContent = F.pct(h.tertimbang, 3);
            var b = $('.bilah i', el); if (b) b.style.width = Math.min(100, h.persen_item) + '%';
          });
        });
        tot = Math.min(100, tot);
        $('#kakiProg', ctx.el).textContent = 'Progres s.d. ini ' + F.pct(tot) + ' (periode ini ' + F.pct(tot - (+per.progres_lalu || 0)) + ')' + (salah ? ' · ' + salah + ' item salah' : '');
        $('#kakiNilai', ctx.el).textContent = 'Nilai ' + F.rp(tot / 100 * k.nilai);
        return salah;
      };
      ctx.nanti(hitung);
      var isian = function () { return items.filter(function (it) { return it.jenis !== 'judul'; }).map(function (it) { return { id_item: it.id, vol_ini: nilai[it.id].v, catatan: nilai[it.id].c }; }); };
      var simpan = function (kirim, btn) {
        if (hitung() && kirim) { Toast.tampil('Perbaiki item yang ditandai merah dulu.', 'galat'); return; }
        btn.classList.add('sibuk');
        T('progres.simpan', { id_periode: per.id, isian: isian(), kirim: kirim, catatan: $('#catPer', ctx.el).value }, { sesudah: [['progres.periode', payload]] }).then(function (r) {
          btn.classList.remove('sibuk'); kotor = false; Toast.tampil(kirim ? 'Progres ' + F.pct(r.progres_kum) + ' dikirim ke admin proyek' : 'Draf tersimpan', 'ok'); if (kirim) Router.muatUlang();
        }, function (er) {
          btn.classList.remove('sibuk'); Toast.galat(er);
          if (er.fields) Object.keys(er.fields).forEach(function (iid) { $$('[data-item="' + iid + '"] .galat-item', ctx.el).forEach(function (g) { g.hidden = false; g.textContent = '⚠ ' + er.fields[iid]; }); });
        });
      };
      ctx.aksi('vol', function (el) {
        var iid = el.getAttribute('data-id'); nilai[iid].v = F.angka(el.value); kotor = true;
        $$('input.vol[data-id="' + iid + '"]', ctx.el).forEach(function (o) { if (o !== el) o.value = el.value; });
        if (nilai[iid].v < 0 && !nilai[iid].c && !$('.lapis')) Modal.form({ judul: 'Catatan koreksi', label: 'Simpan catatan', isi: '<p class="redup" style="margin:0">Volume negatif hanya untuk koreksi. Tulis alasannya.</p>' + Form.f({ n: 'c', l: 'Catatan koreksi', w: 1 }),
          kirim: function (f) { if (!f.c) return Promise.reject(new ApiError('VALIDATION', 'Catatan wajib diisi.', { c: 'Wajib' })); nilai[iid].c = f.c; hitung(); return Promise.resolve(); } });
        hitung();
      });
      ctx.aksi('cari', debounce(function (el) {
        st.cari = el.value; var c = st.cari.toLowerCase();
        $('#daftarHp', ctx.el).innerHTML = tabelHp(); hitung();
        $$('#tblProg tbody tr[data-cari]', ctx.el).forEach(function (tr) { tr.hidden = c && tr.getAttribute('data-cari').indexOf(c) < 0; });
      }, 150));
      ctx.aksi('simpan', function (b) { simpan(false, b); });
      ctx.aksi('kirim', function (b) { Modal.konfirmasi('Kirim progres', 'Kirim progres minggu ke-' + per.minggu_awal + ' ke admin proyek? Total ' + $('#kakiProg', ctx.el).textContent.replace('Progres s.d. ini ', '') + '.', 'Kirim', 'aksen').then(function (y) { if (y) simpan(true, b); }); });
      /* Foto: pilih beberapa sekaligus, pratinjau langsung, kompres di HP, unggah 3 paralel, TANPA memuat ulang halaman
         (isian volume yang belum disimpan tetap aman). */
      var unggah = 0, grid = function () { return $('#fotoGrid', ctx.el); };
      Router.tahan = function () { return unggah > 0 || kotor; };
      var aturJumlah = function () {
        var j = $('#jmlFoto', ctx.el), t = $('#fotoGrid .tambah', ctx.el);
        if (j) j.textContent = per.foto.length + '/10 foto' + (unggah ? ' · mengunggah ' + unggah + '…' : '');
        if (t) t.hidden = per.foto.length + unggah >= 10;
      };
      var ubin = function (f) { return '<img src="' + Berkas.thumb(f.id, 300) + '" alt="' + F.esc(f.ket || 'foto') + '" onerror="this.style.opacity=.2"><button data-aksi="hapusFoto" data-id="' + F.esc(f.id) + '" aria-label="Hapus">×</button>'; };
      ctx.aksi('foto', function () {
        Berkas.pilihBanyak('image/*').then(function (files) {
          files = files.filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name); });
          if (!files.length) return;
          var sisa = 10 - per.foto.length - unggah;
          if (files.length > sisa) { Toast.tampil('Maksimal 10 foto per periode. ' + (files.length - Math.max(0, sisa)) + ' foto tidak diunggah.', 'galat'); files = files.slice(0, Math.max(0, sisa)); }
          if (!files.length) return;
          Muat.mulai();
          var kerja = files.map(function (f) {
            var t = document.createElement('div'), asli = URL.createObjectURL(f);
            t.className = 'f unggah'; t.innerHTML = '<img src="' + asli + '" alt=""><span class="status">Menyiapkan…</span>';
            grid().insertBefore(t, $('#fotoGrid .tambah', ctx.el)); unggah++;
            return function () {
              return Berkas.kompresBlob(f).then(function (blob) {
                var url = URL.createObjectURL(blob); $('img', t).src = url; URL.revokeObjectURL(asli); $('.status', t).textContent = 'Mengunggah…';
                return Berkas.keDataUrl(blob).then(function (data) { return T('progres.foto', { id_periode: per.id, data: data, ket: f.name }, { diam: true }); })
                  .then(function (r) {
                    var id = r.id || (r.foto[r.foto.length - 1] || {}).id;
                    Berkas.lokal[id] = url;
                    if (!per.foto.some(function (x) { return x.id === id; })) per.foto.push({ id: id, ket: f.name });
                    t.className = 'f'; t.innerHTML = ubin({ id: id, ket: f.name });
                  });
              }).catch(function (er) {
                var src = ($('img', t) || {}).src || '';
                t.className = 'f gagal'; t.innerHTML = '<img src="' + src + '" alt=""><span class="status">Gagal</span><button data-aksi="buangUbin" aria-label="Buang">×</button>';
                Toast.galat(er);
              }).then(function () { unggah--; aturJumlah(); });
            };
          });
          aturJumlah();
          Berkas.paralel(kerja, 3).then(function () {
            Muat.selesai();
            var gagal = $$('#fotoGrid .gagal', ctx.el).length;
            if (files.length - gagal > 0) Toast.tampil((files.length - gagal) + ' foto terunggah' + (gagal ? ', ' + gagal + ' gagal' : ''), gagal ? 'galat' : 'ok');
          });
        });
      });
      ctx.aksi('catPer', function () { kotor = true; });
      ctx.aksi('buangUbin', function (el) { el.closest('.f').remove(); aturJumlah(); });
      ctx.aksi('hapusFoto', function (el) {
        Modal.konfirmasi('Hapus foto', 'Hapus foto ini dari periode?', 'Hapus', 'bahaya').then(function (y) {
          if (!y) return;
          var id = el.getAttribute('data-id'), t = el.closest('.f'), simpanFoto = per.foto.slice();
          t.hidden = true; per.foto = per.foto.filter(function (x) { return x.id !== id; }); aturJumlah();   // langsung hilang, server menyusul
          T('progres.hapusFoto', { id_periode: per.id, id: id }, { diam: true }).then(function () { t.remove(); }, function (er) { t.hidden = false; per.foto = simpanFoto; aturJumlah(); Toast.galat(er); });
        });
      });
      ctx.aksi('tplProg', function () { Berkas.ekspor('template-progres-' + k.no_spk.replace(/[^\w-]+/g, '_') + '.xlsx', ['Kode', 'Uraian Pekerjaan', 'Satuan', 'Volume Kontrak', 's.d. Lalu', 'Volume Periode Ini'], items.filter(function (i) { return i.jenis !== 'judul'; }).map(function (i) { return [i.kode, i.uraian, i.satuan, i.volume, i.vol_lalu, nilai[i.id].v || '']; }), 'Progres').catch(Toast.galat); });
      ctx.aksi('imporProg', function () {
        Berkas.pilih().then(function (f) {
          if (!f) return;
          Berkas.bacaTabel(f).then(function (aoa) {
            var iK = aoa.findIndex(function (r) { return r.join('|').toLowerCase().indexOf('kode') > -1; }); if (iK < 0) throw new Error('Kolom Kode tidak ditemukan.');
            var kep = aoa[iK].map(function (x) { return String(x).toLowerCase(); }), ik = kep.findIndex(function (x) { return x.indexOf('kode') > -1; }), iv = kep.findIndex(function (x) { return x.indexOf('periode ini') > -1; });
            if (iv < 0) throw new Error('Kolom "Volume Periode Ini" tidak ditemukan.');
            var rows = aoa.slice(iK + 1).filter(function (r) { return String(r[ik]).trim(); }).map(function (r) { return { kode: String(r[ik]).trim(), vol_ini: F.angka(r[iv]) }; });
            return T('progres.impor', { id_periode: per.id, rows: rows }).then(function (r) { Toast.tampil('Impor ' + rows.length + ' baris · progres ' + F.pct(r.progres_kum), 'ok'); Router.muatUlang(); });
          }).catch(Toast.galat);
        });
      });
      ctx.aksi('ajukan', function () { Pengajuan.buatTermin(per.id); });
      Progres.pasangUmum(ctx, d);
    });
  },
  rekap: function (ctx) {
    return Q('progres.rekap', { id_kontrak: ctx.q.k }).then(function (d) {
      if (ctx.basi()) return;
      var k = d.kontrak, per = d.periode;
      App.judul('Rekap Progres & Kurva S', k.subkon + ' · ' + k.no_spk);
      var real = per.filter(function (p) { return p.status !== 'DRAF'; }).map(function (p) { return { m: p.minggu_akhir, p: p.progres_kum }; });
      var akhir = per[per.length - 1] || { progres_kum: 0, nilai_kum: 0 };
      var target = k.rencana.length && akhir.minggu_akhir ? k.rencana[Math.min(k.rencana.length, akhir.minggu_akhir) - 1] : null;
      ctx.el.innerHTML = '<div class="baris antara" style="margin-bottom:14px"><a class="btn kecil" href="#/progres?k=' + k.id + '">' + ikon('kembali', 's') + ' Input progres</a><button class="btn kecil" data-aksi="unduh">' + ikon('unduh', 's') + ' Excel</button></div>' +
        '<div class="grid g4" style="margin-bottom:20px"><div class="kartu kpi"><span class="redup">Progres kumulatif</span><span class="nilai">' + F.pct(akhir.progres_kum) + '</span></div><div class="kartu kpi"><span class="redup">Rencana minggu ini</span><span class="nilai">' + (target != null ? F.pct(target) : '-') + '</span></div>' +
        '<div class="kartu kpi"><span class="redup">Deviasi</span><span class="nilai ' + (target != null && akhir.progres_kum < target ? 'merah' : 'hijau') + '">' + (target != null ? F.pct(akhir.progres_kum - target) : '-') + '</span></div><div class="kartu kpi"><span class="redup">Nilai kumulatif</span><span class="nilai" style="font-size:20px">' + F.rp(akhir.nilai_kum) + '</span></div></div>' +
        '<div class="grid g-1-2" style="margin-bottom:20px">' + UI.kartu('Kurva S', 'Rencana vs realisasi (% kumulatif)', '<div class="kartu-isi">' + UI.kurvaS(k.rencana, real) + (k.rencana.length ? '' : '<p class="redup kecil">Rencana belum diisi. Admin dapat mengisinya di detail kontrak → Periode Progres.</p>') + '</div>') +
        UI.kartu('Progres per Periode', '', '<div class="kartu-isi">' + UI.batang(per.map(function (p) { return { label: 'M' + p.minggu_awal, nilai: p.nilai_kum - (per[per.indexOf(p) - 1] || { nilai_kum: 0 }).nilai_kum, ket: F.pct(p.progres_ini) }; })) + '</div>') + '</div>' +
        UI.kartu('Tabel Rekap', '', per.length ? '<div class="tbl-bungkus"><table class="tbl"><thead><tr><th>Minggu</th><th>Tanggal</th><th class="n">Progres periode</th><th class="n">Kumulatif</th><th class="n">Rencana</th><th class="n">Nilai kumulatif</th><th>Pengajuan</th><th>Status</th></tr></thead><tbody>' +
          per.map(function (p) { var r = k.rencana[p.minggu_akhir - 1]; return '<tr><td><b>' + p.minggu_awal + (p.minggu_akhir !== p.minggu_awal ? '–' + p.minggu_akhir : '') + '</b></td><td>' + F.tglP(p.tgl_mulai) + ' – ' + F.tgl(p.tgl_selesai) + '</td><td class="n">' + F.pct(p.progres_ini) + '</td><td class="n">' + F.pct(p.progres_kum) + '</td><td class="n">' + (r != null ? F.pct(r) : '-') + '</td><td class="n">' + F.rp(p.nilai_kum) + '</td><td>' + (p.pengajuan ? '<a href="#/pengajuan/' + p.pengajuan.id + '">' + F.esc(p.pengajuan.no) + '</a>' : '-') + '</td><td>' + UI.statusPer(p.status) + '</td></tr>'; }).join('') + '</tbody></table></div>' : UI.kosong('Belum ada periode'));
      ctx.aksi('unduh', function () { Berkas.ekspor('rekap-progres-' + k.no_spk.replace(/[^\w-]+/g, '_') + '.xlsx', ['Minggu awal', 'Minggu akhir', 'Tgl mulai', 'Tgl selesai', 'Progres periode (%)', 'Kumulatif (%)', 'Rencana (%)', 'Nilai kumulatif', 'Status'], per.map(function (p) { return [p.minggu_awal, p.minggu_akhir, p.tgl_mulai, p.tgl_selesai, +p.progres_ini.toFixed(4), +p.progres_kum.toFixed(4), k.rencana[p.minggu_akhir - 1] != null ? k.rencana[p.minggu_akhir - 1] : '', p.nilai_kum, p.status]; }), 'Rekap').catch(Toast.galat); });
    });
  }
});
var Progres = {
  pasangUmum: function (ctx, d) {
    var pj = d.usulan ? d.usulan.panjang : 1;
    ctx.aksi('pj', function (el) { pj = +el.getAttribute('data-v'); $$('#segPj button', ctx.el).forEach(function (b) { b.classList.toggle('aktif', b === el); }); });
    ctx.aksi('buatPer', function (b) {
      b.classList.add('sibuk'); var t = $('#tglMulai', ctx.el);
      T('progres.buatPeriode', { id_kontrak: d.kontrak.id, panjang: pj, tgl_mulai: t ? t.value : '' }).then(function (r) { Router.ke('#/progres?k=' + d.kontrak.id + '&p=' + r.id); }, function (er) { b.classList.remove('sibuk'); Toast.galat(er); });
    });
  }
};
