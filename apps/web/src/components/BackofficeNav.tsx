'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutDashboard, Package, Boxes, Tag, BarChart3, Store, LogOut } from 'lucide-react';
import { clearAuthSession } from '@/lib/api';

interface BackofficeNavProps {
  user: { name: string; role: string } | null;
}

export function BackofficeNav({ user }: BackofficeNavProps) {
  const pathname = usePathname();
  const router = useRouter();

  const links = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/products', label: 'Produk & Harga', icon: Package },
    { href: '/inventory', label: 'Inventaris & FEFO', icon: Boxes },
    { href: '/promotions', label: 'Engine Promo', icon: Tag },
    { href: '/reports', label: 'Laporan & Ekspor', icon: BarChart3 },
  ];

  return (
    <header className="bg-[#202020] text-white px-6 py-3.5 border-b border-[#3C3C3C]">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-base font-bold text-[#E87532] leading-tight">Backoffice Kejora</div>
            <div className="text-[11px] text-[#A3A3A3]">
              {user?.name} ({user?.role})
            </div>
          </div>
          <nav className="flex items-center gap-1">
            {links.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                    active ? 'bg-[#E87532] text-white' : 'text-[#A3A3A3] hover:bg-[#303030] hover:text-white'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push('/pos')}
            className="px-3.5 py-2 rounded-lg bg-[#E87532] hover:bg-[#C65B25] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Store className="w-4 h-4" /> Buka Layar Kasir POS
          </button>
          <button
            type="button"
            onClick={() => {
              clearAuthSession();
              router.push('/');
            }}
            className="px-3 py-2 rounded-lg bg-[#303030] hover:bg-[#3C3C3C] text-xs flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
