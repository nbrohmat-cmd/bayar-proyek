/* Config.gs — versi, struktur tabel (sheet), peran, status alur, dan pengaturan bawaan.
   Ubah skema di sini lalu jalankan setup() lagi: kolom baru ditambahkan tanpa menyentuh data lama. */

var APP_VERSION = '1.4.0';
var APP_NAMA = 'Bayar Proyek';

/* Kolom yang wajib berformat teks (@) agar nol di depan tidak hilang */
var KOLOM_TEKS = { npwp: 1, nik: 1, hp: 1, kode: 1, no_spk: 1, no: 1, rekening: 1, no_dok: 1, no_tt: 1 };

var TABEL = {
  Perusahaan: ['id', 'nama', 'alamat', 'npwp', 'logo', 'aktif', 'dibuat'],
  Pengguna: ['id', 'email', 'nama', 'hp', 'peran', 'cakupan', 'perusahaan', 'aktif', 'dibuat', 'login_terakhir', 'sandi_hash'],
  Proyek: ['id', 'id_perusahaan', 'nama', 'lokasi', 'tgl_mulai', 'aktif', 'folder', 'dibuat'],
  Subkon: ['id', 'id_perusahaan', 'nama', 'jenis', 'npwp', 'pkp', 'sertifikat', 'jenis_pph', 'hp', 'email', 'rekening', 'aktif', 'dibuat'],
  Kontrak: ['id', 'id_perusahaan', 'id_proyek', 'id_subkon', 'no_spk', 'uraian', 'tgl_spk', 'nilai', 'dp_persen', 'retensi_persen',
    'masa_pelihara_hari', 'periode_default', 'rencana', 'addendum_ke', 'status', 'dibuat', 'diubah', 'pph_ditanggung'],
  Item: ['id', 'id_kontrak', 'id_perusahaan', 'urut', 'kode', 'uraian', 'satuan', 'volume', 'harga', 'jumlah', 'bobot', 'jenis', 'versi', 'aktif'],
  Periode: ['id', 'id_kontrak', 'id_perusahaan', 'id_proyek', 'minggu_awal', 'minggu_akhir', 'tgl_mulai', 'tgl_selesai', 'panjang', 'status',
    'progres_lalu', 'progres_ini', 'progres_kum', 'nilai_kum', 'foto', 'catatan', 'dibuat_oleh', 'dibuat', 'diubah'],
  ProgresItem: ['id', 'id_periode', 'id_item', 'id_kontrak', 'vol_lalu', 'vol_ini', 'vol_kum', 'persen_item', 'tertimbang', 'nilai_kum', 'catatan'],
  PengajuanSK: ['id', 'no', 'id_perusahaan', 'id_proyek', 'id_kontrak', 'id_periode', 'jenis', 'k', 'dp_persen', 'dp_nilai', 'p', 'nilai_progres',
    'kembali_dp', 'retensi_persen', 'retensi', 'hak_bayar', 'sudah_dibayar', 'bayar_bruto', 'kembali_dp_ini', 'pph_jenis', 'pph_tarif', 'pph',
    'ditransfer', 'status', 'dibuat_oleh', 'dibuat', 'diubah', 'tgl_transfer', 'bukti_transfer', 'catatan', 'pph_ditanggung', 'bruto_hitung', 'pph_hitung', 'ditransfer_hitung'],
  Pekerja: ['id', 'id_perusahaan', 'nama', 'nik', 'npwp_ada', 'gaji_harian', 'uang_makan', 'kelompok', 'hp', 'aktif', 'dibuat'],
  Absensi: ['id', 'id_perusahaan', 'id_proyek', 'tanggal', 'id_pekerja', 'hadir', 'jam_lembur', 'dicatat_oleh', 'diubah'],
  PengajuanHR: ['id', 'no', 'id_perusahaan', 'id_proyek', 'tgl_mulai', 'tgl_selesai', 'kelompok', 'jml_pekerja', 'total_hari', 'total_lembur',
    'total_pokok', 'total_makan', 'total_upah_lembur', 'total_bruto', 'total_pph', 'total_diterima', 'status', 'dibuat_oleh', 'dibuat', 'diubah',
    'tgl_transfer', 'bukti_transfer', 'catatan'],
  RincianHR: ['id', 'id_pengajuan', 'id_pekerja', 'nama', 'kelompok', 'hari', 'jam_lembur', 'upah_pokok', 'uang_makan', 'upah_lembur', 'bruto',
    'pph', 'diterima', 'tinjau'],
  Persetujuan: ['id', 'id_pengajuan', 'tipe', 'langkah', 'peran', 'email', 'nama', 'aksi', 'catatan', 'darurat', 'waktu'],
  Dokumen: ['id', 'id_pengajuan', 'tipe', 'id_perusahaan', 'no_dok', 'no_tt', 'file_id', 'url', 'kode', 'nilai', 'penerima', 'status', 'terbit', 'oleh'],
  Pengaturan: ['kunci', 'id_perusahaan', 'nilai', 'diubah', 'oleh'],
  Log: ['id', 'waktu', 'email', 'aksi', 'ref', 'id_perusahaan', 'detail'],
  Antrean: ['id', 'kanal', 'tujuan', 'subjek', 'pesan', 'ref', 'status', 'coba', 'error', 'dibuat', 'dikirim']
};

