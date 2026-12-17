'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlusCircle, Clock, ClipboardCheck, History, AlertTriangle, CheckCircle2, X, Trash2 } from 'lucide-react';
import { apiFetch, formatRp, getStoredUser } from '@/lib/api';
import { SidebarLayout } from '@/components/SidebarLayout';
import { ProductImage } from '@/components/ProductImage';

export default function InventoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [tab, setTab] = useState<'stockin' | 'fefo' | 'opname' | 'movements'>('stockin');
  const [products, setProducts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Stock-In Form
  const [siProductId, setSiProductId] = useState('');
  const [siUnitId, setSiUnitId] = useState('');
  const [siQty, setSiQty] = useState('1');
  const [siCost, setSiCost] = useState('');
  const [siBatchCode, setSiBatchCode] = useState('');
  const [siExpiry, setSiExpiry] = useState('');
  const [siNotes, setSiNotes] = useState('');

  // Opname Form
  const [opProductId, setOpProductId] = useState('');
  const [opPhysical, setOpPhysical] = useState('');
  const [opReason, setOpReason] = useState('');

  // Write-Off Modal
  const [writeOffBatch, setWriteOffBatch] = useState<any>(null);
  const [writeOffReason, setWriteOffReason] = useState('');

  useEffect(() => {
    const u = getStoredUser();
    if (!u || u.role === 'CASHIER') {
      router.push('/');
      return;
    }
    setUser(u);
    loadAll();
  }, [router]);

  async function loadAll() {
    try {
      const [pRes, bRes, mRes] = await Promise.all([
        apiFetch<{ data: any[] }>('/products'),
        apiFetch<{ data: any[] }>('/inventory/batches'),
        apiFetch<{ data: any[] }>('/inventory/movements'),
      ]);
      setProducts(pRes.data || []);
      setBatches(bRes.data || []);
      setMovements(mRes.data || []);

      if (pRes.data?.[0] && !siProductId) {
        setSiProductId(pRes.data[0].id);
        setSiUnitId(pRes.data[0].units?.[0]?.id || '');
        setOpProductId(pRes.data[0].id);
      }
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  const selectedSiProduct = products.find((p) => p.id === siProductId);
  const selectedOpProduct = products.find((p) => p.id === opProductId);

  async function handleStockIn(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    try {
      await apiFetch('/inventory/stock-in', {
        method: 'POST',
        body: JSON.stringify({
          productId: siProductId,
          unitId: siUnitId,
          qty: Number(siQty),
          costPricePerUnit: Number(siCost),
          batchCode: siBatchCode || undefined,
          expiredDate: siExpiry || undefined,
          notes: siNotes || undefined,
        }),
      });
      setMsg('Penerimaan barang (Stock-In) berhasil dicatat. Stok aktif & HPP Moving Average telah diperbarui.');
      setSiQty('1');
      setSiCost('');
      setSiBatchCode('');
      setSiNotes('');
      loadAll();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  async function handleOpname(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    try {
      await apiFetch('/inventory/opname', {
        method: 'POST',
        body: JSON.stringify({
          productId: opProductId,
          physicalQty: Number(opPhysical),
          reason: opReason,
        }),
      });
      setMsg('Penyesuaian Stok Opname berhasil disimpan dan tercatat di Kartu Stok serta Audit Log.');
      setOpPhysical('');
      setOpReason('');
      loadAll();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  async function submitWriteOff(e: React.FormEvent) {
    e.preventDefault();
    if (!writeOffBatch || !writeOffReason.trim()) return;
    setMsg('');
    setErrMsg('');
    try {
      await apiFetch(`/inventory/batches/${writeOffBatch.id}/write-off`, {
        method: 'POST',
        body: JSON.stringify({ reason: writeOffReason.trim() }),
      });
      setWriteOffBatch(null);
      setWriteOffReason('');
      setMsg(`Batch "${writeOffBatch.batchCode || writeOffBatch.product?.name}" berhasil di-write-off dari stok aktif.`);
      loadAll();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  const nearOrExpiredCount = batches.filter(
    (b) => b.expiryStatus === 'EXPIRED' || b.expiryStatus === 'NEAR_7' || b.expiryStatus === 'NEAR_30',
  ).length;

  return (
    <SidebarLayout
      user={user}
      theme="light"
      title="Manajemen Inventaris, Batch FEFO & Kartu Stok"
      subtitle="Penerimaan barang supplier, pemantauan tanggal kadaluarsa, dan stok opname fisik"
    >
      <div className="space-y-5">
        {/* Segmented Control Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-xl border border-[#E7E5E1]">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'stockin', label: 'Barang Masuk (Stock-In)', icon: PlusCircle },
              { id: 'fefo', label: `Batch & Kadaluarsa (${batches.length})`, icon: Clock, alert: nearOrExpiredCount },
              { id: 'opname', label: 'Stok Opname (SO)', icon: ClipboardCheck },
              { id: 'movements', label: 'Kartu Stok (Mutasi)', icon: History },
            ].map((t) => {
              const active = tab === t.id;
              return (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    setTab(t.id as any);
                    setMsg('');
                    setErrMsg('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#E87532] text-white shadow-2xs'
                      : 'bg-[#F7F7F5] text-[#555555] hover:bg-[#EFECE6] border border-[#E7E5E1]'
                  }`}
                >
                  <t.icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.alert ? (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold tabular-nums ${
                        active ? 'bg-black/25 text-white' : 'bg-[#E99A35]/20 text-[#B45309]'
                      }`}
                    >
                      {t.alert}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback Banners */}
        {msg && (
          <div className="p-3.5 rounded-xl bg-[#239B69]/10 border border-[#239B69]/30 text-[#1A7A52] text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#239B69] shrink-0" />
              <span>{msg}</span>
            </div>
            <button type="button" onClick={() => setMsg('')} className="text-[#1A7A52] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {errMsg && !writeOffBatch && (
          <div className="p-3.5 rounded-xl bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D94B4B] shrink-0" />
              <span>{errMsg}</span>
            </div>
            <button type="button" onClick={() => setErrMsg('')} className="text-[#D94B4B] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: STOCK IN */}
        {tab === 'stockin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleStockIn} className="kejora-card p-6 lg:col-span-7 space-y-4">
              <div className="border-b border-[#E7E5E1] pb-3">
                <h2 className="font-bold text-base text-[#222222]">Penerimaan Barang Masuk (Kulakan Supplier)</h2>
                <p className="text-xs text-[#777777] mt-0.5">
                  Otomatis mengonversi satuan beli (Dus/Pack) ke satuan dasar, membuat batch FEFO, dan menghitung ulang HPP Moving Average.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#222222] mb-1">Pilih Produk</label>
                  <select
                    value={siProductId}
                    onChange={(e) => {
                      setSiProductId(e.target.value);
                      const found = products.find((p) => p.id === e.target.value);
                      setSiUnitId(found?.units?.[0]?.id || '');
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] bg-white text-[#222222] focus:outline-none focus:border-[#E87532]"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} (Stok: {Number(p.stockQty)} {p.baseUnitName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Satuan Kulakan</label>
                  <select
                    value={siUnitId}
                    onChange={(e) => setSiUnitId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] bg-white text-[#222222] focus:outline-none focus:border-[#E87532]"
                  >
                    {selectedSiProduct?.units?.map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.unitName.toUpperCase()} (isi {Number(u.conversionQty)} {selectedSiProduct.baseUnitName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Jumlah Masuk</label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={siQty}
                    onChange={(e) => setSiQty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] font-semibold focus:outline-none focus:border-[#E87532]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Harga Beli Modal per Satuan Kulakan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={siCost}
                    onChange={(e) => setSiCost(e.target.value)}
                    placeholder="Misal: 108000"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] font-semibold focus:outline-none focus:border-[#E87532]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">
                    Tanggal Kadaluarsa{' '}
                    {selectedSiProduct?.trackExpiry ? (
                      <span className="text-[#D94B4B]">(Wajib FEFO)</span>
                    ) : (
                      <span className="text-[#777777]">(Opsional)</span>
                    )}
                  </label>
                  <input
                    type="date"
                    required={selectedSiProduct?.trackExpiry}
                    value={siExpiry}
                    onChange={(e) => setSiExpiry(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-[#222222] focus:outline-none focus:border-[#E87532]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Kode Batch (Opsional)</label>
                  <input
                    value={siBatchCode}
                    onChange={(e) => setSiBatchCode(e.target.value)}
                    placeholder="Otomatis jika dikosongkan"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] font-mono-code text-[#222222] focus:outline-none focus:border-[#E87532]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Catatan / No. Faktur Supplier</label>
                  <input
                    value={siNotes}
                    onChange={(e) => setSiNotes(e.target.value)}
                    placeholder="Contoh: Faktur #INV-SUP-8821"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-[#222222] focus:outline-none focus:border-[#E87532]"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="btn-tactile px-5 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs cursor-pointer shadow-2xs"
                >
                  Simpan Stock-In &amp; Perbarui HPP
                </button>
              </div>
            </form>

            {/* Info Ringkasan Produk Terpilih */}
            {selectedSiProduct && (
              <div className="kejora-card p-5 lg:col-span-5 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#777777]">Ringkasan Produk Terpilih</div>
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#E7E5E1] bg-[#F7F7F5] shrink-0">
                    <ProductImage
                      sku={selectedSiProduct.sku}
                      category={selectedSiProduct.category?.name}
                      alt={selectedSiProduct.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-[#222222]">{selectedSiProduct.name}</div>
                    <div className="font-mono-code text-xs text-[#777777] mt-0.5">{selectedSiProduct.sku}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E7E5E1] text-xs">
                  <div className="p-3 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]">
                    <div className="text-[#777777]">Stok Saat Ini</div>
                    <div className="text-base font-bold text-[#222222] mt-0.5 tabular-nums">
                      {Number(selectedSiProduct.stockQty)} {selectedSiProduct.baseUnitName}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1]">
                    <div className="text-[#777777]">HPP Rata-Rata</div>
                    <div className="text-base font-bold text-[#E87532] mt-0.5 tabular-nums">
                      {selectedSiProduct.costPrice != null ? formatRp(selectedSiProduct.costPrice) : '-'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FEFO BATCHES */}
        {tab === 'fefo' && (
          <div className="kejora-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F7F7F5] uppercase text-[11px] font-semibold text-[#777777] border-b border-[#E7E5E1]">
                  <tr>
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-4 py-3">Kode Batch</th>
                    <th className="px-4 py-3 text-right">Sisa Stok Batch</th>
                    <th className="px-4 py-3">Tanggal Kadaluarsa</th>
                    <th className="px-4 py-3">Status FEFO</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E1] bg-white">
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#777777]">
                        Belum ada batch aktif di gudang/rak.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F7F7F5] transition-colors">
                        <td className="px-4 py-3 font-semibold text-[#222222]">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#E7E5E1] bg-[#F7F7F5] shrink-0">
                              <ProductImage
                                sku={b.product?.sku}
                                category={b.product?.category?.name}
                                alt={b.product?.name || 'Produk'}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div>
                              <div>{b.product?.name}</div>
                              <div className="font-mono-code text-[10px] text-[#777777]">{b.product?.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono-code text-[#555555]">{b.batchCode || '-'}</td>
                        <td className="px-4 py-3 text-right font-bold text-[#222222] tabular-nums">
                          {Number(b.remainingQty)} {b.product?.baseUnitName}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#222222]">
                          {b.expiredDate ? new Date(b.expiredDate).toLocaleDateString('id-ID') : 'Non-Expired'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                              b.expiryStatus === 'EXPIRED'
                                ? 'bg-[#D94B4B]/10 text-[#D94B4B] border-[#D94B4B]/30'
                                : b.expiryStatus === 'NEAR_7'
                                ? 'bg-[#FFF3E9] text-[#C65B25] border-[#E87532]/35'
                                : b.expiryStatus === 'NEAR_30'
                                ? 'bg-[#E99A35]/15 text-[#B45309] border-[#E99A35]/30'
                                : 'bg-[#239B69]/10 text-[#1A7A52] border-[#239B69]/25'
                            }`}
                          >
                            {b.expiryStatus === 'EXPIRED'
                              ? 'Sudah Kadaluarsa'
                              : b.expiryStatus === 'NEAR_7'
                              ? 'Kritis (< 7 Hari)'
                              : b.expiryStatus === 'NEAR_30'
                              ? 'Waspada (< 30 Hari)'
                              : b.expiryStatus === 'SAFE'
                              ? 'Aman'
                              : 'Tanpa Kadaluarsa'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setErrMsg('');
                              setWriteOffBatch(b);
                              setWriteOffReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#D94B4B]/10 text-[#D94B4B] border border-[#D94B4B]/25 hover:bg-[#D94B4B]/20 font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Write-Off
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: OPNAME */}
        {tab === 'opname' && (
          <form onSubmit={handleOpname} className="kejora-card p-6 max-w-xl space-y-4">
            <div className="border-b border-[#E7E5E1] pb-3">
              <h2 className="font-bold text-base text-[#222222]">Penyesuaian Stok Opname (SO Fisik)</h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Sesuaikan saldo stok sistem dengan hasil hitung fisik di rak/gudang. Setiap selisih wajib disertai alasan audit.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Pilih Produk</label>
              <select
                value={opProductId}
                onChange={(e) => setOpProductId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] bg-white text-xs text-[#222222] focus:outline-none focus:border-[#E87532]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Stok Sistem: {Number(p.stockQty)} {p.baseUnitName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Jumlah Stok Fisik Hasil Hitung ({selectedOpProduct?.baseUnitName})
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                required
                value={opPhysical}
                onChange={(e) => setOpPhysical(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] font-bold tabular-nums text-sm text-[#222222] focus:outline-none focus:border-[#E87532]"
              />
              {selectedOpProduct && opPhysical !== '' && (
                <div className="text-xs mt-1.5 font-semibold tabular-nums flex items-center gap-2">
                  <span className="text-[#777777]">Selisih Opname:</span>
                  <span
                    className={
                      Number(opPhysical) - Number(selectedOpProduct.stockQty) < 0
                        ? 'text-[#D94B4B]'
                        : Number(opPhysical) - Number(selectedOpProduct.stockQty) > 0
                        ? 'text-[#239B69]'
                        : 'text-[#222222]'
                    }
                  >
                    {Number(opPhysical) - Number(selectedOpProduct.stockQty) > 0 ? '+' : ''}
                    {(Number(opPhysical) - Number(selectedOpProduct.stockQty)).toFixed(
                      selectedOpProduct.isWeighted ? 3 : 0,
                    )}{' '}
                    {selectedOpProduct.baseUnitName}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Alasan Penyesuaian (Wajib Audit)</label>
              <input
                required
                value={opReason}
                onChange={(e) => setOpReason(e.target.value)}
                placeholder="Misal: Hasil hitung opname mingguan rak A2"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-xs text-[#222222] focus:outline-none focus:border-[#E87532]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="btn-tactile px-5 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs cursor-pointer shadow-2xs"
              >
                Simpan Hasil Stok Opname
              </button>
            </div>
          </form>
        )}

        {/* TAB 4: MOVEMENTS */}
        {tab === 'movements' && (
          <div className="kejora-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F7F7F5] uppercase text-[11px] font-semibold text-[#777777] border-b border-[#E7E5E1]">
                  <tr>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Produk</th>
                    <th className="px-4 py-3">Tipe Mutasi</th>
                    <th className="px-4 py-3 text-right">Perubahan Qty</th>
                    <th className="px-4 py-3 text-right">Saldo Akhir</th>
                    <th className="px-4 py-3">Petugas &amp; Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E1] bg-white">
                  {movements.map((m) => {
                    const pos = Number(m.qtyChange) > 0;
                    const zero = Number(m.qtyChange) === 0;
                    return (
                      <tr key={m.id} className="hover:bg-[#F7F7F5] transition-colors">
                        <td className="px-4 py-2.5 text-[#777777] tabular-nums whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#222222]">{m.product?.name}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E7E5E1] text-[#222222] font-mono-code text-[10px] font-semibold">
                            {m.type}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                            zero ? 'text-[#777777]' : pos ? 'text-[#239B69]' : 'text-[#D94B4B]'
                          }`}
                        >
                          {pos ? `+${Number(m.qtyChange)}` : Number(m.qtyChange)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#222222] tabular-nums">
                          {Number(m.balanceAfter)} {m.product?.baseUnitName}
                        </td>
                        <td className="px-4 py-2.5 text-[#777777]">
                          <span className="font-semibold text-[#222222]">{m.creator?.name}</span> — {m.notes || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modal Write-Off Batch FEFO */}
      {writeOffBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={submitWriteOff} className="bg-white rounded-xl border border-[#E7E5E1] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E1] pb-3">
              <h3 className="text-sm font-bold text-[#222222]">Konfirmasi Pemusnahan / Write-Off Batch</h3>
              <button
                type="button"
                onClick={() => setWriteOffBatch(null)}
                className="p-1 rounded-lg text-[#777777] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-xs space-y-1">
              <div className="font-bold text-[#222222]">{writeOffBatch.product?.name}</div>
              <div className="text-[#D94B4B]">
                Kode Batch: <span className="font-mono-code font-semibold">{writeOffBatch.batchCode}</span> • Sisa Stok:{' '}
                <strong className="tabular-nums">
                  {Number(writeOffBatch.remainingQty)} {writeOffBatch.product?.baseUnitName}
                </strong>
              </div>
            </div>

            {errMsg && (
              <div className="p-2.5 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold">
                {errMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Alasan Penghapusan Stok (Wajib dicatat di Audit Log)
              </label>
              <input
                required
                autoFocus
                value={writeOffReason}
                onChange={(e) => setWriteOffReason(e.target.value)}
                placeholder="Misal: Sudah melewati tanggal kadaluarsa / kemasan bocor"
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-xs text-[#222222] focus:outline-none focus:border-[#D94B4B]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWriteOffBatch(null)}
                className="flex-1 py-2 rounded-lg border border-[#E7E5E1] text-[#777777] hover:bg-[#F7F7F5] text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-lg bg-[#D94B4B] hover:bg-[#C03A3A] text-white text-xs font-semibold cursor-pointer"
              >
                Konfirmasi Write-Off
              </button>
            </div>
          </form>
        </div>
      )}
    </SidebarLayout>
  );
}
