'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Download,
  TrendingUp,
  ShoppingBag,
  Clock,
  ShieldAlert,
  MessageSquare,
  Wallet,
  ReceiptText,
  ShoppingCart,
  KeyRound,
  RotateCcw,
  AlertTriangle,
  ArrowUpRight,
  Sparkles,
  Package,
} from 'lucide-react';
import { apiFetch, formatRp, getStoredUser, getToken } from '@/lib/api';
import { SidebarLayout } from '@/components/SidebarLayout';
import { ProductImage } from '@/components/ProductImage';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [outbox, setOutbox] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);

  // Void Modal
  const [voidTarget, setVoidTarget] = useState<any>(null);
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Return Modal
  const [returnTarget, setReturnTarget] = useState<any>(null);
  const [returnItemId, setReturnItemId] = useState('');
  const [returnQty, setReturnQty] = useState('1');
  const [returnCondition, setReturnCondition] = useState<'GOOD' | 'DAMAGED'>('GOOD');
  const [returnMethod, setReturnMethod] = useState<'CASH' | 'TRANSFER' | 'STORE_EXCHANGE'>('CASH');
  const [returnPin, setReturnPin] = useState('');
  const [returnReason, setReturnReason] = useState('');

  useEffect(() => {
    const u = getStoredUser();
    if (!u) {
      router.push('/');
      return;
    }
    if (u.role === 'CASHIER') {
      router.push('/pos');
      return;
    }
    setUser(u);
    loadDashboard(u.role);
  }, [router]);

  async function loadDashboard(role: string) {
    setLoadingData(true);
    try {
      const [dashRes, txRes] = await Promise.all([
        apiFetch<{ data: any }>('/reports/dashboard'),
        apiFetch<{ data: any[] }>('/transactions'),
      ]);
      setStats(dashRes.data);
      setTransactions(txRes.data || []);

      if (role === 'OWNER') {
        const [auditRes, outboxRes] = await Promise.all([
          apiFetch<{ data: any[] }>('/reports/audit-logs'),
          apiFetch<{ data: any[] }>('/reports/notifications-outbox'),
        ]);
        setAuditLogs(auditRes.data || []);
        setOutbox(outboxRes.data || []);
      }
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setLoadingData(false);
    }
  }

  async function handleExportQuickCsv() {
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/reports/sales/export-csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh laporan CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-kejora-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setMsg(err.message);
    }
  }

  async function handleVoidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setMsg('');
    setModalError('');
    setSubmitting(true);
    try {
      const pinRes = await apiFetch<{ data: { approvalToken: string } }>('/auth/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin, action: 'TX_VOID' }),
      });
      await apiFetch(`/transactions/${voidTarget.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ approvalToken: pinRes.data.approvalToken, reason }),
      });
      setVoidTarget(null);
      setPin('');
      setReason('');
      setMsg('Struk berhasil dibatalkan dan stok barang telah dikembalikan.');
      loadDashboard(user.role);
    } catch (err: any) {
      setModalError(err.message || 'Gagal membatalkan struk.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget || !returnItemId) return;
    setMsg('');
    setModalError('');
    setSubmitting(true);
    try {
      const pinRes = await apiFetch<{ data: { approvalToken: string } }>('/auth/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: returnPin, action: 'TX_RETURN' }),
      });
      await apiFetch(`/transactions/${returnTarget.id}/return`, {
        method: 'POST',
        body: JSON.stringify({
          approvalToken: pinRes.data.approvalToken,
          refundMethod: returnMethod,
          reason: returnReason,
          items: [
            {
              transactionItemId: returnItemId,
              qtyReturned: Number(returnQty),
              condition: returnCondition,
            },
          ],
        }),
      });
      setReturnTarget(null);
      setReturnPin('');
      setReturnReason('');
      setMsg(
        returnCondition === 'GOOD'
          ? 'Retur berhasil diproses. Barang layak jual telah dikembalikan ke stok.'
          : 'Retur berhasil diproses. Barang rusak dicatat terpisah dan tidak masuk ke rak jual.',
      );
      loadDashboard(user.role);
    } catch (err: any) {
      setModalError(err.message || 'Gagal memproses retur.');
    } finally {
      setSubmitting(false);
    }
  }

  const hourlyTrend: Array<{ label: string; revenue: number; txCount: number }> = stats?.hourlyTrend || [
    { label: '08:00', revenue: 0, txCount: 0 },
    { label: '10:00', revenue: 0, txCount: 0 },
    { label: '12:00', revenue: 0, txCount: 0 },
    { label: '14:00', revenue: 0, txCount: 0 },
    { label: '16:00', revenue: 0, txCount: 0 },
    { label: '18:00', revenue: 0, txCount: 0 },
    { label: '20:00', revenue: 0, txCount: 0 },
    { label: '22:00', revenue: 0, txCount: 0 },
  ];
  const maxHourRev = Math.max(1, ...hourlyTrend.map((h) => h.revenue));
  const peakSlot = hourlyTrend.reduce(
    (best, cur) => (cur.revenue > best.revenue ? cur : best),
    hourlyTrend[0] || { label: '-', revenue: 0, txCount: 0 },
  );

  const catList: Array<{ category: string; ordersCount: number; revenue: number }> = stats?.categoryBreakdown || [];
  const totalCatRev = catList.reduce((s, c) => s + Number(c.revenue || 0), 0) || 1;
  const topProds: Array<{ id: string; sku: string; name: string; category: string; qtySold: number; revenue: number }> =
    stats?.topProducts || [];

  const filteredTx = transactions.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.invoiceNumber?.toLowerCase().includes(q) ||
      t.cashier?.name?.toLowerCase().includes(q) ||
      t.items?.some((i: any) => i.product?.name?.toLowerCase().includes(q))
    );
  });

  // Payment method distribution from recent transactions
  const completedTx = transactions.filter((t) => t.status === 'COMPLETED' || t.status === 'PARTIAL_RETURN');
  const cashCount = completedTx.filter((t) => t.payments?.[0]?.method === 'CASH').length;
  const nonCashCount = Math.max(0, completedTx.length - cashCount);
  const cashPct = completedTx.length > 0 ? Math.round((cashCount / completedTx.length) * 100) : 100;
  const nonCashPct = completedTx.length > 0 ? 100 - cashPct : 0;

  return (
    <SidebarLayout
      user={user}
      theme="light"
      title="Ringkasan Toko"
      subtitle="Ikhtisar performa penjualan, distribusi jam operasional, dan kontrol stok"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nomor struk, nama barang, atau kasir..."
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportQuickCsv}
            className="btn-tactile px-3 py-1.5 rounded-lg border border-[#E7E5E1] bg-white hover:bg-[#F7F7F5] text-[#222222] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#777777]" /> Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => router.push('/pos')}
            className="btn-tactile px-3.5 py-1.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shadow-2xs"
          >
            Terminal POS <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      }
    >
      <div className="space-y-5 max-w-7xl mx-auto">
        {/* Executive Command Banner */}
        <div className="kejora-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-9 rounded-full bg-[#E87532]" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-[#222222]">
                  Selamat bertugas, {user?.name || ' Pengelola Toko'}
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#239B69]/10 text-[#239B69] border border-[#239B69]/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#239B69]" /> Operasional Aktif
                </span>
              </div>
              <p className="text-xs text-[#777777] mt-0.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#E87532]" />
                <span>
                  {new Date().toLocaleDateString('id-ID', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <span>•</span>
                <span>Data tersinkronisasi langsung dengan kasir &amp; gudang FEFO</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => router.push('/products')}
              className="px-3 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-[#EFECE6] border border-[#E7E5E1] font-semibold text-[#222222] flex items-center gap-1.5 cursor-pointer transition"
            >
              <Package className="w-3.5 h-3.5 text-[#E87532]" /> {stats?.totalProductsCount || 0} SKU Aktif
            </button>
            <button
              type="button"
              onClick={() => router.push('/promotions')}
              className="px-3 py-1.5 rounded-lg bg-[#FFF3E9] hover:bg-[#FFE8D6] border border-[#E87532]/30 font-semibold text-[#C65B25] flex items-center gap-1.5 cursor-pointer transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E87532]" /> Kelola Promo
            </button>
          </div>
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-[#FFF3E9] border border-[#E87532]/30 text-[#C65B25] text-xs font-medium flex items-center justify-between">
            <span>{msg}</span>
            <button type="button" onClick={() => setMsg('')} className="text-[#C65B25] font-semibold cursor-pointer">
              Tutup
            </button>
          </div>
        )}

        {/* Modern Bento 4-KPI Row (1 Hero Dark Charcoal Spotlight + 3 Crisp White Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: HERO DARK SPOTLIGHT — OMZET BERSIH */}
          <div className="rounded-xl bg-[#202020] text-white p-5 border border-[#3C3C3C] shadow-sm flex flex-col justify-between space-y-3 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
                Omzet Bersih Hari Ini
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#E87532] text-white flex items-center justify-center shadow-2xs">
                <Wallet className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="text-2xl font-bold text-white tracking-tight tabular-nums">
              {loadingData ? '...' : formatRp(stats?.todayRevenue || 0)}
            </div>

            <div className="pt-2.5 border-t border-[#3C3C3C] flex items-center justify-between text-xs">
              {user?.role === 'OWNER' ? (
                <>
                  <span className="text-[#A3A3A3]">Estimasi Laba Kotor</span>
                  <span className="font-semibold text-[#4ADE80] tabular-nums">
                    +{formatRp(stats?.todayGrossProfit || 0)}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[#A3A3A3]">Status Kas</span>
                  <span className="font-semibold text-[#E87532]">Neto setelah retur</span>
                </>
              )}
            </div>
          </div>

          {/* Card 2: VOLUME TRANSAKSI */}
          <div className="kejora-card p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777777]">
                Volume Transaksi
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1] text-[#222222] flex items-center justify-center">
                <ReceiptText className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#222222] tracking-tight tabular-nums">
                {loadingData ? '...' : stats?.todayTransactionCount || 0}
              </span>
              <span className="text-xs text-[#777777]">struk selesai</span>
            </div>

            <div className="pt-2.5 border-t border-[#E7E5E1] flex items-center justify-between text-xs">
              <span className="text-[#777777]">Rata-rata Keranjang</span>
              <span className="font-semibold text-[#222222] tabular-nums">
                {formatRp(stats?.avgOrderValue || 0)}
              </span>
            </div>
          </div>

          {/* Card 3: KOMPOSISI PEMBAYARAN / KATALOG */}
          <div className="kejora-card p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777777]">
                Rasio Tunai vs Non-Tunai
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#FFF3E9] text-[#E87532] flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <div className="text-lg font-bold text-[#222222] tabular-nums">
                {cashPct}% <span className="text-xs font-normal text-[#777777]">Tunai</span>
              </div>
              <div className="text-xs font-semibold text-[#C65B25] tabular-nums">
                {nonCashPct}% QRIS/EDC
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="w-full h-2 rounded-full bg-[#F0EFEA] overflow-hidden flex">
                <div className="bg-[#E87532] h-full transition-all" style={{ width: `${cashPct}%` }} />
                <div className="bg-[#222222] h-full transition-all" style={{ width: `${nonCashPct}%` }} />
              </div>
              <div className="text-[11px] text-[#777777] flex justify-between tabular-nums">
                <span>{cashCount} Tunai</span>
                <span>{nonCashCount} Non-Tunai</span>
              </div>
            </div>
          </div>

          {/* Card 4: KESEHATAN STOK & FEFO */}
          <div className="kejora-card p-5 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777777]">
                Kesehatan Stok &amp; FEFO
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#E99A35]/15 text-[#E99A35] flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#222222] tracking-tight tabular-nums">
                {loadingData ? '...' : (stats?.lowStockCount || 0) + (stats?.nearExpiry7Count || 0)}
              </span>
              <span className="text-xs text-[#777777]">perlu perhatian</span>
            </div>

            <div className="pt-2.5 border-t border-[#E7E5E1] flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#777777]">
                <strong className="text-[#222222]">{stats?.lowStockCount || 0}</strong> stok tipis
              </span>
              <span className="text-[#D94B4B] font-semibold">
                {stats?.nearExpiry7Count || 0} batch &lt;7 hari
              </span>
            </div>
          </div>
        </div>

        {/* Bento Row 2: Hourly Sales Trend + Category & Top Products */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Hourly Sales Distribution (Real Data) */}
          <div className="lg:col-span-7 kejora-card p-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#222222]">Tren Jam Operasional Toko (08:00 – 22:00)</h2>
                <p className="text-xs text-[#777777] mt-0.5">
                  Distribusi omzet aktual hari ini untuk memantau jam sibuk kasir
                </p>
              </div>
              {hoveredHourIdx !== null ? (
                <div className="px-2.5 py-1 rounded-lg bg-[#202020] text-white text-xs font-medium tabular-nums">
                  {hourlyTrend[hoveredHourIdx].label} • {formatRp(hourlyTrend[hoveredHourIdx].revenue)} (
                  {hourlyTrend[hoveredHourIdx].txCount} struk)
                </div>
              ) : (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#FFF3E9] text-[#C65B25] border border-[#E87532]/25 tabular-nums">
                  Jam Puncak: {peakSlot.revenue > 0 ? `${peakSlot.label} (${formatRp(peakSlot.revenue)})` : 'Belum ada'}
                </span>
              )}
            </div>

            <div className="h-44 flex items-end justify-between gap-2.5 pt-4 pb-2 px-2 rounded-xl bg-[#F7F7F5]/70 border border-[#E7E5E1]">
              {hourlyTrend.map((slot, idx) => {
                const heightPct = slot.revenue > 0 ? Math.max(10, Math.round((slot.revenue / maxHourRev) * 100)) : 5;
                const active = hoveredHourIdx === idx;
                return (
                  <div
                    key={slot.label}
                    onMouseEnter={() => setHoveredHourIdx(idx)}
                    onMouseLeave={() => setHoveredHourIdx(null)}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end cursor-pointer group"
                  >
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-9 rounded-t-md transition-all ${
                          slot.revenue === 0
                            ? 'bg-[#E7E5E1]'
                            : active
                            ? 'bg-[#202020]'
                            : 'bg-[#E87532] group-hover:bg-[#C65B25]'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-mono-code text-[#777777] tabular-nums">{slot.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]">
                <span className="text-[#777777] block text-[11px]">Katalog Aktif</span>
                <span className="font-bold text-[#222222] tabular-nums">
                  {stats?.totalProductsCount || 0} SKU ({stats?.categoriesCount || 0} Kategori)
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]">
                <span className="text-[#777777] block text-[11px]">Waspada Expired (&lt;30 Hari)</span>
                <span className="font-bold text-[#E99A35] tabular-nums">{stats?.nearExpiry30Count || 0} Batch</span>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]">
                <span className="text-[#777777] block text-[11px]">Kritis Expired (&lt;7 Hari)</span>
                <span className="font-bold text-[#D94B4B] tabular-nums">{stats?.nearExpiry7Count || 0} Batch</span>
              </div>
            </div>
          </div>

          {/* Category Share & Top Products */}
          <div className="lg:col-span-5 kejora-card p-5 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#222222]">Kontribusi Kategori &amp; Produk Terlaris</h2>
                <button
                  type="button"
                  onClick={() => router.push('/reports')}
                  className="text-xs font-semibold text-[#E87532] hover:text-[#C65B25] cursor-pointer"
                >
                  Laporan Lengkap →
                </button>
              </div>

              {catList.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#777777] bg-[#F7F7F5] rounded-xl border border-[#E7E5E1]">
                  Belum ada data penjualan kategori hari ini.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {catList.slice(0, 3).map((cat) => {
                    const pct = Math.round((cat.revenue / totalCatRev) * 100);
                    return (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#222222] truncate">{cat.category}</span>
                          <span className="font-semibold text-[#222222] tabular-nums">
                            {formatRp(cat.revenue)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F0EFEA] overflow-hidden">
                          <div className="h-full bg-[#E87532] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E7E5E1]">
              <div className="text-[11px] font-bold text-[#777777] uppercase tracking-wider mb-2.5">
                Top 3 Produk Terlaris
              </div>
              {topProds.length === 0 ? (
                <div className="text-xs text-[#777777] py-3">Belum ada unit terjual.</div>
              ) : (
                <div className="space-y-2">
                  {topProds.slice(0, 3).map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2.5 text-xs p-2 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-[#E87532] text-white font-mono-code text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="w-7 h-7 rounded-md overflow-hidden border border-[#E7E5E1] bg-white shrink-0">
                          <ProductImage sku={p.sku} category={p.category} alt={p.name} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#222222] truncate">{p.name}</div>
                          <div className="text-[11px] text-[#777777] tabular-nums">{p.qtySold} unit terjual</div>
                        </div>
                      </div>
                      <span className="font-bold text-[#222222] tabular-nums shrink-0">{formatRp(p.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Operational Tables: Recent Transactions + Near Expiry Batches */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Recent Transactions Table */}
          <div className="lg:col-span-7 kejora-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#E7E5E1] flex items-center justify-between bg-[#F7F7F5]/50">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#E87532]" />
                <h2 className="text-base font-bold text-[#222222]">Transaksi &amp; Kontrol Cepat (Void / Retur)</h2>
              </div>
              <span className="text-[11px] text-[#777777]">Otorisasi PIN Kepala Toko</span>
            </div>

            <div className="divide-y divide-[#E7E5E1] max-h-96 overflow-y-auto">
              {filteredTx.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#777777] space-y-2">
                  <ShoppingCart className="w-6 h-6 text-[#D6D3CD] mx-auto" />
                  <div>Belum ada transaksi yang sesuai filter.</div>
                </div>
              ) : (
                filteredTx.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-5 py-3.5 hover:bg-[#F7F7F5] transition flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-code text-xs font-bold text-[#222222]">{tx.invoiceNumber}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                            tx.status === 'VOIDED'
                              ? 'bg-[#D94B4B]/10 text-[#D94B4B] border-[#D94B4B]/25'
                              : tx.status === 'PARTIAL_RETURN'
                              ? 'bg-[#E99A35]/15 text-[#B45309] border-[#E99A35]/30'
                              : tx.status === 'PENDING_PAYMENT'
                              ? 'bg-[#F7F7F5] text-[#777777] border-[#E7E5E1]'
                              : 'bg-[#239B69]/10 text-[#239B69] border-[#239B69]/25'
                          }`}
                        >
                          {tx.status === 'VOIDED'
                            ? 'DIBATALKAN'
                            : tx.status === 'PARTIAL_RETURN'
                            ? 'ADA RETUR'
                            : tx.status === 'PENDING_PAYMENT'
                            ? 'MENUNGGU QRIS'
                            : 'LUNAS'}
                        </span>
                        <span className="text-[11px] text-[#777777]">
                          {tx.cashier?.name} • {tx.payments?.[0]?.method || '-'}
                        </span>
                      </div>

                      {tx.items?.length > 0 && (
                        <div className="text-xs text-[#555555] truncate">
                          {tx.items
                            .map((i: any) => `${i.product?.name} (${Number(i.qty)} ${i.unit?.unitName})`)
                            .join(', ')}
                        </div>
                      )}

                      {tx.status === 'VOIDED' && tx.voidReason && (
                        <div className="text-[11px] text-[#D94B4B]">Alasan batal: {tx.voidReason}</div>
                      )}
                      {tx.salesReturns?.length > 0 && (
                        <div className="text-[11px] text-[#B45309] tabular-nums">
                          Retur ({tx.salesReturns[0].returnNumber}): -
                          {formatRp(tx.salesReturns.reduce((s: number, r: any) => s + Number(r.totalRefund), 0))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-xs text-[#222222] tabular-nums">{formatRp(tx.grandTotal)}</span>
                      {tx.status === 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalError('');
                            setVoidTarget(tx);
                          }}
                          className="btn-tactile text-[11px] font-medium px-2.5 py-1 rounded-md border border-[#D94B4B]/30 bg-white hover:bg-[#D94B4B]/10 text-[#D94B4B] flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" /> Batal Struk
                        </button>
                      )}
                      {(tx.status === 'COMPLETED' || tx.status === 'PARTIAL_RETURN') && tx.items?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalError('');
                            setReturnTarget(tx);
                            setReturnItemId(tx.items[0].id);
                            setReturnQty('1');
                            setReturnCondition('GOOD');
                          }}
                          className="btn-tactile text-[11px] font-medium px-2.5 py-1 rounded-md border border-[#E7E5E1] bg-white hover:bg-[#F7F7F5] text-[#222222] flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3 text-[#E87532]" /> Retur
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Near Expiry Monitoring */}
          <div className="lg:col-span-5 kejora-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#E7E5E1] flex items-center justify-between bg-[#F7F7F5]/50">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#E87532]" />
                <h2 className="text-base font-bold text-[#222222]">Pantauan Batch FEFO Terdekat</h2>
              </div>
              <button
                type="button"
                onClick={() => router.push('/inventory')}
                className="text-xs font-semibold text-[#E87532] hover:text-[#C65B25] cursor-pointer"
              >
                Kelola Stok →
              </button>
            </div>

            <div className="divide-y divide-[#E7E5E1] max-h-96 overflow-y-auto">
              {[...(stats?.nearExpiry7 || []), ...(stats?.nearExpiry30 || [])].length === 0 ? (
                <div className="p-10 text-center text-xs text-[#777777]">
                  Tidak ada batch yang mendekati tanggal kadaluarsa dalam 30 hari ke depan.
                </div>
              ) : (
                [...(stats?.nearExpiry7 || []), ...(stats?.nearExpiry30 || [])].map((b: any) => {
                  const isCritical = (stats?.nearExpiry7 || []).some((x: any) => x.id === b.id);
                  return (
                    <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F7F7F5]">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#222222] truncate">{b.product?.name}</div>
                        <div className="text-[11px] text-[#777777] tabular-nums mt-0.5">
                          Batch <span className="font-mono-code">{b.batchCode}</span> • Sisa {Number(b.remainingQty)}{' '}
                          {b.product?.baseUnitName}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border tabular-nums shrink-0 ${
                          isCritical
                            ? 'bg-[#D94B4B]/10 text-[#D94B4B] border-[#D94B4B]/25'
                            : 'bg-[#E99A35]/15 text-[#B45309] border-[#E99A35]/30'
                        }`}
                      >
                        {new Date(b.expiredDate).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Owner Only: Security Audit Log & WhatsApp Outbox */}
        {user?.role === 'OWNER' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="kejora-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7E5E1] flex items-center gap-2 bg-[#F7F7F5]/50">
                <ShieldAlert className="w-4 h-4 text-[#E87532]" />
                <h2 className="text-base font-bold text-[#222222]">Catatan Aktivitas Sensitif (Audit Log)</h2>
              </div>
              <div className="divide-y divide-[#E7E5E1] max-h-64 overflow-y-auto text-xs">
                {auditLogs.length === 0 ? (
                  <div className="p-6 text-center text-[#777777]">Belum ada catatan aktivitas sensitif.</div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="px-5 py-3 space-y-0.5 hover:bg-[#F7F7F5]">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-code font-semibold text-[#C65B25] text-[11px]">{log.action}</span>
                        <span className="text-[11px] text-[#777777] tabular-nums">
                          {new Date(log.createdAt).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="text-[#555555]">
                        Pelaku: <strong className="font-medium text-[#222222]">{log.actor?.name}</strong>
                        {log.approver ? ` • Otorisasi: ${log.approver.name}` : ''}
                      </div>
                      {log.reason && <div className="text-[#777777]">Alasan: {log.reason}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="kejora-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E7E5E1] flex items-center gap-2 bg-[#F7F7F5]/50">
                <MessageSquare className="w-4 h-4 text-[#239B69]" />
                <h2 className="text-base font-bold text-[#222222]">Log Notifikasi WhatsApp Pemilik</h2>
              </div>
              <div className="divide-y divide-[#E7E5E1] max-h-64 overflow-y-auto text-xs">
                {outbox.length === 0 ? (
                  <div className="p-6 text-center text-[#777777]">
                    Notifikasi otomatis akan tercatat saat Tutup Shift, Batal Struk, atau Retur.
                  </div>
                ) : (
                  outbox.map((n) => (
                    <div key={n.id} className="px-5 py-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#C65B25] text-[11px]">{n.eventType}</span>
                        <span className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E7E5E1] text-[#777777]">
                          {n.status}
                        </span>
                      </div>
                      <div className="font-mono-code text-[11px] text-[#222222] whitespace-pre-line bg-[#F7F7F5] p-2.5 rounded-lg border border-[#E7E5E1]">
                        {n.message}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Otorisasi Batal Struk */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <form onSubmit={handleVoidSubmit} className="bg-white rounded-xl border border-[#E7E5E1] max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-[#222222]">Otorisasi Batal Struk</h3>
              <p className="text-xs text-[#777777] mt-0.5">
                Struk <strong className="font-mono-code text-[#222222]">{voidTarget.invoiceNumber}</strong> •{' '}
                {formatRp(voidTarget.grandTotal)}
              </p>
            </div>
            {modalError && (
              <div className="p-3 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-medium">
                {modalError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#222222] mb-1">PIN Kepala Toko (6 Digit)</label>
              <input
                type="password"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2 rounded-lg border border-[#E7E5E1] tracking-widest font-mono-code font-semibold text-sm focus:border-[#E87532] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222] mb-1">Alasan Pembatalan</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Kesalahan input kuantitas"
                className="w-full px-3.5 py-2 rounded-lg border border-[#E7E5E1] text-sm focus:border-[#E87532] focus:outline-none"
                required
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex-1 py-2 rounded-lg border border-[#E7E5E1] text-xs font-medium text-[#777777] hover:bg-[#F7F7F5] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile flex-1 py-2 rounded-lg bg-[#D94B4B] hover:bg-[#C03A3A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Batalkan Struk'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Retur Penjualan */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <form onSubmit={handleReturnSubmit} className="bg-white rounded-xl border border-[#E7E5E1] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-[#222222]">Retur Barang Pelanggan</h3>
              <p className="text-xs text-[#777777] mt-0.5">
                Ref Struk <strong className="font-mono-code text-[#222222]">{returnTarget.invoiceNumber}</strong> • Nilai refund dihitung proporsional.
              </p>
            </div>
            {modalError && (
              <div className="p-3 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-medium">
                {modalError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#222222] mb-1">Pilih Barang</label>
              <select
                value={returnItemId}
                onChange={(e) => setReturnItemId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs bg-white focus:border-[#E87532] focus:outline-none"
              >
                {returnTarget.items?.map((i: any) => (
                  <option key={i.id} value={i.id}>
                    {i.product?.name} (Dibeli: {Number(i.qty)} {i.unit?.unitName})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222222] mb-1">Jumlah Retur</label>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  value={returnQty}
                  onChange={(e) => setReturnQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs font-semibold tabular-nums focus:border-[#E87532] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222222] mb-1">Kondisi Fisik</label>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs bg-white focus:border-[#E87532] focus:outline-none"
                >
                  <option value="GOOD">Layak Jual (Masuk Stok)</option>
                  <option value="DAMAGED">Rusak / Cacat (Karantina)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222222] mb-1">Metode Pengembalian</label>
                <select
                  value={returnMethod}
                  onChange={(e) => setReturnMethod(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs bg-white focus:border-[#E87532] focus:outline-none"
                >
                  <option value="CASH">Tunai dari Laci</option>
                  <option value="TRANSFER">Transfer</option>
                  <option value="STORE_EXCHANGE">Tukar Barang</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222222] mb-1">PIN Kepala Toko</label>
                <input
                  type="password"
                  maxLength={6}
                  required
                  value={returnPin}
                  onChange={(e) => setReturnPin(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tracking-widest font-mono-code font-semibold text-xs focus:border-[#E87532] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#222222] mb-1">Alasan Retur</label>
              <input
                type="text"
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Contoh: Kemasan rusak / tukar varian"
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs focus:border-[#E87532] focus:outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="flex-1 py-2 rounded-lg border border-[#E7E5E1] text-xs font-medium text-[#777777] hover:bg-[#F7F7F5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile flex-1 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Proses Retur'}
              </button>
            </div>
          </form>
        </div>
      )}
    </SidebarLayout>
  );
}
