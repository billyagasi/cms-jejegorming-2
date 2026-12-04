# Validasi kebutuhan klien Jeje Pet Care

Audit terhadap `Website Jeje Pet Care.docx.md` dan frontend commit `9c65056`. Salinan dokumen tersebut identik dengan `request-client.md`. Kesimpulan audit adalah **blueprint klien belum terpenuhi seluruhnya**. Alur utama sudah berjalan sebagai frontend tahap 1 dengan data lokal. Checklist fase 1 melacak cakupan demo, sedangkan tabel ini memetakan blueprint lengkap dan kesiapan UAT.

**Dasar bukti** — Pemeriksaan TypeScript, empat walkthrough Chromium pada build lokal, dua rangkaian pengujian repository yang dibundel ulang dari sumber, dan dua uji negatif transisi status dengan data sintetis. Lolos lokal berlaku untuk skenario yang disebut di tabel. UAT klien, pengujian integrasi produksi, dan validasi Netlify belum tercakup.

## Pemetaan blueprint

| Bagian klien | Implementasi yang ditemukan | Gap yang masih terbuka |
|---|---|---|
| 1, 13–15 · Arsitektur dan integrasi | UI pelanggan, staf, dan pemilik usaha. ID pelanggan/hewan, asosiasi booking dan visit untuk alur klinik/grooming, POS dan ledger lokal, cadangan JSON, dan lampiran IndexedDB. | Database pusat, relasi visit lintas semua layanan, API mutasi, autentikasi dan otorisasi server, penyimpanan objek, transaksi atomik antarpengguna, job terjadwal, backup otomatis dan pemulihan setelah restart. Pilihan framework di §15 bersifat rekomendasi. |
| 2, 10–11 · Hak akses, dasbor dokter dan staf | Izin tindakan dan modul, antrean dan kalender klinik, rawat inap, agenda operasi, reminder, daftar kerja per modul, tugas, absensi, cuti, dan slip per staf. | Matriks role produksi dan cakupan pasien per penugasan, akses Owner lintas modul sesuai blueprint, dasbor dokter terpadu, permintaan pertukaran shift, indikator keterlambatan dan lembur, kalender kerja terpadu, dan pemberitahuan hasil cuti. |
| 3 · Beranda publik | Navigasi reservasi grooming, klinik, hotel, toko, login akun, dan pelacak status. | Hero foto serta konten profil klinik, About Us, promo publik, artikel, lokasi, dan kontak. |
| 4–5 · Akun dan profil | Registrasi dan OTP simulasi, satu pemilik bisa menyimpan beberapa hewan, profil dan riwayat berat bertanggal, status steril, microchip dan alergi. Walk-in dapat mencari pasien yang sudah ada. | Password pelanggan dan reset password, limit percobaan, verifikasi kontak sungguhan, alur admin registrasi akun baru dengan pencarian nomor/email, foto/warna/jenis kelamin di profil akun, umur otomatis, grafik berat dan media buku vaksin yang lengkap. |
| 6.1A/D · Rawat jalan dan rekam medis | Booking/walk-in, check-in, pemeriksaan, temuan, diagnosis banding, resep, follow-up, lampiran, finalisasi, amendment rawat jalan, stok, POS, dan jalur ekspor resume. | Lengkapi parameter vital dan hasil lab sebagai data terstruktur sesuai kebutuhan; verifikasi amendment, penguncian, dan retensi pada seluruh rekam medis. |
| 6.1B/C · Rawat inap dan operasi | Admisi, consent, monitoring, BMHP, pemulihan, dan persetujuan kepulangan Dokter atau Supervisor. Rawat inap dan operasi dapat menghasilkan tagihan berdasarkan tarif yang dikonfigurasi. | Persetujuan dan dokumen operasi belum menjadi syarat transisi di repository. Uji dua laporan rawat inap dalam satu hari, verifikasi persetujuan tercetak dan passcode per tindakan, serta uji alur lengkap sampai resume, POS dan serah terima. |
| 6.2 · Hotel | Kandang, benturan jadwal, booking, tarif, check-in, laporan pagi/sore, media, tagihan dan serah terima setelah lunas. | Status konfirmasi terpisah, video call, notifikasi produksi, dan UAT resume hotel terbit sampai terlihat oleh pelanggan. |
| 6.3 · Grooming | Booking, kuota slot dan hari libur, lima tahap, PIC, waktu, dan jalur resume/POS. | Kuota dinamis menurut jumlah groomer dan durasi layanan; uji foto before/after pada PDF final. Repository menerima status selesai saat kelima tahap masih tertunda. |
| 6.4, 9 · Toko, POS dan invoice | Katalog, keranjang, status order, reservasi stok, penjualan POS, penggabungan tagihan, DP, pembayaran bertahap, refund/void khusus Administrator, PDF dan riwayat. | Checkout pembayaran online, rekonsiliasi provider, pajak/diskon terintegrasi, dan validasi rinci format invoice. Uji seluruh sumber tagihan dari UI. |
| 7 · Riwayat, vaksin, membership | Riwayat final berdasarkan pelanggan dan Pet ID, ledger pembayaran dan poin, tier, booster dan perubahan reminder. | Uji resume medis final di akun pelanggan; buku vaksin dan reminder bertahap H−7/H−1/hari-H/overdue secara otomatis, kedaluwarsa poin, benefit tier, birthday reward, dan diskon otomatis. |
| 8 · Back office | Supplier, PO, penerimaan parsial dengan batch/kedaluwarsa, opname, saldo dan ledger. Pemakaian layanan serta penjualan masuk ke ledger. | Alokasi pemakaian dan HPP per batch, pengelolaan aset/peralatan, dashboard kedaluwarsa dan perputaran stok, serta metrik pemakaian/kinerja yang lengkap. |
| 12 · Dokumen | Snapshot dan revisi bernomor untuk invoice dan kelompok resume. Slip lokal, pratinjau persetujuan, cetak struk, dan unduh PDF tersedia. | Penyatuan formulir consent dan slip ke siklus dokumen berversi, alur approval dan void dokumen dengan alasan, format kop/identitas lengkap sesuai persetujuan klien, PDF viewer, serta pengiriman WhatsApp/email dengan status pengiriman. Kode verifikasi disebut opsional di dokumen. |
| 16 · Aturan transisi | Pembayaran terpisah dari penerbitan PDF, hotel menunggu pelunasan dan serah terima, serta pemeriksaan rawat jalan final memakai amendment. | Penegakan tahapan grooming, persetujuan dan kelengkapan operasi, verifikasi transisi seluruh modul sesuai §16. |
| 17 · Ringkasan Usaha | Filter periode, penerimaan POS, tagihan, koreksi pembayaran, barang diterima, payroll terbit, estimasi persediaan dan beberapa metrik operasional. | Laba akuntansi, arus kas aktual, metrik per dokter/groomer dan filter lintas dimensi, okupansi, retensi, produktivitas, lembur, dan valuasi stok lengkap. Estimasi operasional memakai penerimaan POS dikurangi nilai barang diterima dan payroll terbit. |
| 18–21 · Tahapan, UAT dan keputusan | Jalur demo lintas modul dan pengujian teknis parsial tercatat di bawah. | Tarif, kapasitas, deposit, no-show, diskon, pajak, payroll, komisi, benefit, HPP, format dokumen, retensi dan provider perlu keputusan bisnis serta UAT sebelum rilis produksi. |

