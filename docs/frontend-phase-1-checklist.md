# Checklist tahap 1 frontend Jeje Pet Care

Acuan kerja meliputi dokumen kebutuhan klien yang disimpan lokal, [arsitektur CMS](jpc-integrated-architecture.md), dan [benchmark alur klinik](rme-benchmark-map.md).

Tahap 1 membangun UI dan logika lokal pada React, Vite, TypeScript, Tailwind, Zustand, dan TanStack Query. Pertahankan satu Antrean Layanan, kalender, reminder, profil, POS, inventaris, notifikasi, dan audit. Integrasi produksi seperti database server, OTP, payment gateway, provider pesan, dan sinkronisasi perangkat mengikuti tahap backend.

## Prioritas perbaikan

- [x] Beri Customer ID dan Pet ID yang stabil, pertahankan ID saat profil berubah, dan pisahkan hewan bernama sama. Registrasi staf dapat memilih pasien existing.
- [x] Bayar tagihan klinik dan grooming melalui POS dengan referensi layanan dan Pet ID per item pasien.
- [x] Hitung penerimaan dari POS. Laporkan nilai sesi grooming selesai secara terpisah.
- [x] Validasi stok terpusat, agregasikan pemakaian, dan simpan saldo serta ledger bersama catatan sumber.
- [x] Tampilkan kegagalan tulis saat kuota penuh dan pertahankan data sebelumnya.
- [x] Batasi tab ke akun dan izin terdaftar. Akun grooming bawaan memperoleh tab operasional grooming.
- [x] Tampilkan status pada tracker dengan nomor WhatsApp dan ID tiket lengkap. Pindahkan akses riwayat ke tampilan staf berwenang sampai akun customer tersedia.
- [x] Hentikan pengisian otomatis temuan ketika tahapan grooming selesai.

Data lama tanpa rujukan identitas mendapat ID stabil per sumber. Gunakan Tinjau identitas pasien lama di Database Master untuk menggabungkan riwayat setelah verifikasi. Transaksi historis tanpa referensi layanan tidak dicocokkan secara otomatis. Stock ledger mulai mencatat dari saat perubahan ini digunakan.

## Keputusan operasional A–D

- Refund dan void hanya dapat dicatat oleh **Administrator**, dengan alasan dan identitas pelaksana.
- Kepulangan pasien rawat inap dan pascaoperasi memerlukan **Dokter atau Supervisor** dengan izin persetujuan. Pasien yang diteruskan ke ruang pemulihan mengikuti alur persetujuan rawat inap.
- Walk-in tetap mengikuti jadwal dan kuota. Staf dengan izin persetujuan dapat memberi pengecualian dengan alasan yang tercatat.
- Refund mengurangi pembayaran bersih dan membuka sisa tagihan. Void membatalkan invoice, membalikkan saldo yang masih tercatat, dan membuat sumber layanan tersedia kembali di POS.

## A. Data dan kompatibilitas

- [x] ID Customer, Pet, Booking, Registration, dan Visit stabil. Satu booking mendukung beberapa hewan. Klinik dan grooming dapat memakai Visit yang sama untuk satu Pet ID, lalu ditagih bersama.
- [x] Akun customer terpisah dari akun pemilik bisnis. Migrasi lokal menyimpan ID lama secara deterministik, dengan peninjauan penggabungan oleh staf. Invoice mempertahankan snapshot sumber dan harga.
- [x] Ekspor dan impor cadangan versi 1 memuat data operasional dan isi lampiran. Lampiran gambar dan PDF yang baru dicatat pada alur klinik, grooming, operasi, dan vaksinasi disimpan di IndexedDB.

## B. Customer, permission, dan pendaftaran

- [x] Beranda layanan, akun customer dengan kode simulasi yang dapat diminta ulang, login/logout, profil pemilik dan profil hewan dengan microchip, alergi, steril, tanggal lahir, dan riwayat berat.
- [x] Booking online menerima pilihan hewan dari akun. Form staf mendukung pencarian pemilik atau pasien menurut nama, nomor telepon, dan ID.
- [x] Validasi hari libur, dokter, slot, kuota, benturan pada slot yang sama, dan pengiriman ulang dengan ID yang sama. Alasan pengecualian tercatat pada data layanan.
- [ ] Matriks izin tersedia untuk view, create, edit, approve, finalize, void, refund, export, dan delete. Navigasi, aksi utama, dan mutasi repository sudah memakai izin. Audit kontrol lama per modul masih terbuka.

## C. POS, pembayaran, dan stok

