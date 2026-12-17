/* Laporan.gs — dashboard (progres per kontrak, pengajuan menunggu per langkah, upah harian berjalan,
   pembayaran per termin) dan laporan: pembayaran per kontrak, upah harian, PPh per masa pajak, progres. */
var A = A || {};


function dibayar_(r) { return r.status === 'DIBAYAR' || r.status === 'DOKUMEN_TERBIT'; }

A['dash.data'] = ({ fn: function (ctx, p) {
  var pt = wajibPt_(ctx), pr = ctx.pr;
  var cocok = function (r) { return String(r.id_perusahaan) === pt && (!pr || String(r.id_proyek) === pr); };
  var kontrak = DB.all('Kontrak').filter(function (k) { return cocok(k) && k.status === 'aktif'; }).map(ringkasKontrak_);
  var sk = DB.all('PengajuanSK').filter(cocok), hr = DB.all('PengajuanHR').filter(cocok);
  var bulan = hariIni_().slice(0, 7), dibayarBulan = 0, nBayarBulan = 0;
  sk.concat(hr).forEach(function (r) { if (dibayar_(r) && String(r.tgl_transfer).slice(0, 7) === bulan) { dibayarBulan += angka_(r.ditransfer || r.total_diterima); nBayarBulan++; } });
  var langkah = { draf: 0, diajukan: 0, manager: 0, cc: 0, pimpinan: 0, keuangan: 0, dikembalikan: 0 };
  DB.all('Periode').forEach(function (r) { if (cocok(r) && r.status === 'SIAP') langkah.draf++; });
  sk.concat(hr).forEach(function (r) {
    if (r.status === 'DIAJUKAN') langkah.manager++;
    else if (r.status === 'DIPERIKSA_MANAGER') langkah.cc++;
    else if (r.status === 'DIPERIKSA_CC') langkah.pimpinan++;
    else if (r.status === 'DISETUJUI') langkah.keuangan++;
    else if (r.status === 'DIKEMBALIKAN') langkah.dikembalikan++;
  });
  langkah.diajukan = langkah.manager + langkah.cc + langkah.pimpinan + langkah.keuangan;
  var menungguSaya = 0;
  sk.forEach(function (r) { var al = ALUR[r.status]; if (al && ctx.u.peran.indexOf(al.peran) > -1) menungguSaya++; });
  hr.forEach(function (r) { var al = ALUR[r.status]; if (al && ctx.u.peran.indexOf(al.peran) > -1) menungguSaya++; });
  /* Upah harian periode berjalan: pengajuan HR terbaru + absensi bulan ini */
  var hrAkhir = hr.filter(function (r) { return r.status !== 'BATAL'; }).sort(function (a, b) { return String(b.tgl_selesai).localeCompare(String(a.tgl_selesai)); })[0];
  var pekerjaAktif = {}; DB.all('Absensi').forEach(function (a) { if (cocok(a) && String(a.tanggal).slice(0, 7) === bulan && angka_(a.hadir) > 0) pekerjaAktif[a.id_pekerja] = 1; });
  /* Pembayaran per termin (bruto, 8 terakhir yang sudah disetujui/dibayar) */
  var termin = sk.filter(function (r) { return ['DISETUJUI', 'DIBAYAR', 'DOKUMEN_TERBIT'].indexOf(r.status) > -1; })
    .sort(function (a, b) { return String(a.dibuat).localeCompare(String(b.dibuat)); }).slice(-8)
    .map(function (r) { var b = barisSK_(r); return { label: b.no.slice(-4), subkon: b.subkon, nilai: b.bayar_bruto, status: r.status, jenis: r.jenis }; });
  var totalNilai = 0, totalProg = 0; kontrak.forEach(function (k) { totalNilai += k.nilai; totalProg += k.progres / 100 * k.nilai; });
  return {
    pt: pt, pr: pr || '',
    kpi: { kontrak_aktif: kontrak.length, progres_rata: totalNilai ? totalProg / totalNilai * 100 : 0, dibayar_bulan: dibayarBulan, n_bayar_bulan: nBayarBulan, bulan: bulan,
      menunggu: langkah.diajukan, menunggu_saya: menungguSaya, upah_berjalan: hrAkhir ? angka_(hrAkhir.total_bruto) : 0,
      upah_periode: hrAkhir ? hrAkhir.tgl_mulai + ' s.d. ' + hrAkhir.tgl_selesai : '', pekerja_aktif: Object.keys(pekerjaAktif).length, dikembalikan: langkah.dikembalikan },
    langkah: langkah,
    termin: termin,
    kontrak: kontrak.sort(function (a, b) { return b.nilai - a.nilai; }).slice(0, 10),
    terbaru: sk.map(barisSK_).concat(hr.map(barisHR_)).sort(function (a, b) { return String(b.diubah).localeCompare(String(a.diubah)); }).slice(0, 6)
  };
} });

