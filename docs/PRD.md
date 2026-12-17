# Product Requirements Document (PRD) — POS Kasir Kejora

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | POS Kasir Kejora |
| **Target Bisnis** | Minimarket Kejora (1 Cabang — Kebutuhan Sehari-hari / FMCG) |
| **Platform** | Web App + PWA Offline-First (PC / Laptop / Tablet) |
| **Versi Dokumen** | 1.0 |
| **Status** | Approved Blueprint (Portfolio & Stakeholder-Ready) |

---

## 1. Latar Belakang & Tujuan Bisnis

### 1.1 Masalah yang Diselesaikan
Minimarket kebutuhan sehari-hari menghadapi tantangan operasional harian yang spesifik:
1. **Antrean Kasir Lambat:** Pencarian barang manual dan perhitungan diskon/grosir secara manual memperlambat proses *checkout*.
2. **Kerugian Akibat Kadaluarsa:** Produk konsumsi (susu, roti, minuman, bumbu) sering melewati tanggal kadaluarsa karena tidak ada sistem pemantauan *batch*.
3. **Kerumitan Multi-Satuan:** Pembelian stok sering dalam satuan dus/pack, namun dijual per pcs, renteng, atau harga grosir bertingkat.
4. **Kebocoran Kas & Kecurangan Internal:** Tidak adanya kontrol atas *void* transaksi, diskon manual, atau selisih uang di laci kasir.
5. **Kurangnya Visibilitas Owner:** Pemilik kesulitan memantau omzet harian, stok menipis, dan performa produk secara *real-time*.

### 1.2 Tujuan Produk (Goals)
- Mempercepat proses transaksi kasir (< 30 detik untuk keranjang rata-rata 5–10 item).
- Meminimalkan kerugian barang *expired* melalui pelacakan *batch* (FEFO) dan peringatan dini (`H-30` dan `H-7`).
- Menekan selisih kas (*cash variance*) dan penyalahgunaan *void* melalui *Blind Cash Count*, PIN Supervisor, dan *Immutable Audit Log*.
- Memberikan transparansi harian kepada Owner secara otomatis via laporan dashboard dan notifikasi WhatsApp.

### 1.3 Ruang Lingkup (Scope)
- **In-Scope:** Operasional 1 cabang, POS Kasir Offline-First, Multi-Satuan & Harga Grosir, Stock-In sederhana & Batch Expired Date (FEFO), Engine Promo, QRIS Dinamis, Shift & Blind Cash Count, Cetak Struk Thermal & Kirim WA, Notifikasi WA Owner, RBAC 3 Role & Audit Log.
- **Out-of-Scope (Fase Saat Ini):** Manajemen Purchase Order (PO) & Hutang Supplier, Multi-Cabang aktif, PPOB/Produk Digital, E-Commerce katalog pesan antar.

---

## 2. User Persona & Hak Akses

| Role | Deskripsi | Kebutuhan Utama | Batasan Akses |
| :--- | :--- | :--- | :--- |
| **Kasir (`CASHIER`)** | Staf operasional di meja kasir (sistem shift) | Scan cepat, shortcut keyboard, hold transaksi, proses pembayaran, cetak/kirim struk, buka/tutup shift | Tidak bisa lihat HPP/laba, tidak bisa edit harga/stok, tidak bisa *void*/retur/diskon manual tanpa PIN Supervisor |
| **Supervisor (`SUPERVISOR`)** | Kepala toko / penanggung jawab operasional | Otorisasi PIN untuk *void*/retur/diskon, input stok masuk (*stock-in*), stok opname, kelola produk & promo, pantau barang *expired* | Tidak bisa ubah pengaturan sistem kritikal, tidak bisa hapus *audit log*, tidak bisa kelola akun Owner |
| **Owner (`OWNER`)** | Pemilik Minimarket Kejora | Pantau omzet, laba kotor, laporan selisih kas, audit log, kelola user & PIN, terima ringkasan tutup shift via WA | Akses penuh (kecuali menghapus *immutable audit log*) |

---

## 3. Functional Requirements (Kebutuhan Fungsional)

