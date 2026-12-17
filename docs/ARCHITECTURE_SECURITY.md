# Arsitektur Sistem & Keamanan — POS Kasir Kejora

Dokumen ini menjelaskan arsitektur teknis **Opsi A (Web App + PWA Offline-First)**, alur sinkronisasi offline, integrasi hardware, sistem keamanan & anti-fraud, serta strategi deployment (Mode Lokal Portofolio vs. Cloud Production).

---

## 1. Diagram Arsitektur Sistem

```mermaid
flowchart TD
    subgraph Client["Kasir & Backoffice (Next.js + PWA)"]
        UI["POS Cashier & Dashboard UI"]
        SW["Service Worker (Asset & Offline Cache)"]
        IDB["IndexedDB / Dexie.js (Catalog & Offline Queue)"]
        HW["Hardware Bridge (HID Scanner / WebUSB / Print Agent)"]
    end

    subgraph Backend["Backend Modular Monolith (NestJS)"]
        API["REST API + RBAC & PIN Guard"]
        POS_SVC["POS, Promo & FEFO Stock Engine"]
        SYNC_SVC["Offline Sync Service (Idempotent)"]
        QUEUE["BullMQ Worker (Async Jobs)"]
    end

    subgraph Data["Data & Storage"]
        PG["PostgreSQL 16 (Primary DB)"]
        REDIS["Redis 7 (Cache, Rate Limit & Queue)"]
    end

    subgraph External["Integrasi Eksternal (Adapter Pattern)"]
        QRIS["Payment Gateway (Midtrans/Xendit + Simulator)"]
        WA["WhatsApp API (Fonnte/Meta + Mock Logger)"]
    end

    UI <--> SW
    UI <--> IDB
    UI <--> HW
    UI <-->|"HTTPS REST / SSE"| API
    IDB -->|"Auto Sync saat Online"| SYNC_SVC
    API --> POS_SVC
    API --> SYNC_SVC
    POS_SVC --> PG
    SYNC_SVC --> PG
    API --> REDIS
    POS_SVC --> QUEUE
    QUEUE --> REDIS
    QUEUE --> WA
    POS_SVC <--> QRIS
    QRIS -->|"Webhook Paid"| API
```

---

## 2. Alur PWA Offline-First & Sinkronisasi

Minimarket tidak boleh berhenti bertransaksi saat Wi-Fi terputus. Berikut cara kerja mode offline pada **POS Kasir Kejora**:

1. **Pre-Sync & Delta Sync Katalog:** Saat kasir membuka shift atau aplikasi dibuka dalam keadaan online, PWA mengunduh snapshot ringan berisi daftar `products`, `product_units` (barcode), `product_price_tiers`, dan `promotions` aktif ke `IndexedDB`. Untuk pembaruan selanjutnya, PWA menggunakan **Delta Sync** (`GET /products/catalog-sync?updated_since=...`) yang dipicu otomatis saat menerima event **SSE** (`CATALOG_UPDATED`) sehingga harga & promo baru langsung ter-update tanpa unduh ulang seluruh katalog.
2. **Deteksi Koneksi:** Indikator status di header POS menampilkan **Online (Hijau)** atau **Offline Mode (Kuning)**.
3. **Aturan Mode Offline:**
   - **Diizinkan:** Transaksi pembayaran **Tunai (`CASH`)**, cetak struk lokal, dan *Hold* transaksi.
   - **Dinonaktifkan sementara:** Pembayaran **QRIS Dinamis** (karena membutuhkan koneksi ke Payment Gateway) dan kirim struk WA (masuk antrean tunggu).
