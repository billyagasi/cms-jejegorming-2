# Checklist demo Jeje Pet Care

Paket ini mengikuti empat prioritas demo frontend. Lihat [audit klien](client-requirements-audit.md) untuk cakupan blueprint dan UAT produksi. Semua sesi demo menggunakan data lokal pada browser.

| ID | Skenario | Implementasi | Hasil uji |
|---|---|---|---|
| DEMO-01 | Selesaikan grooming | [x] | Repository menolak lima tahap yang masih tertunda dan menerima lima tahap lengkap. |
| DEMO-02 | Selesaikan operasi | [x] | Repository dan UI memakai aturan yang sama. Uji repository menolak consent atau catatan yang kurang dan menerima operasi lengkap. |
| DEMO-03 | Buka beranda di ponsel | [x] | Chromium pada 390 px menampilkan hero, pintu masuk layanan dan pelacakan, serta informasi klinik contoh tanpa gulir horizontal. |
| DEMO-04 | Buka profil Mochi | [x] | Foto, warna, jenis kelamin, umur, grafik berat, dan buku vaksin. Chromium membuka profil dan vaksin. Uji repository memastikan profil Piko tidak menampilkan vaksin Mochi. |
| DEMO-05 | Daftarkan walk-in | [x] | Cari akun lewat WhatsApp atau email, pilih hewan atau buat profil baru, lalu gunakan ID pelanggan dan hewan di antrean klinik. Repository menolak pembuatan akun dengan kontak yang sudah terdaftar. |
| DEMO-06 | Unduh resume dan invoice | [x] | Riwayat Nara berisi grooming, klinik, rawat inap, operasi, Hotel, vaksinasi, dan invoice. PDF grooming berisi dua penempatan foto ilustrasi. |
| DEMO-07 | Masuk sebagai dokter | [x] | Chromium membuka ringkasan antrean hari ini, rawat inap aktif, operasi, dan kontrol. Tautan modul mengikuti izin akun. |
| DEMO-08 | Setujui pertukaran shift | [x] | Chromium menguji persetujuan rekan dan Administrator. Repository menolak akun yang tidak berwenang serta benturan shift. |
| DEMO-09 | Catat benefit di POS | [x] | Pada invoice lunas Rp150.000, simulasi Silver menghitung 12 poin. Chromium mencatat poin. Repository menolak pencatatan ganda dengan mempertahankan satu entri. |
| DEMO-10 | Coba data contoh lintas modul | [x] | Chromium menguji booking Hotel, order Pet Shop, POS, PDF, akses supplier dan payroll. Repository mengecek dua catatan monitoring satu hari dan pemuatan ulang demo tanpa menggandakan contoh. |
| DEMO-11 | Lihat Pet Shop dan Hotel dari beranda sebelum login | [x] | Chromium pada 360 px menguji browser baru dan browser demo lama. Produk dan kandang tampil, jadwal bisa dicek, serta stok lama tetap utuh. |

## Alur presentasi

| Pemeran | Cara mulai | Data yang siap digunakan |
|---|---|---|
| Pelanggan | Masukkan `nara@example.test` di Beranda dan gunakan kode verifikasi yang ditampilkan. | Mochi dan Piko, grooming mendatang, antrean klinik, penitipan aktif dan mendatang, pesanan Shop dari menunggu konfirmasi hingga diserahkan, serta resume dan invoice di Riwayat & Dokumen. Gunakan sesi ini untuk membuat booking atau pesanan baru. |
| Dokter | Masuk lewat Login Staf dengan `dokterdemo123`. | Daftar kerja klinik, pasien rawat inap, operasi terjadwal dan kontrol. Di **Staf & Membership → Tukar shift**, setujui pengajuan dari akun senior. |
| Groomer | Masuk dengan `senior123`. | Cari Mochi di Antrean Layanan, buka tahapan grooming, lihat jadwal, tugas, cuti dan slip demo. |
| Administrator | Masuk dengan `admin123`. | Registrasi Walk-in dari tab Klinik, konfirmasi pesanan Shop, kelola Hotel, lihat penerimaan parsial PO dan ledger. Lanjutkan persetujuan tukar shift setelah akun dokter merespons. |
| Kasir dan pemilik | Masuk sebagai Administrator, buka **POS Kasir** atau **Ringkasan Usaha**. Gunakan akses pemilik demo `aksesownerjeje` / `hallojeje123` jika diminta. | Struk Nara Rp150.000 menunjukkan benefit Silver yang bisa dicatat. Ringkasan Usaha memiliki nilai dari transaksi, persediaan, Hotel, Shop dan payroll. Pilih periode **Semua** untuk melihat transaksi yang jatuh di bulan sebelumnya. |

Buka preview pada profil browser baru untuk memuat contoh otomatis. Pada browser yang sudah pernah memakai aplikasi, pilih **Database Master → Muat data demo** sebagai Administrator. Data sebelumnya dipertahankan. Foto grooming menggunakan satu gambar ilustrasi pada dua posisi. Promo, alamat dan kontak beranda adalah contoh. Benefit Silver menggunakan aturan demo 2 poin per kelipatan Rp25.000 setelah lunas dan dicatat satu kali per invoice melalui POS.

**Validasi teknis** — TypeScript, build Docker Compose, pengujian Chromium, dan uji repository lokal. **Validasi pengguna** ☐ Klien mencoba alur presentasi dan mengonfirmasi kebijakan bisnis. Pembayaran online, OTP sungguhan, pengiriman WhatsApp/email, serta penyimpanan dan otorisasi server masih mengikuti integrasi produksi.
