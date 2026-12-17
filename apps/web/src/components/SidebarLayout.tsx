'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutGrid,
  ShoppingBasket,
  Package,
  Boxes,
  Sparkles,
  BarChart3,
  Search,
  Bell,
  LogOut,
  Store,
  AlertTriangle,
  Clock,
  X,
  Menu,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch, clearAuthSession } from '@/lib/api';

export interface SidebarLayoutProps {
  user: { id?: string; name: string; role: string } | null;
  title: string;
  subtitle?: string;
  theme?: 'light' | 'dark';
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  onSearchKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  searchPlaceholder?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

interface NotifItem {
  id: string;
  type: 'low_stock' | 'expiry';
  title: string;
  detail: string;
  href: string;
}

interface NavGroup {
  section: string;
  items: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: string[];
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: 'Operasional',
    items: [
      { href: '/dashboard', label: 'Ringkasan Toko', icon: LayoutGrid, roles: ['SUPERVISOR', 'OWNER'] },
      { href: '/pos', label: 'Terminal Kasir', icon: ShoppingBasket, roles: ['CASHIER', 'SUPERVISOR', 'OWNER'] },
    ],
  },
  {
    section: 'Katalog & Inventaris',
    items: [
      { href: '/products', label: 'Katalog Produk', icon: Package, roles: ['SUPERVISOR', 'OWNER'] },
      { href: '/inventory', label: 'Stok & Kadaluarsa', icon: Boxes, roles: ['SUPERVISOR', 'OWNER'] },
      { href: '/promotions', label: 'Program Promo', icon: Sparkles, roles: ['SUPERVISOR', 'OWNER'] },
    ],
  },
  {
    section: 'Analitik & Audit',
    items: [
      { href: '/reports', label: 'Laporan Penjualan', icon: BarChart3, roles: ['SUPERVISOR', 'OWNER'] },
    ],
  },
];

