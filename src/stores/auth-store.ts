// ─── Staff auth store (Zustand) ──────────────────────────────────
// Wraps Firebase Auth + reads the matching /staff/{uid} doc to learn
// the role (owner | branch-user) and branchId.

import { create } from 'zustand';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '@/lib/firebase';

export type StaffRole = 'owner' | 'branch-user';

// Normalise legacy role values so old seeded docs keep working.
function normaliseRole(raw: unknown): StaffRole {
  return raw === 'owner' ? 'owner' : 'branch-user';
}

export interface StaffProfile {
  role: StaffRole;
  branchId: string | null;
  email: string | null;
  name: string | null;
}

interface State {
  user: User | null;
  staff: StaffProfile | null;
  loading: boolean;
  error: string | null;
  initialize: () => () => void;
  loginEmail: (email: string, pw: string) => Promise<void>;
  loginGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

function friendly(code: string): string {
  switch (code) {
    case 'auth/invalid-email': return 'Invalid email address';
    case 'auth/user-disabled': return 'This account has been disabled';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'Invalid email or password';
    case 'auth/too-many-requests': return 'Too many attempts — try again later';
    case 'auth/network-request-failed': return 'Network error';
    default: return 'Sign-in failed';
  }
}

export const useAuthStore = create<State>((set) => ({
  user: null,
  staff: null,
  loading: true,
  error: null,

  initialize: () => {
    if (!auth) {
      set({ loading: false });
      return () => {};
    }
    return onAuthStateChanged(auth, async (user) => {
      if (!user || !db) {
        set({ user, staff: null, loading: false });
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'staff', user.uid));
        if (!snap.exists()) {
          // Logged in but not a staff member — sign out, show message.
          await signOut(auth!);
          set({ user: null, staff: null, loading: false, error: 'This account is not authorised for the leads dashboard.' });
          return;
        }
        const data = snap.data();
        set({
          user,
          staff: {
            role: normaliseRole(data.role),
            branchId: data.branchId ?? null,
            email: user.email,
            name: data.name ?? user.displayName ?? null,
          },
          loading: false,
        });
      } catch (err) {
        console.error('[auth] staff lookup failed', err);
        set({ user, staff: null, loading: false, error: 'Failed to load staff profile.' });
      }
    });
  },

  loginEmail: async (email, pw) => {
    if (!auth) { set({ error: 'Auth not configured' }); return; }
    set({ error: null, loading: true });
    try { await signInWithEmailAndPassword(auth, email, pw); }
    catch (err) {
      const code = (err as { code?: string }).code ?? '';
      set({ error: friendly(code), loading: false });
    }
  },

  loginGoogle: async () => {
    if (!auth || !googleProvider) { set({ error: 'Auth not configured' }); return; }
    set({ error: null, loading: true });
    try { await signInWithPopup(auth, googleProvider); }
    catch (err) {
      const code = (err as { code?: string }).code ?? '';
      set({ error: friendly(code), loading: false });
    }
  },

  logout: async () => {
    try { if (auth) await signOut(auth); } catch { /* ignore — already signed out */ }
    set({ user: null, staff: null });
  },

  clearError: () => set({ error: null }),
}));
