'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Tag, Plus, AlertTriangle, CheckCircle2, X, ShieldCheck } from 'lucide-react';
import { apiFetch, getStoredUser } from '@/lib/api';
import { SidebarLayout } from '@/components/SidebarLayout';

const PROMO_TYPE_LABELS: Record<string, { label: string; badgeClass: string }> = {
  PERCENT_DISCOUNT: {
    label: 'Diskon %',
    badgeClass: 'bg-[#FFF3E9] text-[#C65B25] border-[#E87532]/30',
  },
  FIXED_DISCOUNT: {
    label: 'Potongan Rp',
    badgeClass: 'bg-[#4285D4]/10 text-[#1E5FA8] border-[#4285D4]/30',
  },
  BUY_X_GET_Y: {
    label: 'Beli X Gratis Y',
    badgeClass: 'bg-[#239B69]/10 text-[#1A7A52] border-[#239B69]/30',
  },
  TEBUS_MURAH: {
    label: 'Tebus Murah',
    badgeClass: 'bg-[#E99A35]/15 text-[#B45309] border-[#E99A35]/35',
  },
};

export default function PromotionsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [promos, setPromos] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [warning, setWarning] = useState('');

  const [name, setName] = useState('');
  const [type, setType] = useState<'PERCENT_DISCOUNT' | 'FIXED_DISCOUNT' | 'BUY_X_GET_Y' | 'TEBUS_MURAH'>('PERCENT_DISCOUNT');
  const [productId, setProductId] = useState('');
  const [value1, setValue1] = useState('10');
  const [value2, setValue2] = useState('1');
  const [allowOnWholesale, setAllowOnWholesale] = useState(false);

  useEffect(() => {
    const u = getStoredUser();
    if (!u || u.role === 'CASHIER') {
      router.push('/');
      return;
    }
    setUser(u);
    loadData();
  }, [router]);

  async function loadData() {
    try {
      const [prRes, prodRes] = await Promise.all([
        apiFetch<{ data: any[] }>('/promotions'),
        apiFetch<{ data: any[] }>('/products'),
      ]);
      setPromos(prRes.data || []);
      setProducts(prodRes.data || []);
      if (prodRes.data?.[0] && !productId) setProductId(prodRes.data[0].id);
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    setWarning('');
    try {
      let rulesJson: Record<string, any> = {};
      if (type === 'PERCENT_DISCOUNT') rulesJson = { productId, percent: Number(value1) };
      if (type === 'FIXED_DISCOUNT') rulesJson = { productId, amount: Number(value1) };
      if (type === 'BUY_X_GET_Y') rulesJson = { productId, buyQty: Number(value1), freeQty: Number(value2) };
      if (type === 'TEBUS_MURAH')
        rulesJson = { targetProductId: productId, minSpend: Number(value1), specialPrice: Number(value2), maxQty: 1 };

      const startAt = new Date();
      const endAt = new Date();
      endAt.setDate(endAt.getDate() + 30);

      const res = await apiFetch<{ data: { marginWarning?: string } }>('/promotions', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          type,
          rulesJson,
          allowOnWholesale,
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
        }),
      });
      if (res.data?.marginWarning) setWarning(res.data.marginWarning);
      setMsg('Aturan promosi baru berhasil dibuat dan langsung aktif pada layar kasir POS.');
      setName('');
      loadData();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  async function handleToggle(id: string) {
    try {
      await apiFetch(`/promotions/${id}/toggle`, { method: 'PATCH' });
      loadData();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  function formatPromoSummary(pr: any): string {
    const r = pr.rulesJson || {};
    const targetId = r.productId || r.targetProductId;
    const prodName = products.find((p) => p.id === targetId)?.name || 'Produk Terpilih';

    if (pr.type === 'BUY_X_GET_Y') {
      return `Beli ${r.buyQty} Gratis ${r.freeQty} untuk ${prodName}`;
    }
    if (pr.type === 'TEBUS_MURAH') {
      return `Min. belanja Rp ${Number(r.minSpend || 0).toLocaleString('id-ID')} → Tebus ${prodName} seharga Rp ${Number(
        r.specialPrice || 0,
      ).toLocaleString('id-ID')} (maks. ${r.maxQty || 1})`;
    }
    if (pr.type === 'PERCENT_DISCOUNT') {
      return `Diskon ${r.percent}% untuk ${prodName}`;
    }
    if (pr.type === 'FIXED_DISCOUNT') {
      return `Potongan Rp ${Number(r.amount || 0).toLocaleString('id-ID')} per item untuk ${prodName}`;
    }
    return `Promo berlaku untuk ${prodName}`;
  }

  const activeCount = promos.filter((p) => p.isActive).length;

  return (
    <SidebarLayout
      user={user}
      theme="light"
      title="Engine Promosi & Aturan Diskon"
      subtitle="Konfigurasi diskon persentase, potongan harga, bundling Beli X Gratis Y, dan Tebus Murah"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Rule Builder Form */}
        <div className="lg:col-span-5">
          <form onSubmit={handleCreate} className="kejora-card p-6 space-y-4">
            <div className="border-b border-[#E7E5E1] pb-3">
              <h2 className="font-bold text-base text-[#222222] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#E87532]" /> Buat Skema Promosi Baru
              </h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Dilengkapi Margin Floor Guard otomatis untuk mendeteksi harga promo di bawah HPP.
              </p>
            </div>

            {warning && (
              <div className="p-3 rounded-lg bg-[#E99A35]/15 border border-[#E99A35]/35 text-[#B45309] text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E99A35] shrink-0 mt-0.5" />
                <span>{warning}</span>
              </div>
            )}
            {msg && (
              <div className="p-3 rounded-lg bg-[#239B69]/10 border border-[#239B69]/30 text-[#1A7A52] text-xs font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#239B69] shrink-0" />
                  <span>{msg}</span>
                </div>
                <button type="button" onClick={() => setMsg('')} className="text-[#1A7A52] cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {errMsg && (
              <div className="p-3 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#D94B4B] shrink-0" />
                  <span>{errMsg}</span>
                </div>
                <button type="button" onClick={() => setErrMsg('')} className="text-[#D94B4B] cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Nama Kampanye Promo</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Misal: Promo Akhir Pekan Minyak Goreng"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-xs text-[#222222] focus:outline-none focus:border-[#E87532]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Tipe Skema Promo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] bg-white text-xs text-[#222222] focus:outline-none focus:border-[#E87532]"
              >
                <option value="PERCENT_DISCOUNT">Diskon Persentase (1% - 100%)</option>
                <option value="FIXED_DISCOUNT">Potongan Nominal Tetap (Rp)</option>
                <option value="BUY_X_GET_Y">Beli X Gratis Y (Bundling)</option>
                <option value="TEBUS_MURAH">Tebus Murah (Minimum Belanja Keranjang)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Produk Target</label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] bg-white text-xs text-[#222222] focus:outline-none focus:border-[#E87532]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#222222] mb-1">
                  {type === 'PERCENT_DISCOUNT'
                    ? 'Persentase Diskon (%)'
                    : type === 'FIXED_DISCOUNT'
                    ? 'Potongan per Item (Rp)'
                    : type === 'BUY_X_GET_Y'
                    ? 'Syarat Beli (Qty X)'
                    : 'Min. Belanja Struk (Rp)'}
                </label>
                <input
                  type="number"
                  min={type === 'PERCENT_DISCOUNT' ? '1' : '0'}
                  max={type === 'PERCENT_DISCOUNT' ? '100' : undefined}
                  required
                  value={value1}
                  onChange={(e) => setValue1(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-xs font-bold tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              {(type === 'BUY_X_GET_Y' || type === 'TEBUS_MURAH') && (
                <div>
                  <label className="block text-xs font-semibold text-[#222222] mb-1">
                    {type === 'BUY_X_GET_Y' ? 'Gratis Item (Qty Y)' : 'Harga Tebus Spesial (Rp)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={value2}
                    onChange={(e) => setValue2(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E1] text-xs font-bold tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                  />
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1] space-y-1.5">
              <label className="flex items-start gap-2.5 text-xs text-[#222222] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOnWholesale}
                  onChange={(e) => setAllowOnWholesale(e.target.checked)}
                  className="mt-0.5 rounded border-[#E7E5E1] text-[#E87532] focus:ring-[#E87532]"
                />
                <div>
                  <div className="font-semibold text-[#222222]">Izinkan Digabung dengan Harga Grosir</div>
                  <div className="text-[11px] text-[#777777]">
                    Jika tidak dicentang, sistem otomatis menerapkan prinsip <em>Best Deal Wins</em> bagi pelanggan.
                  </div>
                </div>
              </label>
            </div>

            <button
              type="submit"
              className="btn-tactile w-full py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs shadow-2xs cursor-pointer"
            >
              Simpan &amp; Aktifkan Promo
            </button>
          </form>
        </div>

        {/* Right: Active Promo List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-[#E7E5E1]">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#E87532]" />
              <h2 className="font-bold text-base text-[#222222]">Daftar Aturan Promosi Terdaftar</h2>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#239B69]/10 text-[#1A7A52] border border-[#239B69]/25 font-semibold tabular-nums">
                <ShieldCheck className="w-3.5 h-3.5" /> {activeCount} Aktif
              </span>
              <span className="text-[#777777] tabular-nums">Total {promos.length}</span>
            </div>
          </div>

          {promos.length === 0 ? (
            <div className="kejora-card p-10 text-center text-xs text-[#777777]">
              Belum ada aturan promosi yang terdaftar.
            </div>
          ) : (
            <div className="space-y-2.5">
              {promos.map((pr) => {
                const meta = PROMO_TYPE_LABELS[pr.type] || {
                  label: pr.type,
                  badgeClass: 'bg-[#F7F7F5] text-[#555555] border-[#E7E5E1]',
                };
                return (
                  <div
                    key={pr.id}
                    className={`kejora-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-opacity ${
                      pr.isActive ? '' : 'opacity-65 bg-[#F7F7F5]/60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#222222]">{pr.name}</span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        {pr.allowOnWholesale && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#F7F7F5] text-[#555555] border border-[#E7E5E1]">
                            Stack Grosir
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#555555] font-medium">{formatPromoSummary(pr)}</div>
                      <div className="text-[11px] text-[#777777] tabular-nums">
                        Periode: {new Date(pr.startAt).toLocaleDateString('id-ID')} s/d{' '}
                        {new Date(pr.endAt).toLocaleDateString('id-ID')} • Prioritas #{pr.priority}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggle(pr.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          pr.isActive
                            ? 'bg-[#239B69]/10 text-[#1A7A52] border-[#239B69]/30 hover:bg-[#239B69]/20'
                            : 'bg-[#F7F7F5] text-[#777777] border-[#E7E5E1] hover:bg-[#EFECE6]'
                        }`}
                      >
                        {pr.isActive ? '● Aktif (Klik Nonaktifkan)' : '○ Nonaktif (Klik Aktifkan)'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}