// Extracted outside SidebarLayout to prevent unmount/remount on search input changes
function SidebarContent({
  user,
  pathname,
  roleLabel,
  isDark,
  onNavigate,
  onLogout,
}: {
  user: { name: string; role: string } | null;
  pathname: string;
  roleLabel: string;
  isDark: boolean;
  onNavigate: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        {/* Brand Identity */}
        <Link
          href={user?.role === 'CASHIER' ? '/pos' : '/dashboard'}
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-2 py-1"
        >
          <div className="w-8 h-8 rounded-lg bg-[#E87532] text-white flex items-center justify-center shadow-xs">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <div
              className={`text-sm font-bold tracking-tight leading-none ${
                isDark ? 'text-white' : 'text-[#222222]'
              }`}
            >
              Kasir Kejora
            </div>
            <div className={`text-[11px] font-medium mt-0.5 ${isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'}`}>
              Modern Retail POS
            </div>
          </div>
        </Link>

        {/* Grouped Navigation */}
        <div className="space-y-5">
          {NAV_GROUPS.map((group) => {
            const visible = group.items.filter((i) => !user?.role || i.roles.includes(user.role));
            if (visible.length === 0) return null;
            return (
              <div key={group.section} className="space-y-1.5">
                <div
                  className={`px-2.5 text-[10px] font-semibold uppercase tracking-wider ${
                    isDark ? 'text-[#777777]' : 'text-[#777777]'
                  }`}
                >
                  {group.section}
                </div>
                <nav className="space-y-1">
                  {visible.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onNavigate}
                        className={`btn-tactile flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium ${
                          active
                            ? isDark
                              ? 'bg-[#E87532] text-white shadow-2xs'
                              : 'bg-[#FFF3E9] text-[#C65B25] font-semibold border border-[#E87532]/25'
                            : isDark
                            ? 'text-[#A3A3A3] hover:bg-[#303030] hover:text-white'
                            : 'text-[#555555] hover:bg-[#F7F7F5] hover:text-[#222222]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <item.icon
                            className={`w-4 h-4 shrink-0 ${
                              active
                                ? isDark
                                  ? 'text-white'
                                  : 'text-[#E87532]'
                                : isDark
                                ? 'text-[#A3A3A3]'
                                : 'text-[#777777]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {item.href === '/pos' && !active && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#222222] text-white">
                            POS
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom User & Store Status Footer */}
      <div className={`pt-4 border-t space-y-2 ${isDark ? 'border-[#3C3C3C]' : 'border-[#E7E5E1]'}`}>
        <div
          className={`px-2.5 py-2 rounded-lg border flex items-center justify-between ${
            isDark ? 'bg-[#303030] border-[#3C3C3C]' : 'bg-[#F7F7F5] border-[#E7E5E1]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-md font-bold text-xs flex items-center justify-center shrink-0 ${
                isDark ? 'bg-[#E87532]/20 text-[#E87532]' : 'bg-[#FFF3E9] text-[#C65B25]'
              }`}
            >
              {(user?.name || 'K').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className={`text-xs font-semibold truncate ${isDark ? 'text-white' : 'text-[#222222]'}`}>
                {user?.name || 'Staf Kejora'}
              </div>
              <div className={`text-[11px] truncate ${isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'}`}>
                {roleLabel}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className={`btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            isDark
              ? 'text-[#A3A3A3] hover:text-[#D94B4B] hover:bg-[#D94B4B]/10'
              : 'text-[#777777] hover:text-[#D94B4B] hover:bg-[#D94B4B]/10'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" /> Keluar Sesi
        </button>
      </div>
    </div>
  );
}

export function SidebarLayout({
  user,
  title,
  subtitle,
  theme,
  searchValue,
  onSearchChange,
  onSearchKeyDown,
  searchInputRef,
  searchPlaceholder = 'Cari produk, SKU, barcode, atau nomor struk...',
  headerActions,
  children,
}: SidebarLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const notifRef = useRef<HTMLDivElement>(null);

  const isDark = theme ? theme === 'dark' : pathname === '/pos';

  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotifItem[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function loadNotifs() {
      try {
        if (user?.role === 'CASHIER') {
          const res = await apiFetch<{ data: any[] }>('/products?low_stock=true');
          if (cancelled) return;
          const items: NotifItem[] = (res.data || []).map((p) => ({
            id: `low-${p.id}`,
            type: 'low_stock',
            title: `Stok Menipis: ${p.name}`,
            detail: `Tersisa ${Number(p.stockQty)} ${p.baseUnitName}`,
            href: '/pos',
          }));
          setNotifs(items);
        } else {
          const res = await apiFetch<{ data: any }>('/reports/dashboard');
          if (cancelled) return;
          const d = res.data || {};
          const items: NotifItem[] = [];

          for (const b of d.nearExpiry7 || []) {
            items.push({
              id: `exp7-${b.id}`,
              type: 'expiry',
              title: `Segera Kadaluarsa (< 7 Hari): ${b.product?.name}`,
              detail: `Sisa ${Number(b.remainingQty)} ${b.product?.baseUnitName} • Exp ${new Date(
                b.expiredDate,
              ).toLocaleDateString('id-ID')}`,
              href: '/inventory',
            });
          }
          for (const b of d.nearExpiry30 || []) {
            items.push({
              id: `exp30-${b.id}`,
              type: 'expiry',
              title: `Mendekati Kadaluarsa (< 30 Hari): ${b.product?.name}`,
              detail: `Sisa ${Number(b.remainingQty)} ${b.product?.baseUnitName} • Exp ${new Date(
                b.expiredDate,
              ).toLocaleDateString('id-ID')}`,
              href: '/inventory',
            });
          }
          for (const p of d.lowStockProducts || []) {
            items.push({
              id: `low-${p.id}`,
              type: 'low_stock',
              title: `Stok Menipis: ${p.name}`,
              detail: `Tersisa ${Number(p.stockQty)} ${p.baseUnitName} (min. ${Number(p.minStock)})`,
              href: '/inventory',
            });
          }
          setNotifs(items);
        }
      } catch {
        // Ignore offline errors
      }
    }

    loadNotifs();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const roleLabel =
    user?.role === 'OWNER' ? 'Pemilik Toko' : user?.role === 'SUPERVISOR' ? 'Kepala Toko' : 'Kasir';

  function handleLogout() {
    clearAuthSession();
    router.push('/');
  }

  return (
    <div className={`min-h-screen flex ${isDark ? 'dark bg-[#202020] text-white' : 'bg-[#F7F7F5] text-[#222222]'}`}>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:block w-60 p-4 shrink-0 sticky top-0 h-screen border-r ${
          isDark ? 'bg-[#292929] border-[#3C3C3C]' : 'bg-white border-[#E7E5E1]'
        }`}
      >
        <SidebarContent
          user={user}
          pathname={pathname}
          roleLabel={roleLabel}
          isDark={isDark}
          onNavigate={() => setMobileMenuOpen(false)}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs" onClick={() => setMobileMenuOpen(false)} />
          <aside
            className={`relative w-64 h-full p-4 z-10 shadow-xl border-r ${
              isDark ? 'bg-[#292929] border-[#3C3C3C]' : 'bg-white border-[#E7E5E1]'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className={`absolute top-3.5 right-3.5 p-1.5 rounded-lg cursor-pointer ${
                isDark ? 'text-[#A3A3A3] hover:bg-[#303030]' : 'text-[#777777] hover:bg-[#F7F7F5]'
              }`}
              aria-label="Tutup Navigasi"
            >
              <X className="w-4 h-4" />
            </button>
            <SidebarContent
              user={user}
              pathname={pathname}
              roleLabel={roleLabel}
              isDark={isDark}
              onNavigate={() => setMobileMenuOpen(false)}
              onLogout={handleLogout}
            />
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp Top Navbar */}
        <header
          className={`border-b px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 ${
            isDark ? 'bg-[#292929] border-[#3C3C3C]' : 'bg-white border-[#E7E5E1]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`lg:hidden p-2 rounded-lg border cursor-pointer ${
                isDark
                  ? 'border-[#3C3C3C] text-white hover:bg-[#303030]'
                  : 'border-[#E7E5E1] text-[#222222] hover:bg-[#F7F7F5]'
              }`}
              aria-label="Buka Navigasi"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1
                className={`text-lg font-semibold tracking-tight truncate ${
                  isDark ? 'text-white' : 'text-[#222222]'
                }`}
              >
                {title}
              </h1>
              {subtitle && (
                <p className={`text-xs truncate hidden sm:block ${isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'}`}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Search / Barcode Input */}
          {onSearchChange !== undefined && (
            <div className="relative w-full sm:max-w-xs md:max-w-md order-3 sm:order-2">
              <Search
                className={`w-4 h-4 absolute left-3 top-2.5 pointer-events-none ${
                  isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchValue || ''}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={onSearchKeyDown}
                placeholder={searchPlaceholder}
                className={`w-full pl-9 pr-12 py-1.5 rounded-lg border text-[13px] focus:outline-none focus:border-[#E87532] transition ${
                  isDark
                    ? 'bg-[#202020] border-[#3C3C3C] text-white placeholder:text-[#A3A3A3] focus:bg-[#1A1A1A]'
                    : 'bg-[#F7F7F5] border-[#E7E5E1] text-[#222222] placeholder:text-[#777777] focus:bg-white'
                }`}
              />
              {pathname === '/pos' && (
                <span className={`${isDark ? 'pos-kbd-dark' : 'pos-kbd'} absolute right-2.5 top-2 pointer-events-none`}>
                  F8
                </span>
              )}
            </div>
          )}

          {/* Header Actions & Notification Popover */}
          <div className="flex items-center gap-2 order-2 sm:order-3">
            {headerActions}

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                title="Peringatan Stok & Kadaluarsa"
                aria-label="Peringatan Toko"
                className={`btn-tactile relative p-2 rounded-lg border cursor-pointer ${
                  isDark
                    ? 'border-[#3C3C3C] bg-[#303030] hover:bg-[#383838] text-[#A3A3A3] hover:text-white'
                    : 'border-[#E7E5E1] bg-white hover:bg-[#F7F7F5] text-[#777777] hover:text-[#222222]'
                }`}
              >
                <Bell className="w-4 h-4" />
                {notifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#E87532] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {notifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className={`absolute right-0 mt-2 w-80 rounded-xl shadow-lg border overflow-hidden z-50 ${
                    isDark ? 'bg-[#292929] border-[#3C3C3C]' : 'bg-white border-[#E7E5E1]'
                  }`}
                >
                  <div
                    className={`px-4 py-2.5 border-b flex items-center justify-between ${
                      isDark ? 'bg-[#303030] border-[#3C3C3C]' : 'bg-[#F7F7F5] border-[#E7E5E1]'
                    }`}
                  >
                    <span className={`text-xs font-semibold ${isDark ? 'text-white' : 'text-[#222222]'}`}>
                      Notifikasi Operasional ({notifs.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className={`cursor-pointer ${
                        isDark ? 'text-[#A3A3A3] hover:text-white' : 'text-[#777777] hover:text-[#222222]'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div
                    className={`max-h-72 overflow-y-auto divide-y ${
                      isDark ? 'divide-[#3C3C3C]' : 'divide-[#E7E5E1]'
                    }`}
                  >
                    {notifs.length === 0 ? (
                      <div
                        className={`p-6 text-center text-xs flex flex-col items-center gap-1.5 ${
                          isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'
                        }`}
                      >
                        <CheckCircle2 className="w-5 h-5 text-[#239B69]" />
                        <span>Seluruh stok &amp; tanggal kadaluarsa terkendali</span>
                      </div>
                    ) : (
                      notifs.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            router.push(n.href);
                          }}
                          className={`w-full text-left px-4 py-2.5 flex items-start gap-2.5 transition cursor-pointer ${
                            isDark ? 'hover:bg-[#303030]' : 'hover:bg-[#F7F7F5]'
                          }`}
                        >
                          {n.type === 'expiry' ? (
                            <Clock className="w-4 h-4 text-[#D94B4B] shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-[#E99A35] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className={`text-xs font-medium ${isDark ? 'text-white' : 'text-[#222222]'}`}>
                              {n.title}
                            </div>
                            <div className={`text-[11px] mt-0.5 ${isDark ? 'text-[#A3A3A3]' : 'text-[#777777]'}`}>
                              {n.detail}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
