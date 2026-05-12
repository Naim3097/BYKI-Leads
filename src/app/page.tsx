import Link from 'next/link';
import Image from 'next/image';
import { BRANCHES } from '@/lib/branches';

export default function Home() {
  return (
    <main className="min-h-screen bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-raised)]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/brand/byki-logo-nav.png"
              alt="BYKI"
              width={80}
              height={24}
              className="h-6 w-auto"
              priority
            />
            <span className="text-[10px] font-semibold text-[var(--fg-dim)] tracking-widest uppercase">
              Leads
            </span>
          </Link>
          <Link href="/login" className="btn-ghost text-sm">Staff sign in</Link>
        </div>
      </header>

      <section className="max-w-3xl mx-auto px-6 pt-20 pb-14 text-center animate-fade-up">
        <span className="section-pill">Workshop CRM</span>
        <h1 className="mt-5 text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-[var(--fg)]">
          Every BYKI scan,<br />
          <span className="text-[var(--accent)]">routed to your bench.</span>
        </h1>
        <p className="mt-4 text-base text-[var(--fg-muted)] max-w-xl mx-auto leading-relaxed">
          A live inbox of qualified service leads from the BYKI vehicle-diagnostics
          app — vehicle, fault codes, customer contact, and a one-tap reply.
        </p>

        <div className="mt-8 flex items-center justify-center gap-3">
          <Link href="/dashboard" className="btn-primary">Open dashboard</Link>
          <Link href="/login" className="btn-ghost">Sign in</Link>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-24">
        <div className="text-center mb-6">
          <span className="section-pill">Active branches</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          {BRANCHES.map((b) => (
            <div key={b.id} className="card p-5">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] status-dot" />
                <span className="text-[10px] font-mono text-[var(--fg-dim)] uppercase tracking-widest">
                  {b.id}
                </span>
              </div>
              <h3 className="text-sm font-semibold leading-tight text-[var(--fg)]">{b.name}</h3>
              <div className="text-xs text-[var(--fg-muted)] mt-1 font-mono">{b.phone}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
