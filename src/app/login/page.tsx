'use client';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { AuthBoot } from '@/components/auth-boot';

function LoginInner() {
  const { user, staff, loading, error, loginEmail, loginGoogle, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const router = useRouter();
  const search = useSearchParams();

  useEffect(() => {
    if (user && staff) {
      const next = search.get('next') || '/dashboard';
      router.replace(next as `/${string}`);
    }
  }, [user, staff, router, search]);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[var(--bg)]">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image src="/brand/byki-logo-nav.png" alt="BYKI" width={96} height={28} className="h-7 w-auto" priority />
            <span className="text-[10px] font-semibold text-[var(--fg-dim)] tracking-widest uppercase">Leads</span>
          </Link>
          <p className="text-xs text-[var(--fg-muted)] mt-3 uppercase tracking-widest font-semibold">
            Workshop staff sign-in
          </p>
        </div>

        <div className="card p-6 space-y-5">
          <button
            onClick={() => loginGoogle()}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 btn-ghost disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
              <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-[var(--border)]" />
            <span className="text-[10px] uppercase tracking-widest text-[var(--fg-dim)] font-semibold">or</span>
            <div className="flex-1 h-px bg-[var(--border)]" />
          </div>

          <form
            onSubmit={async (e) => { e.preventDefault(); await loginEmail(email, pw); }}
            className="space-y-3"
          >
            <input
              type="email" placeholder="Email" required value={email}
              onChange={(e) => { setEmail(e.target.value); clearError(); }}
              className="input"
            />
            <input
              type="password" placeholder="Password" required value={pw}
              onChange={(e) => { setPw(e.target.value); clearError(); }}
              className="input"
            />
            {error && <p className="text-[12px] text-[var(--danger-text)] text-center">{error}</p>}
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-[var(--fg-dim)]">
          Access by invitation only. New sign-ins must be approved by an owner.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AuthBoot>
      <Suspense fallback={null}>
        <LoginInner />
      </Suspense>
    </AuthBoot>
  );
}
