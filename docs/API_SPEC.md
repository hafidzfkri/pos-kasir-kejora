# REST API Specification — POS Kasir Kejora

- **Base URL (Local):** `http://localhost:4000/api/v1`
- **Format:** `application/json`
- **Autentikasi:** `Authorization: Bearer <access_token>` (+ `HttpOnly` cookie untuk refresh token)

---

## 1. Standar Format Response & Error

### Response Sukses
```json
{
  "success": true,
  "message": "OK",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 120
  }
}
```

### Response Error
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Stok Indomie Goreng tidak mencukupi (tersisa 4 pcs).",
    "details": []
  }
}
```

| HTTP Status | Kode Umum | Arti |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Payload tidak valid |
| `401` | `UNAUTHORIZED` | Token tidak ada / kedaluwarsa |
| `403` | `FORBIDDEN` / `PIN_REQUIRED` | Role tidak cukup atau butuh PIN Supervisor |
| `404` | `NOT_FOUND` | Resource tidak ditemukan |
| `409` | `CONFLICT` / `DUPLICATE_TX` | Konflik data / shift masih terbuka |
| `429` | `RATE_LIMITED` | Terlalu banyak percobaan (login / PIN salah) |

---

## 2. Daftar Endpoint Utama

### 2.1 Auth & Otorisasi PIN
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Public | Login dengan `username` & `password` |
| `POST` | `/auth/refresh` | Public | Memperbarui access token via refresh cookie |
| `POST` | `/auth/logout` | Auth | Logout & revoke refresh token |
| `GET` | `/auth/me` | Auth | Profil user aktif & status shift berjalan |
| `POST` | `/auth/verify-pin` | Auth | Verifikasi PIN 6 digit Supervisor/Owner → return `approval_token` (TTL 60s) |

**Contoh `POST /auth/verify-pin`:**
```json
// Request
{
  "pin": "482910",
  "action": "TX_VOID"
}

// Response 200
{
  "success": true,
  "data": {
    "approval_token": "eyJhbGciOi...",
    "approver_name": "Budi (Supervisor)",
    "expires_in_seconds": 60
  }
}
```

---

### 2.2 Master Produk, Multi-Satuan & Harga Grosir
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/products` | Auth | List produk (filter: `q`, `category_id`, `low_stock`, `near_expiry`) |
| `GET` | `/products/barcode/:barcode` | Auth | Lookup cepat produk & satuan berdasarkan barcode |
| `GET` | `/products/catalog-sync` | Auth | Unduh snapshot atau *delta sync* (`?updated_since=ISO8601`) produk, satuan, tier harga & promo untuk cache PWA Offline |
| `GET` | `/pos/events` | Auth | **Server-Sent Events (SSE)** untuk push real-time: `CATALOG_UPDATED`, `QRIS_PAID`, dan `STOCK_ALERT` |
| `POST` | `/products` | Spv, Owner | Tambah produk baru beserta satuan & tier harga grosir |
| `PATCH` | `/products/:id` | Spv, Owner | Update produk / harga (otomatis tercatat di `audit_logs`) |
| `GET` | `/products/:id/label` | Spv, Owner | Generate data/PDF label rak & stiker barcode |

---

### 2.3 Inventaris, Stock-In & Batch Expired (FEFO)
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/inventory/stock-in` | Spv, Owner | Catat barang masuk + batch + `expired_date` + HPP |
| `GET` | `/inventory/batches` | Spv, Owner | List batch aktif (filter `expiring_in_days=30` atau `7`, atau `expired=true`) |
| `POST` | `/inventory/opname` | Spv, Owner | Submit hasil stok opname & penyesuaian stok (alasan wajib) |
| `POST` | `/inventory/batches/:id/write-off` | Spv, Owner | Hapus buku batch kadaluarsa/rusak |
| `GET` | `/inventory/movements` | Spv, Owner | Riwayat Kartu Stok (*Stock Movements*) per produk/tanggal |

**Contoh `POST /inventory/stock-in`:**
```json
{
  "product_id": "uuid-produk",
  "unit_id": "uuid-satuan-dus",
  "qty": 5,
  "cost_price_per_unit": 70000,
  "batch_code": "BCH-202611-A",
  "expired_date": "2027-03-15",
  "notes": "Kulakan mingguan agen sembako"
}
```

---

### 2.4 Engine Promo
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/promotions` | Auth | List promo (filter `active_only=true`) |
| `POST` | `/promotions` | Spv, Owner | Buat aturan promo baru (Diskon, Beli X Gratis Y, Tebus Murah, Happy Hour, Bundling) |
| `PATCH` | `/promotions/:id` | Spv, Owner | Edit / aktifkan / nonaktifkan promo |
| `POST` | `/pos/calculate-cart` | Auth | Simulasi & validasi harga grosir + promo keranjang dari sisi server |

