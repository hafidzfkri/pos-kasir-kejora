'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShoppingCart,
  CreditCard,
  QrCode,
  Banknote,
  PauseCircle,
  Printer,
  Lock,
  CheckCircle2,
  Trash2,
  KeyRound,
  Sparkles,
  Wallet,
  ShoppingBag,
  Zap,
  XCircle,
  Plus,
  Minus,
} from 'lucide-react';
import { apiFetch, formatRp, getStoredUser } from '@/lib/api';
import {
  enqueueOfflineTx,
  getOfflineTxQueue,
  loadCatalogCache,
  removeOfflineTx,
  saveCatalogCache,
} from '@/lib/offline';
import { SidebarLayout } from '@/components/SidebarLayout';
import { ProductImage } from '@/components/ProductImage';
import { getCategoryTheme } from '@/lib/product-media';

const DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500];

interface PriceTier {
  id: string;
  minQty: string | number;
  unitPrice: string | number;
}

interface ProductUnit {
  id: string;
  unitName: string;
  barcode: string;
  conversionQty: string | number;
  sellPrice: string | number;
  isBase: boolean;
  priceTiers: PriceTier[];
}

interface Product {
  id: string;
  sku: string;
  name: string;
  baseUnitName: string;
  isWeighted: boolean;
  stockQty: string | number;
  minStock?: string | number;
  units: ProductUnit[];
  category?: { name: string };
}

interface CartItem {
  product: Product;
  unit: ProductUnit;
  qty: number;
}

function getEffectiveUnitPrice(unit: ProductUnit, qty: number): { price: number; isWholesale: boolean } {
  const sorted = [...(unit.priceTiers || [])].sort((a, b) => Number(b.minQty) - Number(a.minQty));
  for (const t of sorted) {
    if (qty >= Number(t.minQty)) {
      return { price: Number(t.unitPrice), isWholesale: true };
    }
  }
  return { price: Number(unit.sellPrice), isWholesale: false };
}

