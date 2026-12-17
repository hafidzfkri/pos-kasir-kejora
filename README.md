# POS Kasir Kejora — Modern Hybrid Retail POS

> Sistem Point of Sale (POS) dan manajemen inventaris ritel terintegrasi berbasis **Next.js 15 + NestJS 10 + PostgreSQL**, dirancang dengan antarmuka **Hybrid Light & Dark UI** untuk operasional minimarket modern dan dukungan transaksi offline (*IndexedDB*).

[![Status](https://img.shields.io/badge/Status-Full--Stack%20Implemented-239B69)](#)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20React%2019%20%7C%20Tailwind%20v4-222222)](#)
[![Backend](https://img.shields.io/badge/Backend-NestJS%2010%20%7C%20Prisma%20ORM%20%7C%20PostgreSQL-E87532)](#)

---

## Ringkasan Proyek

**POS Kasir Kejora** dibangun untuk menjawab kebutuhan nyata operasional toko ritel/minimarket: antrean kasir cepat dengan *barcode scanner* & *keyboard shortcuts*, konversi multi-satuan (*pcs/pack/dus/curah timbangan*), pelacakan batch kadaluarsa **FEFO** (*First Expired, First Out*), engine promo otomatis, pembayaran QRIS dinamis, hingga kontrol keamanan **anti-fraud** internal (otorisasi PIN Kepala Toko, *Blind Cash Count*, dan *Immutable Audit Log*).

Antarmuka mengadopsi pendekatan **Hybrid Theme**:
* **Light Administration Theme (`#F7F7F5` / `#FFFFFF`):** Nyaman untuk manajemen backoffice (*Dashboard Bento, Katalog Produk, Inventaris FEFO, Engine Promo, dan Laporan Keuangan*).
* **Dark Operational POS Theme (`#202020` / `#292929`):** Dirancang khusus untuk terminal kasir (`/pos`) dengan kontras tinggi dan aksen *Warm Orange* (`#E87532`) agar efisien digunakan sepanjang shift kerja.

---

## Fitur Utama

### 1. Terminal Kasir & Transaksi (Dark Operational POS)
- **Scan Cepat & Keyboard Shortcuts:** Mendukung *Barcode Scanner* (USB/Bluetooth HID) serta navigasi cepat (`F2` Bayar, `F4` Tahan Keranjang, `F6` Buka Laci, `F8` Fokus Cari/Scan, `Esc` Tutup Modal).
- **Hold / Parkir Transaksi:** Menahan sementara keranjang belanja pelanggan tanpa menghambat antrean kasir.
- **Multi-Payment & Pembulatan Tunai:** Mendukung Tunai (otomatis pembulatan `Rp 100`), QRIS Dinamis (status `PENDING_PAYMENT` + simulator pelunasan & pembatalan yang memulihkan stok FEFO), serta Debit/EDC.
- **Struk Thermal 58mm/80mm:** Pratinjau dan cetak struk transaksi langsung dari browser.
- **Offline-First Mode (`IndexedDB`):** Transaksi tunai tetap dapat diproses saat koneksi terputus dan disinkronkan secara idempoten (`clientTxId`) ketika kembali online.

### 2. Katalog Multi-Satuan & Inventaris FEFO
- **Multi-Satuan & Harga Grosir Bertingkat:** Pembelian dalam `pcs`, `dus`, `sak`, maupun produk curah timbangan (`kg` dengan kuantitas desimal) otomatis menghitung tier grosir dan mengonversi stok dasar secara akurat.
- **Stock-In Moving Average & Batch FEFO:** Pencatatan barang masuk menghitung ulang HPP *Moving Average*, memotong stok berdasarkan tanggal kadaluarsa terdekat (*FEFO* dengan *row-level lock* `FOR UPDATE`), serta memberi peringatan kadaluarsa `< 7 hari` & `< 30 hari`.
- **Stok Opname (SO), Write-Off & Cetak Label Rak:** Penyesuaian fisik stok, penghapusan batch rusak/kadaluarsa, dan cetak label harga rak.

### 3. Engine Promosi & Margin Floor Guard
- Mendukung skema **Diskon Persentase**, **Potongan Nominal**, **Beli X Gratis Y**, dan **Tebus Murah** dengan peringatan otomatis (*Margin Floor Guard*) jika harga promo berada di bawah HPP.

### 4. Keamanan, Audit & Pelaporan
- **RBAC (3 Role):** `CASHIER`, `SUPERVISOR`, dan `OWNER` (HPP/Laba Kotor disembunyikan dari `CASHIER`).
- **Otorisasi PIN Supervisor (6 Digit):** Wajib untuk buka shift non-standar, *Void* struk, *Retur Penjualan* (proporsional setelah promo + anti *over-return*), dan buka laci tanpa transaksi (`NO_SALE_OPEN`).
- **Manajemen Shift & Blind Cash Count:** Kalkulator pecahan uang laci kasir saat tutup shift dan perhitungan selisih kas otomatis.
- **Laporan & Ekspor CSV:** Grafik distribusi penjualan per jam, kontribusi kategori, *Fast-Moving vs Dead Stock*, riwayat Retur & Void, Audit Log, WhatsApp Outbox (mock), serta ekspor CSV ber-UTF-8 BOM.

---

## Tech Stack

| Layer | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Frontend & PWA** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4 | Hybrid Light & Dark UI, Lucide Icons, PWA Manifest |
| **Offline Storage** | IndexedDB | Cache katalog produk & antrean transaksi tunai offline |
| **Backend API** | NestJS 10, TypeScript, Passport JWT, Class-Validator | Modular monolith, RBAC Guards, Helmet, DTO Validation |
| **ORM & Database** | Prisma ORM 5.22, PostgreSQL 18 | Transaksi ACID, FEFO row-level locking, Audit Log |
| **Integrasi Simulator** | QRIS Simulator & WhatsApp Mock Outbox | Siap diuji lokal tanpa kredensial pihak ketiga |

---

## Struktur Direktori

```text
pos-kasir-kejora/
├── apps/
│   ├── api/                    # NestJS Backend API + Prisma Schema, Migrations & Seed
│   └── web/                    # Next.js 15 Frontend (Login, POS, Dashboard, Katalog, Inventaris, Promo, Laporan)
├── docs/                       # Dokumentasi arsitektur & PRD (PRD, ERD, API Spec, UI Flow, Business Rules)
├── docker-compose.yml          # Konfigurasi container PostgreSQL, Redis, API, dan Web
├── package.json                # npm workspaces scripts (dev:api, dev:web, db:seed, build)
└── README.md
```

---

## Cara Menjalankan Secara Lokal

### Prasyarat
- **Node.js** v20+ & **npm**
- **PostgreSQL** (lokal pada port `5432`, atau jalankan via Docker Compose)

### 1. Instalasi & Konfigurasi Environment
```bash
# Install seluruh dependencies monorepo
npm install

# Salin contoh environment API dan sesuaikan DATABASE_URL
cp apps/api/.env.example apps/api/.env
```

### 2. Migrasi Database & Seed Data Awal
```bash
# Generate Prisma Client & jalankan migrasi
npm run db:generate
npm run db:migrate

# Isi data awal (24 produk minimarket, 7 kategori, 6 akun staf, 2 promo aktif)
npm run db:seed
```

### 3. Jalankan Backend & Frontend
Buka **2 terminal** dari root folder proyek:

```bash
# Terminal 1 — Backend API (http://localhost:4000/api/v1)
npm run dev:api

# Terminal 2 — Frontend Web (http://localhost:3000)
npm run dev:web
```

---

## Akun Demo Pengujian

Di halaman login (`http://localhost:3000`), tersedia **Role Switcher** untuk mengisi akun demo secara otomatis:

| Role | Username | Password | PIN Otorisasi | Akses |
| :--- | :--- | :--- | :---: | :--- |
| **Owner** | `owner` | `owner123` | `999999` | Akses penuh (Dashboard, Laba Kotor/HPP, Audit Log, POS) |
| **Supervisor** | `supervisor` / `spv_rina` | `spv123` | `123456` | Backoffice, Produk, Inventaris, Promo, Laporan & Otorisasi PIN |
| **Kasir** | `kasir` / `kasir_andi` / `kasir_dewi` | `kasir123` | *(Minta PIN Spv)* | Terminal Kasir POS (`/pos`) & Manajemen Shift |

---

## Dokumentasi Lengkap

Seluruh spesifikasi teknis dan aturan bisnis ritel tersedia di folder `docs/`:
- [PRD.md](docs/PRD.md) — Product Requirements Document
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Skema Database & Relasi
- [ARCHITECTURE_SECURITY.md](docs/ARCHITECTURE_SECURITY.md) — Arsitektur, Keamanan & Anti-Fraud
- [API_SPEC.md](docs/API_SPEC.md) — Spesifikasi REST API
- [UI_FLOW.md](docs/UI_FLOW.md) — Alur Antarmuka & Shortcut POS
- [BUSINESS_RULES_EDGE_CASES.md](docs/BUSINESS_RULES_EDGE_CASES.md) — Aturan Bisnis FEFO, Promo & Edge Cases

---

## Lisensi

Proyek ini dikembangkan sebagai sistem portofolio & implementasi *full-stack* untuk **Minimarket Kejora**.
