'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Printer, Edit3, Tag, LayoutGrid, List, Package, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { apiFetch, formatRp, getStoredUser } from '@/lib/api';
import { SidebarLayout } from '@/components/SidebarLayout';
import { ProductImage } from '@/components/ProductImage';
import { getCategoryTheme } from '@/lib/product-media';

export default function ProductsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [labelProduct, setLabelProduct] = useState<any>(null);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editMinStock, setEditMinStock] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [form, setForm] = useState({
    categoryId: '',
    sku: '',
    name: '',
    baseUnitName: 'pcs',
    baseBarcode: '',
    costPrice: '',
    sellPrice: '',
    minStock: '5',
    trackExpiry: true,
    isWeighted: false,
    wholesaleMinQty: '',
    wholesalePrice: '',
    extraUnitName: '',
    extraBarcode: '',
    extraConv: '',
    extraPrice: '',
  });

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
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch<{ data: any[] }>('/products'),
        apiFetch<{ data: any[] }>('/products/categories'),
      ]);
      setProducts(pRes.data || []);
      setCategories(cRes.data || []);
      if (cRes.data?.[0] && !form.categoryId) {
        setForm((prev) => ({ ...prev, categoryId: cRes.data[0].id }));
      }
    } catch (err: any) {
      setErrMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    try {
      const payload: any = {
        categoryId: form.categoryId,
        sku: form.sku.trim(),
        name: form.name.trim(),
        baseUnitName: form.baseUnitName.trim(),
        baseBarcode: form.baseBarcode.trim(),
        costPrice: Number(form.costPrice),
        sellPrice: Number(form.sellPrice),
        minStock: Number(form.minStock || 5),
        trackExpiry: form.trackExpiry,
        isWeighted: form.isWeighted,
      };
      if (form.wholesaleMinQty && form.wholesalePrice) {
        payload.wholesaleMinQty = Number(form.wholesaleMinQty);
        payload.wholesalePrice = Number(form.wholesalePrice);
      }
      if (form.extraUnitName && form.extraBarcode && form.extraConv && form.extraPrice) {
        payload.extraUnits = [
          {
            unitName: form.extraUnitName.trim(),
            barcode: form.extraBarcode.trim(),
            conversionQty: Number(form.extraConv),
            sellPrice: Number(form.extraPrice),
          },
        ];
      }

      await apiFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
      setShowAdd(false);
      setMsg('Produk baru berhasil ditambahkan ke katalog. Lanjutkan pencatatan stok awal di menu Inventaris & FEFO.');
      setForm((prev) => ({
        ...prev,
        sku: '',
        name: '',
        baseBarcode: '',
        costPrice: '',
        sellPrice: '',
        wholesaleMinQty: '',
        wholesalePrice: '',
        extraUnitName: '',
        extraBarcode: '',
        extraConv: '',
        extraPrice: '',
      }));
      loadData();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  async function handleUpdatePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!editProduct) return;
    setMsg('');
    setErrMsg('');
    try {
      await apiFetch(`/products/${editProduct.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ sellPrice: Number(editPrice), minStock: Number(editMinStock) }),
      });
      setEditProduct(null);
      setMsg(`Harga & batas stok minimum untuk "${editProduct.name}" berhasil diperbarui (tercatat di Audit Log).`);
      loadData();
    } catch (err: any) {
      setErrMsg(err.message);
    }
  }

  const filtered = products.filter((p) => {
    const catOk = selectedCat === 'ALL' || p.category?.name === selectedCat;
    if (!catOk) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const matchUnitBarcode = p.units?.some((u: any) => u.barcode?.toLowerCase().includes(q));
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || matchUnitBarcode;
  });

  const lowStockCount = products.filter((p) => Number(p.stockQty) <= Number(p.minStock)).length;

  return (
    <SidebarLayout
      user={user}
      theme="light"
      title="Katalog Produk & Multi-Satuan"
      subtitle="Kelola SKU, satuan dasar & turunan, harga grosir bertingkat, dan label harga rak"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nama produk, SKU, atau barcode..."
      headerActions={
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center bg-[#F7F7F5] p-0.5 rounded-lg border border-[#E7E5E1]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'table' ? 'bg-white text-[#222222] shadow-2xs' : 'text-[#777777] hover:text-[#222222]'
              }`}
              title="Tampilan Tabel"
            >
              <List className="w-3.5 h-3.5" /> Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'grid' ? 'bg-white text-[#222222] shadow-2xs' : 'text-[#777777] hover:text-[#222222]'
              }`}
              title="Tampilan Grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kartu
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrMsg('');
              setShowAdd(true);
            }}
            className="btn-tactile px-3.5 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Produk
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Summary Strip & Category Filter Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-[#E7E5E1]">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setSelectedCat('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                selectedCat === 'ALL'
                  ? 'bg-[#E87532] text-white'
                  : 'bg-[#F7F7F5] text-[#555555] hover:bg-[#EFECE6] border border-[#E7E5E1]'
              }`}
            >
              Semua ({products.length})
            </button>
            {categories.map((c) => {
              const count = products.filter((p) => p.category?.name === c.name).length;
              const active = selectedCat === c.name;
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setSelectedCat(c.name)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#E87532] text-white'
                      : 'bg-[#F7F7F5] text-[#555555] hover:bg-[#EFECE6] border border-[#E7E5E1]'
                  }`}
                >
                  <span>{c.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-md tabular-nums ${
                      active ? 'bg-black/20 text-white' : 'bg-[#E7E5E1] text-[#555555]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <span className="text-[#777777]">
              Menampilkan <strong className="text-[#222222] tabular-nums">{filtered.length}</strong> SKU
            </span>
            {lowStockCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E99A35]/15 border border-[#E99A35]/30 text-[#B45309] font-semibold tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5 text-[#E99A35]" /> {lowStockCount} Stok Menipis
              </span>
            )}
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
        {errMsg && !showAdd && !editProduct && (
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

        {/* Loading / Empty State */}
        {loading ? (
          <div className="kejora-card p-12 text-center text-xs text-[#777777]">Memuat data katalog produk...</div>
        ) : filtered.length === 0 ? (
          <div className="kejora-card p-12 text-center space-y-2">
            <Package className="w-8 h-8 text-[#777777] mx-auto" />
            <div className="text-sm font-semibold text-[#222222]">Tidak ada produk yang cocok</div>
            <div className="text-xs text-[#777777]">Coba ubah kata kunci pencarian atau pilih kategori lain.</div>
          </div>
        ) : viewMode === 'table' ? (
          /* Enterprise Data Table View */
          <div className="kejora-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F7F7F5] text-[#777777] uppercase text-[11px] font-semibold border-b border-[#E7E5E1]">
                  <tr>
                    <th className="px-4 py-3">Produk &amp; SKU</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Satuan &amp; Barcode</th>
                    <th className="px-4 py-3 text-right">HPP Modal</th>
                    <th className="px-4 py-3 text-right">Harga Jual &amp; Grosir</th>
                    <th className="px-4 py-3 text-right">Stok Aktif</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E1] bg-white">
                  {filtered.map((p) => {
                    const theme = getCategoryTheme(p.category?.name);
                    const lowStock = Number(p.stockQty) <= Number(p.minStock);

                    return (
                      <tr key={p.id} className="hover:bg-[#F7F7F5] transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#E7E5E1] bg-[#F7F7F5] shrink-0">
                              <ProductImage
                                sku={p.sku}
                                category={p.category?.name}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div>
                              <div className="font-semibold text-[#222222] text-[13px]">{p.name}</div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="font-mono-code text-[11px] text-[#777777]">{p.sku}</span>
                                {p.trackExpiry && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#FFF3E9] text-[#C65B25] border border-[#E87532]/25">
                                    FEFO
                                  </span>
                                )}
                                {p.isWeighted && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#4285D4]/10 text-[#1E5FA8] border border-[#4285D4]/25">
                                    Timbangan
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className="inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-md"
                            style={{ backgroundColor: theme.bg, color: theme.color }}
                          >
                            {p.category?.name}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {p.units?.map((u: any) => (
                              <div key={u.id} className="flex items-center gap-1.5 text-[11px]">
                                <span className="font-semibold uppercase text-[#222222] bg-[#F7F7F5] px-1.5 py-0.2 rounded border border-[#E7E5E1]">
                                  {u.unitName}
                                </span>
                                <span className="text-[#777777]">×{Number(u.conversionQty)}</span>
                                <span className="font-mono-code text-[#777777]">{u.barcode}</span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right tabular-nums text-[#777777] font-medium">
                          {p.costPrice != null ? formatRp(p.costPrice) : '-'}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="space-y-1">
                            {p.units?.map((u: any) => (
                              <div key={u.id} className="tabular-nums">
                                <span className="text-[11px] text-[#777777] mr-1 uppercase">{u.unitName}:</span>
                                <span className="font-bold text-[#222222]">{formatRp(u.sellPrice)}</span>
                              </div>
                            ))}
                            {p.units?.flatMap((u: any) =>
                              (u.priceTiers || []).map((t: any) => (
                                <div
                                  key={t.id}
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1A7A52] bg-[#239B69]/10 border border-[#239B69]/25 px-2 py-0.5 rounded-md tabular-nums"
                                >
                                  <Tag className="w-2.5 h-2.5" /> Grosir ≥{Number(t.minQty)} {u.unitName}: {formatRp(t.unitPrice)}
                                </div>
                              )),
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right tabular-nums">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold ${
                              lowStock
                                ? 'bg-[#D94B4B]/10 text-[#D94B4B] border border-[#D94B4B]/30'
                                : 'bg-[#F7F7F5] text-[#222222] border border-[#E7E5E1]'
                            }`}
                          >
                            {Number(p.stockQty)} {p.baseUnitName}
                          </span>
                          <div className="text-[10px] text-[#777777] mt-0.5">Min: {Number(p.minStock)}</div>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setErrMsg('');
                                setEditProduct(p);
                                setEditPrice(String(Number(p.sellPrice)));
                                setEditMinStock(String(Number(p.minStock)));
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] text-[#222222] border border-[#E7E5E1] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#E87532]" /> Harga
                            </button>
                            <button
                              type="button"
                              onClick={() => setLabelProduct(p)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#222222] hover:bg-[#333333] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" /> Label
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Visual Product Card Grid View */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((p) => {
              const theme = getCategoryTheme(p.category?.name);
              const lowStock = Number(p.stockQty) <= Number(p.minStock);

              return (
                <div key={p.id} className="kejora-card kejora-card-hover overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="relative h-36 bg-[#F7F7F5] border-b border-[#E7E5E1]">
                      <ProductImage
                        sku={p.sku}
                        category={p.category?.name}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                      <span
                        className="absolute top-2.5 left-2.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-md shadow-2xs"
                        style={{ backgroundColor: theme.bg, color: theme.color }}
                      >
                        {p.category?.name}
                      </span>
                      <span
                        className={`absolute top-2.5 right-2.5 text-[10px] font-bold px-2.5 py-0.5 rounded-md tabular-nums shadow-2xs ${
                          lowStock ? 'bg-[#D94B4B] text-white' : 'bg-white/95 text-[#222222] border border-[#E7E5E1]'
                        }`}
                      >
                        Stok: {Number(p.stockQty)} {p.baseUnitName}
                      </span>
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-mono-code text-[#777777]">
                        <span>{p.sku}</span>
                        {p.trackExpiry && <span className="text-[#C65B25] font-sans font-semibold text-[10px]">● FEFO</span>}
                      </div>
                      <h3 className="font-semibold text-sm text-[#222222] leading-snug">{p.name}</h3>

                      <div className="space-y-1 pt-1">
                        {p.units?.map((u: any) => (
                          <div
                            key={u.id}
                            className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] border border-[#E7E5E1] tabular-nums"
                          >
                            <span className="font-semibold uppercase text-[#555555]">
                              {u.unitName} <span className="text-[10px] font-normal text-[#777777]">(isi {Number(u.conversionQty)})</span>
                            </span>
                            <span className="font-bold text-[#E87532]">{formatRp(u.sellPrice)}</span>
                          </div>
                        ))}
                      </div>

                      {p.units?.flatMap((u: any) =>
                        (u.priceTiers || []).map((t: any) => (
                          <div
                            key={t.id}
                            className="text-[11px] font-semibold text-[#1A7A52] bg-[#239B69]/10 border border-[#239B69]/25 px-2.5 py-1 rounded-lg flex items-center gap-1.5 tabular-nums"
                          >
                            <Tag className="w-3 h-3 shrink-0" /> Grosir ≥ {Number(t.minQty)} {u.unitName}: {formatRp(t.unitPrice)}
                          </div>
                        )),
                      )}
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2.5 flex items-center gap-2 border-t border-[#E7E5E1]">
                    <button
                      type="button"
                      onClick={() => {
                        setErrMsg('');
                        setEditProduct(p);
                        setEditPrice(String(Number(p.sellPrice)));
                        setEditMinStock(String(Number(p.minStock)));
                      }}
                      className="btn-tactile flex-1 py-2 rounded-lg bg-[#F7F7F5] hover:bg-[#FFF3E9] text-xs font-semibold text-[#222222] hover:text-[#C65B25] border border-[#E7E5E1] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#E87532]" /> Edit Harga
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabelProduct(p)}
                      className="btn-tactile flex-1 py-2 rounded-lg bg-[#222222] hover:bg-[#333333] text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Label Rak
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Tambah Produk */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-[#E7E5E1] max-w-xl w-full p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-center justify-between border-b border-[#E7E5E1] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#222222]">Tambah Produk Minimarket</h3>
                <p className="text-xs text-[#777777]">Daftarkan SKU baru beserta multi-satuan dan tier harga grosir.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 rounded-lg text-[#777777] hover:text-[#222222] hover:bg-[#F7F7F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errMsg && (
              <div className="p-3 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Kategori</label>
                <select
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] bg-white text-[#222222] focus:outline-none focus:border-[#E87532]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Kode SKU</label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="KJR-MNM-015"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] font-mono-code text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#222222] mb-1">Nama Produk Lengkap</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: Kopi Kapal Api Special Mix 10x25g"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Satuan Dasar</label>
                <input
                  required
                  value={form.baseUnitName}
                  onChange={(e) => setForm({ ...form, baseUnitName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Barcode Satuan Dasar</label>
                <input
                  required
                  value={form.baseBarcode}
                  onChange={(e) => setForm({ ...form, baseBarcode: e.target.value })}
                  placeholder="8996001600999"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] font-mono-code text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">HPP Modal Awal (Rp)</label>
                <input
                  required
                  type="number"
                  min="0"
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Harga Jual Normal (Rp)</label>
                <input
                  required
                  type="number"
                  min="0"
                  value={form.sellPrice}
                  onChange={(e) => setForm({ ...form, sellPrice: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Grosir Min. Qty (Opsional)</label>
                <input
                  type="number"
                  min="2"
                  value={form.wholesaleMinQty}
                  onChange={(e) => setForm({ ...form, wholesaleMinQty: e.target.value })}
                  placeholder="Misal: 6"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Harga Grosir / pcs (Opsional)</label>
                <input
                  type="number"
                  min="0"
                  value={form.wholesalePrice}
                  onChange={(e) => setForm({ ...form, wholesalePrice: e.target.value })}
                  placeholder="Misal: 3200"
                  className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tabular-nums text-[#222222] focus:outline-none focus:border-[#E87532]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[#222222]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.trackExpiry}
                  onChange={(e) => setForm({ ...form, trackExpiry: e.target.checked })}
                  className="rounded border-[#E7E5E1] text-[#E87532] focus:ring-[#E87532]"
                />
                <span>Wajib Pantau Kadaluarsa (FEFO)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isWeighted}
                  onChange={(e) => setForm({ ...form, isWeighted: e.target.checked })}
                  className="rounded border-[#E7E5E1] text-[#E87532] focus:ring-[#E87532]"
                />
                <span>Produk Curah / Timbangan (Izinkan Qty Desimal)</span>
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E7E5E1] space-y-2.5 text-xs">
              <div className="font-semibold text-[#222222]">Satuan Turunan Tambahan (Opsional: Dus / Pack / Renceng)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  placeholder="Satuan (dus)"
                  value={form.extraUnitName}
                  onChange={(e) => setForm({ ...form, extraUnitName: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-[#E7E5E1] bg-white text-[#222222]"
                />
                <input
                  placeholder="Barcode Dus"
                  value={form.extraBarcode}
                  onChange={(e) => setForm({ ...form, extraBarcode: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-[#E7E5E1] bg-white font-mono-code text-[#222222]"
                />
                <input
                  type="number"
                  min="2"
                  placeholder="Isi (24)"
                  value={form.extraConv}
                  onChange={(e) => setForm({ ...form, extraConv: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-[#E7E5E1] bg-white tabular-nums text-[#222222]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Harga Dus"
                  value={form.extraPrice}
                  onChange={(e) => setForm({ ...form, extraPrice: e.target.value })}
                  className="px-2.5 py-2 rounded-lg border border-[#E7E5E1] bg-white tabular-nums text-[#222222]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E7E5E1]">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-lg border border-[#E7E5E1] text-[#777777] hover:bg-[#F7F7F5] font-semibold text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Edit Harga */}
      {editProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleUpdatePrice} className="bg-white rounded-xl border border-[#E7E5E1] max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7E5E1] pb-3">
              <h3 className="text-sm font-bold text-[#222222]">Edit Harga &amp; Stok Minimum</h3>
              <button
                type="button"
                onClick={() => setEditProduct(null)}
                className="p-1 rounded-lg text-[#777777] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-[#777777] bg-[#F7F7F5] p-2.5 rounded-lg border border-[#E7E5E1]">
              <div className="font-semibold text-[#222222]">{editProduct.name}</div>
              <div className="font-mono-code text-[11px] text-[#777777] mt-0.5">SKU: {editProduct.sku}</div>
            </div>

            {errMsg && (
              <div className="p-2.5 rounded-lg bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-semibold">
                {errMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Harga Jual Dasar (Rp)</label>
              <input
                type="number"
                min="0"
                required
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] font-bold tabular-nums text-sm text-[#222222] focus:outline-none focus:border-[#E87532]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">Batas Peringatan Stok Minimum ({editProduct.baseUnitName})</label>
              <input
                type="number"
                min="0"
                required
                value={editMinStock}
                onChange={(e) => setEditMinStock(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E7E5E1] tabular-nums text-sm text-[#222222] focus:outline-none focus:border-[#E87532]"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditProduct(null)}
                className="flex-1 py-2 rounded-lg border border-[#E7E5E1] text-[#777777] hover:bg-[#F7F7F5] text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white text-xs font-semibold cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cetak Label Rak */}
      {labelProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E7E5E1] max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#222222]">Pratinjau Label Harga Rak</h3>
              <button
                type="button"
                onClick={() => setLabelProduct(null)}
                className="p-1 rounded-lg text-[#777777] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              id="thermal-receipt"
              className="border-2 border-[#222222] rounded-xl p-4 text-center space-y-1.5 bg-[#FFF3E9]/50"
            >
              <div className="text-[10px] font-bold tracking-widest uppercase text-[#C65B25]">
                KEJORAMART — LABEL HARGA RAK
              </div>
              <div className="font-bold text-sm text-[#222222]">{labelProduct.name}</div>
              <div className="text-3xl font-extrabold text-[#222222] py-1 tabular-nums">
                {formatRp(labelProduct.sellPrice)}
              </div>
              <div className="text-xs text-[#777777]">
                per {labelProduct.baseUnitName} • SKU: <span className="font-mono-code">{labelProduct.sku}</span>
              </div>
              <div className="font-mono-code text-xs tracking-widest pt-2 border-t border-dashed border-[#777777] text-[#222222]">
                ||||| {labelProduct.units?.[0]?.barcode} |||||
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak Label
              </button>
              <button
                type="button"
                onClick={() => setLabelProduct(null)}
                className="flex-1 py-2.5 rounded-lg border border-[#E7E5E1] text-[#777777] hover:bg-[#F7F7F5] font-semibold text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
