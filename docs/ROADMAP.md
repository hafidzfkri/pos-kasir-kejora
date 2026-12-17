# Development Roadmap — POS Kasir Kejora

Roadmap ini membagi pembangunan **POS Kasir Kejora** menjadi 4 fase terukur agar sistem cepat berjalan sebagai MVP, lengkap dengan fitur unggulan minimarket, dan siap dipamerkan di portofolio maupun di-deploy saat ada stakeholder yang mengadopsi.

---

## Fase 1: Fondasi, Auth & Core POS (MVP) — *Minggu 1–2*
**Target:** Sistem kasir dasar berjalan end-to-end dengan keamanan RBAC & Shift.

- [ ] Setup monorepo (`apps/web` Next.js + Tailwind, `apps/api` NestJS + Prisma, `docker-compose.yml` PostgreSQL + Redis).
- [ ] Implementasi skema database inti (`users`, `categories`, `products`, `product_units`, `shifts`, `transactions`, `transaction_items`, `payments`, `audit_logs`).
- [ ] Sistem Autentikasi (JWT + Refresh Cookie) dan RBAC 3 Role (`CASHIER`, `SUPERVISOR`, `OWNER`).
- [ ] Master Produk dasar + dukungan **Multi-Satuan & Multi-Barcode**.
- [ ] Layar Utama POS (`/pos`): scan barcode, pencarian cepat, *keyboard shortcuts*, *Hold/Parkir* transaksi, pembayaran Tunai & EDC.
- [ ] Cetak Struk Thermal (58mm/80mm CSS/ESC-POS preview) + Buka Shift & Tutup Shift (*Blind Cash Count*).

---

## Fase 2: Fitur Khas Minimarket (Tier 2) — *Minggu 3–4*
**Target:** Seluruh logika bisnis minimarket kebutuhan sehari-hari aktif dan teruji.

- [ ] **Harga Grosir Bertingkat** (`product_price_tiers`) otomatis di keranjang kasir.
- [ ] **Stock-In Sederhana & Tracking Expired Date (FEFO):** input batch + tanggal kadaluarsa, pemotongan stok otomatis dari batch terdekat, alert `H-30` & `H-7`.
- [ ] **Stok Opname (SO)**, penyesuaian stok, *write-off* barang kadaluarsa, dan Kartu Stok (*Stock Movements*).
- [ ] **Engine Promo Pintar:** Diskon %/Nominal, Beli X Gratis Y, Tebus Murah, Happy Hour, dan Bundling + validasi penuh di server.
- [ ] **Cetak Label Rak & Stiker Barcode** siap cetak.

---

## Fase 3: Anti-Fraud, Integrasi & PWA Offline-First — *Minggu 5–6*
**Target:** Keamanan operasional ketat, integrasi pembayaran/notifikasi, dan ketangguhan offline.

- [ ] **Otorisasi PIN Supervisor (6 digit)** untuk hapus item, *void* transaksi, retur barang, diskon manual, dan buka laci tanpa transaksi (*No Sale*) + rate-limiting.
- [ ] **Immutable Audit Log** lengkap dengan tampilan filter di Dashboard Owner.
- [ ] **QRIS Dinamis (Adapter Pattern):** integrasi Midtrans/Xendit + **Mode Simulator** untuk demo portofolio.
- [ ] **Notifikasi WhatsApp Otomatis (BullMQ + Adapter Pattern):** kirim struk digital ke pelanggan, laporan tutup shift & alert *void*/selisih kas ke Owner + **Notification Outbox Preview** untuk demo.
- [ ] **PWA Offline-First:** Service Worker + `IndexedDB (Dexie.js)` untuk cache katalog & antrean transaksi tunai offline + sinkronisasi idempoten (`/sync/transactions`).

---

## Fase 4: Laporan Analitik, Polish Portofolio & Deployment Readiness — *Minggu 7*
**Target:** Siap dipresentasikan di portofolio & siap di-deploy ke Cloud kapan saja.

- [ ] **Dashboard Owner & Laporan:** omzet harian/bulanan, estimasi laba kotor (HPP), produk *fast-moving* & *dead stock*, ekspor CSV/Excel.
- [ ] **Database Seeder Realistis:** 50+ SKU minimarket (sembako, minuman, snack, kebutuhan rumah tangga) lengkap dengan multi-satuan, batch mendekati *expired*, promo aktif, dan riwayat transaksi 7 hari terakhir.
- [ ] **Testing:** Unit test pada *Promo Engine*, *Wholesale Pricing*, *FEFO Stock Deduction*, dan *PIN Authorization*; E2E test alur checkout.
- [ ] **Dokumentasi Demo & Production Guide:** panduan menjalankan demo lokal 1 perintah (`docker compose up`), akun demo (Owner, Supervisor, Kasir + PIN demo), serta template konfigurasi deployment Cloud (Dockerfile production + Nginx/Vercel guide).

---

## Pengembangan Masa Depan (Pasca-Adopsi Stakeholder / v2.0)
Fitur yang sengaja ditunda dari versi 1.0 namun arsitekturnya sudah disiapkan agar mudah ditambahkan:
- Modul Purchase Order (PO) & Manajemen Hutang Supplier.
- Multi-Cabang (*Multi-Outlet*) & Transfer Stok Antar Cabang.
- Program Membership & Poin Pelanggan.
- Integrasi PPOB / Produk Digital (Pulsa, Token PLN, Top-up E-Wallet).
