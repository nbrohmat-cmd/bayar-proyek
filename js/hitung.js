/* Hitung.gs — rumus murni (tanpa Sheets). Berkas ini IDENTIK dengan frontend/js/hitung.js,
   sehingga pratinjau di browser dan hitungan resmi di server selalu sama. Server tetap menghitung ulang. */
var Hitung = (function () {
  function bulat(n) { return Math.round((Number(n) || 0) + 1e-9); }
  function r6(n) { return Math.round((Number(n) || 0) * 1e6) / 1e6; }

  /* Bobot item = jumlah ÷ total jumlah semua item (selalu 100%). Baris judul tidak ikut. */
  function bobotItem(items) {
    var total = 0;
    items.forEach(function (it) { if (it.jenis !== 'judul') { it.jumlah = bulat((Number(it.volume) || 0) * (Number(it.harga) || 0)) ; total += it.jumlah; } });
    items.forEach(function (it) { it.bobot = it.jenis === 'judul' || !total ? 0 : r6(it.jumlah / total * 100); });
    return total;
  }

  /* Progres per item: % item = vol s.d. ini ÷ vol kontrak; tertimbang = bobot × % item. */
  function progresItem(it, volLalu, volIni) {
    var vol = Number(it.volume) || 0, kum = r6((Number(volLalu) || 0) + (Number(volIni) || 0));
    var persen = vol ? r6(kum / vol * 100) : 0;
    var tertimbang = r6((Number(it.bobot) || 0) * persen / 100);
    return { vol_lalu: r6(volLalu), vol_ini: r6(volIni), vol_kum: kum, persen_item: persen, tertimbang: tertimbang, nilai_kum: bulat(kum * (Number(it.harga) || 0)), lebih: kum > vol + 1e-9 };
  }

  /* Rumus pengajuan termin (PRD 5.3). Semua persen dalam angka 0–100. */
  function termin(o) {
    var K = bulat(o.k), dpP = Number(o.dp_persen) || 0, retP = Number(o.retensi_persen) || 0, P = Math.min(100, Number(o.p) || 0);
    var nilai = bulat(P / 100 * K);
    var kembaliDp = bulat(dpP / 100 * nilai);
    var retensi = bulat(retP / 100 * nilai);
    var hak = nilai - kembaliDp - retensi;
    var sudah = bulat(o.sudah_dibayar);
    var bayar = hak - sudah;
    var kembaliIni = kembaliDp - bulat(o.kembali_dp_lalu);
    var pph = bulat((Number(o.pph_tarif) || 0) / 100 * bayar);
    var kelipatan = Number(o.bulat_ke) || 1000, oleh = pphOleh(o.pph_ditanggung);
    /* PPh ditanggung pemilik pekerjaan: subkon menerima bruto penuh, PPh dibayar terpisah oleh pemilik. */
    var transfer = Math.floor((oleh === 'pemilik' ? bayar : bayar - pph) / kelipatan) * kelipatan;
    return {
      k: K, dp_persen: dpP, dp_nilai: bulat(dpP / 100 * K), p: r6(P), nilai_progres: nilai, kembali_dp: kembaliDp,
      retensi_persen: retP, retensi: retensi, hak_bayar: hak, sudah_dibayar: sudah, bayar_bruto: bayar,
      kembali_dp_ini: kembaliIni, pph_tarif: Number(o.pph_tarif) || 0, pph: pph, pph_ditanggung: oleh, ditransfer: transfer
    };
  }

  /* Pengajuan uang muka (DP) atau pelepasan retensi: bruto langsung, dipotong PPh saat dicairkan. */
  function sekaligus(bruto, pphTarif, kelipatan, ditanggung) {
    bruto = bulat(bruto); kelipatan = Number(kelipatan) || 1000;
    var pph = bulat((Number(pphTarif) || 0) / 100 * bruto), oleh = pphOleh(ditanggung);
    return { bayar_bruto: bruto, pph_tarif: Number(pphTarif) || 0, pph: pph, pph_ditanggung: oleh, ditransfer: Math.floor((oleh === 'pemilik' ? bruto : bruto - pph) / kelipatan) * kelipatan };
  }
  /* Realisasi: nilai yang benar-benar ditransfer berbeda dari hasil hitung → bruto & PPh dihitung balik dari transfer. */
  function realisasi(transfer, pphTarif, ditanggung) {
    var t = Number(pphTarif) || 0, tr = bulat(transfer), bruto, pph;
    if (pphOleh(ditanggung) === 'pemilik') { bruto = tr; pph = bulat(t / 100 * tr); }
    else { bruto = t < 100 ? bulat(tr / (1 - t / 100)) : tr; pph = bruto - tr; }
    return { bayar_bruto: bruto, pph: pph, ditransfer: tr };
  }
  /* 'subkon' (bawaan: PPh dipotong dari pembayaran) atau 'pemilik' (PPh ditanggung pemilik pekerjaan) */
  function pphOleh(v) { return v === 'pemilik' ? 'pemilik' : 'subkon'; }

  /* Upah lembur satu hari. mode 'datar' = jam × (gaji/8); 'kepmenaker' = 1,5× jam pertama, 2× berikutnya. */
  function upahLembur(gaji, jam, set) {
    set = set || {}; jam = Number(jam) || 0; if (jam <= 0) return 0;
    var perJam = (Number(gaji) || 0) / (Number(set.jam_per_hari) || 8);
    if (set.mode === 'kepmenaker') { var j1 = Math.min(1, jam); return bulat(perJam * (j1 * (Number(set.faktor_jam1) || 1.5) + (jam - j1) * (Number(set.faktor_berikut) || 2))); }
    return bulat(perJam * jam);
  }

  /* PPh 21 harian (TER harian) dihitung per hari dari bruto harian. */
  function pphHarian(brutoHari, npwpAda, ter) {
    ter = ter || {}; var bebas = Number(ter.batas_bebas) || 450000, atas = Number(ter.batas_atas) || 2500000;
    if (brutoHari <= bebas) return { pph: 0, tinjau: false };
    var p = bulat(brutoHari * (Number(ter.tarif) || 0.5) / 100);
    if (!npwpAda) p = bulat(p * (1 + (Number(ter.tambahan_tanpa_npwp) || 20) / 100));
    return { pph: p, tinjau: brutoHari > atas };
  }

  /* Rincian upah satu pekerja dari daftar absensi [{hadir, jam_lembur}] */
  function upahPekerja(pk, absen, set) {
    var gaji = Number(pk.gaji_harian) || 0, makan = Number(pk.uang_makan) || 0, npwp = pk.npwp_ada === true || pk.npwp_ada === 'TRUE' || pk.npwp_ada === 'Ya' || pk.npwp_ada === 1 || pk.npwp_ada === '1';
    var r = { hari: 0, jam_lembur: 0, upah_pokok: 0, uang_makan: 0, upah_lembur: 0, bruto: 0, pph: 0, diterima: 0, tinjau: false };
    absen.forEach(function (a) {
      var h = Number(a.hadir) || 0, jam = Number(a.jam_lembur) || 0;
      if (!h && !jam) return;
      var pokok = bulat(h * gaji), mk = bulat(h * makan), lb = upahLembur(gaji, jam, set.lembur), bruto = pokok + mk + lb;
      var t = pphHarian(bruto, npwp, set.ter_harian);
      r.hari += h; r.jam_lembur += jam; r.upah_pokok += pokok; r.uang_makan += mk; r.upah_lembur += lb; r.bruto += bruto; r.pph += t.pph;
      if (t.tinjau) r.tinjau = true;
    });
    r.diterima = r.bruto - r.pph;
    if (r.bruto > (Number((set.ter_harian || {}).batas_bulanan_tinjau) || 10000000)) r.tinjau = true;
    return r;
  }

  return { bulat: bulat, r6: r6, bobotItem: bobotItem, progresItem: progresItem, termin: termin, sekaligus: sekaligus, pphOleh: pphOleh, realisasi: realisasi, upahLembur: upahLembur, pphHarian: pphHarian, upahPekerja: upahPekerja };
})();
if (typeof module !== 'undefined') module.exports = Hitung;
