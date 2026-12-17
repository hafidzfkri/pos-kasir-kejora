# UI/UX Flow & Panduan Layar Kasir — POS Kasir Kejora

Dokumen ini memetakan alur interaksi pengguna (*User Flow*), desain tata letak layar kasir agar super cepat digunakan, serta peta *keyboard shortcut*.

---

## 1. Alur Utama Operasional Kasir (End-to-End Flow)

```mermaid
flowchart LR
    A["Login (Username & Password)"] --> B{"Shift Aktif?"}
    B -- "Tidak" --> C["Modal Buka Shift (Input Modal Awal Laci)"]
    C --> D["Layar Utama POS Kasir"]
    B -- "Ya" --> D
    D --> E["Scan Barcode / Cari Produk"]
    E --> F["Keranjang (Auto Grosir & Promo)"]
    F --> G{"Aksi?"}
    G -- "Parkir" --> H["Simpan ke Daftar Hold (F4)"]
    H --> D
    G -- "Hapus Item / Diskon Manual" --> I["Modal PIN Supervisor"]
    I --> F
    G -- "Bayar (F2)" --> J["Modal Pembayaran (Tunai / QRIS / EDC / Split)"]
    J --> K["Cetak Struk Thermal / Kirim WA"]
    K --> D
    D --> L["Tutup Shift (Blind Cash Count)"]
    L --> M["Ringkasan Selisih + Auto WA Owner"]
    M --> N["Logout"]
```

---

## 2. Tata Letak Layar Utama POS (`/pos`)

Layar POS dirancang **full-screen** (tanpa sidebar yang mengganggu) dengan rasio **65% Kiri (Keranjang & Scan)** dan **35% Kanan (Katalog Cepat / Ringkasan Bayar)** agar fokus pada kecepatan antrean:

```text
+---------------------------------------------------------------------------------+
| [KEJORA POS]  Shift: Pagi (Siti)  | [● ONLINE / OFFLINE] | [Hold: 2] [Tutup Shift] |
+-----------------------------------------------------+---------------------------+
| [🔍 Scan Barcode / Ketik Nama Produk... (F8)      ] | KATEGORI CEPAT / FAVORIT  |
|-----------------------------------------------------| [Semua] [Minuman] [Rokok] |
| No | Produk & Satuan       | Qty   | Harga   | Sub  |                           |
| 1  | Indomie Goreng (pcs)  | [- 6+]| 3.200*  |19.200| [Air Mineral 600ml]       |
|    | 🏷️ Harga Grosir ≥6     |       |         |      | [Galon Isi Ulang]         |
| 2  | Minyak Goreng 1L (pcs)| [- 1+]| 14.000  |14.000| [Es Batu Kristal]         |
|    | 🎁 Promo Tebus Murah  |       |         |      | [Kantong Plastik]         |
|    |                       |       |         |      |                           |
|                                                     |---------------------------|
|                                                     | RINGKASAN BELANJA         |
|                                                     | Subtotal      : Rp 35.200 |
|                                                     | Total Promo   : -Rp 2.000 |
|                                                     | ------------------------- |
|                                                     | TOTAL BAYAR   : Rp 33.200 |
|-----------------------------------------------------|                           |
| [F4 Hold] [F6 Buka Laci🔐] [F7 Diskon🔐] [F9 Retur🔐] | [  F2 - BAYAR SEKARANG  ] |
+-----------------------------------------------------+---------------------------+
```

---

## 3. Peta Keyboard Shortcut (Keyboard-First POS)

Kasir profesional minimarket jarang memakai mouse. Semua fungsi utama dapat diakses lewat keyboard:

| Shortcut | Fungsi | Keterangan |
| :--- | :--- | :--- |
| `F2` | **Bayar / Checkout** | Membuka modal pembayaran |
| `F4` | **Hold / Parkir Transaksi** | Menyimpan keranjang ke antrean hold |
| `F5` | **Panggil Transaksi Hold** | Membuka daftar keranjang yang diparkir |
| `F6` | **Buka Laci (*No Sale*)** | Membuka modal PIN Supervisor untuk buka laci |
| `F7` | **Diskon Manual** | Membuka modal PIN Supervisor + input diskon |
| `F8` | **Fokus Kolom Scan / Cari** | Langsung mengarahkan kursor ke input barcode |
| `F9` | **Riwayat & Void / Retur** | Membuka riwayat transaksi shift aktif |
| `+` / `-` | **Tambah / Kurang Qty** | Mengubah kuantitas item yang sedang terpilih (pengurangan pasca-scan memicu PIN jika dikonfigurasi) |
| `Del` | **Hapus Item** | Memicu modal PIN Supervisor untuk menghapus baris item |
| `Esc` | **Tutup Modal / Batal** | Menutup pop-up aktif dan kembali ke fokus scan |

---

## 4. Alur Layar Kunci Lainnya

### 4.1 Modal Pembayaran QRIS Dinamis
1. Kasir menekan `F2` → pilih tab **QRIS**.
2. Sistem memanggil backend untuk membuat transaksi `PENDING_PAYMENT` dan menampilkan **QR Code Dinamis** (nominal sudah terkunci, lengkap dengan *countdown timer* 5 menit).
3. Pelanggan memindai QR melalui aplikasi e-wallet/m-banking.
4. Layar mendengarkan status via polling ringan/SSE. Begitu *webhook* masuk, layar otomatis berubah hijau (**LUNAS**), struk tercetak, dan kembali ke keranjang kosong.
5. *(Khusus Mode Demo Portofolio)*: Tersedia tombol kecil **"⚡ Simulasikan Bayar Lunas"** di bawah QR agar penguji bisa langsung melihat alur lunas otomatis.

### 4.2 Alur Tutup Shift (*Blind Cash Count*)
1. Kasir klik **Tutup Shift**.
2. Muncul form **Hitung Uang Fisik** dengan kalkulator pecahan opsional (`Rp100.000 × __`, `Rp50.000 × __`, dst. hingga `Rp500 × __`) yang otomatis menjumlahkan total `actual_cash`.
3. **Catatan Penting:** Total ekspektasi sistem (`expected_cash`) **sengaja disembunyikan** pada tahap ini.
4. Kasir klik **Konfirmasi Tutup Shift**.
5. Layar menampilkan ringkasan akhir (Modal Awal, Penjualan Tunai, Non-Tunai, Kas Masuk/Keluar, Ekspektasi vs Fisik, dan Selisih) + status *"Laporan terkirim ke WA Owner"*.

### 4.3 Struktur Menu Backoffice (Supervisor & Owner)
- `/dashboard` — KPI Harian, Grafik Omzet 7 Hari, Widget Alert **Stok Menipis** & **Kadaluarsa (`H-30` / `H-7`)**.
- `/products` — Daftar produk, tambah/edit multi-satuan, tier harga grosir, cetak label rak/barcode.
- `/inventory` — Tab **Stock-In (Barang Masuk + Batch Expired)**, **Monitoring Kadaluarsa (FEFO)**, **Stok Opname**, dan **Kartu Stok**.
- `/promotions` — Daftar & pembuat aturan promo (*Beli X Gratis Y*, *Tebus Murah*, *Happy Hour*, *Bundling*).
- `/shifts` — Riwayat shift kasir & pemantauan selisih kas.
- `/reports` — Laporan penjualan, estimasi laba kotor *(Owner only)*, produk *fast-moving* & *dead stock*, ekspor CSV/Excel.
- `/audit-logs` — Log keamanan permanen *(Owner only)*.
- `/users` & `/settings` — Manajemen akun, reset PIN, pengaturan struk, nomor WA Owner, dan **Notification Outbox (Preview WA Demo)** *(Owner only)*.
