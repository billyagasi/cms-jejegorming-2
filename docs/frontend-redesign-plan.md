# Rencana redesign Jeje Pet Care · Frontend tahap 1

**Keputusan desain yang diusulkan** — Gunakan satu identitas Jeje Pet Care untuk grooming, klinik, hotel, dan toko. Bedakan ruang pemilik usaha, ruang kerja staf, dan portal pelanggan melalui urutan informasi dan tindakan utama. Pertahankan nama **Antrean Layanan**. Checklist berikut mencatat implementasi dan hasil uji pada build frontend.

## Hasil asesmen

Dasar asesmen mencakup blueprint klien, implementasi React, dan pengukuran beranda pelanggan di Chromium pada 390 × 844 px. Dampak pada kecepatan kerja dan pemahaman pengguna masih berupa hipotesis untuk diuji dengan pengguna tiap peran.

| Prioritas | Bukti pada frontend saat ini | Dampak potensial dan perubahan |
|---|---|---|
| Tinggi · pemilik | ReportsPage menampilkan 14 kartu dalam dua grid sebelum grafik. Nilai layanan selesai, penerimaan POS, tagihan, dan estimasi operasional memperoleh bobot visual serupa. | Pemilik harus memilah beberapa definisi nilai. Dahulukan periode, penerimaan POS dan sisa tagihan. Beri akses ke rincian pembentuk angka dan pertahankan pembatasan sesi pemilik. |
| Tinggi · staf | QueuePage menempatkan ringkasan dan akses laporan sebelum filter serta daftar reservasi. | Saat melayani pelanggan, staf perlu segera menemukan hewan dan menentukan tindakan berikutnya. Dahulukan pencarian, status aktif, dan pekerjaan. Pindahkan laporan ke tindakan sekunder. |
| Tinggi · pelanggan | Pada lebar 390 px, empat tab GuestTabSwitcher memakai teks 10 px. Beranda dan Cek Status setinggi 31 px, dua tab lain 46 px. Pilihan grooming dan klinik juga muncul sebagai tombol di CustomerHome. | Label dan target sentuh tidak seragam. Kelompokkan pemilihan layanan di satu tempat dan beri Cek Status akses langsung. |
| Sedang · identitas | Header, sidebar dan judul browser memakai JPC Grooming Hub, sedangkan beranda pelanggan memakai Jeje Pet Care. | Gunakan Jeje Pet Care secara konsisten. Tambahkan konteks halaman seperti Kasir atau Ringkasan Usaha pada judul browser. |
| Sedang · keterbacaan | index.css memakai tiga keluarga font, judul bagian 11 px kapital, dan kartu dengan bayangan. Tema menyediakan enam pilihan warna. Tabel transaksi dan navigasi juga memakai label 10–11 px. | Gunakan satu font utama, naikkan ukuran informasi penting dan kurangi jumlah panel berbobot sama. Pisahkan warna merek dari arti status agar pergantian tema tetap aman. |

## Sistem visual yang diusulkan

| Peran warna | Pasangan warna rancangan | Penggunaan |
|---|---|---|
| Aksi utama | Putih di atas teal tua `#115E59`, hover `#134E4A` | Satu tindakan dominan per area kerja, misalnya Mulai layanan atau Konfirmasi reservasi. |
| Permukaan | Latar hangat `#F7F7F2`, panel `#FFFFFF`, teks `#172B2A`, keterangan `#475B59` | Latar portal terasa hangat. Panel putih memudahkan pembacaan tabel, formulir, dan struk. |
| Pilihan aktif | Teks `#134E4A` pada `#DCEFEA` | Filter atau menu terpilih memakai penanda garis atau centang. |
| Status | Selesai `#166534` pada `#DCFCE7`, menunggu `#854D0E` pada `#FEF3C7`, gagal atau batal `#991B1B` pada `#FEE2E2` | Tulis statusnya. Bedakan objeknya, misalnya “Layanan selesai” dan “Tagihan lunas”. |
| Fokus keyboard | Garis luar `#1D4ED8` dengan celah putih | Fokus terlihat pada input, tombol, dan tautan di permukaan terang maupun pada tombol teal. |

Gunakan **Inter**, yang sudah dimuat aplikasi, untuk judul, navigasi, isi, dan formulir. Usulan skala awal adalah judul halaman 24–32 px dengan bobot 650–700, judul bagian 18–20 px dengan bobot 600, isi dan input 16 px, tabel operasional 14 px, serta metadata sekunder 13 px. Gunakan angka dengan lebar seragam dan rata kanan untuk kolom rupiah. Pakai ikon garis yang sudah digunakan aplikasi dengan label teks. Pertahankan ikon telapak pada identitas merek.