### 3.1 Modul Kasir (POS)
- **FR-POS-01 (Scan & Cari Produk):** Kasir dapat memindai barcode (termasuk multi-barcode per produk/satuan) atau mencari berdasarkan nama/SKU secara instan (< 200ms).
- **FR-POS-02 (Keyboard-First Operation):** Seluruh alur transaksi dapat dijalankan tanpa mouse menggunakan shortcut (`F1`–`F10`, `Enter`, `Esc`, `+/-`).
- **FR-POS-03 (Auto Multi-Unit & Wholesale Pricing):** Sistem otomatis menerapkan harga bertingkat (misal qty ≥ 6 pcs pakai harga grosir) atau harga satuan pack/dus saat barcode dus dipindai.
- **FR-POS-04 (Hold / Parkir Transaksi):** Kasir dapat menyimpan maksimal 10 transaksi yang sedang berlangsung ke daftar *Hold* dan memanggilnya kembali kapan saja pada shift yang sama.
- **FR-POS-05 (Multi-Payment, Split Payment & Cash Rounding):** Mendukung pembayaran Tunai (dengan tombol uang pas / pecahan cepat Rp10rb, Rp20rb, Rp50rb, Rp100rb + *Auto Cash Rounding* kelipatan Rp100/Rp500 khusus pembayaran tunai), QRIS Dinamis, Debit/EDC, dan kombinasi pembayaran (*split*).
- **FR-POS-06 (QRIS Dinamis Otomatis):** Saat metode QRIS dipilih, sistem men-generate QR sesuai nominal persis; transaksi otomatis lunas saat *webhook* konfirmasi diterima (atau tombol simulasi pada mode demo).
- **FR-POS-07 (Cetak & Kirim Struk):** Mendukung cetak struk thermal 58mm/80mm, buka laci kasir otomatis untuk transaksi tunai, *reprint* struk (tercatat di audit log), dan kirim struk digital via WhatsApp ke nomor pelanggan.
- **FR-POS-08 (Offline Cash Transaction & Force-Commit Sync):** Saat koneksi internet terputus, transaksi tunai tetap dapat diproses menggunakan cache produk lokal (`IndexedDB`) dan disinkronkan otomatis saat online kembali. Jika stok di server ternyata kurang saat sinkronisasi, transaksi tetap disimpan (*Force-Commit*) dengan flag `has_stock_discrepancy` agar catatan keuangan tidak hilang dan memicu alert rekonsiliasi stok ke Supervisor.

### 3.2 Modul Produk, Multi-Satuan & Inventaris
- **FR-INV-01 (Master Produk, Multi-Satuan & Produk Curah/Timbangan):** Setiap produk memiliki 1 satuan dasar (*base unit*, misal `pcs`, `kg`, `gram`) dan dapat memiliki satuan turunan (misal `renteng = 10 pcs`, `dus = 24 pcs`) masing-masing dengan barcode dan harga jual sendiri. Produk bertipe `WEIGHTED` (misal telur, beras curah, gula) mendukung kuantitas desimal (hingga 3 angka di belakang koma, misal `1.250 kg`), serta mendukung SKU kemasan titipan (Galon/Tabung Gas).
- **FR-INV-02 (Harga Bertingkat / Grosir):** Produk dapat dikonfigurasi memiliki aturan harga berdasarkan minimum kuantitas pembelian.
- **FR-INV-03 (Stock-In Sederhana & Batch Expired):** Supervisor dapat mencatat barang masuk (*Stock-In*) dengan mengisi kuantitas, harga beli (HPP), nomor *batch* (opsional), dan **tanggal kadaluarsa**.
- **FR-INV-04 (FEFO Stock Deduction):** Saat penjualan terjadi, sistem memotong stok dari *batch* dengan tanggal kadaluarsa terdekat yang masih aktif.
- **FR-INV-05 (Alert Kadaluarsa & Stok Menipis):** Dashboard menampilkan daftar peringatan untuk:
  - Barang mendekati kadaluarsa (`H-30` kuning, `H-7` merah, sudah *expired* diblokir/diperingatkan saat scan).
  - Barang dengan stok ≤ `min_stock` (*reorder point*).
- **FR-INV-06 (Stok Opname & Penyesuaian):** Supervisor dapat melakukan *stock opname* (input stok fisik vs stok sistem), mencatat alasan penyesuaian (rusak, hilang, *expired*), dan seluruh perubahan tercatat di Kartu Stok (*Stock Movement*).
- **FR-INV-07 (Cetak Label Rak & Barcode):** Sistem dapat menghasilkan file/tampilan siap cetak untuk label harga rak dan stiker barcode.

