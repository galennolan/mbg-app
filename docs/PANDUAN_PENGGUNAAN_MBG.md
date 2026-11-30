# Panduan Penggunaan Aplikasi Ompreng BeSI (Sistem Monitoring MBG)

Dokumen ini berisi panduan operasional aplikasi **Ompreng BeSI (Sistem Monitoring MBG)** untuk pencatatan, pemantauan, dan pelaporan program **Makan Bergizi Gratis (MBG)** di lingkungan sekolah. Panduan ini disusun khusus untuk tiga peran pengguna: **Siswa (termasuk Perwakilan Kelas)**, **Guru (Guru PIC MBG / Guru Piket)**, dan **Kepala Sekolah**.

---

## Bab 1: Pengenalan Aplikasi dan Peta Akses Menu

Aplikasi Ompreng BeSI mencatat seluruh alur harian distribusi MBG, mulai dari kedatangan paket dari mitra SPPG, pemeriksaan kualitas pangan, klaim porsi oleh siswa atau perwakilan kelas, pemantauan real-time, hingga rekapitulasi laporan untuk cetak PDF dan ekspor Excel/CSV.

### Alur Operasional Harian MBG

```mermaid
flowchart LR
  A["1. Kedatangan & QC<br/>(Guru PIC MBG)"] --> B["2. Terbit Master QR & PIN<br/>(Sesi Dibuka)"]
  B --> C["3. Klaim Porsi MBG<br/>(Siswa / Perwakilan Kelas)"]
  C --> D["4. Monitoring Real-time<br/>(Guru & Kepala Sekolah)"]
  D --> E["5. Koreksi & Laporan<br/>(Kepala Sekolah & Guru)"]
```

### Matriks Hak Akses Menu per Peran

| Menu | Rute | Siswa | Guru PIC MBG | Kepala Sekolah |
| :--- | :--- | :---: | :---: | :---: |
| Portal Siswa (Scan QR / PIN) | `/` | Ya | Ya | Ya |
| Monitor Real-time | `/dashboard` | Tidak | Ya | Ya (+ Koreksi) |
| Kedatangan MBG & QC | `/kedatangan` | Tidak | Ya | Ya (akses rute) |
| Konfirmasi Kelas | `/konfirmasi/kelas` | Tidak | Ya | Ya |
| Klaim Susulan & Individu | `/konfirmasi/individu` | Tidak | Ya | Ya |
| Laporan & SPPG | `/laporan` | Tidak | Ya (+ Koreksi) | Ya (+ Koreksi) |
| Data Kelas | `/admin/kelas` | Tidak | Ya | Ya |
| Data Siswa | `/siswa` | Tidak | Ya | Ya |
| Poster & QR Code Siswa | `/admin/qrcode` | Tidak | Ya | Ya |

> **Catatan:** Menu khusus Administrator (`Manajemen Sekolah`, `Campaign CRM`, `Kelola Pengguna`, dan `Audit Log`) hanya tampil pada akun Super Admin/Admin dan tidak dibahas pada panduan ini.

### Navigasi Desktop dan Perangkat Seluler

- **Desktop (layar lebar):** Navigasi berada di **Sidebar** sisi kiri. Pengguna dapat mengeklik tombol ciutkan/perluas di bagian atas sidebar untuk memperlebar area kerja.
- **Perangkat Seluler (HP/tablet):** Navigasi utama berada di **Bottom Navigation** pada bagian bawah layar. Tab aktif ditandai dengan sorotan lampu biru di bagian atas ikon menu.
- **Modul Kelas dan Siswa:** Pada halaman `/konfirmasi/kelas`, `/admin/kelas`, dan `/siswa`, tersedia bar tab pintas di bagian atas halaman (`Checklist Porsi MBG`, `Data Kelas`, dan `Data Siswa`) untuk berpindah cepat antarmodul terkait.

`[SCREENSHOT: Tampilan Navigasi Sidebar Desktop dan Bottom Navigation Mobile]`

---

## Bab 2: Panduan Akses dan Login

### 2.1 Login Petugas (Guru PIC MBG dan Kepala Sekolah)

1. Buka halaman `/login`.
2. Pastikan tab **Login Petugas** dalam keadaan aktif.
3. Masukkan **Alamat Email Petugas** dan **Kata Sandi** yang terdaftar.
4. Klik tombol **Masuk Sebagai Petugas**.
5. Setelah berhasil, sistem mengarahkan petugas ke halaman **Monitor Real-time** (`/dashboard`).

`[SCREENSHOT: Halaman Login Petugas (/login)]`

### 2.2 Login Siswa (Opsional)

