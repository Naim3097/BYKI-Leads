// ─── Branches (mirrored from BYKI's whatsapp-locations) ───────────
// Source of truth lives here for the leads platform; BYKI's copy is
// kept in sync manually. If you add a branch, update both repos.

export type BranchId =
  | 'shah-alam-jalan-kebun'
  | 'shah-alam-alam-impian'
  | 'johor-bahru-tampoi';

export interface Branch {
  id: BranchId;
  name: string;          // Workshop business name
  city: string;
  area: string;
  phone: string;         // E.164 without +
  phoneDisplay: string;
  lat: number;
  lng: number;
}

export const BRANCHES: readonly Branch[] = [
  {
    id: 'shah-alam-jalan-kebun',
    name: 'One X Transmission',
    city: 'Shah Alam',
    area: 'Jalan Kebun',
    phone: '60102020723',
    phoneDisplay: '+60 10-202 0723',
    lat: 3.0226,
    lng: 101.5388,
  },
  {
    id: 'shah-alam-alam-impian',
    name: 'MNA Dynamic Torque',
    city: 'Shah Alam',
    area: 'Alam Impian',
    phone: '601111741442',
    phoneDisplay: '+60 11-1174 1442',
    lat: 3.0834,
    lng: 101.4598,
  },
  {
    id: 'johor-bahru-tampoi',
    name: 'Dseventeen Work Motor',
    city: 'Johor Bahru',
    area: 'Tampoi',
    phone: '601130463476',
    phoneDisplay: '+60 11-3046 3476',
    lat: 1.4955,
    lng: 103.7167,
  },
] as const;

export const BRANCH_IDS = BRANCHES.map((b) => b.id) as readonly BranchId[];

export function getBranch(id: BranchId | null | undefined): Branch | null {
  if (!id) return null;
  return BRANCHES.find((b) => b.id === id) ?? null;
}

export function isBranchId(v: unknown): v is BranchId {
  return typeof v === 'string' && BRANCH_IDS.includes(v as BranchId);
}