4. **Penyimpanan Lokal & Idempotency:** Setiap transaksi offline diberi `client_tx_id` (UUID v4) yang unik di browser dan disimpan di tabel `offline_tx_queue` pada `IndexedDB`.
5. **Sinkronisasi Otomatis & Force-Commit Policy:** Saat internet kembali menyala, *Background Sync* mengirim antrean transaksi ke endpoint `POST /sync/transactions`. Server mengecek `client_tx_id`:
   - Jika belum pernah diproses → simpan transaksi secara **Force-Commit** (tidak pernah menolak transaksi tunai yang sudah nyata terjadi meskipun stok di server sementara `0`/kurang). Jika terjadi stok minus, sistem menandai `has_stock_discrepancy = true`, mencatat alokasi `batch_id = NULL` pada `transaction_item_batches`, dan mengirim alert rekonsiliasi stok ke Supervisor.
   - Jika sudah pernah masuk → kembalikan status sukses tanpa duplikasi (*idempotent*).

---

## 3. Integrasi Hardware & Adapter Eksternal

### 3.1 Perangkat Kasir Fisik
| Perangkat | Mekanisme Integrasi | Mode Demo Portofolio |
| :--- | :--- | :--- |
| **Barcode Scanner** | Mode **USB/Bluetooth HID** (bertindak sebagai keyboard; otomatis menekan `Enter` setelah kode barcode). | Input manual / tombol *Quick Scan Simulator* di layar kasir. |
| **Printer Thermal (58mm/80mm)** | Protokol **ESC/POS** via *WebUSB/WebSerial* (Chrome/Edge) atau *Local Print Agent* ringan. | *Thermal Receipt Preview Modal* + `window.print()` CSS thermal. |
| **Cash Drawer (Laci Uang)** | Terhubung ke printer thermal via kabel **RJ11** (dipicu perintah ESC/POS `0x1B 0x70`). | Notifikasi visual *"Cash Drawer Opened"* pada UI demo. |

### 3.2 Adapter Pattern (Siap Demo & Siap Production)
Integrasi **QRIS Dinamis** dan **WhatsApp Bot** dibungkus menggunakan *Adapter Pattern* berbasis environment variable:
- `PAYMENT_PROVIDER=simulator | midtrans | xendit`
  - Pada mode `simulator` (portofolio), sistem men-generate QR contoh beserta tombol *"Simulasikan Pembayaran Lunas"* yang menembak *webhook* internal secara realistis.
- `WHATSAPP_PROVIDER=mock | fonnte | meta`
  - Pada mode `mock` (portofolio), pesan WA yang seharusnya terkirim ke Owner/Pelanggan dicatat ke tabel log & ditampilkan pada menu **Notification Outbox** di dashboard agar mudah didemokan.

---

## 4. Sistem Keamanan & Anti-Fraud

### 4.1 Matriks Hak Akses (RBAC — 3 Role)

| Fitur / Aksi | `CASHIER` | `SUPERVISOR` | `OWNER` |
| :--- | :---: | :---: | :---: |
| Transaksi POS, Hold, Cetak/Kirim Struk | ✅ | ✅ | ✅ |
| Buka & Tutup Shift Sendiri (*Blind Cash Count*) | ✅ | ✅ | ✅ |
| Hapus Item Pasca-Scan / Diskon Manual | 🔐 *(PIN Spv)* | ✅ | ✅ |
| Void Transaksi / Retur Barang | 🔐 *(PIN Spv)* | ✅ | ✅ |
| Buka Laci Tanpa Transaksi (*No Sale*) | 🔐 *(PIN Spv)* | ✅ | ✅ |
| Input Stock-In & Batch Expired Date | ❌ | ✅ | ✅ |
| Stok Opname & Penyesuaian Stok | ❌ | ✅ | ✅ |
| Kelola Master Produk, Harga & Promo | ❌ | ✅ | ✅ |
| Lihat HPP & Laporan Laba Kotor | ❌ | ❌ | ✅ |
| Lihat Immutable Audit Log | ❌ | ❌ | ✅ |
| Kelola User, Role, PIN & Pengaturan Toko | ❌ | ❌ | ✅ |

> **Keterangan:** `🔐 (PIN Spv)` artinya aksi dapat dipicu di layar kasir, tetapi backend **menolak eksekusi** jika tidak disertai token otorisasi sementara hasil verifikasi PIN 6 digit Supervisor/Owner.

### 4.2 Alur Otorisasi PIN Supervisor (Anti-Fraud)

