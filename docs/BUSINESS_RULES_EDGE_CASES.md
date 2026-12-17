# Business Rules & Edge Cases — POS Kasir Kejora

Dokumen ini disusun dari sudut pandang **Business Analyst (BA)** dan **System Analyst (SA)** untuk mendefinisikan secara tegas aturan perhitungan, konsistensi akuntansi ritel, dan penanganan *edge cases* operasional sehari-hari di **Minimarket Kejora**.

---

## 1. Aturan Harga, Grosir, Promo & Proteksi Margin

### 1.1 Hierarki Penentuan Harga (*Pricing Precedence*)
Saat item masuk ke keranjang belanja, *Pricing Engine* mengevaluasi harga dengan urutan berikut:
1. **Harga Satuan Dasar / Multi-Satuan:** Ambil `product_units.sell_price` sesuai barcode satuan yang dipindai (`pcs`, `renteng`, `dus`).
2. **Evaluasi Harga Grosir (`product_price_tiers`):** Cek apakah `qty >= min_qty` untuk satuan tersebut. Jika cocok, ambil harga tier tertinggi yang terpenuhi.
3. **Evaluasi Engine Promo (`promotions`):**
   - Jika `allow_on_wholesale = false` (default): bandingkan **Total Harga Grosir** vs **Total Harga Normal + Promo**. Sistem otomatis menerapkan **harga yang lebih murah bagi pelanggan (*Best Deal Wins*)** agar tidak terjadi diskon ganda yang merugikan toko.
   - Jika `allow_on_wholesale = true`: promo dihitung di atas harga grosir.
4. **Diskon Manual (Opsional):** Hanya bisa diterapkan setelah verifikasi **PIN Supervisor** dan tercatat di `audit_logs`.

### 1.2 Proteksi Margin (*Margin Floor Guard*)
- Saat Supervisor membuat atau mengubah promo di Backoffice, sistem menghitung simulasi harga efektif.
- Jika `Harga Efektif < HPP (products.cost_price)`, sistem menampilkan peringatan tegas (**"Peringatan: Harga di bawah HPP!"**) dan mewajibkan konfirmasi eksplisit (khusus program *clearance* barang mendekati *expired*).

---

## 2. Rumus HPP & Pemotongan Stok Multi-Batch (FEFO)

### 2.1 Pemotongan Stok FEFO & Alokasi Multi-Batch
Ketika transaksi penjualan membutuhkan `Q` satuan dasar:
1. Ambil seluruh `stock_batches` produk tersebut dengan `remaining_qty > 0`, diurutkan berdasarkan `expired_date ASC NULLS LAST, received_at ASC` dengan row-level lock (`SELECT ... FOR UPDATE`).
2. Potong kuantitas secara berurutan dari batch paling awal hingga `Q` terpenuhi.
3. Catat setiap potongan ke tabel `transaction_item_batches(transaction_item_id, batch_id, qty_deducted, cost_price)`.
4. **HPP Transaksi (`total_cost`)** dihitung dari **Actual Batch Cost**:
   $$\text{Cost}_{\text{item}} = \sum_{i} (\text{qty\_deducted}_i \times \text{batch\_cost\_price}_i)$$

### 2.2 Pembaruan HPP Rata-Rata Produk (*Weighted Moving Average*)
Setiap kali Supervisor melakukan **Stock-In** (`qty_in` dengan `cost_in`), nilai `products.cost_price` diperbarui sebagai *fallback* (dan referensi margin) menggunakan rumus:
$$\text{HPP}_{\text{baru}} = \frac{(\max(\text{stock\_lama}, 0) \times \text{HPP}_{\text{lama}}) + (\text{qty\_in} \times \text{cost\_in})}{\max(\text{stock\_lama}, 0) + \text{qty\_in}}$$

---

## 3. Aturan Akuntansi: Cut-Off `VOID` vs. `RETUR`

| Skenario | Mekanisme Wajib | Dampak ke Shift | Dampak ke Stok |
| :--- | :--- | :--- | :--- |
| Pembatalan transaksi pada **shift yang masih `OPEN`** | **VOID** (`POST /transactions/:id/void`) | Mengurangi total penjualan & `expected_cash` shift aktif | Seluruh `qty_deducted` dikembalikan tepat ke `batch_id` asal berdasarkan `transaction_item_batches` |
| Pembatalan/pengembalian dari **shift yang sudah `CLOSED`** | **RETUR** (`POST /transactions/:id/return`) | **Tidak mengubah** laporan shift lama; memotong kas pada **shift aktif saat ini** (`sales_returns.shift_id`) | Bergantung kondisi barang: `GOOD` → kembali ke batch asal; `DAMAGED` → masuk `DAMAGED_WRITE_OFF` (tidak kembali ke rak jual) |