- [x] Gabungkan klinik rawat jalan dan grooming dalam satu invoice. Detail memuat referensi Visit, Pet, PIC yang tersedia, dan snapshot harga.
- [x] Penyelesaian layanan, penyimpanan invoice, pencatatan pembayaran, dan cetak struk merupakan aksi terpisah.
- [x] DP, pembayaran bertahap, split bill, sisa tagihan, refund dan void dengan alasan tercatat. Laporan menghitung penerimaan dari kejadian pembayaran dan koreksi.
- [x] Stock ledger mencatat sumber dan perubahan saldo. Pemakaian digabung, ditolak bila stok kurang, dan dicatat bersama data layanan untuk mencegah pengurangan ulang.
- [x] Rawat inap, operasi, dan vaksinasi yang sudah selesai dapat ditagih lewat POS setelah tarif diisi di Database Master. Rawat inap menggunakan durasi minimal satu malam. Harga obat dan bahan mengikuti snapshot catatan layanan.

## D. Workflow layanan existing

- [x] Grooming mencatat checklist, PIC, waktu mulai/selesai, temuan, foto sebelum dan sesudah, persetujuan tambahan, dan pemeriksa QC.
- [x] Rawat jalan mencatat diagnosis banding, rencana terapi, resep terstruktur, kontrol, finalisasi, dan amendment.
- [x] Rawat inap mencatat consent, admisi, terapi, monitoring, laporan, dan persetujuan kepulangan.
- [x] Operasi mencatat consent, estimasi, pemeriksaan praoperasi, anestesi, tindakan, pemulihan, dan persetujuan kepulangan.
- [x] Vaksinasi mencatat bukti, batch, kedaluwarsa, dan slot dokter untuk booster. Reminder ikut diperbarui atau dibatalkan saat jadwal berubah.

## Urutan pengerjaan E–G

1. **E — Hotel dan Shop.** Sambungkan booking hotel ke profil hewan, kalender kandang, dan antarmuka staf. Simpan rekap perawatan harian dan serah terima. Hubungkan katalog dan order Shop ke inventaris yang sama. Reservasi stok saat order dikonfirmasi, lepaskan ketika dibatalkan, dan catat pengurangan final melalui POS.
2. **F — Dokumen dan riwayat.** Gunakan satu alur penerbitan untuk invoice dan resume layanan. Simpan snapshot dengan nomor dan versi. Gabungkan dokumen, pembayaran, dan layanan pada timeline Pet ID dengan filter akses pelanggan dan staf.
3. **G — Back office dan manajemen.** Mulai dari supplier, PO, penerimaan, batch, dan opname karena perubahan masuk ke stock ledger. Tambahkan task, shift, cuti dan absensi. Lanjutkan komisi, payroll, dan membership setelah parameter bisnis tersedia. Laporan memakai pembayaran, biaya, stok, dan catatan HR sebagai sumber.

## E. Hotel dan Shop

- [x] Hotel memakai master kandang dan tarif per malam. Booking dari akun pelanggan, kalender ketersediaan, validasi benturan kandang dan hewan, serta pencatatan consent dan bukti vaksin tersedia.
- [x] Staf mencatat check-in, kondisi dan berat awal, barang bawaan, laporan pagi/sore, feeding, obat, foto/video, evaluasi akhir, dan serah terima. Durasi booking dan biaya tambahan masuk ke POS. Resume diterbitkan melalui Riwayat & Dokumen.
- [x] Shop memakai katalog dari inventaris dengan kategori, foto, deskripsi, harga, keranjang serta pelacakan order. Konfirmasi menahan stok, pembatalan melepaskannya, dan invoice POS mencatat pengurangan final. Serah terima memerlukan tagihan lunas.
- [x] Tarif Hotel dapat dikonfigurasi per jenis hewan, dengan jam check-in/check-out, biaya early/late, dan pembulatan per kandang. Booking menyimpan snapshot pengaturan.

## F. Dokumen dan riwayat

- [x] Riwayat & Dokumen menerbitkan PDF dari snapshot bernomor dan berversi untuk invoice, grooming, klinik, rawat inap, operasi, vaksinasi, dan hotel. Staf mencatat alasan ketika menerbitkan revisi.
- [x] Riwayat dapat difilter menurut Pet ID. Pelanggan mengakses catatan final dan dokumen terbit dengan Customer ID terkait. Staf menggunakan izin modul dan izin ekspor. Riwayat invoice menunjukkan pembayaran dan koreksi.
- [x] Log layanan membedakan simulasi, pembukaan kanal manual, dan status pengiriman terverifikasi. Status terverifikasi memerlukan penyedia pengiriman saat integrasi backend.
- [x] PDF final dari rawat jalan, rawat inap, operasi, grooming, dan POS memakai penerbitan berversi yang sama. Preview draft dan dokumen persetujuan masih dapat dicetak dari modul asal. Vaksinasi dan hotel memakai Riwayat & Dokumen.

## G. Back office, HR, dan manajemen

