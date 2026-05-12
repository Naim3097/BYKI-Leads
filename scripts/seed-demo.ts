// ─── Seed demo accounts + sample leads ────────────────────────────
// Creates 4 Firebase Auth users (owner + one staff per branch),
// their /staff/{uid} docs, and ~12 demo leads spread across all
// branches, statuses and risk tiers — enough to walk every flow.
//
// Usage:
//   npm run seed:demo            # create everything (idempotent)
//   npm run seed:demo -- --reset # also wipe existing demo leads first
//
// Demo credentials (printed at the end):
//   owner:    demo-owner@byki.local      / Demo1234!
//   onex:     demo-onex@byki.local       / Demo1234!
//   mna:      demo-mna@byki.local        / Demo1234!
//   d17:      demo-d17@byki.local        / Demo1234!

import { config } from 'dotenv';
config({ path: '.env.local' });
config({ path: '.env' });

import { getAdmin } from '../src/lib/firebase-admin';
import { BRANCHES, type BranchId } from '../src/lib/branches';
import type { LeadStatus } from '../src/lib/lead-schema';

const PASSWORD = 'Demo1234!';
const DEMO_TAG = 'demo-seed';

interface DemoAccount {
  email: string;
  name: string;
  role: 'owner' | 'branch-user';
  branchId: BranchId | null;
}

const ACCOUNTS: DemoAccount[] = [
  { email: 'demo-owner@byki.local', name: 'Demo Owner',       role: 'owner',       branchId: null },
  { email: 'demo-onex@byki.local',  name: 'Demo One X',       role: 'branch-user', branchId: 'shah-alam-jalan-kebun' },
  { email: 'demo-mna@byki.local',   name: 'Demo MNA',         role: 'branch-user', branchId: 'shah-alam-alam-impian' },
  { email: 'demo-d17@byki.local',   name: 'Demo D-Seventeen', role: 'branch-user', branchId: 'johor-bahru-tampoi' },
];

interface DemoLead {
  branchId: BranchId;
  status: LeadStatus;
  customer: { name: string; phone: string; email: string | null };
  vehicle: { make: string; model: string; year: number; plate: string; transmissionType: string };
  diagnosis: {
    overallScore: number;
    overallRiskTier: 'green' | 'yellow' | 'orange' | 'red';
    systems: Array<{ name: string; score: number; riskTier: 'green' | 'yellow' | 'orange' | 'red'; findings: string[] }>;
    dtcs: Array<{ code: string; description: string; source: string }>;
    diagnosticMatches: Array<{ severity: string; description: string; recommendation: string }>;
    rawReport: string;
  };
  preferredVisit: { date: string | null; timeSlot: 'morning' | 'afternoon' | 'evening' | null; notes: string | null };
  ageDays: number;            // how many days ago this lead was created
  notes?: Array<{ text: string; byEmail: string }>;
}

const today = new Date();
function daysAgoISO(d: number): string {
  const x = new Date(today);
  x.setDate(x.getDate() + d);
  return x.toISOString().slice(0, 10);
}

