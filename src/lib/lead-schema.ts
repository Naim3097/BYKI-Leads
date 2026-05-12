// ─── Lead Schema (Zod) ────────────────────────────────────────────
// Single source of truth for the lead payload shape.
// Used by:
//   • /api/leads route handler (incoming validation)
//   • Dashboard render code
//   • BYKI app submission code (copy this file there too, or fetch types)
//
// Keep this file dependency-free except for `zod` so it's easy to share.

import { z } from 'zod';
import { BRANCH_IDS, type BranchId } from './branches';

// ── Status workflow ──────────────────────────────────────────────
export const LEAD_STATUSES = [
  'new',
  'contacted',
  'scheduled',
  'in-service',
  'completed',
  'no-show',
  'lost',
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const TIME_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

export const RISK_TIERS = ['green', 'yellow', 'orange', 'red'] as const;
export type RiskTier = (typeof RISK_TIERS)[number];

// ── Sub-schemas ──────────────────────────────────────────────────
const customerSchema = z.object({
  uid: z.string().min(1).max(128).nullable(),
  email: z.string().email().max(254).nullable(),
  name: z.string().min(1).max(120),
  phone: z.string().min(7).max(20), // loose — Malaysia formats vary
});

const vehicleSchema = z.object({
  make: z.string().min(1).max(40),
  model: z.string().min(1).max(60),
  year: z.number().int().gte(1980).lte(new Date().getFullYear() + 1),
  plate: z.string().min(1).max(15).nullable(),
  transmissionType: z.enum(['auto', 'manual', 'cvt', 'unknown']).default('unknown'),
});

const dtcSchema = z.object({
  code: z.string().min(2).max(10),
  description: z.string().max(300).default(''),
  source: z.enum(['stored', 'pending', 'permanent']),
});

const systemSchema = z.object({
  name: z.string().max(80),
  score: z.number().min(0).max(100),
  riskTier: z.enum(RISK_TIERS),
  findings: z.array(z.string().max(300)).max(20).default([]),
});

const diagnosticMatchSchema = z.object({
  severity: z.string().max(40),
  description: z.string().max(500),
  recommendation: z.string().max(500).default(''),
});

const diagnosisSchema = z.object({
  overallScore: z.number().min(0).max(100),
  overallRiskTier: z.enum(RISK_TIERS),
  systems: z.array(systemSchema).max(30).default([]),
  dtcs: z.array(dtcSchema).max(50).default([]),
  diagnosticMatches: z.array(diagnosticMatchSchema).max(50).default([]),
  rawReport: z.string().max(8000).default(''),
});

const preferredVisitSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD').nullable(),
  timeSlot: z.enum(TIME_SLOTS).nullable(),
  notes: z.string().max(500).nullable(),
});

// ── Public submission payload (BYKI → /api/leads) ────────────────
export const leadSubmissionSchema = z.object({
  branchId: z.enum(BRANCH_IDS as unknown as [BranchId, ...BranchId[]]),
  routingMethod: z.enum(['manual-pick', 'nearest-geo']),
  customer: customerSchema,
  vehicle: vehicleSchema,
  diagnosis: diagnosisSchema,
  preferredVisit: preferredVisitSchema,
  whatsappOpened: z.boolean().default(false),
  // App version helps debug schema drift later
  clientAppVersion: z.string().max(40).optional(),
});

export type LeadSubmission = z.infer<typeof leadSubmissionSchema>;

// ── Stored lead (Firestore document) ─────────────────────────────
// Adds server-controlled fields. createdAt is a Firestore Timestamp
// at rest; serialise to ISO string when sent to the client.
export interface StoredLead extends LeadSubmission {
  id: string;
  branchName: string;
  status: LeadStatus;
  assignedTo: string | null;
  createdAt: string; // ISO 8601 (after serialisation)
  updatedAt: string; // ISO 8601
  source: 'byki-app';
}

// ── Status update payload (dashboard → API or direct Firestore) ──
export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  assignedTo: z.string().min(1).max(128).nullable().optional(),
});
export type LeadUpdate = z.infer<typeof leadUpdateSchema>;

export const leadNoteSchema = z.object({
  text: z.string().min(1).max(1000),
});
export type LeadNote = z.infer<typeof leadNoteSchema>;
