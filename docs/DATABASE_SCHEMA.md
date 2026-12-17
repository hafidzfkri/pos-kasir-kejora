# Database Schema & ERD — POS Kasir Kejora

Database utama menggunakan **PostgreSQL 16** (dengan Prisma ORM) untuk menjamin konsistensi transaksional (**ACID**) pada penjualan, pemotongan stok FEFO, pencatatan shift, dan *audit log*.

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ SHIFTS : "opens/closes"
    USERS ||--o{ TRANSACTIONS : "processes"
    USERS ||--o{ AUDIT_LOGS : "performs/approves"
    USERS ||--o{ STOCK_MOVEMENTS : "records"

    CATEGORIES ||--o{ PRODUCTS : "contains"
    PRODUCTS ||--o{ PRODUCT_UNITS : "has units"
    PRODUCTS ||--o{ PRODUCT_PRICE_TIERS : "has wholesale prices"
    PRODUCTS ||--o{ STOCK_BATCHES : "tracked by batch"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "has history"
    PRODUCTS ||--o{ TRANSACTION_ITEMS : "sold in"

    SHIFTS ||--o{ TRANSACTIONS : "contains"
    SHIFTS ||--o{ CASH_DRAWER_LOGS : "records cash in/out"

    TRANSACTIONS ||--o{ TRANSACTION_ITEMS : "has items"
    TRANSACTION_ITEMS ||--o{ TRANSACTION_ITEM_BATCHES : "deducts from"
    STOCK_BATCHES ||--o{ TRANSACTION_ITEM_BATCHES : "allocated to"
    TRANSACTIONS ||--o{ PAYMENTS : "paid by"
    TRANSACTIONS ||--o{ SALES_RETURNS : "returned via"
    SHIFTS ||--o{ SALES_RETURNS : "refunded in"
    SALES_RETURNS ||--o{ SALES_RETURN_ITEMS : "contains"
    PROMOTIONS ||--o{ TRANSACTION_PROMOS : "applied to"
    TRANSACTIONS ||--o{ TRANSACTION_PROMOS : "uses"

    STOCK_BATCHES ||--o{ STOCK_MOVEMENTS : "affects"
```

---

## 2. Daftar Tabel & Struktur Kolom

### 2.1 Autentikasi & Pengguna (`users`)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID unik pengguna |
| `name` | `VARCHAR(100)` | NOT NULL | Nama lengkap |
| `username` | `VARCHAR(50)` | UNIQUE, NOT NULL | Username login |
| `password_hash` | `TEXT` | NOT NULL | Hash password (`Argon2id`) |
| `pin_hash` | `TEXT` | NULL | Hash PIN 6 digit (wajib untuk `SUPERVISOR` & `OWNER`) |
| `role` | `ENUM` | NOT NULL | `CASHIER`, `SUPERVISOR`, `OWNER` |
| `phone` | `VARCHAR(20)` | NULL | Nomor WA (untuk notifikasi Owner) |
| `is_active` | `BOOLEAN` | DEFAULT `true` | Status aktif akun |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu dibuat |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu diperbarui |

### 2.2 Master Produk & Multi-Satuan

#### `categories`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID kategori |
| `name` | `VARCHAR(100)` | UNIQUE, NOT NULL | Nama kategori (Minuman, Sembako, Snack, dll.) |
| `is_perishable` | `BOOLEAN` | DEFAULT `false` | Penanda kategori wajib input *expired date* |

#### `products`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID produk |
| `category_id` | `UUID` | FK → `categories.id` | Kategori produk |
| `sku` | `VARCHAR(50)` | UNIQUE, NOT NULL | Kode SKU internal |
| `name` | `VARCHAR(150)` | NOT NULL | Nama produk |
| `base_unit_name` | `VARCHAR(30)` | NOT NULL | Satuan terkecil (misal `pcs`, `kg`, `gram`) |
| `is_weighted` | `BOOLEAN` | DEFAULT `false` | Penanda produk curah/timbangan (mendukung qty desimal) |
| `cost_price` | `NUMERIC(12,2)` | NOT NULL | HPP *Weighted Moving Average* per satuan dasar |
| `sell_price` | `NUMERIC(12,2)` | NOT NULL | Harga jual normal per satuan dasar |
| `stock_qty` | `NUMERIC(12,3)` | DEFAULT `0` | Total stok tersimpan dalam satuan dasar (mendukung desimal & negatif sementara saat *offline sync*) |
| `min_stock` | `NUMERIC(12,3)` | DEFAULT `5` | Batas peringatan stok menipis |
| `track_expiry` | `BOOLEAN` | DEFAULT `false` | Wajib pelacakan *expired date* |
| `is_active` | `BOOLEAN` | DEFAULT `true` | Status aktif produk |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu dibuat |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu diperbarui |

#### `product_units` (Multi-Satuan & Multi-Barcode)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID satuan |
| `product_id` | `UUID` | FK → `products.id` | Referensi produk |
| `unit_name` | `VARCHAR(30)` | NOT NULL | Nama satuan (`pcs`, `renteng`, `pack`, `dus`) |
| `barcode` | `VARCHAR(100)` | UNIQUE, NOT NULL | Barcode spesifik untuk satuan ini |
| `conversion_qty` | `INTEGER` | NOT NULL | Jumlah satuan dasar (misal `1` untuk pcs, `24` untuk dus) |
| `sell_price` | `NUMERIC(12,2)` | NOT NULL | Harga jual untuk satuan ini |
| `is_base` | `BOOLEAN` | DEFAULT `false` | Penanda satuan dasar |

#### `product_price_tiers` (Harga Grosir / Bertingkat)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID tier harga |
| `product_id` | `UUID` | FK → `products.id` | Referensi produk |
| `unit_id` | `UUID` | FK → `product_units.id` | Satuan yang berlaku |
| `min_qty` | `INTEGER` | NOT NULL | Minimal qty beli (misal `6` atau `12`) |
| `unit_price` | `NUMERIC(12,2)` | NOT NULL | Harga per satuan jika mencapai `min_qty` |

### 2.3 Inventaris, Batch Expired (FEFO) & Kartu Stok

#### `stock_batches`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID batch |
| `product_id` | `UUID` | FK → `products.id` | Referensi produk |
| `batch_code` | `VARCHAR(50)` | NULL | Kode batch / nomor produksi |
| `expired_date` | `DATE` | NULL | Tanggal kadaluarsa (index untuk FEFO) |
| `cost_price` | `NUMERIC(12,2)` | NOT NULL | HPP saat barang masuk pada batch ini |
| `initial_qty` | `NUMERIC(12,3)` | NOT NULL | Qty masuk awal (satuan dasar) |
| `remaining_qty` | `NUMERIC(12,3)` | NOT NULL | Sisa qty pada batch ini |
| `received_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu penerimaan barang (*Stock-In*) |

#### `stock_movements` (Kartu Stok — Append-Only)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID mutasi |
| `product_id` | `UUID` | FK → `products.id` | Referensi produk |
| `batch_id` | `UUID` | FK → `stock_batches.id`, NULL | Batch yang terdampak |
| `type` | `ENUM` | NOT NULL | `STOCK_IN`, `SALE`, `VOID_RESTORE`, `RETURN_IN`, `DAMAGED_WRITE_OFF`, `OPNAME_ADJ`, `EXPIRED_WRITE_OFF` |
| `qty_change` | `NUMERIC(12,3)` | NOT NULL | Positif (masuk) atau negatif (keluar) dalam satuan dasar |
| `balance_after` | `NUMERIC(12,3)` | NOT NULL | Saldo stok produk setelah mutasi |
| `reference_id` | `UUID` | NULL | ID transaksi / opname terkait |
| `notes` | `TEXT` | NULL | Keterangan / alasan penyesuaian |
| `created_by` | `UUID` | FK → `users.id` | Pengguna yang mencatat |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu mutasi |

### 2.4 Engine Promo (`promotions`)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID promo |
| `name` | `VARCHAR(150)` | NOT NULL | Nama promo (misal "Tebus Murah Minyak 1L") |
| `type` | `ENUM` | NOT NULL | `PERCENT_DISCOUNT`, `FIXED_DISCOUNT`, `BUY_X_GET_Y`, `TEBUS_MURAH`, `HAPPY_HOUR`, `BUNDLING` |
| `rules_json` | `JSONB` | NOT NULL | Aturan dinamis (target product/category, min spend, free item, jam aktif) |
| `priority` | `INTEGER` | DEFAULT `10` | Urutan prioritas evaluasi promo |
| `is_stackable` | `BOOLEAN` | DEFAULT `false` | Boleh digabung dengan promo lain atau tidak |
| `allow_on_wholesale` | `BOOLEAN` | DEFAULT `false` | Boleh digabung dengan harga grosir bertingkat atau tidak |
| `start_at` | `TIMESTAMPTZ` | NOT NULL | Waktu mulai berlaku |
| `end_at` | `TIMESTAMPTZ` | NOT NULL | Waktu berakhir |
| `is_active` | `BOOLEAN` | DEFAULT `true` | Status aktif |

### 2.5 Shift Kasir & Laci Uang

#### `shifts`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID shift |
| `cashier_id` | `UUID` | FK → `users.id` | Kasir yang bertugas |
| `opened_at` | `TIMESTAMPTZ` | NOT NULL | Waktu buka kasir |
| `closed_at` | `TIMESTAMPTZ` | NULL | Waktu tutup kasir |
| `opening_cash` | `NUMERIC(12,2)` | NOT NULL | Modal awal di laci |
| `expected_cash` | `NUMERIC(12,2)` | NULL | Dihitung sistem saat tutup shift |
| `actual_cash` | `NUMERIC(12,2)` | NULL | Diinput kasir (*Blind Cash Count*) |
| `cash_denominations` | `JSONB` | NULL | Rincian jumlah lembar/koin per pecahan uang (`{"100000": 12, "50000": 10, ...}`) |
| `cash_variance` | `NUMERIC(12,2)` | NULL | `actual_cash - expected_cash` |
| `status` | `ENUM` | NOT NULL | `OPEN`, `CLOSED` |
| `notes` | `TEXT` | NULL | Catatan penutupan shift |

#### `cash_drawer_logs`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID log laci |
| `shift_id` | `UUID` | FK → `shifts.id` | Shift terkait |
| `type` | `ENUM` | NOT NULL | `CASH_IN`, `CASH_OUT`, `NO_SALE_OPEN` |
| `amount` | `NUMERIC(12,2)` | DEFAULT `0` | Nominal kas masuk/keluar |
| `reason` | `TEXT` | NOT NULL | Alasan wajib |
| `approved_by` | `UUID` | FK → `users.id`, NULL | Supervisor (wajib untuk `NO_SALE_OPEN`) |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu kejadian |

### 2.6 Transaksi Penjualan & Pembayaran

#### `transactions`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID transaksi |
| `client_tx_id` | `UUID` | UNIQUE, NOT NULL | *Idempotency key* dari client (penting untuk *offline sync*) |
| `invoice_number` | `VARCHAR(40)` | UNIQUE, NOT NULL | Format: `KJR-YYYYMMDD-XXXX` |
| `shift_id` | `UUID` | FK → `shifts.id` | Shift kasir |
| `cashier_id` | `UUID` | FK → `users.id` | Kasir |
| `status` | `ENUM` | NOT NULL | `HOLD`, `PENDING_PAYMENT`, `COMPLETED`, `VOIDED`, `PARTIAL_RETURN` |
| `subtotal` | `NUMERIC(12,2)` | NOT NULL | Total sebelum diskon |
| `discount_total` | `NUMERIC(12,2)` | DEFAULT `0` | Total diskon (promo + manual) |
| `rounding_amount` | `NUMERIC(12,2)` | DEFAULT `0` | Selisih pembulatan tunai (khusus `CASH`, misal `-50` atau `+50`) |
| `grand_total` | `NUMERIC(12,2)` | NOT NULL | Total akhir yang harus dibayar (`subtotal - discount_total + rounding_amount`) |
| `total_cost` | `NUMERIC(12,2)` | NOT NULL | Total HPP transaksi (berbasis *Actual Batch Cost FEFO*) |
| `customer_phone` | `VARCHAR(20)` | NULL | Nomor WA pelanggan (jika kirim struk digital) |
| `is_offline_synced` | `BOOLEAN` | DEFAULT `false` | Penanda transaksi berasal dari antrean offline |
| `has_stock_discrepancy` | `BOOLEAN` | DEFAULT `false` | Bernilai `true` jika *offline sync* terpaksa *force-commit* saat stok server kurang |
| `void_reason` | `TEXT` | NULL | Alasan jika di-void |
| `voided_by` | `UUID` | FK → `users.id`, NULL | Supervisor yang menyetujui void |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | Waktu transaksi dibuat di POS |
| `synced_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu masuk ke server |

#### `transaction_items`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID item transaksi |
| `transaction_id` | `UUID` | FK → `transactions.id` | Referensi transaksi |
| `product_id` | `UUID` | FK → `products.id` | Referensi produk |
| `unit_id` | `UUID` | FK → `product_units.id` | Satuan yang dibeli |
| `qty` | `NUMERIC(12,3)` | NOT NULL | Jumlah satuan dibeli (mendukung desimal untuk produk curah) |
| `base_qty_deducted` | `NUMERIC(12,3)` | NOT NULL | Jumlah satuan dasar terpotong (`qty * conversion_qty`) |
| `unit_price` | `NUMERIC(12,2)` | NOT NULL | Harga satuan saat transaksi |
| `cost_price_snapshot` | `NUMERIC(12,2)` | NOT NULL | Rata-rata tertimbang HPP aktual dari *batch* FEFO yang terpotong |
| `discount_amount` | `NUMERIC(12,2)` | DEFAULT `0` | Diskon pada baris item ini |
| `subtotal` | `NUMERIC(12,2)` | NOT NULL | `(qty * unit_price) - discount_amount` |

#### `transaction_item_batches` (Pelacakan Alokasi Multi-Batch FEFO)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID alokasi |
| `transaction_item_id` | `UUID` | FK → `transaction_items.id` | Referensi baris item transaksi |
| `batch_id` | `UUID` | FK → `stock_batches.id`, NULL | Batch yang terpotong (`NULL` jika *force-commit* offline saat stok 0) |
| `qty_deducted` | `NUMERIC(12,3)` | NOT NULL | Kuantitas satuan dasar yang diambil dari batch ini |
| `cost_price` | `NUMERIC(12,2)` | NOT NULL | HPP aktual batch ini (untuk akurasi laba & restore saat Void/Retur) |

#### `sales_returns` (Header Retur Penjualan)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID retur |
| `return_number` | `VARCHAR(40)` | UNIQUE, NOT NULL | Format: `RET-YYYYMMDD-XXXX` |
| `original_transaction_id` | `UUID` | FK → `transactions.id` | Transaksi asal yang diretur |
| `shift_id` | `UUID` | FK → `shifts.id` | Shift aktif tempat uang refund dikeluarkan |
| `processed_by` | `UUID` | FK → `users.id` | Kasir yang memproses retur |
| `approved_by` | `UUID` | FK → `users.id` | Supervisor yang menyetujui dengan PIN |
| `refund_method` | `ENUM` | NOT NULL | `CASH`, `TRANSFER`, `STORE_EXCHANGE` |
| `total_refund` | `NUMERIC(12,2)` | NOT NULL | Total nominal uang yang dikembalikan |
| `reason` | `TEXT` | NOT NULL | Alasan retur wajib |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Waktu retur |

#### `sales_return_items` (Detail Item Retur & Kondisi Barang)
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID item retur |
| `sales_return_id` | `UUID` | FK → `sales_returns.id` | Referensi header retur |
| `transaction_item_id` | `UUID` | FK → `transaction_items.id` | Referensi item transaksi asal |
| `qty_returned` | `NUMERIC(12,3)` | NOT NULL | Jumlah satuan yang diretur |
| `condition` | `ENUM` | NOT NULL | `GOOD` (kembali ke stok jual) atau `DAMAGED` (masuk `DAMAGED_WRITE_OFF`) |
| `refund_amount` | `NUMERIC(12,2)` | NOT NULL | Nominal refund proporsional untuk item ini |

#### `payments`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID pembayaran |
| `transaction_id` | `UUID` | FK → `transactions.id` | Referensi transaksi |
| `method` | `ENUM` | NOT NULL | `CASH`, `QRIS`, `DEBIT_EDC`, `TRANSFER` |
| `amount` | `NUMERIC(12,2)` | NOT NULL | Nominal dibayar |
| `cash_received` | `NUMERIC(12,2)` | NULL | Uang diterima (khusus `CASH`) |
| `cash_change` | `NUMERIC(12,2)` | NULL | Kembalian (khusus `CASH`) |
| `gateway_ref_id` | `VARCHAR(100)` | UNIQUE, NULL | Referensi Midtrans/Xendit (khusus `QRIS`) |
| `status` | `ENUM` | NOT NULL | `PENDING`, `PAID`, `FAILED`, `EXPIRED` |
| `paid_at` | `TIMESTAMPTZ` | NULL | Waktu pembayaran terkonfirmasi |

### 2.7 Keamanan & Pengaturan

#### `audit_logs` *(Append-Only — Tanpa Operasi UPDATE/DELETE)*
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | ID log |
| `actor_id` | `UUID` | FK → `users.id` | User yang menjalankan aksi |
| `approver_id` | `UUID` | FK → `users.id`, NULL | Supervisor yang memasukkan PIN |
| `action` | `VARCHAR(60)` | NOT NULL | Misal `TX_VOID`, `ITEM_REMOVE`, `PRICE_UPDATE`, `STOCK_OPNAME`, `NO_SALE_OPEN` |
| `entity_type` | `VARCHAR(50)` | NOT NULL | Nama tabel/entitas terdampak |
| `entity_id` | `UUID` | NULL | ID entitas terdampak |
| `before_data` | `JSONB` | NULL | Nilai sebelum perubahan |
| `after_data` | `JSONB` | NULL | Nilai sesudah perubahan |
| `reason` | `TEXT` | NULL | Alasan aksi |
| `ip_address` | `VARCHAR(45)` | NULL | Alamat IP client |
| `created_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Timestamp permanen |

#### `store_settings`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `key` | `VARCHAR(100)` | PK | Misal `store_name`, `receipt_footer`, `owner_wa_number`, `variance_alert_threshold` |
| `value` | `JSONB` | NOT NULL | Nilai konfigurasi |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT `NOW()` | Terakhir diubah |

---

## 3. Strategi Indexing & Integritas Data

1. **Index Pencarian Cepat Kasir:**
   - `UNIQUE INDEX` pada `product_units(barcode)` untuk lookup barcode dalam `< 5ms`.
   - `GIN Trigram Index` (`pg_trgm`) pada `products(name)` untuk pencarian teks parsial yang cepat.
2. **Index FEFO (Expired Date):**
   - Composite index pada `stock_batches(product_id, expired_date ASC) WHERE remaining_qty > 0`.
3. **Index Idempotency Offline Sync:**
   - `UNIQUE INDEX` pada `transactions(client_tx_id)` agar transaksi offline yang terkirim ulang akibat jaringan tidak stabil tidak pernah tercatat ganda.
4. **Concurrency Lock:**
   - Pemotongan stok pada `products` dan `stock_batches` menggunakan `SELECT ... FOR UPDATE` di dalam transaksi Prisma (`$transaction`) agar akurat meskipun ada 2 kasir memindai produk yang sama secara bersamaan.