const LEADS: DemoLead[] = [
  // ── One X Transmission (Shah Alam) ─────────────────────────────
  {
    branchId: 'shah-alam-jalan-kebun',
    status: 'new',
    customer: { name: 'Ahmad Faizal', phone: '60123456789', email: 'ahmad.f@example.com' },
    vehicle: { make: 'Toyota', model: 'Vellfire', year: 2019, plate: 'WXY 1234', transmissionType: 'CVT' },
    diagnosis: {
      overallScore: 42,
      overallRiskTier: 'red',
      systems: [
        { name: 'Transmission', score: 28, riskTier: 'red',    findings: ['Slipping under load between gears 3-4'] },
        { name: 'Engine',       score: 65, riskTier: 'orange', findings: ['Misfire on cylinder 2 detected'] },
        { name: 'Cooling',      score: 78, riskTier: 'yellow', findings: ['Coolant temp 4°C above expected'] },
      ],
      dtcs: [
        { code: 'P0700', description: 'Transmission Control System Malfunction', source: 'OBD' },
        { code: 'P0302', description: 'Cylinder 2 Misfire Detected',             source: 'OBD' },
      ],
      diagnosticMatches: [
        { severity: 'critical', description: 'CVT pulley wear suspected', recommendation: 'Bring in for full transmission inspection within 1 week' },
        { severity: 'warning',  description: 'Engine misfire',            recommendation: 'Replace ignition coil + spark plug on cyl 2' },
      ],
      rawReport: '🚨 BYKI Diagnostic Report\nVehicle: 2019 Toyota Vellfire\nOverall: 42/100 — CRITICAL\n\n• Transmission slipping (gears 3→4)\n• P0700, P0302 active\n• Recommend immediate inspection',
    },
    preferredVisit: { date: daysAgoISO(2), timeSlot: 'morning', notes: 'Need to drop off before 10am please' },
    ageDays: 0,
  },
  {
    branchId: 'shah-alam-jalan-kebun',
    status: 'contacted',
    customer: { name: 'Lim Wei Sheng', phone: '60198765432', email: null },
    vehicle: { make: 'Honda', model: 'Civic FD', year: 2010, plate: 'WLS 8888', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 58,
      overallRiskTier: 'orange',
      systems: [
        { name: 'Transmission', score: 50, riskTier: 'orange', findings: ['Harsh shifting from 1st to 2nd'] },
        { name: 'Engine',       score: 72, riskTier: 'yellow', findings: ['Idle slightly rough'] },
      ],
      dtcs: [
        { code: 'P0741', description: 'Torque Converter Clutch Circuit Stuck Off', source: 'OBD' },
      ],
      diagnosticMatches: [
        { severity: 'warning', description: 'Torque converter not locking', recommendation: 'ATF flush + TC solenoid test' },
      ],
      rawReport: '⚠️ BYKI Report — 2010 Civic FD\nScore 58/100 — WARNING\nP0741 (TC clutch stuck off)',
    },
    preferredVisit: { date: daysAgoISO(3), timeSlot: 'afternoon', notes: null },
    ageDays: 1,
    notes: [
      { text: 'Called customer — confirmed booking for Tue 2pm. ATF flush + TC inspection.', byEmail: 'demo-onex@byki.local' },
    ],
  },
  {
    branchId: 'shah-alam-jalan-kebun',
    status: 'scheduled',
    customer: { name: 'Sarah Tan', phone: '60176543210', email: 'sarah.tan@example.com' },
    vehicle: { make: 'Perodua', model: 'Myvi', year: 2018, plate: 'PMY 1010', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 88,
      overallRiskTier: 'green',
      systems: [
        { name: 'Transmission', score: 92, riskTier: 'green',  findings: ['Operating within spec'] },
        { name: 'Engine',       score: 85, riskTier: 'green',  findings: [] },
        { name: 'Battery',      score: 70, riskTier: 'yellow', findings: ['Battery voltage 11.8V — getting weak'] },
      ],
      dtcs: [],
      diagnosticMatches: [
        { severity: 'low', description: 'Battery age check recommended', recommendation: 'Test battery, replace if >3 years old' },
      ],
      rawReport: '✅ BYKI Report — 2018 Myvi\nScore 88/100 — HEALTHY\nMinor: battery getting weak',
    },
    preferredVisit: { date: daysAgoISO(5), timeSlot: 'morning', notes: 'Scheduled for routine service' },
    ageDays: 2,
    notes: [
      { text: 'Booking confirmed via WhatsApp. Will swap battery if needed.', byEmail: 'demo-onex@byki.local' },
    ],
  },
  {
    branchId: 'shah-alam-jalan-kebun',
    status: 'completed',
    customer: { name: 'Rajesh Kumar', phone: '60187654321', email: 'rkumar@example.com' },
    vehicle: { make: 'Proton', model: 'X70', year: 2021, plate: 'PRX 7070', transmissionType: 'DCT' },
    diagnosis: {
      overallScore: 75,
      overallRiskTier: 'yellow',
      systems: [
        { name: 'Transmission', score: 68, riskTier: 'yellow', findings: ['DCT clutch shudder at low speed'] },
      ],
      dtcs: [{ code: 'P17BF', description: 'Clutch Adaptation', source: 'manufacturer' }],
      diagnosticMatches: [
        { severity: 'medium', description: 'DCT clutch needs adaptation/relearn', recommendation: 'Run TCM relearn procedure' },
      ],
      rawReport: '⚠️ BYKI Report — 2021 X70\nDCT clutch needs relearn',
    },
    preferredVisit: { date: daysAgoISO(-3), timeSlot: 'morning', notes: null },
    ageDays: 12,
    notes: [
      { text: 'Job complete — TCM relearn done, road test OK. Customer happy.', byEmail: 'demo-onex@byki.local' },
      { text: 'Invoice sent.', byEmail: 'demo-owner@byki.local' },
    ],
  },

  // ── MNA Dynamic Torque (Alam Impian) ───────────────────────────
  {
    branchId: 'shah-alam-alam-impian',
    status: 'new',
    customer: { name: 'Nurul Aisyah', phone: '60112233445', email: 'nurul@example.com' },
    vehicle: { make: 'Mazda', model: 'CX-5', year: 2017, plate: 'WMZ 5050', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 35,
      overallRiskTier: 'red',
      systems: [
        { name: 'Transmission', score: 22, riskTier: 'red',   findings: ['Will not engage reverse', 'Hard shift in D'] },
        { name: 'Engine',       score: 60, riskTier: 'orange', findings: ['Check engine light on'] },
      ],
      dtcs: [
        { code: 'P0729', description: 'Gear 6 Incorrect Ratio',            source: 'OBD' },
        { code: 'P0420', description: 'Catalyst System Efficiency Below',  source: 'OBD' },
      ],
      diagnosticMatches: [
        { severity: 'critical', description: 'Transmission failure — reverse not engaging', recommendation: 'Tow to workshop. Likely valve body or solenoid failure.' },
      ],
      rawReport: '🚨 BYKI — 2017 CX-5 — CRITICAL\nReverse not engaging.',
    },
    preferredVisit: { date: daysAgoISO(1), timeSlot: 'morning', notes: 'Cant drive — need towing advice please' },
    ageDays: 0,
  },
  {
    branchId: 'shah-alam-alam-impian',
    status: 'in-service',
    customer: { name: 'Daniel Ong', phone: '60165432109', email: null },
    vehicle: { make: 'Volkswagen', model: 'Polo', year: 2015, plate: 'VPL 2015', transmissionType: 'DSG' },
    diagnosis: {
      overallScore: 48,
      overallRiskTier: 'red',
      systems: [
        { name: 'Transmission', score: 35, riskTier: 'red', findings: ['DSG mechatronic fault suspected'] },
      ],
      dtcs: [
        { code: 'P17BF', description: 'Mechatronic supply voltage', source: 'OBD' },
        { code: 'P189C', description: 'Clutch 1 pressure release', source: 'OBD' },
      ],
      diagnosticMatches: [
        { severity: 'critical', description: 'DSG mechatronic unit failing', recommendation: 'Mechatronic rebuild or replacement' },
      ],
      rawReport: '🚨 DSG mechatronic fault — Polo 1.4 TSI',
    },
    preferredVisit: { date: daysAgoISO(-1), timeSlot: 'morning', notes: null },
    ageDays: 4,
    notes: [
      { text: 'Mechatronic out, sent for rebuild. ETA back Friday.', byEmail: 'demo-mna@byki.local' },
    ],
  },
  {
    branchId: 'shah-alam-alam-impian',
    status: 'no-show',
    customer: { name: 'Kavitha Rao', phone: '60134567890', email: 'kavitha@example.com' },
    vehicle: { make: 'Nissan', model: 'Almera', year: 2014, plate: 'WNA 1414', transmissionType: 'CVT' },
    diagnosis: {
      overallScore: 62,
      overallRiskTier: 'orange',
      systems: [
        { name: 'Transmission', score: 55, riskTier: 'orange', findings: ['CVT judder on light throttle'] },
      ],
      dtcs: [],
      diagnosticMatches: [
        { severity: 'warning', description: 'CVT fluid likely degraded', recommendation: 'CVT-NS3 fluid drain & fill' },
      ],
      rawReport: 'CVT judder — recommend fluid change',
    },
    preferredVisit: { date: daysAgoISO(-7), timeSlot: 'afternoon', notes: null },
    ageDays: 9,
    notes: [
      { text: 'Customer did not show. Called twice, no answer.', byEmail: 'demo-mna@byki.local' },
    ],
  },

  // ── Dseventeen Work Motor (Johor Bahru) ────────────────────────
  {
    branchId: 'johor-bahru-tampoi',
    status: 'new',
    customer: { name: 'Tan Chee Keong', phone: '60127778899', email: null },
    vehicle: { make: 'Honda', model: 'CR-V', year: 2020, plate: 'JCK 2020', transmissionType: 'CVT' },
    diagnosis: {
      overallScore: 70,
      overallRiskTier: 'yellow',
      systems: [
        { name: 'Transmission', score: 65, riskTier: 'yellow', findings: ['CVT chain noise at idle'] },
        { name: 'Engine',       score: 80, riskTier: 'green',  findings: [] },
      ],
      dtcs: [],
      diagnosticMatches: [
        { severity: 'medium', description: 'Possible CVT chain wear', recommendation: 'Inspect & consider preventive fluid change' },
      ],
      rawReport: '⚠️ Honda CR-V CVT — chain noise',
    },
    preferredVisit: { date: daysAgoISO(2), timeSlot: 'evening', notes: 'After 6pm only please' },
    ageDays: 0,
  },
  {
    branchId: 'johor-bahru-tampoi',
    status: 'scheduled',
    customer: { name: 'Siti Hajar', phone: '60145556677', email: 'siti@example.com' },
    vehicle: { make: 'Toyota', model: 'Hilux', year: 2016, plate: 'JHX 9911', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 80,
      overallRiskTier: 'green',
      systems: [
        { name: 'Transmission', score: 82, riskTier: 'green', findings: [] },
        { name: 'Engine',       score: 78, riskTier: 'yellow', findings: ['Glow plug timing slightly off'] },
      ],
      dtcs: [{ code: 'P0670', description: 'Glow Plug Control Module', source: 'OBD' }],
      diagnosticMatches: [
        { severity: 'low', description: 'Glow plug module ageing', recommendation: 'Test glow plugs at next service' },
      ],
      rawReport: 'Hilux 2.4 — minor glow plug issue',
    },
    preferredVisit: { date: daysAgoISO(4), timeSlot: 'morning', notes: null },
    ageDays: 3,
  },
  {
    branchId: 'johor-bahru-tampoi',
    status: 'completed',
    customer: { name: 'Mohd Hafiz', phone: '60132345678', email: null },
    vehicle: { make: 'Proton', model: 'Saga', year: 2019, plate: 'JSG 0001', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 90,
      overallRiskTier: 'green',
      systems: [{ name: 'Transmission', score: 92, riskTier: 'green', findings: [] }],
      dtcs: [],
      diagnosticMatches: [],
      rawReport: '✅ All systems healthy',
    },
    preferredVisit: { date: daysAgoISO(-10), timeSlot: 'afternoon', notes: null },
    ageDays: 18,
    notes: [{ text: 'Routine ATF service done. All good.', byEmail: 'demo-d17@byki.local' }],
  },
  {
    branchId: 'johor-bahru-tampoi',
    status: 'lost',
    customer: { name: 'Vincent Chan', phone: '60156667788', email: 'vincent@example.com' },
    vehicle: { make: 'BMW', model: '320i', year: 2013, plate: 'JBM 320', transmissionType: 'Automatic' },
    diagnosis: {
      overallScore: 55,
      overallRiskTier: 'orange',
      systems: [
        { name: 'Transmission', score: 48, riskTier: 'red', findings: ['ZF 8HP harsh shifting'] },
      ],
      dtcs: [{ code: 'P0731', description: 'Gear 1 Incorrect Ratio', source: 'OBD' }],
      diagnosticMatches: [
        { severity: 'warning', description: 'ZF 8HP needs valve body service', recommendation: 'Mechatronic sleeve replacement + ATF flush' },
      ],
      rawReport: 'BMW 320i — ZF 8HP shifting issue',
    },
    preferredVisit: { date: null, timeSlot: null, notes: null },
    ageDays: 21,
    notes: [
      { text: 'Customer chose to go to BMW dealer instead.', byEmail: 'demo-d17@byki.local' },
    ],
  },
];

