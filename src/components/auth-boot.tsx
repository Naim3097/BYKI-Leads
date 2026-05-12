'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

export function AuthBoot({ children }: { children: React.ReactNode }) {
  const initialize = useAuthStore((s) => s.initialize);
  useEffect(() => {
    const unsub = initialize();
    return () => { unsub?.(); };
  }, [initialize]);
  return <>{children}</>;
}

export function RequireStaff({ children }: { children: React.ReactNode }) {
  const { user, staff, loading } = useAuthStore();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user || !staff) {
      const next = encodeURIComponent(path);
      router.replace(`/login?next=${next}`);
    }
  }, [user, staff, loading, router, path]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white/40 text-sm">
        Loading…
      </div>
    );
  }
  if (!user || !staff) return null;
  return <>{children}</>;
}