## Hasil terhadap 20 kriteria UAT klien (§19)

| Kriteria | Status | Bukti atau batas verifikasi |
|---|---|---|
| Customer bisa registrasi dan login | Lolos lokal | Form registrasi serta OTP simulasi di Chromium. |
| Satu owner dapat memiliki beberapa hewan | Lolos lokal | Pembuatan beberapa profil melalui akun lokal; akun demo juga memiliki lebih dari satu hewan. |
| Booking online terhubung ke registration | Lolos lokal | Reservasi grooming dan pelacakan tiket di browser, asosiasi identitas di repository. |
| Walk-in dibuat admin | Lolos lokal | Walk-in klinik di browser. |
| Double booking dicegah | Lolos lokal | Benturan dokter/hewan/kandang pada fixture repository. Uji permintaan serentak lintas perangkat terbuka. |
| Dokter membuat medical record | Sebagian | Pemeriksaan/finalisasi dan amendment teruji. Walkthrough dengan akun dokter serta cakupan pasien per penugasan masih terbuka. |
| Rawat inap membuat dua laporan harian | Belum diuji | Form monitoring ditemukan. Skenario dua laporan pada hari yang sama belum dijalankan saat audit ini. |
| Operasi memerlukan persetujuan pemilik | Gagal | Repository menerima perubahan dari operasi terjadwal ke selesai tanpa consent atau dokumentasi. |
| Grooming wajib menyelesaikan tahapan | Gagal | UI tindakan menghitung penyelesaian dari tahap. Uji repository menerima `Completed` saat lima tahap masih pending. |
| Foto before/after masuk resume | Belum diuji | Generator menerima kedua foto. PDF final dengan dua foto belum diperiksa pada audit ini. |
| Hotel menghasilkan resume | Belum diuji | Jalur penerbitan ditemukan. PDF hotel dari booking yang diselesaikan belum dibuka pada audit ini. |
| Penjualan Shop mengurangi stok | Lolos lokal | POS gabungan dan pengurangan stok tepat sekali di pengujian repository. |
| Pemakaian obat masuk ledger | Lolos lokal | Rawat jalan dan pencatatan stok, termasuk skenario stok kurang dan tulis gagal. |
| Semua layanan masuk POS | Sebagian | Klinik, grooming, Hotel, Shop dan vaksinasi diuji. Jalur rawat inap/operasi tersedia, walkthrough sampai pembayaran masih terbuka. |
| POS mendukung partial payment dan refund | Lolos lokal | Saldo, DP, pelunasan, refund dan void, termasuk penolakan role yang tidak berwenang. |
| Invoice PDF dapat diunduh dan dicetak | Sebagian | Unduhan invoice PDF dan render cetak struk diuji. Cetak invoice PDF dengan format final belum diperiksa. |
| Resume medis tersimpan di Pet History | Sebagian | Sumber resume klinis dan filter akses tersedia; uji akun pelanggan saat audit berfokus pada invoice dan laporan Hotel. |
| WhatsApp dapat mengirim dokumen | Belum tersedia | Simulasi atau pembukaan kanal manual tersedia. Pengiriman berkas dan verifikasi delivery belum terintegrasi. |
| Staf tidak melihat payroll staf lain | Lolos lokal | Repository memfilter slip dan diuji dengan dua akun staf. Verifikasi server tetap terbuka. |
| Semua perubahan penting masuk audit log | Sebagian | Aksi terpilih dan pembayaran mencatat pelaksana; cakupan semua perubahan dan integritas audit server masih terbuka. |