async function ensureUser(email: string, name: string) {
  const { auth } = getAdmin();
  try {
    const u = await auth.getUserByEmail(email);
    // Reset password each run so the demo creds are predictable.
    await auth.updateUser(u.uid, { password: PASSWORD, displayName: name });
    return u;
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (code !== 'auth/user-not-found') throw err;
    return auth.createUser({ email, password: PASSWORD, displayName: name, emailVerified: true });
  }
}

async function wipeDemoLeads() {
  const { db } = getAdmin();
  const snap = await db.collection('leads').where('routingMethod', '==', DEMO_TAG).get();
  if (snap.empty) return 0;
  // Delete subcollections then docs (small N — fine to loop).
  for (const d of snap.docs) {
    const notes = await d.ref.collection('notes').get();
    await Promise.all(notes.docs.map((n) => n.ref.delete()));
    await d.ref.delete();
  }
  return snap.size;
}

async function main() {
  const reset = process.argv.includes('--reset');

  // ── Production guard ───────────────────────────────────────────
  // Refuse to run against any project flagged as production unless the
  // user explicitly opts in with FORCE_SEED_PROD=1. This prevents the
  // demo accounts + 11 fake leads from ever polluting real customer data.
  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    '(unknown)';
  const prodList = (process.env.SEED_PROD_PROJECT_IDS ?? 'byki-v10-prod')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (prodList.includes(projectId) && process.env.FORCE_SEED_PROD !== '1') {
    console.error(
      `\n✖ Refusing to seed demo data into production project "${projectId}".\n` +
      `  Set FORCE_SEED_PROD=1 to override (you almost certainly should not).\n`,
    );
    process.exit(1);
  }
  console.log(`▸ Target Firebase project: ${projectId}`);

  const { db } = getAdmin();

  console.log('▸ Provisioning demo accounts…');
  const accountUids: Record<string, string> = {};
  for (const acc of ACCOUNTS) {
    const u = await ensureUser(acc.email, acc.name);
    accountUids[acc.email] = u.uid;
    await db.collection('staff').doc(u.uid).set({
      email: acc.email,
      name: acc.name,
      role: acc.role,
      branchId: acc.branchId,
      demo: true,
      createdAt: new Date(),
    }, { merge: true });
    console.log(`  ✓ ${acc.email.padEnd(28)} ${acc.role.padEnd(13)} ${acc.branchId ?? '(all)'}`);
  }

  if (reset) {
    console.log('▸ Wiping previous demo leads…');
    const n = await wipeDemoLeads();
    console.log(`  ✓ removed ${n} lead(s)`);
  }

  console.log('▸ Seeding demo leads…');
  let created = 0;
  for (const lead of LEADS) {
    const branch = BRANCHES.find((b) => b.id === lead.branchId)!;
    const createdAt = new Date(today.getTime() - lead.ageDays * 86400_000);
    const ref = await db.collection('leads').add({
      branchId: lead.branchId,
      branchName: branch.name,
      status: lead.status,
      customer: { ...lead.customer, uid: null },
      vehicle: lead.vehicle,
      diagnosis: lead.diagnosis,
      preferredVisit: lead.preferredVisit,
      routingMethod: DEMO_TAG,
      whatsappOpened: lead.status !== 'new',
      createdAt,
      updatedAt: createdAt,
    });

    if (lead.notes?.length) {
      for (const n of lead.notes) {
        await ref.collection('notes').add({
          text: n.text,
          byEmail: n.byEmail,
          byUid: accountUids[n.byEmail] ?? null,
          at: new Date(createdAt.getTime() + 3600_000),
        });
      }
    }
    created += 1;
  }
  console.log(`  ✓ created ${created} lead(s) across ${BRANCHES.length} branches`);

  console.log('\n──────── DEMO CREDENTIALS ────────');
  console.log(`  Password (all):  ${PASSWORD}\n`);
  for (const acc of ACCOUNTS) {
    console.log(`  ${acc.role.padEnd(13)} ${acc.email}`);
  }
  console.log('\nSign in at:  http://localhost:3001/login');
  console.log('Tip: rerun with `npm run seed:demo -- --reset` to clean & re-seed.');
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