### 3.1 Perhitungan Refund Proporsional pada Retur Sebagian
Jika pelanggan membeli `6 pcs` (kena harga grosir `Rp3.200/pcs`, total `Rp19.200`) lalu meretur `2 pcs`:
- Sistem menghitung nominal refund berdasarkan `subtotal / qty` aktual pada `transaction_items` (`Rp3.200 × 2 = Rp6.400`), bukan harga normal `Rp3.500`, sehingga mencegah celah manipulasi retur.

---

## 4. Pembulatan Uang Tunai (*Cash Rounding*)

- Berlaku **hanya** untuk metode pembayaran `CASH` (tidak berlaku untuk `QRIS` atau `DEBIT_EDC`).
- Konfigurasi default di `store_settings`: kelipatan pembulatan `Rp100` (mode *nearest* atau *floor*, dapat diatur Owner).
- **Contoh:** Subtotal setelah diskon = `Rp24.350` → dibulatkan ke `Rp24.300`, maka `rounding_amount = -50` dan `grand_total = 24.300`.
- Nilai `rounding_amount` dicatat terpisah pada tabel `transactions` dan laporan harian agar kas fisik di laci tetap cocok 100% tanpa menjadi selisih kas palsu.

---

## 5. Produk Curah/Timbangan & Kemasan Titipan

1. **Produk Curah (`is_weighted = true`):**
   - Contoh: Telur Ayam (`base_unit_name = 'kg'`), Beras Curah (`kg`), Gula Pasir Curah (`kg`).
   - Kasir dapat mengetik kuantitas desimal seperti `0.5`, `1.25`, atau `2.75` (`NUMERIC(12,3)`).
2. **Kemasan Titipan (Galon Air & Gas LPG):**
   - Dikelola sebagai 2 SKU terpisah:
     - `SKU-GALON-ISI` (Isi Ulang Galon — pelanggan bawa galon kosong).
     - `SKU-GALON-TABUNG` (Deposit / Beli Galon Kosong).
   - Jika pelanggan baru belum punya galon, kasir cukup memindai 1 paket *Bundling* (`Isi + Galon Kosong`).

---

## 6. Penanganan Edge Cases Teknis & Operasional

| # | Skenario Edge Case | Perilaku Sistem yang Ditetapkan |
| :---: | :--- | :--- |
| 1 | **Offline Sync saat Stok Server = 0** | Server melakukan **Force-Commit** transaksi offline, mengizinkan `stock_qty` sementara negatif, menandai `has_stock_discrepancy = true`, dan mengirim alert rekonsiliasi stok ke Supervisor. |
| 2 | **Tutup Shift dengan QRIS `PENDING_PAYMENT`** | Sistem memblokir penutupan shift hingga status QRIS dipastikan (`PAID` atau `EXPIRED`/dibatalkan). |
| 3 | **Tutup Shift dengan Keranjang `HOLD`** | Sistem menampilkan dialog konfirmasi: **Batalkan Semua Hold** atau **Oper ke Shift Berikutnya** sebelum form *Blind Cash Count* dibuka. |
| 4 | **Scan Produk yang Sudah Expired (`H+1`)** | Jika seluruh batch aktif produk sudah melewati `expired_date`, layar kasir menampilkan peringatan merah keras dan memblokir penjualan (kecuali di-override PIN Supervisor). |
| 5 | **2 Kasir Scan Item Terakhir Bersamaan** | PostgreSQL `SELECT ... FOR UPDATE` mengeksekusi antrean secara serial; kasir pertama sukses, kasir kedua menerima peringatan stok habis. |
| 6 | **Supervisor Ubah Harga Saat Kasir Aktif** | Backend memancarkan event SSE `CATALOG_UPDATED`; PWA melakukan *Delta Sync* otomatis di latar belakang tanpa mengganggu transaksi yang sedang diketik kasir. |
| 7 | **Split Payment (Tunai + QRIS)** | QRIS diproses dan harus berstatus `PAID` terlebih dahulu sebelum bagian `CASH` diselesaikan dan laci uang terbuka. |
| 8 | **Koneksi Putus Saat Proses QRIS** | Transaksi tetap berstatus `PENDING_PAYMENT`; saat koneksi pulih, kasir dapat klik **"Cek Status QRIS"** (`GET /payments/:id/status`) untuk sinkronisasi status lunas dari Payment Gateway. |
| 9 | **Salah Input PIN Supervisor 3× Berturut-turut** | Redis mengunci verifikasi PIN untuk sesi tersebut selama 5 menit (`429 RATE_LIMITED`) dan mencatat percobaan gagal ke `audit_logs`. |
| 10 | **Listrik/Browser Mati Mendadak Saat Mengetik Keranjang** | Draft keranjang aktif otomatis tersimpan di `localStorage`/`IndexedDB` setiap perubahan item sehingga langsung pulih saat browser dibuka kembali. |