Siswa atau Ketua Kelas dapat masuk dengan akun identitas agar nama dan kelas terisi otomatis saat melakukan klaim MBG:

1. Buka halaman `/login` lalu pilih tab **Login Siswa**, atau akses langsung halaman `/login-siswa`.
2. Masukkan **Nama Lengkap Siswa**.
3. Masukkan **Nomor HP WhatsApp** dengan format `628xxx`. Jika pengguna mengetik awalan `08xx`, sistem mengubahnya otomatis menjadi `628xxx`.
4. Klik tombol **Masuk Portal Siswa** (atau **Masuk sebagai Siswa** pada halaman `/login-siswa`).
5. Sistem mengarahkan pengguna ke halaman **Klaim Penerimaan MBG** (`/`).

`[SCREENSHOT: Halaman Login Siswa (/login-siswa)]`

### 2.3 Akses Mode Tamu (Guest Mode)

Siswa atau perwakilan kelas tidak wajib login sebelum memindai QR. Pengguna dapat langsung membuka halaman `/` (atau menekan tombol **Lanjut Tanpa Login (Guest Mode Klaim Langsung)** di `/login-siswa`), lalu mengisi Nama Lengkap dan Nomor HP `628xxx` saat modal verifikasi identitas muncul di langkah klaim.

---

## Bab 3: Panduan Role Siswa dan Perwakilan Kelas

Halaman utama siswa berada di rute `/` (**Klaim Penerimaan MBG**).

### 3.1 Mengaktifkan Notifikasi Push

1. Pada bagian kanan atas halaman `/`, klik tombol **Aktifkan Notifikasi**.
2. Setujui izin notifikasi pada browser.
3. Setelah aktif, label tombol berubah menjadi **Push Notif Aktif** dan perangkat akan menerima pemberitahuan saat sesi distribusi MBG dibuka oleh Guru PIC MBG.

### 3.2 Verifikasi Lokasi (Scan Master QR atau PIN 4-Digit)

Sebelum memilih siswa yang mengambil makanan, perwakilan kelas harus memverifikasi lokasi di meja pengambilan MBG:

1. Pada kartu **Verifikasi Lokasi & Hak Ambil MBG**, pilih salah satu metode:
   - **Scan Master QR:** Klik tab **Scan Master QR**, izinkan akses kamera, lalu arahkan kamera ke QR Code yang ditampilkan pada layar atau meja Guru PIC MBG.
   - **Input PIN 4-Digit:** Klik tab **Input PIN 4-Digit**, lalu ketik 4 angka PIN harian yang diumumkan oleh Guru PIC MBG. Metode ini digunakan sebagai pengganti apabila kamera buram atau tidak tersedia.
2. Jika QR atau PIN valid dan sesi distribusi hari ini berstatus aktif, halaman otomatis berlanjut ke langkah konfirmasi porsi.

`[SCREENSHOT: Kartu Verifikasi Master QR dan Input PIN 4-Digit (/)]`

### 3.3 Konfirmasi Pengambilan Porsi MBG

1. Pilih kelas yang akan dikonfirmasi (jika sudah login sebagai siswa, kelas yang sesuai akan disorot).
2. Centang nama siswa yang hadir dan menerima paket MBG hari ini.
3. Periksa kembali jumlah siswa hadir dan tidak hadir pada ringkasan di layar.
4. Klik tombol kirim konfirmasi.
5. Jika menggunakan **Guest Mode** (belum login), modal **Verifikasi Identitas Siswa (Guest Mode)** akan terbuka:
   - Isi **Nama Lengkap Siswa / Perwakilan**.
   - Isi **Nomor HP (628xxx)**.
   - Klik konfirmasi untuk menyimpan transaksi.
6. Setelah transaksi tersimpan, sistem menampilkan konfirmasi keberhasilan beserta informasi program/beasiswa (jika ada kampanye aktif).

`[SCREENSHOT: Checklist Pengambilan Porsi dan Modal Verifikasi Guest Mode]`

---

## Bab 4: Panduan Role Guru (Guru PIC MBG / Guru Piket)

Guru PIC MBG bertanggung jawab membuka sesi harian, memeriksa keamanan pangan, memantau serapan, mencatat kejadian khusus, serta membantu konfirmasi kelas dan pengelolaan data siswa.

### 4.1 Kedatangan MBG dan Pemeriksaan Kualitas Pangan (`/kedatangan`)

Menu **Kedatangan MBG** digunakan setiap kali paket makanan tiba dari mitra SPPG.