Pertahankan preferensi tema yang tersimpan. Mulai dari teal sebagai acuan, petakan warna komponen ke fungsi yang sama, kemudian verifikasi keenam aksen dan mode gelap sebelum migrasi menyeluruh. Gunakan pembatas baris untuk daftar panjang dan panel untuk satu kelompok keputusan. Sediakan jarak lebih longgar di portal dan baris lebih rapat di meja kerja staf.

## Tiga template untuk prototipe pertama

| Pengguna dan tugas | Susunan desktop dari atas ke bawah | Penyesuaian ponsel |
|---|---|---|
| **Pemilik usaha** · memahami hasil periode dan mengambil tindakan | **Ringkasan Usaha** → periode → penerimaan POS, sisa tagihan dan indikator yang perlu perhatian → rincian transaksi, persediaan dan staf. Beri nama hasil pengurangan “Estimasi operasional” dan tampilkan rumus penerimaan POS dikurangi nilai barang diterima dan payroll terbit. | Tampilkan periode dan dua angka utama dahulu. Ketuk indikator untuk membuka rincian dengan periode yang sama. Tampilkan definisi angka di dekat nilainya. |
| **Staf** · menemukan pasien, mengerjakan layanan, menyerahkan ke kasir | **Antrean Layanan** → pencarian hewan/pemilik dan filter status → daftar dengan waktu, hewan, layanan, status dan tindakan sesuai peran → detail pasien atau tagihan. Sesuaikan pintu masuk untuk kasir, groomer dan petugas klinik menurut izin yang ada. | Satu baris pekerjaan menjadi satu blok berisi nama hewan, jam, status dan satu aksi utama. Simpan filter saat kembali dari detail. Refund dan void memerlukan Administrator. Persetujuan kepulangan memerlukan Dokter atau Supervisor. |
| **Pelanggan** · memilih layanan, memesan dan mengikuti perkembangannya | **Jeje Pet Care** → Pesan layanan atau Cek status → pilih Grooming, Klinik, Hotel, atau Pet Shop → masuk ke alur masing-masing. Untuk akun pelanggan, dahulukan layanan aktif, lalu profil hewan, riwayat dan dokumen. | Satu kolom, tombol sentuh minimal 44 × 44 px. Pada reservasi, tampilkan hewan, jadwal, dan ringkasan sebelum konfirmasi. Setelah berhasil, tampilkan kode dan tindakan Lihat status. Pet Shop membuka alur belanja. |

Pola detail dan formulir digunakan kembali untuk hotel, klinik, inventori, kasir dan back office. Setiap contoh prototipe mencakup data demo terisi, data kosong, hasil pencarian kosong, kesalahan input dan konfirmasi berhasil. Untuk tindakan sensitif tampilkan objek, nominal bila relevan, konsekuensi, dan tombol konfirmasi yang spesifik.

## Checklist pelaksanaan

- [x] **Asesmen awal** — telaah kebutuhan tiga peran, kode tampilan, dan ukuran tab beranda pelanggan.
- [x] **1 · Kondisi awal teknis** — tangkapan portal pelanggan, antrean staf dan laporan pemilik pada lebar 360, 390, 768 dan 1440 px. Pada 360 px, laporan pemilik meluber 240 px. Dua tab pelanggan berukuran 31 px di layar 390 px.
- [x] **2 · Tiga template** — Ringkasan Usaha, Antrean Layanan dan Beranda Pelanggan tersedia langsung sebagai layar frontend interaktif dengan data demo.
- [x] **3 · Fondasi frontend** — Inter, warna utama, label status, fokus keyboard, input berlabel, dialog, navigasi, dan preferensi tema digunakan di komponen bersama.
- [x] **4 · Alur utama** — pelanggan dapat memesan dan membuka tiket per hewan. Staf dapat mencari, menjalankan tindakan dan kembali ke filter sebelumnya. Pemilik dapat memilih periode dan membuka rincian nominal.
- [x] **5 · Modul lanjutan** — komponen bersama diterapkan pada klinik, hotel, toko, inventaris, kasir, staf dan back office. Struk memuat pemilik, hewan dan nominal. Invoice PDF diuji lewat unduhan.
- [x] **6a · Validasi teknis** — build produksi melalui Docker Compose, pemeriksaan TypeScript, dan pengujian Chromium dengan data demo.
- [ ] **6b · Validasi pengguna** — pemilik, staf dan pelanggan menjalankan tugas di bawah. Catat waktu, kesalahan, kebutuhan bantuan, pemahaman istilah dan keputusan persetujuan tiap peran. Hasil pengujian browser tidak mengukur pemahaman atau kecepatan pengguna.

### Hasil uji demo