## Bukti kode dan urutan penutupan

- [Repository lokal](../src/data-layer/local-repository.ts), [pembaruan tahap grooming](../src/features/queue/useReservationActions.ts), dan [UI operasi](../src/features/surgery/SurgeryManager.tsx) menunjukkan batas aturan transisi. Pekerjaan pertama adalah menegakkan prasyarat finalisasi dan menguji penolakan untuk status yang tidak valid.
- [Riwayat dan dokumen](../src/features/services/DocumentsPage.tsx), [generator data dokumen](../src/data-layer/documents.ts), dan [POS](../src/features/pos/POSGroomingDashboard.tsx) menjadi titik awal walkthrough rawat inap, operasi, resume pelanggan, dan format PDF final.
- [Profil pelanggan](../src/features/customer/CustomerHome.tsx), [workforce](../src/features/services/WorkforcePage.tsx), dan [Ringkasan Usaha](../src/features/reports/ReportsPage.tsx) menjadi titik awal penutupan gap frontend yang dapat dikerjakan dengan keputusan bisnis yang tersedia.
- [Pemilihan repository](../src/data-layer/index.ts) dan [adapter API](../src/data-layer/api-repository.ts) menunjukkan batas simulasi. Setelah kontrak API dan provider disepakati, uji transaksi serentak, kegagalan pembayaran dan pengiriman, pembatasan data per akun, serta pemulihan server sebelum sign-off.

## Tindak lanjut paket demo

Aturan finalisasi yang gagal pada audit awal sudah diuji ulang pada implementasi lanjutan. Repository lokal kini menolak grooming yang tahapnya belum lengkap dan operasi yang persetujuan atau dokumentasinya kurang. Hasil audit di atas mencatat kondisi commit `9c65056`. Lihat [checklist demo](frontend-demo-checklist.md) untuk perubahan terbaru, data contoh, dan hasil pengujian ulang.