### 3.3 Modul Engine Promo Pintar
- **FR-PRM-01 (Tipe Promo):** Mendukung 5 tipe promo dengan rentang tanggal/jam aktif:
  1. Diskon Persentase / Nominal per produk atau kategori.
  2. **Beli X Gratis Y** (produk sama atau berbeda).
  3. **Tebus Murah** (jika total belanja ≥ nominal tertentu, produk tertentu mendapat harga spesial).
  4. **Happy Hour** (aktif hanya pada jam/hari tertentu).
  5. **Bundling** (paket gabungan beberapa produk dengan harga paket).
- **FR-PRM-02 (Auto-Apply, Hierarki Harga & Proteksi Margin):** Promo otomatis terhitung di keranjang belanja tanpa kasir perlu menghitung manual. Secara default, **Harga Grosir dan Promo Item tidak digabung** (sistem memilih harga terbaik untuk pelanggan / *Best Deal Wins*), kecuali promo ditandai `allow_on_wholesale = true`. Sistem menampilkan peringatan/blokir (*Margin Floor Protection*) apabila konfigurasi promo membuat harga akhir jatuh di bawah HPP.

### 3.4 Modul Shift Kasir, Retur & Anti-Fraud
- **FR-SHF-01 (Buka Shift):** Sebelum bertransaksi, kasir wajib membuka shift dan menginput modal awal laci (*opening cash*).
- **FR-SHF-02 (Kas Masuk / Keluar Operasional):** Kasir dapat mencatat kas masuk/keluar kecil di luar penjualan (misal beli es batu/plastik) dengan keterangan wajib.
- **FR-SHF-03 (Tutup Shift — Blind Cash Count & Validasi Antrean):** Sistem menolak penutupan shift jika masih ada transaksi `PENDING_PAYMENT` (QRIS belum selesai) dan meminta kasir menyelesaikan/membatalkan/mengoper keranjang `HOLD`. Kasir wajib menginput jumlah uang fisik di laci (didukung rincian per pecahan uang) tanpa melihat total ekspektasi sistem. Setelah submit, sistem menampilkan selisih (*expected vs actual*) dan menutup shift.
- **FR-SHF-04 (Aturan Cut-Off Void vs. Retur & Kondisi Barang):**
  - **Void** hanya diizinkan pada transaksi dalam **shift yang masih aktif (`OPEN`)**.
  - Pembatalan transaksi dari shift yang sudah tutup (`CLOSED`) wajib menggunakan alur **Retur Penjualan (`RETURN`)** yang memotong kas pada shift aktif saat retur terjadi.
  - Saat retur, Supervisor wajib memilih kondisi barang: `GOOD` (kembali ke *batch* stok jual) atau `DAMAGED` (masuk ke `DAMAGED_WRITE_OFF` / karantina rusak, tidak kembali ke stok jual).
- **FR-SEC-01 (Otorisasi PIN Supervisor):** Modal input PIN Supervisor (6 digit) wajib muncul sebelum sistem mengeksekusi:
  - Menghapus item yang sudah di-scan di keranjang (atau mengurangi qty secara signifikan).
  - Melakukan *Void* transaksi yang sudah lunas.
  - Melakukan *Retur* barang dari pelanggan.
  - Memberikan diskon manual di luar promo sistem.
  - Membuka laci kasir tanpa transaksi (*No Sale*).
- **FR-SEC-02 (Immutable Audit Log):** Setiap aksi sensitif mencatat `actor_id`, `approver_id`, `action`, `entity`, `before_value`, `after_value`, `reason`, `ip_address`, dan `timestamp`.

### 3.5 Modul Pelaporan & Notifikasi WhatsApp
- **FR-RPT-01 (Dashboard Owner):** Menampilkan omzet hari ini/bulan ini, jumlah transaksi, rata-rata keranjang (*basket size*), breakdown metode bayar, estimasi laba kotor, dan daftar alert (stok menipis & *near-expired*).
- **FR-RPT-02 (Laporan Penjualan & Produk):** Filter rentang tanggal, ekspor CSV/Excel untuk laporan penjualan, kartu stok, produk *fast-moving*, dan *dead stock*.
- **FR-NTF-01 (Notifikasi WhatsApp Otomatis ke Owner):**
  - Ringkasan otomatis setiap **Tutup Shift** (total omzet, tunai vs non-tunai, selisih kas, jumlah *void*).
  - Peringatan instan (*real-time alert*) jika terjadi **Void transaksi** atau **selisih kas melebihi ambang batas** (misal > Rp10.000).
  - Ringkasan harian barang mendekati kadaluarsa (`H-7`) & stok kritis.