| Skenario | Hasil yang diamati |
|---|---|
| Tiga layar utama | Tidak ada gulir horizontal halaman pada lebar 360, 390, 768 dan 1440 px. Ringkasan Usaha juga diuji pada zoom CSS 200%, termasuk membuka dan menutup menu staf lewat keyboard. Tombol Beranda dan Cek Status memiliki tinggi minimum 44 px. |
| Pelanggan baru | Form mempertahankan nama setelah validasi gagal. Reservasi grooming dengan persetujuan dan tanda tangan menghasilkan kode tiket. Lihat status mengisi ID tiket, lalu pelanggan memasukkan nomor WhatsApp untuk melihat reservasi yang tepat. |
| Akun pelanggan | Login OTP simulasi, membership, riwayat hotel dan unduhan invoice berhasil untuk akun demo. |
| Staf | Pencarian hewan, pembukaan detail, mulai grooming, buka tindakan, dan kembali ke antrean mempertahankan kata pencarian. Duplikat ID Luna dan Mochi pada data demo lama diperbaiki dan diuji. |
| Pemilik | Akses khusus, perpindahan periode, rincian penerimaan POS dan sisa tagihan, serta formula estimasi operasional tersedia. Angka memakai transaksi periode yang dipilih. |
| Kasir dan back office | Transaksi klinik dan tagihan gabungan Hotel + Pet Shop berhasil masuk POS. Stok, struk cetak, PDF invoice, supplier dan akses payroll diperiksa. |
| Tema | Kontras teks pada tombol utama diuji di enam pilihan warna pada mode terang dan gelap. Setiap pasangan memenuhi target 4,5 banding 1. |


## Kriteria penerimaan

| Uji dengan data demo | Target untuk prototipe dan implementasi |
|---|---|
| Pemilik memilih periode, menyebut penerimaan POS dan sisa tagihan, lalu menjelaskan estimasi operasional | Kedua angka terlihat pada ringkasan. Pemilik dapat menjelaskan komponen estimasi dengan benar tanpa bantuan. |
| Staf mencari satu hewan, membuka pekerjaan dan menjalankan aksi berikutnya | Dari Antrean Layanan, detail dapat dicapai dengan pencarian dan satu pilihan. Kembali ke daftar mempertahankan filter. Hak akses sesuai peran pada setiap aksi. |
| Pelanggan baru memesan grooming di ponsel, lalu membuka status dengan kode | Pelanggan menyelesaikan skenario tanpa arahan, dan dapat menyebut jadwal serta menemukan kembali kode. Kesalahan input tetap mempertahankan isian lain. |
| Penggunaan lintas perangkat | Uji di 360, 390, 768 dan 1440 px serta zoom 200%. Tidak ada gulir horizontal halaman. Tabel lebar memiliki area gulir sendiri. Semua aksi utama dapat dijangkau dengan keyboard dan sentuhan. |
| Warna dan umpan balik | Target kontras teks biasa minimal 4,5 banding 1, batas kontrol penting dan indikator fokus minimal 3 banding 1. Status dapat dipahami lewat label. Uji pasangan warna aktual di tema terang dan gelap. |

Ruang lingkup mencakup presentasi, navigasi, dan interaksi frontend tahap 1. Data, izin, dan perhitungan memakai implementasi yang sudah tersedia. Asesmen pengguna dan pengukuran alur lengkap masuk checklist validasi.


## Sesi validasi pengguna

Jalankan sesi satu per satu dengan data demo dan perangkat yang biasa dipakai peserta. Beri peserta hasil yang ingin dicapai tanpa menyebut letak tombol. Gunakan profil browser demo yang terpisah agar reservasi tambahan dari sesi sebelumnya tidak mengubah skenario.

| Peserta | Instruksi tugas | Hal yang dicatat |
|---|---|---|
| Pemilik usaha | Cari penerimaan POS dan sisa tagihan bulan ini. Buka rinciannya dan jelaskan angka estimasi operasional dengan kata sendiri. | Waktu mulai dan selesai, periode yang dipilih, dan komponen estimasi yang disebut. |
| Staf grooming | Temukan Luna, buka detail dan mulai grooming. Buka tindakan, lalu kembali ke antrean. | Waktu pencarian, apakah hewan yang tepat dibuka, dan apakah filter masih terlihat saat kembali. |
| Pelanggan | Pesan grooming dari ponsel. Sebutkan jadwal yang terpilih dan buka status dengan kode tiket yang diterima. | Langkah yang membingungkan, bantuan yang diminta, dan apakah pelanggan dapat menemukan kode lagi. |

Catat hasil per peserta dengan format **peran · perangkat · durasi · selesai mandiri atau dibantu · hambatan · keputusan**. Tandai validasi pengguna selesai setelah ketiga peran menjalankan tugas dan keputusan perbaikan dicatat.