#### A. Memeriksa atau Mengubah Mitra SPPG
1. Pada kartu **Mitra Penyedia MBG (SPPG)**, periksa nama mitra yang tampil.
2. Jika mitra pengiriman hari ini berbeda, klik tombol ubah di samping nama mitra.
3. Pada modal **Ubah Nama Mitra Penyedia MBG (SPPG)**, masukkan nama mitra baru.
4. Centang **Terapkan sebagai mitra default sekolah** bila nama tersebut akan dijadikan mitra tetap sekolah, lalu klik **Simpan Nama Mitra**.

#### B. Pemeriksaan Kualitas Pangan (QC)
1. Pada kartu **Pemeriksaan Kualitas Pangan (QC)**, periksa 4 parameter organoleptik:
   - **Aroma Makanan**
   - **Rasa Makanan**
   - **Tekstur Makanan**
   - **Kebersihan Wadah Ompreng**
2. Untuk mempercepat pengisian saat seluruh kondisi memenuhi standar, klik tombol **Set Standar SOP Layak**.
3. Pada kotak **Foto Sampel Makanan**, klik **Ambil Foto** (atau **Ganti Foto**) untuk menyimpan dokumentasi visual menu hari ini.
4. Centang **1 Porsi Sampel Bank Makanan Disimpan (2x24 Jam)** sebagai syarat wajib penyimpanan sampel transit.
5. Pilih **Kesimpulan QC**:
   - **LAYAK EDAR:** Makanan aman dan siap didistribusikan ke siswa.
   - **TOLAK / RETUR:** Muncul peringatan merah **Status TOLAK / RETUR Aktif** dan distribusi porsi ke siswa diblokir otomatis.
6. Klik tombol **Lapor MBG Datang & Buka Distribusi** untuk membuka sesi hari ini.

`[SCREENSHOT: Form Kedatangan MBG dan Kartu Pemeriksaan Kualitas Pangan (/kedatangan)]`

#### C. Master QR Code dan PIN 4-Digit
Setelah sesi dibuka:
- Panel kanan yang sebelumnya menampilkan status **Menunggu Kedatangan MBG** berubah menampilkan **Master QR Code** dan **PIN 4-Digit** harian.
- Tunjukkan QR Code atau sebutkan PIN 4-Digit tersebut kepada perwakilan kelas yang datang mengambil paket MBG.

`[SCREENSHOT: Tampilan Master QR Code dan PIN 4-Digit Aktif]`

#### D. Catatan Kejadian Khusus
Gunakan kartu **Catatan Kejadian Khusus** apabila terjadi keterlambatan pengiriman, wadah/ompreng rusak, kendala kualitas makanan, atau alergi siswa:
1. Klik tombol **+ Catat Kejadian**.
2. Isi judul kejadian, kategori (misalnya `Wadah / Ompreng Rusak`), tingkat keparahan, dan kronologi singkat.
3. Simpan catatan. Data dapat diubah (Edit) atau dihapus jika terdapat kesalahan input.
4. Apabila belum ada insiden, kartu menampilkan keterangan **Tidak ada kejadian khusus hari ini.**

#### E. Pengembalian Wadah Ompreng dan Tutup Sesi
1. Setelah jam makan selesai, catat jumlah wadah ompreng yang kembali (kondisi utuh, rusak, atau hilang) pada panel pengembalian ompreng.
2. Klik tombol tutup sesi, lalu pilih **Ya, Tutup Sesi** pada dialog konfirmasi **Tutup Sesi Distribusi?** untuk mengakhiri sesi hari tersebut.

### 4.2 Konfirmasi Kolektif Kelas (`/konfirmasi/kelas`)

Digunakan oleh Guru PIC MBG atau Wali Kelas untuk mencatat kehadiran penerimaan MBG satu kelas secara langsung tanpa melalui scan siswa:
1. Buka menu **Konfirmasi Kelas** (`/konfirmasi/kelas`).
2. Pilih kelas pada dropdown pilihan kelas.
3. Centang atau sesuaikan status penerimaan masing-masing siswa.
4. Simpan daftar checklist kelas. Status serapan langsung tersinkron ke **Monitor Real-time**.

`[SCREENSHOT: Halaman Konfirmasi Kolektif Kelas (/konfirmasi/kelas)]`

### 4.3 Klaim Susulan dan Individu (`/konfirmasi/individu`)

Digunakan untuk mencatat siswa yang terlambat atau mengambil porsi susulan secara perorangan:
1. Buka rute `/konfirmasi/individu`.
2. Ketik **Nama Siswa** atau **NISN** pada kolom pencarian, lalu klik cari.
3. Jika siswa ditemukan, klik tombol konfirmasi penerimaan pada kartu siswa tersebut.
4. Jika kata kunci tidak cocok, layar menampilkan **Tidak ada siswa yang cocok dengan kata kunci pencarian.**