- [x] Supplier, PO per barang, penerimaan bertahap, pencatatan batch/kedaluwarsa, SKU, lokasi, dan opname memakai stock ledger yang sama dengan POS. Penerimaan dan stok dicatat bersama.
- [x] Tugas staf, penjadwalan dengan cek benturan, konfirmasi shift, absensi masuk/pulang, pengajuan cuti, dan keputusan supervisor tersedia. Staf melihat tugas, jadwal, cuti dan slip milik sendiri.
- [x] Payroll lokal menghitung komisi dari tahapan grooming selesai pada periode dan PIC terpilih. Gaji pokok, tarif per tahap, tunjangan dan potongan diisi petugas. Satu slip per staf dan bulan.
- [x] Membership Regular, Silver, dan Gold dengan ledger poin, pencegahan poin ganda per invoice, penukaran, pembalikan, dan riwayat akun pelanggan.
- [x] Laporan pemilik bisnis menampilkan tagihan, penerimaan, sisa tagihan, koreksi, belanja barang diterima, payroll terbit, estimasi nilai persediaan, dan ringkasan Hotel/Shop/absensi.
- [ ] Laba akuntansi, HPP per batch termasuk histori pemakaian, aturan benefit otomatis, dan formula komisi, lembur serta payroll produksi memerlukan aturan bisnis. Ringkasan kas memakai penerimaan POS dikurangi barang diterima dan payroll terbit.

## Konfigurasi operasional E–G

- Dalam akun staf, atur kandang aktif dan tarif per malam di **Hotel Hewan**. Nilai mengikat booking pada saat dipesan. Biaya tambahan ditetapkan saat evaluasi akhir.
- Di **Inventaris Stok**, isi harga jual produk. Di **Pet Shop**, pilih barang yang ingin ditampilkan dan isi deskripsinya. Pelanggan membuka Hotel dan Shop dari Beranda Pelanggan.
- Administrator memberi akses modul dan izin tindakan di **Database Master → Keamanan & Akses**. Persetujuan cuti dan penerbitan payroll menggunakan akun Administrator, HR, atau Supervisor dengan izin yang sesuai.

## UAT E–G

- [x] Hotel menolak kandang bentrok. Order Shop menahan stok, lalu gabungan tagihan Hotel dan Shop memotong stok sekali melalui POS.
- [x] Invoice tetap dapat diunduh dan versi awal dapat dibaca sesudah pembayaran. Akun pelanggan berbeda ditolak oleh repository.
- [x] Penerimaan PO, opname, benturan shift dan cuti, payroll per akun, serta pembalikan poin diuji di repository lokal.
- [x] Walkthrough Chromium meliputi booking Hotel dan keranjang Shop pada layar ponsel, konfirmasi staf, POS, unduhan PDF, formulir supplier, dan halaman payroll.
- [ ] UAT dengan tarif, benefit dan data staf aktual.

## UAT A–D

- [x] Dua pet bernama sama mendapat ID berbeda. Timeline dan dokumen memakai Pet ID dan Customer ID.
- [x] Konsultasi dan grooming untuk pet yang sama dapat ditagih bersama.
- [x] Pengiriman ulang dengan ID yang sama diuji untuk booking, pembayaran, stok, dan penerimaan PO.
- [x] Validasi benturan slot dan kandang serta stok kurang diuji di repository.
- [x] DP, pelunasan, dan refund menghasilkan saldo yang benar.
- [x] Amendment mempertahankan versi final sebelumnya.
- [x] Invoice berversi mempertahankan snapshot sebelumnya setelah pembayaran dan revisi.
- [x] Refresh mempertahankan data. Kuota penuh menampilkan kegagalan.
- [ ] Role hanya melihat aksi dan data yang diizinkan.
- [ ] Laporan sesuai transaksi sumber.
- [x] Pemeriksaan TypeScript, build Docker Compose, dan uji browser untuk akun customer, pencarian walk-in, tracker, mode gelap via keyboard, pembatasan tab, serta alur klinik dan grooming ke POS.
- [ ] Walkthrough UI untuk setiap modul klinis, tema, dan breakpoint.

Pertahankan komponen, tipografi dan warna brand CMS. Gunakan badge untuk status, tabel untuk transaksi, timeline untuk riwayat, serta wizard untuk pendaftaran. Sediakan loading, empty, error, dan umpan balik simpan.

Aturan bisnis yang masih terbuka meliputi tarif rawat inap, tindakan operasi dan vaksinasi, tarif hotel dan pembulatan, no-show, pajak, diskon, komisi, payroll, membership, serta format dokumen.


## Data demo

- Jalankan aplikasi dengan build demo aktif. Browser baru memuat contoh otomatis. Pada browser yang sudah menyimpan data, Administrator dapat memilih **Database Master → Muat data demo**. Contoh yang sudah ada dipertahankan.
- Akun pelanggan contoh memakai `nara@example.test`. Gunakan kode verifikasi yang ditampilkan aplikasi. Profil berisi Mochi dan Piko, booking Hotel, pesanan Shop, invoice PDF, dan riwayat poin.
- Login staf demo dengan `admin123` untuk melihat PO yang diterima sebagian, stock ledger, dan persetujuan cuti. Gunakan `senior123` untuk membuka tugas, shift, dan slip akun Senior Groomer.

Paket demo lanjutan dan hasil pengujiannya dilacak di [checklist demo](frontend-demo-checklist.md).
