'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, TrendingUp, AlertCircle, Clock, RotateCcw, Ban, Filter } from 'lucide-react';
import { apiFetch, formatRp, getStoredUser, getToken } from '@/lib/api';
import { SidebarLayout } from '@/components/SidebarLayout';
import { ProductImage } from '@/components/ProductImage';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Tunai (Cash)',
  QRIS: 'QRIS Dinamis',
  DEBIT_EDC: 'Kartu Debit / EDC',
  TRANSFER: 'Transfer Bank',
};

export default function ReportsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [fromDate, setFromDate] = useState(thirtyDaysAgo);
  const [toDate, setToDate] = useState(today);

  const [salesData, setSalesData] = useState<any>(null);
  const [perfData, setPerfData] = useState<any>(null);
  const [shifts, setShifts] = useState<any[]>([]);
  const [returnsVoids, setReturnsVoids] = useState<{ returns: any[]; voidedTransactions: any[] }>({
    returns: [],
    voidedTransactions: [],
  });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const u = getStoredUser();
    if (!u || u.role === 'CASHIER') {
      router.push('/');
      return;
    }
    setUser(u);
    loadReports(thirtyDaysAgo, today);
  }, [router]);

  async function loadReports(from: string, to: string) {
    setMsg('');
    try {
      const [sRes, pRes, shRes, rvRes] = await Promise.all([
        apiFetch<{ data: any }>(`/reports/sales?from=${from}&to=${to}`),
        apiFetch<{ data: any }>(`/reports/products-performance?days=30`),
        apiFetch<{ data: any[] }>(`/shifts`),
        apiFetch<{ data: { returns: any[]; voidedTransactions: any[] } }>(`/reports/returns-voids`),
      ]);
      setSalesData(sRes.data);
      setPerfData(pRes.data);
      setShifts(shRes.data || []);
      setReturnsVoids(rvRes.data || { returns: [], voidedTransactions: [] });
    } catch (err: any) {
      setMsg(err.message);
    }
  }

  async function handleExportCsv() {
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/reports/sales/export-csv?from=${fromDate}&to=${toDate}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh CSV laporan penjualan');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-penjualan-kejora-${fromDate}-sd-${toDate}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setMsg(err.message);
    }
  }

  const summary = salesData?.summary || {};
  const breakdown = salesData?.paymentBreakdown || {};
  const totalPay = Object.values(breakdown).reduce((s: number, v: any) => s + Number(v || 0), 0) || 1;

  return (
    <SidebarLayout
      user={user}
      theme="light"
      title="Laporan Keuangan, Rekonsiliasi Shift & Ekspor CSV"
      subtitle="Analisis omzet, laba kotor, metode pembayaran, produk fast-moving vs dead stock, dan audit kas"
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F7F7F5] px-2.5 py-1.5 rounded-lg border border-[#E7E5E1]">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#222222] focus:outline-none tabular-nums"
            />
            <span className="text-xs text-[#777777]">s/d</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#222222] focus:outline-none tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={() => loadReports(fromDate, toDate)}
            className="btn-tactile px-3 py-1.5 rounded-lg bg-[#222222] hover:bg-[#333333] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" /> Terapkan
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-tactile px-3.5 py-1.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Ekspor CSV
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {msg && (
          <div className="p-3.5 rounded-xl bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold">
            {msg}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="kejora-card p-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#777777]">Total Omzet Periode</div>
            <div className="text-2xl font-extrabold text-[#222222] mt-1.5 tabular-nums">
              {formatRp(summary.totalRevenue || 0)}
            </div>
            <div className="text-xs text-[#777777] mt-1 tabular-nums">
              {summary.transactionCount || 0} transaksi selesai (PAID)
            </div>
          </div>

          <div className="kejora-card p-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#777777]">Total Diskon Promo</div>
            <div className="text-2xl font-extrabold text-[#E87532] mt-1.5 tabular-nums">
              {formatRp(summary.totalDiscount || 0)}
            </div>
            <div className="text-xs text-[#777777] mt-1 tabular-nums">
              Pembulatan tunai: {formatRp(summary.totalRounding || 0)}
            </div>
          </div>

          {user?.role === 'OWNER' && (
            <>
              <div className="kejora-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#239B69]">Estimasi Laba Kotor</div>
                <div className="text-2xl font-extrabold text-[#239B69] mt-1.5 tabular-nums">
                  {formatRp(summary.grossProfit || 0)}
                </div>
                <div className="text-xs text-[#777777] mt-1 tabular-nums">
                  Total HPP: {formatRp(summary.totalCost || 0)}
                </div>
              </div>

              <div className="kejora-card p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#777777]">Gross Margin (%)</div>
                <div className="text-2xl font-extrabold text-[#222222] mt-1.5 tabular-nums">
                  {summary.grossMarginPercent || 0}%
                </div>
                <div className="text-xs text-[#777777] mt-1">Berdasarkan snapshot HPP saat transaksi</div>
              </div>
            </>
          )}
        </div>

        {/* Payment Method Breakdown */}
        <div className="kejora-card p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#222222] text-base">Distribusi Metode Pembayaran</h2>
            <span className="text-xs text-[#777777] tabular-nums">
              Periode {fromDate} s/d {toDate}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {(['CASH', 'QRIS', 'DEBIT_EDC', 'TRANSFER'] as const).map((method) => {
              const val = Number(breakdown[method] || 0);
              const pct = summary.totalRevenue > 0 ? Math.round((val / totalPay) * 100) : 0;
              return (
                <div key={method} className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E7E5E1] space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-[#555555]">
                    <span>{PAYMENT_LABELS[method] || method}</span>
                    <span className="text-[#E87532] font-bold tabular-nums">{pct}%</span>
                  </div>
                  <div className="text-base font-extrabold text-[#222222] tabular-nums">{formatRp(val)}</div>
                  <div className="h-1.5 rounded-full bg-[#E7E5E1] overflow-hidden">
                    <div className="h-full bg-[#E87532] rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Fast Moving vs Dead Stock */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="kejora-card p-5">
            <h2 className="font-bold text-[#222222] mb-3.5 flex items-center gap-2 text-base">
              <TrendingUp className="w-4 h-4 text-[#239B69]" /> Produk Terlaris (Fast-Moving — 30 Hari)
            </h2>
            <div className="space-y-2 text-xs">
              {(perfData?.fastMoving || []).length === 0 ? (
                <div className="text-[#777777] py-6 text-center">Belum ada data penjualan produk.</div>
              ) : (
                (perfData?.fastMoving || []).map((p: any, idx: number) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-5 h-5 rounded-md bg-[#E87532] text-white font-bold text-[10px] flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#E7E5E1] bg-white shrink-0">
                        <ProductImage sku={p.sku} category={p.category} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <div className="font-semibold text-[#222222]">{p.name}</div>
                        <div className="text-[11px] text-[#777777] tabular-nums">
                          Sisa stok: {p.stockQty} {p.baseUnitName}
                        </div>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-bold text-[#239B69]">
                        {p.qtySold} {p.baseUnitName} terjual
                      </div>
                      <div className="text-[11px] font-semibold text-[#222222]">{formatRp(p.revenue)}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="kejora-card p-5">
            <h2 className="font-bold text-[#222222] mb-3.5 flex items-center gap-2 text-base">
              <AlertCircle className="w-4 h-4 text-[#E99A35]" /> Produk Belum Bergerak (Dead Stock — 30 Hari)
            </h2>
            <div className="space-y-2 text-xs max-h-80 overflow-y-auto pr-1">
              {(perfData?.deadStock || []).length === 0 ? (
                <div className="text-[#777777] py-6 text-center">Seluruh produk memiliki pergerakan penjualan.</div>
              ) : (
                (perfData?.deadStock || []).map((p: any) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#FFF3E9]/60 border border-[#E87532]/25"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#E7E5E1] bg-white shrink-0">
                        <ProductImage sku={p.sku} category={p.category} alt={p.name} className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <div className="font-semibold text-[#222222]">{p.name}</div>
                        <div className="text-[11px] text-[#777777]">
                          <span className="font-mono-code">{p.sku}</span> • {p.category}
                        </div>
                      </div>
                    </div>
                    <div className="font-bold text-[#C65B25] tabular-nums">
                      Stok: {p.stockQty} {p.baseUnitName}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Shift Audit History */}
        <div className="kejora-card overflow-hidden">
          <div className="p-5 border-b border-[#E7E5E1] flex items-center justify-between">
            <h2 className="font-bold text-[#222222] flex items-center gap-2 text-base">
              <Clock className="w-4 h-4 text-[#E87532]" /> Riwayat Shift Kasir &amp; Rekonsiliasi Kas (Blind Cash Count)
            </h2>
            <span className="text-xs text-[#777777] tabular-nums">{shifts.length} sesi shift</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F7F7F5] uppercase text-[11px] font-semibold text-[#777777] border-b border-[#E7E5E1]">
                <tr>
                  <th className="px-4 py-3">Kasir</th>
                  <th className="px-4 py-3">Waktu Buka / Tutup</th>
                  <th className="px-4 py-3 text-right">Modal Awal</th>
                  <th className="px-4 py-3 text-right">Ekspektasi Sistem</th>
                  <th className="px-4 py-3 text-right">Fisik Laci</th>
                  <th className="px-4 py-3 text-right">Selisih Kas</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E1] bg-white">
                {shifts.map((s) => {
                  const variance = Number(s.cashVariance || 0);
                  return (
                    <tr key={s.id} className="hover:bg-[#F7F7F5] transition-colors">
                      <td className="px-4 py-3 font-semibold text-[#222222]">{s.cashier?.name}</td>
                      <td className="px-4 py-3 text-[#777777] tabular-nums">
                        {new Date(s.openedAt).toLocaleString('id-ID')}
                        {s.closedAt ? ` → ${new Date(s.closedAt).toLocaleTimeString('id-ID')}` : ''}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#555555]">{formatRp(s.openingCash)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#555555]">
                        {s.expectedCash != null ? formatRp(s.expectedCash) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#222222]">
                        {s.actualCash != null ? formatRp(s.actualCash) : '-'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          s.cashVariance == null
                            ? 'text-[#777777]'
                            : variance < 0
                            ? 'text-[#D94B4B]'
                            : variance > 0
                            ? 'text-[#E99A35]'
                            : 'text-[#239B69]'
                        }`}
                      >
                        {s.cashVariance != null ? formatRp(s.cashVariance) : '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md font-semibold text-[10px] border ${
                            s.status === 'OPEN'
                              ? 'bg-[#239B69]/10 text-[#1A7A52] border-[#239B69]/25'
                              : 'bg-[#F7F7F5] text-[#555555] border-[#E7E5E1]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Riwayat Retur Barang & Batal Struk */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="kejora-card p-5">
            <h2 className="font-bold text-[#222222] mb-3.5 flex items-center gap-2 text-base">
              <RotateCcw className="w-4 h-4 text-[#E87532]" /> Riwayat Retur Penjualan ({returnsVoids.returns.length})
            </h2>
            <div className="space-y-2.5 text-xs max-h-80 overflow-y-auto pr-1">
              {returnsVoids.returns.length === 0 ? (
                <div className="text-[#777777] py-6 text-center">Belum ada riwayat retur barang.</div>
              ) : (
                returnsVoids.returns.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E7E5E1] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold font-mono-code text-[#222222]">{r.returnNumber}</span>
                      <span className="font-bold text-[#C65B25] tabular-nums">-{formatRp(r.totalRefund)}</span>
                    </div>
                    <div className="text-[11px] text-[#777777]">
                      Ref Struk:{' '}
                      <span className="font-mono-code font-semibold text-[#222222]">
                        {r.originalTransaction?.invoiceNumber}
                      </span>{' '}
                      • Metode Refund: {r.refundMethod}
                    </div>
                    {r.items?.map((ri: any) => (
                      <div key={ri.id} className="text-[11px] font-medium text-[#222222]">
                        • {ri.transactionItem?.product?.name} ({Number(ri.qtyReturned)} {ri.transactionItem?.unit?.unitName}) —{' '}
                        <span className={ri.condition === 'GOOD' ? 'text-[#239B69] font-semibold' : 'text-[#D94B4B] font-semibold'}>
                          {ri.condition === 'GOOD' ? 'Layak Jual (Restock)' : 'Rusak (Write-Off)'}
                        </span>
                      </div>
                    ))}
                    <div className="text-[11px] text-[#777777] pt-1 border-t border-[#E7E5E1]">
                      Alasan: {r.reason} • Otorisasi: <strong className="text-[#222222]">{r.approver?.name}</strong>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="kejora-card p-5">
            <h2 className="font-bold text-[#222222] mb-3.5 flex items-center gap-2 text-base">
              <Ban className="w-4 h-4 text-[#D94B4B]" /> Riwayat Pembatalan Struk / Void ({returnsVoids.voidedTransactions.length})
            </h2>
            <div className="space-y-2.5 text-xs max-h-80 overflow-y-auto pr-1">
              {returnsVoids.voidedTransactions.length === 0 ? (
                <div className="text-[#777777] py-6 text-center">Belum ada struk yang dibatalkan.</div>
              ) : (
                returnsVoids.voidedTransactions.map((v) => (
                  <div key={v.id} className="p-3.5 rounded-xl bg-[#D94B4B]/5 border border-[#D94B4B]/25 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold font-mono-code text-[#222222]">{v.invoiceNumber}</span>
                      <span className="font-bold text-[#D94B4B] tabular-nums">{formatRp(v.grandTotal)}</span>
                    </div>
                    <div className="text-[11px] text-[#777777]">
                      Kasir: {v.cashier?.name} • Otorisasi PIN: <strong className="text-[#222222]">{v.voidApprover?.name || '-'}</strong>
                    </div>
                    {v.items?.length > 0 && (
                      <div className="text-[11px] font-medium text-[#222222]">
                        Item: {v.items.map((i: any) => `${i.product?.name} (${Number(i.qty)} ${i.unit?.unitName})`).join(', ')}
                      </div>
                    )}
                    <div className="text-[11px] text-[#D94B4B] font-semibold pt-1 border-t border-[#D94B4B]/20">
                      Alasan Void: {v.voidReason || '-'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
}