```mermaid
sequenceDiagram
    participant C as Layar Kasir
    participant API as Backend API
    participant DB as PostgreSQL
    participant WA as WA Owner Queue

    C->>C: Kasir klik Void Transaksi
    C->>C: Muncul Modal Input PIN Supervisor + Alasan
    C->>API: POST /auth/verify-pin (pin, action="TX_VOID")
    API->>DB: Cek hash PIN (role SUPERVISOR/OWNER)
    alt PIN Salah
        API-->>C: 403 Forbidden (Rate limit maks 3x gagal / 5 menit)
    else PIN Valid
        API-->>C: 200 OK (short-lived approval_token, TTL 60 detik)
        C->>API: POST /transactions/:id/void (approval_token, reason)
        API->>DB: Ubah status VOIDED + Kembalikan stok FEFO + Tulis AUDIT_LOG
        API->>WA: Enqueue Notifikasi Void ke WA Owner
        API-->>C: 200 OK (Transaksi dibatalkan)
    end
```

### 4.3 Keamanan Teknis & Perlindungan Data
1. **Autentikasi & Sesi:**
   - Password dan PIN di-hash menggunakan **Argon2id**.
   - **JWT Access Token** (masa berlaku pendek, 15 menit) + **Refresh Token** disimpan di `HttpOnly`, `Secure`, `SameSite=Strict` cookie.
   - **Auto-Lock Layar Kasir:** Jika tidak ada aktivitas selama 5 menit (dapat dikonfigurasi), layar kasir terkunci dan meminta PIN/password kasir aktif.
2. **Server-Side Pricing & Validation:**
   - Client hanya mengirim `product_unit_id` dan `qty` (serta promo/diskon manual jika ada approval token). **Server selalu menghitung ulang harga, tier grosir, dan promo dari database** untuk mencegah manipulasi payload melalui DevTools browser.
3. **Proteksi API:**
   - Validasi input ketat menggunakan `Zod` / `class-validator`.
   - *Rate limiting* berbasis Redis pada endpoint login, verifikasi PIN, dan webhook.
   - Verifikasi *signature key* (HMAC SHA-512) pada endpoint *webhook* Payment Gateway.
4. **Immutable Audit Log:**
   - Endpoint aplikasi hanya menyediakan operasi `INSERT` dan `SELECT` pada tabel `audit_logs`. Role database aplikasi dibatasi tanpa hak `UPDATE`/`DELETE` pada tabel tersebut.
5. **Backup & Disaster Recovery (Saat Production):**
   - `pg_dump` terjadwal otomatis setiap hari pukul `02:00 WIB`, terenkripsi GPG/AES-256, dan diunggah ke object storage (S3/R2/Google Drive) dengan retensi 30 hari.

---

## 5. Strategi Deployment (Portofolio vs. Production)

### Mode 1: Lokal / Portofolio (Digunakan Saat Ini)
- Dijalankan penuh di laptop/PC menggunakan **Docker Compose** (`web`, `api`, `postgres`, `redis`).
- Dilengkapi *database seeder* berisi 50+ contoh produk minimarket nyata (beragam satuan pcs/pack/dus, harga grosir, batch kadaluarsa `H-5` dan `H-20`, serta contoh promo aktif) agar siap langsung didemokan.
- Menggunakan `PAYMENT_PROVIDER=simulator` dan `WHATSAPP_PROVIDER=mock`.

### Mode 2: Cloud Production (Saat Diadopsi Stakeholder)
- **Opsi Cloud Praktis:** Frontend Next.js di-deploy ke **Vercel** atau VPS Docker (Nginx + Let's Encrypt HTTPS); Backend NestJS + PostgreSQL + Redis di **VPS Lokal** (Biznet Gio / IDCloudHost) atau Managed Cloud (Railway / Supabase).
- Mengaktifkan `PAYMENT_PROVIDER=midtrans` (atau `xendit`) dan `WHATSAPP_PROVIDER=fonnte` (atau `meta`).
- Kasir cukup membuka `https://kasir.kejora.id` di Chrome/Edge lalu memilih **Install App (PWA)**.