### 4.4 Manajemen Data Kelas (`/admin/kelas`)

1. Buka menu **Data Kelas** (`/admin/kelas`) atau melalui tab **Data Kelas** di modul kelas.
2. Gunakan filter tingkat/jurusan untuk mencari rombongan belajar.
3. **Tambah atau Edit Kelas:** Klik **Tambah Kelas Baru** (atau tombol Edit pada baris kelas), lengkapi nama kelas, tingkat, jurusan, dan kuota siswa, lalu simpan.
4. **Kelola Siswa per Kelas:** Klik kelas untuk membuka modal **Daftar Siswa**, lalu gunakan tombol tambah siswa satuan atau **Import Excel Siswa** (`.xlsx`/`.csv`) khusus untuk kelas tersebut.
5. Jika sekolah belum memiliki data kelas, tabel menampilkan **Belum ada data kelas yang terdaftar untuk sekolah ini.**

`[SCREENSHOT: Halaman Manajemen Kelas & Jurusan (/admin/kelas)]`

### 4.5 Manajemen Data Siswa (`/siswa`)

1. Buka menu **Data Siswa** (`/siswa`).
2. Gunakan kolom pencarian dan filter kelas untuk menyaring daftar siswa.
3. **Tambah Siswa:** Klik **Tambah Siswa**, isi data identitas, kelas, nomor WhatsApp `628xxx`, dan catatan alergi makanan (bila ada).
4. **Import Excel:** Klik **Import Excel** untuk mengunggah data siswa secara massal dari file `.xlsx` atau `.csv`, periksa pratinjau data, lalu konfirmasi import.
5. **Edit / Hapus:** Gunakan tombol aksi pada baris siswa yang bersangkutan.

`[SCREENSHOT: Halaman Manajemen Data Siswa (/siswa)]`

### 4.6 Poster dan QR Code Siswa (`/admin/qrcode`)

1. Buka halaman `/admin/qrcode`.
2. Sesuaikan judul/informasi poster jika diperlukan.
3. Klik **Cetak Poster (Print / PDF)** untuk mencetak poster QR statis yang dapat ditempel di ruang kelas, mading, atau meja distribusi MBG.

---

## Bab 5: Panduan Role Kepala Sekolah

Kepala Sekolah memiliki akses pemantauan menyeluruh terhadap serapan distribusi harian, evaluasi kinerja mitra SPPG, pelaporan resmi, serta **hak koreksi data pasca-operasional**.

### 5.1 Monitoring Distribusi MBG Real-time (`/dashboard`)

Buka menu **Monitor Real-time** (`/dashboard`) untuk memantau jalannya distribusi pada hari berjalan:

1. **Kartu Ringkasan Utama:** Menampilkan total siswa terdaftar, porsi terserap, sisa porsi, dan persentase penyelesaian hari ini.
2. **Grafik Rasio Serapan & Wadah:** Menampilkan diagram donat proporsi porsi terserap, sisa, dan menunggu, beserta status pengembalian wadah ompreng.
3. **Grafik Komparasi Serapan & Jam Puncak:** Memiliki 3 tab yang dapat diganti langsung:
   - **Jurusan:** Perbandingan persentase serapan antarjurusan.
   - **Tingkat:** Perbandingan serapan per tingkat kelas (X, XI, XII).
   - **Jam Puncak:** Histogram waktu pengambilan porsi. Jika belum ada transaksi, area ini menampilkan **Belum ada transaksi pengambilan hari ini**.
4. **Daftar Status Per Kelas:** Menampilkan progres serapan tiap kelas dengan status `Menunggu`, `Sisa`, atau `Selesai`. Jika belum ada kelas terdaftar, daftar menampilkan **Belum ada data kelas.**
5. **Aktivitas Terkini (Real-time):** Menampilkan urutan log klaim kolektif kelas maupun individu yang masuk secara langsung.
6. Klik tombol **Perbarui** di kanan atas kapan saja untuk memuat ulang data terbaru.

`[SCREENSHOT: Halaman Monitor Real-time Dashboard (/dashboard)]`

### 5.2 Hak Koreksi Data Kelas Pasca-Operasional

Apabila terdapat selisih pencatatan setelah jam distribusi selesai, Kepala Sekolah dapat melakukan koreksi data langsung dari `/dashboard` maupun tab **Laporan Per Kelas** di `/laporan`:

1. Pada daftar **Status Per Kelas** (di `/dashboard`) atau kolom **Koreksi Kepsek** (di `/laporan`), klik tombol **Koreksi** pada kelas yang ingin disesuaikan.
2. Modal **Koreksi Data Kelas** akan terbuka dengan informasi total kuota Dapodik kelas tersebut.
3. Masukkan **Jumlah Hadir (Ambil)** dan **Jumlah Absen** yang benar.
4. Isi **Alasan Koreksi** secara jelas (wajib untuk keperluan audit).
5. Simpan perubahan. Setiap koreksi Kepala Sekolah tercatat otomatis pada Audit Log sistem dengan penanda `CORRECTION_BY_KEPSEK`.

`[SCREENSHOT: Modal Koreksi Data Kelas oleh Kepala Sekolah]`

### 5.3 Laporan Distribusi MBG dan Evaluasi SPPG (`/laporan`)

Buka menu **Laporan & SPPG** (`/laporan`) untuk melihat rekapitulasi berdasarkan tanggal yang dipilih.

#### Empat Tab Laporan
1. **Laporan Harian:**
   - Ringkasan angka total siswa, porsi diterima, tidak hadir, dan persentase serapan.
   - Grafik **Komparasi Serapan Porsi per Kelas** dengan garis target rata-rata sekolah.
   - Kartu **Evaluasi Kelayakan & Potensi Sisa Makanan** (menghitung jumlah sisa porsi dan estimasi berat sisa makanan dalam kilogram dengan standar 350 gram per ompreng).
   - Kartu **Kepatuhan Waktu Tiba SPPG** (membandingkan jam kedatangan aktual terhadap target maksimal pukul `10:30 WIB` dengan status `Tepat Waktu` atau `Terlambat`).
   - Ringkasan **Bagian C: Catatan Kejadian Khusus MBG**.
2. **Laporan Per Siswa:** Daftar rinci transaksi penerimaan per individu siswa lengkap dengan filter pencarian. Jika kosong, tampil pesan **Tidak ada data penerimaan pada tanggal dan filter ini.**
3. **Laporan Per Kelas:** Tabel rekapitulasi kuota, hadir, absen, dan persentase per kelas, dilengkapi tombol **Koreksi** pada kolom **Koreksi Kepsek**.
4. **Kejadian Khusus:** Daftar lengkap catatan insiden harian beserta kategori dan status penanganannya.

#### Ekspor dan Cetak Dokumen
Pada bagian kanan atas halaman `/laporan`, pilih tab yang diinginkan lalu klik salah satu tombol ekspor:
- **Export Excel (Tab Ini):** Mengunduh data tab aktif dalam format `.xlsx`.
- **Export CSV (Tab Ini):** Mengunduh data tab aktif dalam format `.csv`.
- **Cetak PDF (Tab Ini):** Membuka dialog cetak browser dengan tata letak dokumen resmi siap simpan ke PDF atau cetak fisik.

`[SCREENSHOT: Halaman Laporan Distribusi MBG dan Tombol Ekspor (/laporan)]`

---

## Bab 6: Penanganan Kendala Umum dan Kondisi Data Kosong

| Kendala / Kondisi | Penyebab Umum | Tindakan yang Disarankan |
| :--- | :--- | :--- |
| Kamera tidak bisa memindai Master QR di `/` | Izin kamera ditolak browser atau pencahayaan ruang kurang. | Beralih ke tab **Input PIN 4-Digit** pada kartu yang sama, lalu masukkan 4 angka PIN harian dari Guru PIC MBG. |
| Nomor WhatsApp siswa ditolak saat login/klaim | Format nomor tidak sesuai standar `628xxx` atau mengandung karakter bukan angka. | Ketik angka saja mulai dari `08xx` atau `628xx`; sistem otomatis menyesuaikan awalan `08` menjadi `628`. |
| Siswa tidak bisa melakukan klaim porsi | Sesi kedatangan belum dibuka, atau QC diset ke **TOLAK / RETUR**. | Pastikan Guru PIC MBG sudah menekan **Lapor MBG Datang & Buka Distribusi** dengan kesimpulan **LAYAK EDAR** di `/kedatangan`. |
| Panel kanan `/kedatangan` menampilkan **Menunggu Kedatangan MBG** | Laporan kedatangan hari ini belum dikirim. | Lengkapi form QC di sisi kiri dan klik tombol **Lapor MBG Datang & Buka Distribusi** agar QR dan PIN terbit. |
| Daftar kelas, siswa, atau laporan menampilkan pesan kosong (*Empty State*) | Belum ada data pada tanggal/filter yang dipilih atau data induk belum diinput. | Periksa pilihan tanggal dan kata kunci filter; untuk data induk baru, tambahkan kelas di `/admin/kelas` atau import siswa di `/siswa`. |