A['laporan.data'] = ({ roles: ['administrator', 'admin', 'manager', 'costcontrol', 'pimpinan', 'keuangan', 'superadmin'], fn: function (ctx, p) {
  var pt = wajibPt_(ctx), pr = ctx.pr, jenis = p.jenis || 'pembayaran';
  var cocok = function (r) { return String(r.id_perusahaan) === pt && (!pr || String(r.id_proyek) === pr); };
  var dari = p.dari || '0000-00-00', sampai = p.sampai || '9999-12-31';
  if (jenis === 'pembayaran') {
    return DB.all('Kontrak').filter(cocok).map(function (k) {
      var rk = ringkasKontrak_(k), aj = DB.where('PengajuanSK', 'id_kontrak', k.id).filter(function (r) { return r.status !== 'BATAL'; });
      var bruto = 0, transfer = 0, pph = 0, dpCair = 0, dpKembali = 0, retensi = 0, retCair = 0;
      aj.forEach(function (r) {
        if (!dibayar_(r)) return;
        bruto += angka_(r.bayar_bruto); transfer += angka_(r.ditransfer); pph += angka_(r.pph);
        if (r.jenis === 'DP') dpCair += angka_(r.bayar_bruto);
        if (r.jenis === 'TERMIN') { dpKembali = Math.max(dpKembali, angka_(r.kembali_dp)); retensi = Math.max(retensi, angka_(r.retensi)); }
        if (r.jenis === 'RETENSI') retCair += angka_(r.bayar_bruto);
      });
      return { no_spk: k.no_spk, subkon: rk.subkon, proyek: rk.proyek, nilai: rk.nilai, progres: rk.progres, termin: aj.filter(function (r) { return r.jenis === 'TERMIN'; }).length,
        dibayar_bruto: bruto, ditransfer: transfer, pph: pph, sisa_kontrak: rk.nilai - bruto,
        dp_tersisa: dpCair - dpKembali, retensi_tertahan: retensi - retCair,
        rincian: aj.map(function (r) { return { no: r.no, jenis: r.jenis, status: r.status, bruto: angka_(r.bayar_bruto), pph: angka_(r.pph), ditransfer: angka_(r.ditransfer), tgl_transfer: r.tgl_transfer, pph_ditanggung: r.pph_ditanggung === 'pemilik' ? 'pemilik' : 'subkon' }; }) };
    });
  }
  if (jenis === 'harian') {
    var aju = DB.all('PengajuanHR').filter(function (r) { return cocok(r) && r.status !== 'BATAL' && String(r.tgl_mulai) <= sampai && String(r.tgl_selesai) >= dari; });
    var perPekerja = {};
    aju.forEach(function (r) {
      DB.where('RincianHR', 'id_pengajuan', r.id).forEach(function (x) {
        var o = perPekerja[x.id_pekerja] = perPekerja[x.id_pekerja] || { nama: x.nama, kelompok: x.kelompok, hari: 0, jam_lembur: 0, upah_pokok: 0, uang_makan: 0, upah_lembur: 0, bruto: 0, pph: 0, diterima: 0 };
        ['hari', 'jam_lembur', 'upah_pokok', 'uang_makan', 'upah_lembur', 'bruto', 'pph', 'diterima'].forEach(function (f) { o[f] += angka_(x[f]); });
      });
    });
    return { periode: aju.map(barisHR_).map(function (b) { var r = DB.get('PengajuanHR', b.id); b.total_pokok = angka_(r.total_pokok); b.total_makan = angka_(r.total_makan); b.total_upah_lembur = angka_(r.total_upah_lembur); b.total_lembur = angka_(r.total_lembur); return b; }),
      pekerja: Object.keys(perPekerja).map(function (k) { return perPekerja[k]; }).sort(function (a, b) { return String(a.kelompok).localeCompare(String(b.kelompok)) || String(a.nama).localeCompare(String(b.nama)); }) };
  }
  if (jenis === 'pph') {
    var baris = [], set = pengaturan_(pt);
    DB.all('PengajuanSK').filter(function (r) { return cocok(r) && dibayar_(r); }).forEach(function (r) {
      var k = DB.get('Kontrak', r.id_kontrak) || {}, sub = DB.get('Subkon', k.id_subkon) || {};
      baris.push({ masa: String(r.tgl_transfer).slice(0, 7), no: r.no, penerima: sub.nama, npwp: sub.npwp, jenis_pph: (set.tarif_pph[r.pph_jenis] || {}).label || r.pph_jenis, tarif: angka_(r.pph_tarif), dpp: angka_(r.bayar_bruto), pph: angka_(r.pph), tgl: r.tgl_transfer, ditanggung: r.pph_ditanggung === 'pemilik' ? 'Pemilik pekerjaan' : 'Subkon (dipotong)' });
    });
    DB.all('PengajuanHR').filter(function (r) { return cocok(r) && dibayar_(r); }).forEach(function (r) {
      DB.where('RincianHR', 'id_pengajuan', r.id).forEach(function (x) {
        if (!angka_(x.pph)) return; var w = DB.get('Pekerja', x.id_pekerja) || {};
        baris.push({ masa: String(r.tgl_transfer).slice(0, 7), no: r.no, penerima: x.nama, npwp: w.nik ? 'NIK ' + w.nik : '-', jenis_pph: 'PPh 21 pekerja harian (TER harian)', tarif: '', dpp: angka_(x.bruto), pph: angka_(x.pph), tgl: r.tgl_transfer });
      });
    });
    return baris.filter(function (b) { return (!p.masa || b.masa === p.masa); }).sort(function (a, b) { return String(b.masa).localeCompare(String(a.masa)) || String(a.no).localeCompare(String(b.no)); });
  }
  if (jenis === 'progres') return DB.all('Kontrak').filter(cocok).map(ringkasKontrak_);
  throw galat_('VALIDATION', 'Jenis laporan tidak dikenal.');
} });