export default function PosPage() {
  const router = useRouter();
  const scanInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<any>(null);
  const [activeShift, setActiveShift] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [heldCarts, setHeldCarts] = useState<CartItem[][]>([]);

  // Shift & Payment Modals
  const [loadingShift, setLoadingShift] = useState(true);
  const [standardOpeningCash, setStandardOpeningCash] = useState(300000);
  const [openingCash, setOpeningCash] = useState('300000');
  const [openShiftPin, setOpenShiftPin] = useState('');
  const [openShiftReason, setOpenShiftReason] = useState('');
  const [openShiftError, setOpenShiftError] = useState('');

  const [showPayModal, setShowPayModal] = useState(false);
  const [payMethod, setPayMethod] = useState<'CASH' | 'QRIS' | 'DEBIT_EDC'>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [pendingQrisTx, setPendingQrisTx] = useState<any>(null);
  const [receiptTx, setReceiptTx] = useState<any>(null);

  // Close shift (Blind Cash Count + Denominations)
  const [showCloseShift, setShowCloseShift] = useState(false);
  const [actualCash, setActualCash] = useState('');
  const [denominations, setDenominations] = useState<Record<string, number>>({});
  const [closeNotes, setCloseNotes] = useState('');
  const [shiftSummary, setShiftSummary] = useState<any>(null);

  // Offline-First PWA state
  const [isOffline, setIsOffline] = useState(false);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);

  // No Sale (Open Cash Drawer)
  const [showNoSale, setShowNoSale] = useState(false);
  const [noSalePin, setNoSalePin] = useState('');
  const [noSaleReason, setNoSaleReason] = useState('');

  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [promoEval, setPromoEval] = useState<{
    totalPromoDiscount: number;
    appliedPromos: Array<{ name: string; discountAmount: number }>;
  }>({ totalPromoDiscount: 0, appliedPromos: [] });

  useEffect(() => {
    if (cart.length === 0 || isOffline) {
      setPromoEval({ totalPromoDiscount: 0, appliedPromos: [] });
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ data: any }>('/promotions/evaluate-cart', {
          method: 'POST',
          body: JSON.stringify({ items: cart.map((i) => ({ unitId: i.unit.id, qty: i.qty })) }),
        });
        setPromoEval({
          totalPromoDiscount: res.data?.totalPromoDiscount || 0,
          appliedPromos: res.data?.appliedPromos || [],
        });
      } catch {
        // Ignore offline evaluation errors
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [cart, isOffline]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  useEffect(() => {
    const u = getStoredUser();
    if (!u) {
      router.push('/');
      return;
    }
    setUser(u);
    loadInitialData();
  }, [router]);

  async function loadInitialData() {
    const queued = await getOfflineTxQueue();
    setOfflineQueueCount(queued.length);

    if (isOffline) {
      const cached = await loadCatalogCache();
      if (cached.length > 0) setProducts(cached);
      setLoadingShift(false);
      return;
    }

    try {
      const [shiftRes, prodRes] = await Promise.all([
        apiFetch<{ data: any; meta?: { standardOpeningCash?: number } }>('/shifts/current'),
        apiFetch<{ data: Product[] }>('/products'),
      ]);
      setActiveShift(shiftRes.data);
      if (shiftRes.meta?.standardOpeningCash !== undefined) {
        setStandardOpeningCash(shiftRes.meta.standardOpeningCash);
        setOpeningCash(String(shiftRes.meta.standardOpeningCash));
      }
      const list = prodRes.data || [];
      setProducts(list);
      await saveCatalogCache(list);
    } catch (err: any) {
      const cached = await loadCatalogCache();
      if (cached.length > 0) {
        setProducts(cached);
        setIsOffline(true);
        showToast('Koneksi terputus — Mode Offline aktif.');
      } else {
        showToast(err.message);
      }
    } finally {
      setLoadingShift(false);
    }
  }

  async function syncOfflineQueue() {
    const queue = await getOfflineTxQueue();
    if (queue.length === 0) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ data: { syncedCount: number; results: any[] } }>('/transactions/sync', {
        method: 'POST',
        body: JSON.stringify({
          transactions: queue.map((q) => ({
            clientTxId: q.clientTxId,
            items: q.items,
            paymentMethod: 'CASH',
            cashReceived: q.cashReceived,
            isOfflineSynced: true,
          })),
        }),
      });
      for (const r of res.data.results || []) {
        if (r.status === 'SYNCED' && r.clientTxId) {
          await removeOfflineTx(r.clientTxId);
        }
      }
      const remaining = await getOfflineTxQueue();
      setOfflineQueueCount(remaining.length);
      showToast(`Sinkronisasi selesai: ${res.data.syncedCount} transaksi tersimpan.`);
      loadInitialData();
    } catch (err: any) {
      showToast(`Gagal sinkronisasi: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function toggleOfflineDemo() {
    const next = !isOffline;
    setIsOffline(next);
    if (!next) {
      showToast('Kembali ONLINE — menyinkronkan antrean...');
      setTimeout(() => syncOfflineQueue(), 200);
    } else {
      showToast('Mode OFFLINE aktif (transaksi tunai disimpan di browser).');
    }
  }

  async function handleNoSaleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShift) return;
    setLoading(true);
    try {
      const pinRes = await apiFetch<{ data: { approvalToken: string } }>('/auth/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: noSalePin, action: 'NO_SALE_OPEN' }),
      });
      await apiFetch(`/shifts/${activeShift.id}/cash-log`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'NO_SALE_OPEN',
          amount: 0,
          reason: noSaleReason,
          approvalToken: pinRes.data.approvalToken,
        }),
      });
      setShowNoSale(false);
      setNoSalePin('');
      setNoSaleReason('');
      showToast('Laci kasir dibuka (tercatat di Audit Log).');
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Keyboard shortcuts (F2 Pay, F4 Hold, F6 Drawer, F8 Search/Barcode)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'F8') {
        e.preventDefault();
        scanInputRef.current?.focus();
      } else if (e.key === 'F2' && cart.length > 0 && activeShift) {
        e.preventDefault();
        setShowPayModal(true);
      } else if (e.key === 'F4' && cart.length > 0) {
        e.preventDefault();
        handleHoldCart();
      } else if (e.key === 'F6' && activeShift && !isOffline) {
        e.preventDefault();
        setShowNoSale(true);
      } else if (e.key === 'Escape') {
        if (!pendingQrisTx) {
          setShowPayModal(false);
        }
        setShowCloseShift(false);
        setShowNoSale(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart, activeShift, isOffline, pendingQrisTx]);

  function addToCart(product: Product, unit: ProductUnit, addQty = 1) {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.unit.id === unit.id);
      if (idx >= 0) {
        const next = [...prev];
        const rawQty = next[idx].qty + addQty;
        const cleanQty = product.isWeighted ? Number(rawQty.toFixed(3)) : Math.round(rawQty);
        next[idx] = { ...next[idx], qty: cleanQty };
        return next;
      }
      return [...prev, { product, unit, qty: product.isWeighted ? addQty : Math.round(addQty) }];
    });
  }

  function handleBarcodeKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || !search.trim()) return;
    e.preventDefault();
    const code = search.trim().toLowerCase();
    for (const p of products) {
      const matchedUnit = p.units.find((u) => u.barcode.toLowerCase() === code);
      if (matchedUnit) {
        addToCart(p, matchedUnit, 1);
        setSearch('');
        return;
      }
    }
    if (filteredProducts.length === 1 && filteredProducts[0].units[0]) {
      addToCart(filteredProducts[0], filteredProducts[0].units[0], 1);
      setSearch('');
    } else {
      showToast(`Barcode "${search.trim()}" tidak ditemukan.`);
    }
  }

  function updateQty(unitId: string, newQty: number, isWeighted: boolean) {
    if (isNaN(newQty) || newQty <= 0) {
      setCart((prev) => prev.filter((i) => i.unit.id !== unitId));
      return;
    }
    const normalized = isWeighted ? Number(newQty.toFixed(3)) : Math.max(1, Math.round(newQty));
    setCart((prev) => prev.map((i) => (i.unit.id === unitId ? { ...i, qty: normalized } : i)));
  }

  function handleHoldCart() {
    if (cart.length === 0) return;
    setHeldCarts((prev) => [...prev, cart]);
    setCart([]);
    showToast('Keranjang ditahan sementara (Hold).');
  }

  function recallHeldCart(index: number) {
    const recalled = heldCarts[index];
    setHeldCarts((prev) => prev.filter((_, i) => i !== index));
    setCart(recalled);
  }

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setOpenShiftError('');
    try {
      const cashAmount = Number(openingCash || 0);
      if (cashAmount < 0) {
        setOpenShiftError('Modal awal laci tidak boleh bernilai negatif.');
        setLoading(false);
        return;
      }
      let approvalToken: string | undefined;

      if (cashAmount !== standardOpeningCash) {
        const pinRes = await apiFetch<{ data: { approvalToken: string } }>('/auth/verify-pin', {
          method: 'POST',
          body: JSON.stringify({ pin: openShiftPin, action: 'SHIFT_OPEN_OVERRIDE' }),
        });
        approvalToken = pinRes.data.approvalToken;
      }

      const res = await apiFetch<{ data: any }>('/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          openingCash: cashAmount,
          approvalToken,
          reason: cashAmount !== standardOpeningCash ? openShiftReason : undefined,
        }),
      });
      setActiveShift(res.data);
      setOpenShiftPin('');
      setOpenShiftReason('');
      showToast('Shift kasir berhasil dibuka.');
    } catch (err: any) {
      setOpenShiftError(err.message || 'Gagal membuka shift.');
    } finally {
      setLoading(false);
    }
  }

  const subtotal = cart.reduce((sum, item) => {
    const { price } = getEffectiveUnitPrice(item.unit, item.qty);
    return sum + price * item.qty;
  }, 0);

  const netSubtotal = Math.max(0, subtotal - promoEval.totalPromoDiscount);
  const cashRounded = Math.round(netSubtotal / 100) * 100;
  const grandTotal = payMethod === 'CASH' ? cashRounded : netSubtotal;

  async function handleCheckout() {
    setLoading(true);
    try {
      if (isOffline) {
        if (payMethod !== 'CASH') {
          showToast('Pembayaran non-tunai tidak tersedia saat Offline. Gunakan Tunai.');
          return;
        }
        const received = Number(cashReceived || grandTotal);
        if (received < grandTotal) {
          showToast('Nominal uang diterima kurang dari total tagihan.');
          return;
        }
        const clientTxId = crypto.randomUUID();
        const previewInvoice = `OFF-${Date.now().toString().slice(-6)}`;
        await enqueueOfflineTx({
          clientTxId,
          items: cart.map((i) => ({ unitId: i.unit.id, qty: i.qty })),
          paymentMethod: 'CASH',
          cashReceived: received,
          createdAt: new Date().toISOString(),
          previewInvoice,
          grandTotal,
        });
        const queue = await getOfflineTxQueue();
        setOfflineQueueCount(queue.length);

        setReceiptTx({
          invoiceNumber: `${previewInvoice} (OFFLINE)`,
          createdAt: new Date().toISOString(),
          grandTotal,
          items: cart.map((i, idx) => {
            const { price } = getEffectiveUnitPrice(i.unit, i.qty);
            return {
              id: String(idx),
              product: { name: i.product.name },
              unit: { unitName: i.unit.unitName },
              qty: i.qty,
              unitPrice: price,
              subtotal: price * i.qty,
            };
          }),
          payments: [{ cashReceived: received, cashChange: received - grandTotal }],
        });
        setCart([]);
        setShowPayModal(false);
        setCashReceived('');
        showToast('Transaksi tunai offline disimpan di antrean lokal.');
        return;
      }

      const payload = {
        items: cart.map((i) => ({ unitId: i.unit.id, qty: i.qty })),
        paymentMethod: payMethod,
        cashReceived: payMethod === 'CASH' ? Number(cashReceived || grandTotal) : undefined,
      };
      const res = await apiFetch<{ data: any }>('/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (payMethod === 'QRIS') {
        setPendingQrisTx(res.data);
      } else {
        setReceiptTx(res.data);
        setCart([]);
        setShowPayModal(false);
        setCashReceived('');
        loadInitialData();
      }
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSimulateQrisPaid() {
    if (!pendingQrisTx) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ data: any }>(`/transactions/${pendingQrisTx.id}/simulate-qris-pay`, {
        method: 'POST',
      });
      setPendingQrisTx(null);
      setShowPayModal(false);
      setReceiptTx(res.data);
      setCart([]);
      loadInitialData();
      showToast('Pembayaran QRIS terkonfirmasi lunas.');
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCancelPendingQris() {
    if (!pendingQrisTx) return;
    setLoading(true);
    try {
      await apiFetch(`/transactions/${pendingQrisTx.id}/cancel-pending`, {
        method: 'POST',
      });
      setPendingQrisTx(null);
      setShowPayModal(false);
      loadInitialData();
      showToast('Tagihan QRIS dibatalkan dan stok barang dikembalikan.');
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShift) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ data: any }>(`/shifts/${activeShift.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          actualCash: Number(actualCash || 0),
          cashDenominations: Object.keys(denominations).length > 0 ? denominations : undefined,
          notes: closeNotes,
        }),
      });
      setShiftSummary(res.data.summary);
      setActiveShift(null);
      setDenominations({});
    } catch (err: any) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }

  function updateDenomination(denom: number, count: number) {
    const next = { ...denominations, [String(denom)]: Math.max(0, Math.round(count)) };
    setDenominations(next);
    const total = Object.entries(next).reduce((sum, [k, v]) => sum + Number(k) * Number(v || 0), 0);
    setActualCash(String(total));
  }

  const categoryList = Array.from(new Set(products.map((p) => p.category?.name || 'Lainnya')));

  const filteredProducts = products.filter((p) => {
    const catMatch = selectedCategory === 'ALL' || (p.category?.name || 'Lainnya') === selectedCategory;
    if (!catMatch) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.units.some((u) => u.barcode.toLowerCase().includes(q))
    );
  });

  return (
    <SidebarLayout
      user={user}
      theme="dark"
      title="Terminal Kasir POS"
      subtitle="Lingkungan operasional kasir • Scan barcode atau pilih satuan produk"
      searchValue={search}
      onSearchChange={setSearch}
      onSearchKeyDown={handleBarcodeKeyDown}
      searchInputRef={scanInputRef}
      searchPlaceholder="Scan barcode + Enter atau cari nama produk..."
      headerActions={
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={toggleOfflineDemo}
            className={`btn-tactile text-[11px] px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer ${
              isOffline
                ? 'bg-[#E99A35]/15 text-[#E99A35] border-[#E99A35]/40'
                : 'bg-[#239B69]/15 text-[#239B69] border-[#239B69]/40'
            }`}
          >
            {isOffline ? '● OFFLINE MODE' : '● ONLINE'}
          </button>

          {offlineQueueCount > 0 && !isOffline && (
            <button
              type="button"
              onClick={syncOfflineQueue}
              className="btn-tactile text-[11px] px-2.5 py-1.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold tabular-nums cursor-pointer"
            >
              Sinkronkan ({offlineQueueCount})
            </button>
          )}

          {heldCarts.length > 0 && (
            <button
              type="button"
              onClick={() => recallHeldCart(0)}
              className="btn-tactile text-[11px] px-2.5 py-1.5 rounded-lg bg-[#E99A35]/20 text-[#E99A35] border border-[#E99A35]/40 font-semibold tabular-nums cursor-pointer"
            >
              Panggil Tahan ({heldCarts.length})
            </button>
          )}

          {activeShift && !isOffline && (
            <button
              type="button"
              onClick={() => setShowNoSale(true)}
              className="btn-tactile text-[11px] px-2.5 py-1.5 rounded-lg border border-[#3C3C3C] bg-[#303030] hover:bg-[#383838] text-white font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#E87532]" />
              <span className="hidden sm:inline">Buka Laci</span>
              <span className="pos-kbd-dark">F6</span>
            </button>
          )}

          {activeShift && (
            <button
              type="button"
              onClick={() => {
                setShowCloseShift(true);
                setShiftSummary(null);
              }}
              className="btn-tactile text-[11px] px-3 py-1.5 rounded-lg bg-[#303030] hover:bg-[#3A3A3A] border border-[#3C3C3C] text-white font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#E87532]" /> Tutup Shift
            </button>
          )}
        </div>
      }
    >
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#303030] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs font-medium border border-[#E87532]">
          {toast}
        </div>
      )}

      {/* Loading Shift State */}
      {loadingShift && (
        <div className="py-24 flex flex-col items-center justify-center text-xs text-[#A3A3A3] gap-2.5">
          <div className="w-6 h-6 rounded-full border-2 border-[#3C3C3C] border-t-[#E87532] animate-spin" />
          <span>Memuat sesi kasir...</span>
        </div>
      )}

      {/* Open Shift Card (Dark Theme) */}
      {!loadingShift && !activeShift && !shiftSummary && (
        <div className="py-12 flex items-center justify-center">
          <form onSubmit={handleOpenShift} className="kejora-pos-card p-6 sm:p-7 w-full max-w-md space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#E87532]/15 border border-[#E87532]/40 text-[#E87532] flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">Buka Shift Kasir</h2>
                <p className="text-xs text-[#A3A3A3]">Verifikasi modal awal uang tunai di laci</p>
              </div>
            </div>

            <p className="text-xs text-[#D4D4D4] leading-relaxed bg-[#202020] p-3 rounded-lg border border-[#3C3C3C]">
              Modal tetap laci toko adalah{' '}
              <strong className="text-[#E87532] tabular-nums">{formatRp(standardOpeningCash)}</strong>. Perubahan nominal memerlukan otorisasi PIN Kepala Toko.
            </p>

            {openShiftError && (
              <div className="p-3 rounded-lg bg-[#D94B4B]/15 border border-[#D94B4B]/40 text-[#FF8A8A] text-xs font-medium">
                {openShiftError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#D4D4D4] mb-1.5">Modal Awal Laci (Rp)</label>
              <input
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white text-base font-semibold tabular-nums focus:border-[#E87532] focus:outline-none"
                required
              />
            </div>

            {Number(openingCash || 0) !== standardOpeningCash && (
              <div className="p-3.5 rounded-lg bg-[#E99A35]/10 border border-[#E99A35]/35 space-y-3">
                <div className="text-xs font-semibold text-[#E99A35] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Otorisasi Perbedaan Modal Awal
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#D4D4D4] mb-1">PIN Kepala Toko (6 Digit)</label>
                  <input
                    type="password"
                    maxLength={6}
                    required
                    value={openShiftPin}
                    onChange={(e) => setOpenShiftPin(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 rounded-lg border border-[#3C3C3C] bg-[#202020] text-white tracking-widest font-mono-code font-semibold text-xs focus:border-[#E87532] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#D4D4D4] mb-1">Alasan Perbedaan</label>
                  <input
                    type="text"
                    required
                    value={openShiftReason}
                    onChange={(e) => setOpenShiftReason(e.target.value)}
                    placeholder="Contoh: Penyesuaian pecahan uang kembalian"
                    className="w-full px-3 py-2 rounded-lg border border-[#3C3C3C] bg-[#202020] text-white text-xs focus:border-[#E87532] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-tactile w-full py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-sm disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {loading ? 'Memproses...' : 'Buka Shift Sekarang'}
            </button>
          </form>
        </div>
      )}

      {/* Active POS Workspace (Dark Operational Theme) */}
      {activeShift && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 8 cols: Category Filter & Product Grid */}
          <div className="lg:col-span-8 space-y-3.5">
            {/* Clean Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#E87532] text-white shadow-2xs'
                    : 'bg-[#292929] text-[#A3A3A3] border border-[#3C3C3C] hover:bg-[#303030] hover:text-white'
                }`}
              >
                Semua ({products.length})
              </button>
              {categoryList.map((cat) => {
                const count = products.filter((p) => (p.category?.name || 'Lainnya') === cat).length;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-[#E87532] text-white font-semibold shadow-2xs'
                        : 'bg-[#292929] text-[#A3A3A3] border border-[#3C3C3C] hover:bg-[#303030] hover:text-white'
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded tabular-nums ${
                        active ? 'bg-black/25 text-white' : 'bg-[#202020] text-[#A3A3A3]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Product Grid */}
            {filteredProducts.length === 0 ? (
              <div className="kejora-pos-card p-12 text-center text-xs text-[#A3A3A3]">
                Produk tidak ditemukan untuk kata kunci tersebut.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 max-h-[calc(100vh-190px)] overflow-y-auto pr-1">
                {filteredProducts.map((p) => {
                  const theme = getCategoryTheme(p.category?.name);
                  const lowStock = Number(p.stockQty) <= Number(p.minStock || 5);
                  const baseTier = p.units?.[0]?.priceTiers?.[0];

                  return (
                    <div
                      key={p.id}
                      className="kejora-pos-card kejora-pos-card-hover overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative h-28 bg-[#202020] overflow-hidden border-b border-[#3C3C3C]">
                          <ProductImage
                            sku={p.sku}
                            category={p.category?.name}
                            alt={p.name}
                            className="w-full h-full object-cover opacity-95"
                          />
                          <span
                            className="absolute top-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-2xs"
                            style={{ backgroundColor: theme.bg, color: theme.color }}
                          >
                            {p.category?.name}
                          </span>
                          {baseTier && (
                            <span className="absolute bottom-2 right-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#202020]/90 text-[#E87532] border border-[#E87532]/40 tabular-nums">
                              Grosir ≥{Number(baseTier.minQty)}
                            </span>
                          )}
                        </div>

                        <div className="p-3">
                          <div className="font-medium text-[13px] text-white line-clamp-2 leading-snug min-h-[2.2rem]">
                            {p.name}
                          </div>
                          <div className="flex items-center justify-between mt-1.5 text-[11px] tabular-nums">
                            <span className="font-mono-code text-[10px] text-[#A3A3A3]">{p.sku}</span>
                            <span className={lowStock ? 'text-[#E99A35] font-semibold' : 'text-[#A3A3A3]'}>
                              Stok: {Number(p.stockQty)} {p.baseUnitName}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="px-3 pb-3 space-y-1.5">
                        {p.units.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => addToCart(p, u, 1)}
                            className="btn-tactile w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#303030] hover:bg-[#E87532] text-white border border-[#3C3C3C] hover:border-[#E87532] text-xs transition cursor-pointer group"
                          >
                            <span className="font-semibold uppercase text-[11px] text-[#A3A3A3] group-hover:text-white">
                              + {u.unitName}
                            </span>
                            <span className="font-bold tabular-nums text-white">
                              {formatRp(u.sellPrice)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 4 cols: Dark Operational Order Ticket Panel */}
          <div className="lg:col-span-4 kejora-pos-card flex flex-col justify-between overflow-hidden lg:sticky lg:top-20 max-h-[calc(100vh-130px)]">
            <div className="px-4 py-3 border-b border-[#3C3C3C] flex items-center justify-between bg-[#303030]">
              <div className="font-semibold text-xs text-white flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#E87532]" />
                <span>Keranjang Transaksi ({cart.length})</span>
              </div>
              <button
                type="button"
                onClick={handleHoldCart}
                disabled={cart.length === 0}
                className="btn-tactile text-[11px] font-medium px-2.5 py-1 rounded-md bg-[#292929] border border-[#3C3C3C] text-[#D4D4D4] hover:bg-[#383838] hover:text-white disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5 text-[#E87532]" /> Tahan <span className="pos-kbd-dark">F4</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#3C3C3C] px-4 py-2 min-h-[240px]">
              {cart.length === 0 ? (
                <div className="text-center py-16 text-[#A3A3A3] text-xs space-y-1.5 flex flex-col items-center">
                  <ShoppingBag className="w-7 h-7 text-[#555555]" />
                  <div className="font-medium text-white">Keranjang belanja kosong</div>
                  <div className="text-[11px] text-[#A3A3A3]">Scan barcode atau klik satuan produk di kiri</div>
                </div>
              ) : (
                cart.map((item) => {
                  const { price, isWholesale } = getEffectiveUnitPrice(item.unit, item.qty);
                  return (
                    <div key={item.unit.id} className="py-3 flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs text-white truncate">{item.product.name}</div>
                        <div className="text-[11px] text-[#A3A3A3] flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <span>
                            {formatRp(price)} / {item.unit.unitName}
                          </span>
                          {isWholesale && (
                            <span className="px-1.5 py-0.2 rounded bg-[#239B69]/20 text-[#4ADE80] border border-[#239B69]/40 font-semibold text-[9px]">
                              GROSIR
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateQty(
                              item.unit.id,
                              item.qty - (item.product.isWeighted ? 0.5 : 1),
                              item.product.isWeighted,
                            )
                          }
                          className="w-6 h-6 rounded-md border border-[#3C3C3C] bg-[#303030] hover:bg-[#3C3C3C] text-white flex items-center justify-center cursor-pointer"
                          aria-label="Kurangi jumlah"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          step={item.product.isWeighted ? '0.1' : '1'}
                          min={item.product.isWeighted ? '0.05' : '1'}
                          value={item.qty}
                          onChange={(e) => updateQty(item.unit.id, Number(e.target.value), item.product.isWeighted)}
                          className="w-11 text-center bg-[#202020] border border-[#3C3C3C] text-white rounded-md py-0.5 text-xs font-semibold tabular-nums focus:border-[#E87532] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateQty(
                              item.unit.id,
                              item.qty + (item.product.isWeighted ? 0.5 : 1),
                              item.product.isWeighted,
                            )
                          }
                          className="w-6 h-6 rounded-md border border-[#3C3C3C] bg-[#303030] hover:bg-[#3C3C3C] text-white flex items-center justify-center cursor-pointer"
                          aria-label="Tambah jumlah"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div className="font-semibold text-xs text-white tabular-nums w-20">
                          {formatRp(price * item.qty)}
                        </div>
                        <button
                          type="button"
                          onClick={() => updateQty(item.unit.id, 0, item.product.isWeighted)}
                          className="text-[#A3A3A3] hover:text-[#D94B4B] cursor-pointer"
                          aria-label="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 bg-[#303030] border-t border-[#3C3C3C] space-y-3">
              <div className="flex justify-between text-xs text-[#A3A3A3] tabular-nums">
                <span>Subtotal</span>
                <span className="font-medium text-white">{formatRp(subtotal)}</span>
              </div>

              {promoEval.appliedPromos.map((pr, idx) => (
                <div
                  key={idx}
                  className="flex justify-between text-xs font-medium text-[#4ADE80] bg-[#239B69]/15 px-2.5 py-1.5 rounded-lg border border-[#239B69]/35 tabular-nums"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#4ADE80]" />
                    <span className="truncate">{pr.name}</span>
                  </span>
                  <span className="shrink-0 ml-2">-{formatRp(pr.discountAmount)}</span>
                </div>
              ))}

              <div className="flex justify-between items-baseline pt-2 border-t border-[#3C3C3C]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]">Total Tagihan</span>
                <span className="text-2xl font-bold text-[#E87532] tabular-nums">{formatRp(netSubtotal)}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowPayModal(true);
                  setPendingQrisTx(null);
                }}
                disabled={cart.length === 0}
                className="btn-tactile w-full py-3 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer shadow-sm"
              >
                <span>Proses Pembayaran</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-black/25 font-mono-code">F2</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal (Dark Operational Surface) */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-[#292929] text-white rounded-xl border border-[#3C3C3C] max-w-md w-full p-6 space-y-5 shadow-2xl">
            <h3 className="text-base font-semibold text-white">Penyelesaian Pembayaran</h3>

            {!pendingQrisTx ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'CASH', label: 'Tunai', icon: Banknote },
                    { id: 'QRIS', label: 'QRIS Dinamis', icon: QrCode },
                    { id: 'DEBIT_EDC', label: 'Debit / EDC', icon: CreditCard },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPayMethod(m.id as any)}
                      className={`btn-tactile p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1.5 cursor-pointer ${
                        payMethod === m.id
                          ? 'border-[#E87532] bg-[#E87532]/15 text-white ring-1 ring-inset ring-[#E87532]/40'
                          : 'border-[#3C3C3C] bg-[#303030] text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      <m.icon className={`w-4 h-4 ${payMethod === m.id ? 'text-[#E87532]' : ''}`} />
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 rounded-lg bg-[#202020] border border-[#3C3C3C] space-y-1">
                  <div className="text-xs text-[#A3A3A3]">Total yang harus dibayar</div>
                  <div className="text-2xl font-bold text-[#E87532] tabular-nums">{formatRp(grandTotal)}</div>
                  {payMethod === 'CASH' && cashRounded !== netSubtotal && (
                    <div className="text-[11px] text-[#A3A3A3]">Termasuk pembulatan tunai Rp100</div>
                  )}
                </div>

                {payMethod === 'CASH' && (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-[#D4D4D4]">Nominal Tunai Diterima (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      placeholder={String(grandTotal)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white text-base font-semibold tabular-nums focus:border-[#E87532] focus:outline-none"
                    />
                    <div className="grid grid-cols-4 gap-1.5 text-xs">
                      {[grandTotal, 20000, 50000, 100000].map((amt, idx) => (
                        <button
                          key={`${idx}-${amt}`}
                          type="button"
                          onClick={() => setCashReceived(String(amt))}
                          className="py-1.5 rounded-md border border-[#3C3C3C] bg-[#303030] hover:bg-[#3A3A3A] font-medium text-white tabular-nums cursor-pointer"
                        >
                          {idx === 0 ? 'Uang Pas' : formatRp(amt)}
                        </button>
                      ))}
                    </div>
                    {Number(cashReceived) >= grandTotal && (
                      <div className="text-xs font-semibold text-[#4ADE80] pt-1 tabular-nums">
                        Kembalian: {formatRp(Number(cashReceived) - grandTotal)}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPayModal(false)}
                    className="flex-1 py-2.5 rounded-lg border border-[#3C3C3C] bg-[#303030] hover:bg-[#383838] font-medium text-xs text-[#D4D4D4] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckout}
                    disabled={loading}
                    className="btn-tactile flex-1 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Memproses...' : payMethod === 'QRIS' ? 'Buat Kode QRIS' : 'Konfirmasi Lunas'}
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center space-y-4">
                <div className="p-4 rounded-xl bg-[#202020] border border-[#3C3C3C]">
                  <div className="text-[11px] font-semibold text-[#E87532] uppercase tracking-wider">
                    QRIS Dinamis — Minimarket Kejora
                  </div>
                  <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                    {formatRp(pendingQrisTx.grandTotal)}
                  </div>
                  <div className="mx-auto my-4 w-40 h-40 rounded-xl bg-white p-2 flex items-center justify-center">
                    <QrCode className="w-32 h-32 text-[#202020]" />
                  </div>
                  <div className="text-xs font-mono-code text-[#A3A3A3]">Ref: {pendingQrisTx.invoiceNumber}</div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleSimulateQrisPaid}
                    disabled={loading}
                    className="btn-tactile w-full py-2.5 rounded-lg bg-[#239B69] hover:bg-[#1D8257] text-white font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Simulasikan Pembayaran Lunas
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelPendingQris}
                    disabled={loading}
                    className="btn-tactile w-full py-2 rounded-lg border border-[#D94B4B]/40 bg-[#D94B4B]/10 hover:bg-[#D94B4B]/20 text-[#FF8A8A] font-medium text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Batalkan QRIS &amp; Kembalikan Stok
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Thermal Receipt Preview Modal (Light Paper Receipt inside Dark Backdrop) */}
      {receiptTx && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-[#292929] rounded-xl border border-[#3C3C3C] max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div
              id="thermal-receipt"
              className="font-mono-code text-xs text-[#222222] space-y-2 border border-dashed border-[#D6D3CD] p-4 rounded-lg bg-white tabular-nums"
            >
              <div className="text-center">
                <div className="font-bold text-sm">MINIMARKET KEJORA</div>
                <div className="text-[11px] text-[#777777]">Jl. Kejora Raya No. 18, Bandung</div>
                <div className="border-b border-dashed border-[#D6D3CD] my-2" />
              </div>
              <div className="flex justify-between text-[11px]">
                <span>{receiptTx.invoiceNumber}</span>
                <span>{new Date(receiptTx.createdAt).toLocaleTimeString('id-ID')}</span>
              </div>
              <div className="border-b border-dashed border-[#D6D3CD] my-1" />
              {receiptTx.items?.map((i: any) => (
                <div key={i.id}>
                  <div className="font-medium">{i.product?.name}</div>
                  <div className="flex justify-between text-[#555555] text-[11px]">
                    <span>
                      {Number(i.qty)} {i.unit?.unitName} x {formatRp(i.unitPrice)}
                    </span>
                    <span>{formatRp(i.subtotal)}</span>
                  </div>
                </div>
              ))}
              <div className="border-b border-dashed border-[#D6D3CD] my-1" />
              {Number(receiptTx.discountTotal || 0) > 0 && (
                <div className="flex justify-between text-[11px]">
                  <span>Total Diskon</span>
                  <span>-{formatRp(receiptTx.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL</span>
                <span>{formatRp(receiptTx.grandTotal)}</span>
              </div>
              {receiptTx.payments?.[0]?.cashReceived && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span>Tunai</span>
                    <span>{formatRp(receiptTx.payments[0].cashReceived)}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span>Kembalian</span>
                    <span>{formatRp(receiptTx.payments[0].cashChange || 0)}</span>
                  </div>
                </>
              )}
              <div className="text-center pt-2 text-[11px] text-[#777777]">Terima kasih telah berbelanja!</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-lg border border-[#3C3C3C] bg-[#303030] text-white hover:bg-[#3A3A3A] font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak Struk
              </button>
              <button
                type="button"
                onClick={() => setReceiptTx(null)}
                className="flex-1 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs cursor-pointer"
              >
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Shift (Blind Cash Count) Modal */}
      {showCloseShift && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-[#292929] text-white rounded-xl border border-[#3C3C3C] max-w-md w-full p-6 space-y-4 shadow-2xl">
            {!shiftSummary ? (
              <form onSubmit={handleCloseShift} className="space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-white">Tutup Shift &amp; Rekonsiliasi Kas</h3>
                  <p className="text-xs text-[#A3A3A3] mt-0.5">
                    Hitung uang fisik di laci. Nilai ekspektasi sistem ditampilkan setelah konfirmasi.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4D4] mb-1.5">Kalkulator Pecahan</label>
                  <div className="grid grid-cols-2 gap-1.5 text-xs bg-[#202020] p-3 rounded-lg border border-[#3C3C3C] tabular-nums">
                    {DENOMINATIONS.map((d) => (
                      <div key={d} className="flex items-center justify-between gap-1.5">
                        <span className="font-medium text-[#A3A3A3]">{formatRp(d)}</span>
                        <input
                          type="number"
                          min={0}
                          placeholder="0"
                          value={denominations[String(d)] || ''}
                          onChange={(e) => updateDenomination(d, Number(e.target.value))}
                          className="w-16 px-2 py-1 rounded border border-[#3C3C3C] text-right font-semibold bg-[#292929] text-white focus:border-[#E87532] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4D4] mb-1">Total Uang Tunai Fisik (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={actualCash}
                    onChange={(e) => setActualCash(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white text-base font-bold tabular-nums focus:border-[#E87532] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#D4D4D4] mb-1">Catatan Penutupan</label>
                  <input
                    type="text"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="Opsional..."
                    className="w-full px-3.5 py-2 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white text-xs focus:border-[#E87532] focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCloseShift(false)}
                    className="flex-1 py-2.5 rounded-lg border border-[#3C3C3C] bg-[#303030] font-medium text-xs text-[#D4D4D4] hover:bg-[#3A3A3A] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-tactile flex-1 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    Konfirmasi Tutup Shift
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-[#4ADE80] font-semibold text-base">
                  <CheckCircle2 className="w-5 h-5" /> Rekonsiliasi Shift Selesai
                </div>
                <div className="bg-[#202020] rounded-lg p-4 text-xs space-y-2 border border-[#3C3C3C] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#A3A3A3]">Modal Awal</span>
                    <span className="font-medium text-white">{formatRp(shiftSummary.openingCash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A3A3A3]">Penjualan Tunai</span>
                    <span className="font-medium text-white">{formatRp(shiftSummary.cashSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#A3A3A3]">Penjualan Non-Tunai</span>
                    <span className="font-medium text-white">{formatRp(shiftSummary.nonCashSales)}</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t border-[#3C3C3C] pt-2">
                    <span>Ekspektasi Kas Laci</span>
                    <span>{formatRp(shiftSummary.expectedCash)}</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Fisik Diinput</span>
                    <span>{formatRp(shiftSummary.actualCash)}</span>
                  </div>
                  <div
                    className={`flex justify-between font-bold text-sm pt-1 ${
                      shiftSummary.cashVariance < 0 ? 'text-[#FF8A8A]' : 'text-[#4ADE80]'
                    }`}
                  >
                    <span>Selisih Kas</span>
                    <span>{formatRp(shiftSummary.cashVariance)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowCloseShift(false);
                    setShiftSummary(null);
                  }}
                  className="w-full py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Buka Laci Tanpa Transaksi */}
      {showNoSale && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-2xs flex items-center justify-center p-4">
          <form onSubmit={handleNoSaleSubmit} className="bg-[#292929] text-white rounded-xl border border-[#3C3C3C] max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-semibold text-white">Buka Laci Tanpa Transaksi</h3>
              <p className="text-xs text-[#A3A3A3] mt-0.5">Memerlukan PIN Kepala Toko dan dicatat ke Audit Log.</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D4D4] mb-1">PIN Kepala Toko (6 Digit)</label>
              <input
                type="password"
                maxLength={6}
                required
                value={noSalePin}
                onChange={(e) => setNoSalePin(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white tracking-widest font-mono-code font-semibold text-sm focus:border-[#E87532] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#D4D4D4] mb-1">Alasan</label>
              <input
                type="text"
                required
                value={noSaleReason}
                onChange={(e) => setNoSaleReason(e.target.value)}
                placeholder="Contoh: Tukar uang pecahan"
                className="w-full px-3.5 py-2 rounded-lg bg-[#202020] border border-[#3C3C3C] text-white text-xs focus:border-[#E87532] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNoSale(false)}
                className="flex-1 py-2 rounded-lg border border-[#3C3C3C] bg-[#303030] text-xs font-medium text-[#D4D4D4] hover:bg-[#3A3A3A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={loading}
                className="btn-tactile flex-1 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Buka Laci
              </button>
            </div>
          </form>
        </div>
      )}
    </SidebarLayout>
  );
}