---

### 2.5 Shift Kasir & Laci Uang
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/shifts/current` | Auth | Cek shift yang sedang aktif milik kasir |
| `POST` | `/shifts/open` | Auth | Buka shift baru (`opening_cash`) |
| `POST` | `/shifts/:id/cash-log` | Auth | Catat `CASH_IN`, `CASH_OUT`, atau `NO_SALE_OPEN` (`approval_token` wajib untuk No Sale) |
| `POST` | `/shifts/:id/close` | Auth | Tutup shift (*Blind Cash Count*: kirim `actual_cash` & pecahan, server hitung selisih & kirim WA Owner) |
| `GET` | `/shifts` | Spv, Owner | Riwayat seluruh shift & selisih kas |

**Contoh `POST /shifts/:id/close`:**
```json
// Request (Blind Cash Count + Pecahan Uang)
{
  "actual_cash": 1845000,
  "cash_denominations": {
    "100000": 10,
    "50000": 15,
    "20000": 4,
    "10000": 1,
    "5000": 1
  },
  "hold_resolution": "HANDOVER_NEXT_SHIFT",
  "notes": "Uang receh lengkap"
}

// Response 200 (Selisih baru muncul setelah submit)
{
  "success": true,
  "data": {
    "shift_id": "uuid-shift",
    "opening_cash": 300000,
    "expected_cash": 1850000,
    "actual_cash": 1845000,
    "cash_variance": -5000,
    "wa_notification_queued": true
  }
}
```

---

### 2.6 Transaksi POS, Pembayaran, QRIS & Offline Sync
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/transactions` | Auth | Buat transaksi baru (Tunai / QRIS / EDC / Split Payment) |
| `POST` | `/transactions/hold` | Auth | Parkir/Hold transaksi sementara |
| `GET` | `/transactions/held` | Auth | Daftar transaksi yang sedang di-hold pada shift aktif |
| `GET` | `/transactions` | Auth | Riwayat transaksi (Kasir hanya lihat shift aktifnya) |
| `GET` | `/transactions/:id` | Auth | Detail transaksi + data struk |
| `POST` | `/transactions/:id/void` | Auth + PIN | Batalkan transaksi lunas **hanya dalam shift `OPEN`** (wajib `approval_token` & `reason`) |
| `POST` | `/transactions/:id/return` | Auth + PIN | Retur sebagian/seluruh item transaksi ke `sales_returns` dengan pilihan kondisi `GOOD` / `DAMAGED` (wajib `approval_token` & `reason`) |
| `POST` | `/transactions/:id/send-receipt-wa` | Auth | Kirim struk digital ke nomor WA pelanggan |
| `POST` | `/sync/transactions` | Auth | Sinkronisasi batch transaksi dari antrean *PWA Offline* (*idempotent* via `client_tx_id` + *Force-Commit* dengan flag `has_stock_discrepancy`) |

### 2.7 Pembayaran QRIS & Webhook
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/payments/:id/status` | Auth | Cek status pembayaran QRIS (`PENDING` / `PAID` / `EXPIRED`) |
| `POST` | `/webhooks/payment-gateway` | Public (Signed) | Webhook dari Midtrans/Xendit (verifikasi signature HMAC) |
| `POST` | `/webhooks/payment-simulator/pay` | Auth (Dev/Demo) | Endpoint khusus mode demo portofolio untuk mensimulasikan QRIS lunas |

---

### 2.8 Laporan, Audit Log & Pengaturan
| Method | Endpoint | Role | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/dashboard` | Spv, Owner | KPI harian, alert stok menipis & kadaluarsa (`H-30`/`H-7`) |
| `GET` | `/reports/sales` | Spv, Owner | Laporan penjualan harian/bulanan & breakdown metode bayar |
| `GET` | `/reports/profit` | Owner | Laporan estimasi laba kotor (Omzet vs HPP) |
| `GET` | `/reports/products-performance` | Spv, Owner | Daftar produk *Fast-Moving* & *Dead Stock* |
| `GET` | `/audit-logs` | Owner | Daftar *Immutable Audit Log* (filter user, aksi, tanggal) |
| `GET` | `/notifications/outbox` | Owner | Log notifikasi WA terkirim / preview pesan (sangat berguna untuk demo portofolio) |
| `GET` / `PATCH` | `/settings` | Owner | Konfigurasi toko, footer struk, nomor WA Owner, batas alert selisih kas |
