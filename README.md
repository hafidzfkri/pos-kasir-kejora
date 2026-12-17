# POS Kasir Kejora — Integrated Minimarket Point of Sale

> Sistem Point of Sale (POS) terintegrasi berbasis **Web App & PWA Offline-First** yang dirancang khusus untuk operasional **Minimarket Kejora** (kebutuhan sehari-hari / *fast-moving consumer goods*).

[![Status](https://img.shields.io/badge/Status-Blueprint%20%26%20Documentation-blue)](#)
[![Architecture](https://img.shields.io/badge/Architecture-PWA%20Offline--First-brightgreen)](#)
[![Scale](https://img.shields.io/badge/Scope-Single%20Outlet%20(Cloud--Ready)-orange)](#)

---

## Ringkasan Proyek

**POS Kasir Kejora** dibangun untuk menjawab tantangan nyata operasional minimarket modern: transaksi antrean cepat, manajemen ribuan SKU kebutuhan harian, konversi multi-satuan (*pcs/pack/dus*), pemantauan tanggal kadaluarsa (*FEFO*), engine promo otomatis, pembayaran QRIS dinamis, hingga kontrol keamanan **anti-fraud** internal (otorisasi PIN Supervisor, *Blind Cash Count*, dan *Immutable Audit Log*).

Proyek ini dirancang agar **mudah dijalankan secara lokal untuk demo/portofolio** (dilengkapi mode *sandbox/simulator* untuk QRIS, WhatsApp, dan Printer), sekaligus **siap di-deploy ke Cloud** kapan pun stakeholder ingin menggunakannya secara operasional.

---

## Fitur Utama

### 1. Kasir & Operasional Transaksi (POS)
- **Layar Kasir Super Cepat:** Mendukung *Barcode Scanner* (USB/Bluetooth HID), pencarian instan, dan navigasi *keyboard shortcut* penuh (`F2` Bayar, `F4` Hold, `F8` Cari, dll.).
- **Hold / Parkir Transaksi:** Menahan sementara keranjang belanja jika pelanggan lupa mengambil barang tanpa menghambat antrean.
- **Multi-Payment & QRIS Dinamis:** Mendukung Tunai, QRIS Dinamis (lunas otomatis via *webhook* Payment Gateway), Debit/EDC, serta pembayaran campuran (*split payment*).
- **Struk Thermal & Digital:** Cetak struk printer thermal `58mm`/`80mm` (ESC/POS) serta opsi kirim struk digital via WhatsApp.

### 2. Inventaris & Karakteristik Minimarket
- **Multi-Satuan & Harga Grosir Bertingkat:** Beli `1 pcs` vs `>= 6 pcs` vs `1 dus (24 pcs)` otomatis menghitung harga grosir dan memotong stok dasar (*base unit*) secara akurat.
- **Stock-In Sederhana & Tracking Expired Date (FEFO):** Pencatatan barang masuk per *batch* beserta tanggal kadaluarsa, notifikasi otomatis barang mendekati *expired* (`H-30` & `H-7`), dan pemotongan stok berbasis *First Expired, First Out*.
- **Cetak Label Rak & Barcode:** Generate label harga rak dan barcode untuk produk tanpa barcode bawaan.
- **Alert Stok Menipis & Stok Opname (SO):** Peringatan otomatis saat stok menyentuh batas minimum (*reorder point*) serta fitur penyesuaian stok berbasis opname.

### 3. Engine Promo Pintar
- Mendukung berbagai skema promo minimarket: **Diskon Persentase/Nominal**, **Beli X Gratis Y**, **Tebus Murah** (syarat minimum belanja), **Happy Hour** (jam tertentu), dan **Paket Bundling**.

### 4. Shift Kasir, Pelaporan & Notifikasi Owner
- **Manajemen Shift & Blind Cash Count:** Kasir menginput uang fisik di laci saat tutup shift *tanpa melihat total sistem terlebih dahulu*; sistem menghitung selisih (*cash variance*) otomatis.
- **Notifikasi WhatsApp Otomatis ke Owner:** Laporan ringkasan tutup shift, peringatan selisih kas, dan notifikasi aksi *void* dikirim otomatis ke WhatsApp Owner.
- **Laporan Harian & Analitik:** Omzet per metode bayar, estimasi laba kotor (berbasis HPP), produk terlaris (*fast-moving*), dan produk macet (*dead stock*).

### 5. Keamanan & Anti-Fraud
- **RBAC (3 Role):** `CASHIER`, `SUPERVISOR`, dan `OWNER`.
- **Otorisasi PIN Supervisor (6 digit):** Wajib untuk aksi sensitif (hapus item setelah scan, *void* transaksi, retur, diskon manual, dan buka laci kasir tanpa transaksi).
- **Immutable Audit Log:** Pencatatan permanen (*append-only*) untuk setiap perubahan harga, stok, dan *void*.
- **PWA Offline-First:** Transaksi tunai tetap berjalan saat internet terputus (tersimpan di `IndexedDB`) dan tersinkron otomatis saat kembali online.

---

## Tech Stack

| Layer | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Frontend & PWA** | Next.js (App Router), React, TypeScript, Tailwind CSS | UI responsif, *keyboard-first* POS, Service Worker |
| **Offline Storage** | IndexedDB (`Dexie.js`) | Cache katalog produk & antrean transaksi offline |
| **Backend API** | Node.js, NestJS, TypeScript | Modular monolith, *server-side validation*, RBAC |
| **ORM & Database** | Prisma ORM, PostgreSQL 16 | Relasional ACID untuk transaksi, stok, dan audit log |
| **Cache & Queue** | Redis 7 (BullMQ) | Caching katalog, rate-limiting, antrean WA & webhook |
| **Integrasi Pembayaran** | Midtrans / Xendit *(Adapter + Simulator Mode)* | QRIS Dinamis & verifikasi *webhook* |
| **Integrasi Notifikasi** | WhatsApp Cloud API / Fonnte *(Adapter + Mock Mode)* | Struk digital & laporan harian ke Owner |
| **Hardware Bridge** | WebUSB / WebSerial / ESC-POS Print Agent | Printer thermal 58mm/80mm & Cash Drawer (RJ11) |
| **Container & Infra** | Docker & Docker Compose | Setup instan untuk lokal/portofolio & siap cloud |

---

## Struktur Dokumentasi

Seluruh dokumen perencanaan dan arsitektur sistem tersimpan di folder `docs/`:

| Dokumen | Deskripsi |
| :--- | :--- |
| [PRD.md](docs/PRD.md) | *Product Requirements Document*: tujuan bisnis, persona, *functional & non-functional requirements*, *user stories*, dan *acceptance criteria*. |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Diagram ERD (Mermaid), rancangan tabel PostgreSQL, relasi, strategi *indexing*, dan aturan konversi stok/FEFO. |
| [ARCHITECTURE_SECURITY.md](docs/ARCHITECTURE_SECURITY.md) | Arsitektur sistem, alur *PWA Offline-First Sync*, integrasi hardware, matriks RBAC, sistem *anti-fraud*, dan strategi deployment. |
| [API_SPEC.md](docs/API_SPEC.md) | Spesifikasi REST API lengkap (endpoint, request/response payload, autentikasi, error code, SSE, dan webhook). |
| [UI_FLOW.md](docs/UI_FLOW.md) | Alur layar pengguna (*User Flow*), tata letak layar kasir, peta *keyboard shortcut*, dan skenario *edge case*. |
| [BUSINESS_RULES_EDGE_CASES.md](docs/BUSINESS_RULES_EDGE_CASES.md) | Aturan bisnis ritel & analisis teknis: rumus HPP FEFO, hierarki Grosir vs Promo, Cut-off Void vs Retur, *Offline Force-Commit*, dan 10+ *edge cases* minimarket. |
| [ROADMAP.md](docs/ROADMAP.md) | Rencana pengembangan bertahap (MVP → Integrasi Minimarket → Polish Portofolio & Readiness Deployment). |

---

## Rencana Struktur Direktori Aplikasi (Monorepo)

```text
pos-kasir-kejora/
├── docs/                       # Dokumentasi teknis & produk (PRD, ERD, API, dll.)
├── apps/
│   ├── web/                    # Next.js Frontend + PWA (POS Cashier & Backoffice)
│   └── api/                    # NestJS Backend API + Prisma + BullMQ Workers
├── packages/
│   └── shared/                 # Shared TypeScript types, Zod schemas, konstanta
├── docker-compose.yml          # PostgreSQL, Redis, dan service aplikasi untuk lokal
└── README.md
```

---

## Mode Demo Portofolio vs. Production Deployment

- **Mode Lokal / Portofolio (Saat Ini):** Seluruh aplikasi dapat dijalankan secara lokal menggunakan Docker Compose (`localhost`). Integrasi eksternal (QRIS Dinamis, WhatsApp Bot, dan Printer Thermal) dilengkapi **Mode Simulator / Preview** sehingga penguji/stakeholder dapat mencoba alur lengkap tanpa perlu kredensial produksi atau perangkat kasir fisik.
- **Mode Production (Saat Diadopsi Stakeholder):** Cukup mengganti konfigurasi `.env` ke mode `production` (kredensial Payment Gateway & WhatsApp API aktif) dan melakukan *deploy* ke Cloud VPS / Managed Cloud dengan domain HTTPS (misal `kasir.kejora.id`).

---

## Lisensi

Proyek ini dikembangkan sebagai blueprint & sistem portofolio untuk **Minimarket Kejora**.
