'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Store, KeyRound, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { apiFetch, setAuthSession } from '@/lib/api';

type RoleCategory = 'OWNER' | 'SUPERVISOR' | 'CASHIER';

const ROLE_GROUPS: Record<
  RoleCategory,
  {
    label: string;
    accounts: Array<{ name: string; roleTitle: string; u: string; p: string; pinInfo: string }>;
  }
> = {
  OWNER: {
    label: 'Owner',
    accounts: [
      { name: 'Bpk. Hendra', roleTitle: 'Pemilik Toko', u: 'owner', p: 'owner123', pinInfo: 'PIN: 999999' },
    ],
  },
  SUPERVISOR: {
    label: 'Supervisor',
    accounts: [
      { name: 'Budi Santoso', roleTitle: 'Kepala Toko', u: 'supervisor', p: 'spv123', pinInfo: 'PIN: 123456' },
      { name: 'Rina Kusuma', roleTitle: 'Kepala Toko', u: 'spv_rina', p: 'spv123', pinInfo: 'PIN: 123456' },
    ],
  },
  CASHIER: {
    label: 'Kasir POS',
    accounts: [
      { name: 'Siti Rahma', roleTitle: 'Kasir Shift Pagi', u: 'kasir', p: 'kasir123', pinInfo: 'Terminal POS' },
      { name: 'Andi Pratama', roleTitle: 'Kasir Shift Siang', u: 'kasir_andi', p: 'kasir123', pinInfo: 'Terminal POS' },
      { name: 'Dewi Lestari', roleTitle: 'Kasir Shift Malam', u: 'kasir_dewi', p: 'kasir123', pinInfo: 'Terminal POS' },
    ],
  },
};

export default function LoginPage() {
  const router = useRouter();
  const [activeGroup, setActiveGroup] = useState<RoleCategory>('OWNER');
  const [username, setUsername] = useState('owner');
  const [password, setPassword] = useState('owner123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function selectRoleTab(group: RoleCategory) {
    setActiveGroup(group);
    const first = ROLE_GROUPS[group].accounts[0];
    if (first) {
      setUsername(first.u);
      setPassword(first.p);
      setError('');
    }
  }

  function selectStaffAccount(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError('');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Username dan password wajib diisi.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ data: { accessToken: string; user: any } }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthSession(res.data.accessToken, res.data.user);
      if (res.data.user.role === 'CASHIER') {
        router.push('/pos');
      } else {
        router.push('/dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Autentikasi gagal. Periksa kembali kredensial Anda.');
    } finally {
      setLoading(false);
    }
  }

  const currentAccounts = ROLE_GROUPS[activeGroup].accounts;
  const selectedAccount =
    Object.values(ROLE_GROUPS)
      .flatMap((g) => g.accounts)
      .find((a) => a.u === username) || currentAccounts[0];

  return (
    <main
      className="min-h-screen bg-[#F7F7F5] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden"
      style={{
        backgroundImage: 'radial-gradient(rgba(232, 117, 50, 0.22) 0.75px, transparent 0.75px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* Subtle Ambient Warm Glow */}
      <div
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full opacity-35 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(232,117,50,0.35) 0%, transparent 70%)' }}
      />

      {/* Editorial Glass Card */}
      <div className="relative w-full max-w-[400px] bg-white/95 backdrop-blur-md rounded-2xl border border-[#E7E5E1] shadow-[0_16px_40px_-12px_rgba(34,34,34,0.08),0_2px_6px_-1px_rgba(34,34,34,0.04)] p-6 sm:p-7 space-y-5">
        {/* Top Brand & Live Status Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E87532] to-[#C65B25] text-white flex items-center justify-center shadow-xs">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#222222] tracking-tight leading-tight">Kasir Kejora</div>
              <div className="text-[11px] font-medium text-[#777777]">Retail Point of Sale</div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#239B69]/10 border border-[#239B69]/20 text-[#239B69] text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#239B69] animate-pulse" />
            Sistem Siap
          </span>
        </div>

        {/* Greeting Heading */}
        <div className="pt-0.5">
          <h1 className="text-xl font-bold text-[#222222] tracking-tight">Selamat bertugas kembali</h1>
          <p className="text-xs text-[#777777] mt-0.5">
            Pilih peran operasional atau masukkan akun staf Anda.
          </p>
        </div>

        {/* Segmented Role Pill Switcher */}
        <div className="space-y-2">
          <div className="p-1 rounded-xl bg-[#F7F7F5] border border-[#E7E5E1] grid grid-cols-3 gap-1">
            {(['OWNER', 'SUPERVISOR', 'CASHIER'] as RoleCategory[]).map((groupKey) => {
              const active = activeGroup === groupKey;
              return (
                <button
                  key={groupKey}
                  type="button"
                  onClick={() => selectRoleTab(groupKey)}
                  className={`btn-tactile py-1.5 px-2 rounded-lg text-xs cursor-pointer transition-all ${
                    active
                      ? 'bg-white text-[#222222] font-semibold shadow-2xs border border-[#E7E5E1]/70'
                      : 'text-[#777777] font-medium hover:text-[#222222]'
                  }`}
                >
                  {ROLE_GROUPS[groupKey].label}
                </button>
              );
            })}
          </div>

          {/* Sub-account chips if role has multiple staff (Supervisor / Cashier) */}
          {currentAccounts.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {currentAccounts.map((acc) => {
                const isSelected = username === acc.u;
                return (
                  <button
                    key={acc.u}
                    type="button"
                    onClick={() => selectStaffAccount(acc.u, acc.p)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF3E9] text-[#C65B25] border-[#E87532]/40 font-semibold'
                        : 'bg-white text-[#777777] border-[#E7E5E1] hover:text-[#222222]'
                    }`}
                  >
                    {acc.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#D94B4B]/10 border border-[#D94B4B]/30 text-[#D94B4B] text-xs font-medium text-center">
            {error}
          </div>
        )}

        {/* Form Inputs */}
        <form onSubmit={handleLogin} className="space-y-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="username" className="text-xs font-semibold text-[#222222]">
                Username
              </label>
              {selectedAccount && (
                <span className="text-[11px] font-medium text-[#C65B25]">
                  {selectedAccount.name} ({selectedAccount.roleTitle})
                </span>
              )}
            </div>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F5] focus:bg-white border border-[#E7E5E1] focus:border-[#E87532] focus:outline-none text-xs font-semibold text-[#222222] transition"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="password" className="text-xs font-semibold text-[#222222]">
                Password
              </label>
              {selectedAccount?.pinInfo && (
                <span className="text-[11px] font-mono-code text-[#777777] flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-[#E87532]" /> {selectedAccount.pinInfo}
                </span>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#F7F7F5] focus:bg-white border border-[#E7E5E1] focus:border-[#E87532] focus:outline-none text-xs font-semibold text-[#222222] transition"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-2.5 text-[#777777] hover:text-[#222222] cursor-pointer"
                aria-label="Tampilkan Password"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-tactile w-full py-2.5 px-4 rounded-xl bg-[#222222] hover:bg-[#E87532] text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-xs transition-colors"
          >
            <span>{loading ? 'Memverifikasi Sesi...' : 'Masuk ke Workspace'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Minimal Footer */}
        <div className="pt-3 border-t border-[#E7E5E1] flex items-center justify-between text-[11px] text-[#777777]">
          <span>Minimarket Kejora • Bandung</span>
          <span>
            PIN Spv: <code className="font-mono-code font-semibold text-[#222222]">123456</code>
          </span>
        </div>
      </div>
    </main>
  );
}