/* Peran (kode → label). Satu pengguna boleh punya beberapa peran (dipisah koma). */
var PERAN = {
  pelaksana: 'Pelaksana',
  administrator: 'Admin',
  admin: 'Admin Proyek',
  manager: 'Manager / Kepala Bagian',
  costcontrol: 'Cost Control',
  pimpinan: 'Pimpinan',
  keuangan: 'Keuangan',
  superadmin: 'Super Admin'
};

/* Alur 6 langkah. status → { langkah yang sedang ditunggu, peran yang boleh bertindak, status berikutnya } */
var ALUR = {
  DIAJUKAN:          { langkah: 3, peran: 'manager',     lanjut: 'DIPERIKSA_MANAGER', label: 'Menunggu Manager' },
  DIPERIKSA_MANAGER: { langkah: 4, peran: 'costcontrol', lanjut: 'DIPERIKSA_CC',      label: 'Menunggu Cost Control' },
  DIPERIKSA_CC:      { langkah: 5, peran: 'pimpinan',    lanjut: 'DISETUJUI',         label: 'Menunggu Pimpinan' },
  DISETUJUI:         { langkah: 6, peran: 'keuangan',    lanjut: 'DIBAYAR',           label: 'Menunggu Transfer' }
};
var STATUS_LABEL = {
  DIKEMBALIKAN: 'Dikembalikan', DIAJUKAN: 'Diajukan', DIPERIKSA_MANAGER: 'Diperiksa Manager', DIPERIKSA_CC: 'Diperiksa Cost Control',
  DISETUJUI: 'Disetujui', DIBAYAR: 'Dibayar', DOKUMEN_TERBIT: 'Dokumen Terbit', BATAL: 'Batal'
};

/* Pengaturan bawaan (wajib dicek konsultan pajak). Bisa dioverride per perusahaan di sheet Pengaturan. */
var PENGATURAN_BAWAAN = {
  tarif_pph: {
    KONS_KECIL:    { label: 'Jasa konstruksi — kualifikasi kecil / perseorangan bersertifikat (final)', tarif: 1.75 },
    KONS_MENENGAH: { label: 'Jasa konstruksi — kualifikasi menengah/besar bersertifikat (final)', tarif: 2.65 },
    KONS_TANPA:    { label: 'Jasa konstruksi — tidak bersertifikat (final)', tarif: 4 },
    PPH23:         { label: 'Jasa lain badan usaha (PPh 23, bruto)', tarif: 2 },
    PPH21_OP:      { label: 'Orang pribadi bukan pegawai (PPh 21, 50% bruto × tarif)', tarif: 2.5 },
    NONE:          { label: 'Tidak dipotong', tarif: 0 }
  },
  ter_harian: { batas_bebas: 450000, batas_atas: 2500000, tarif: 0.5, tambahan_tanpa_npwp: 20, batas_bulanan_tinjau: 10000000 },
  lembur: { mode: 'datar', jam_per_hari: 8, faktor_jam1: 1.5, faktor_berikut: 2 },
  pembulatan: { transfer: 1000 },
  retensi_bawaan: 5,
  url_frontend: '',
  notif_email: true,
  notif_wa: false,
  mode_darurat: false
};

var JENIS_PENGAJUAN = { DP: 'Uang Muka', TERMIN: 'Termin', RETENSI: 'Pelepasan Retensi' };