---

## 4. Non-Functional Requirements (NFR)

| Kategori | Target / Standar |
| :--- | :--- |
| **Performa POS** | Scan barcode hingga item masuk keranjang < `150ms` (lokal/cache); checkout tunai < `500ms`. |
| **Offline Resilience** | Kasir tetap bisa melayani transaksi tunai hingga 100% tanpa internet; sinkronisasi otomatis idempoten saat koneksi pulih. |
| **Keamanan** | Password & PIN di-hash dengan `Argon2id`/`bcrypt`; HTTPS wajib di produksi; seluruh kalkulasi harga/promo divalidasi ulang di server. |
| **Integritas Data** | Transaksi penjualan & pemotongan stok berjalan dalam 1 *database transaction* (ACID) untuk mencegah *race condition* atau stok minus tak terkendali. |
| **Usabilitas** | Antarmuka kasir kontras tinggi, tombol besar untuk layar sentuh sekaligus 100% ramah keyboard fisik. |
| **Portabilitas** | Dapat dijalankan penuh di lokal via `docker compose up` untuk demo portofolio dengan mode simulator terintegrasi. |

---

## 5. User Stories & Acceptance Criteria Utama

### US-01: Checkout Cepat dengan Harga Grosir & Multi-Satuan
> **Sebagai** Kasir, **saya ingin** sistem otomatis mendeteksi harga grosir saat pelanggan membeli ≥ 6 pcs atau memindai barcode dus, **sehingga** saya tidak perlu menghafal daftar harga.
- **AC-1:** Scan barcode `pcs` sebanyak 6 kali otomatis menggabungkan item menjadi qty `6` dan mengubah harga satuan ke harga grosir.
- **AC-2:** Scan barcode `dus` (isi 24 pcs) langsung menambahkan `1 dus` dengan harga dus, dan setelah pembayaran selesai, stok produk berkurang tepat `24 pcs` pada *batch* FEFO.

### US-02: Otorisasi PIN Supervisor saat Void Transaksi
> **Sebagai** Owner, **saya ingin** setiap pembatalan transaksi (*void*) wajib disetujui oleh Supervisor dengan PIN, **sehingga** kasir tidak bisa membatalkan struk secara sepihak untuk mengambil uang tunai.
- **AC-1:** Klik tombol *Void* pada riwayat transaksi memunculkan modal PIN Supervisor + kolom alasan wajib.
- **AC-2:** Jika PIN salah 3 kali berturut-turut, aksi diblokir sementara (*rate-limited*) dan tercatat di *audit log*.
- **AC-3:** Jika PIN valid, status transaksi berubah menjadi `VOIDED`, stok otomatis dikembalikan ke *batch* asal, tercatat di *audit log*, dan notifikasi WA terkirim ke Owner.

### US-03: Tutup Shift dengan Blind Cash Count
> **Sebagai** Kasir, **saya ingin** menutup shift dengan menginput uang fisik di laci, **dan sebagai** Owner, **saya ingin** menerima laporan selisih kas otomatis di WhatsApp.
- **AC-1:** Pada layar Tutup Shift, angka *Expected Cash* tidak ditampilkan sebelum kasir menekan tombol *Submit*.
- **AC-2:** Setelah disubmit, sistem menghitung `variance = actual_cash - expected_cash`, menyimpan laporan shift, dan memicu pengiriman ringkasan ke WA Owner.

### US-04: Pemantauan Barang Mendekati Kadaluarsa
> **Sebagai** Supervisor, **saya ingin** mendapat peringatan dini untuk produk yang akan kadaluarsa dalam 30 hari dan 7 hari, **sehingga** barang bisa segera dipromosikan atau ditarik dari rak.
- **AC-1:** Saat input *Stock-In*, produk bertipe *perishable* wajib mengisi `expired_date`.
- **AC-2:** Dashboard menampilkan badge jumlah produk `H-30` dan `H-7` beserta daftar *batch* dan sisa kuantitasnya.
