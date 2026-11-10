import EstimateEditor from './EstimateEditor';
import StaffPanel from './StaffPanel';
import * as api from './services/api/apiClient';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Wrench,
  Mic,
  MicOff,
  Square,
  Play,
  Pause,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Search,
  Bell,
  Settings,
  FileText,
  ListOrdered,
  LayoutDashboard,
  PlusCircle,
  ChevronRight,
  ChevronDown,
  User,
  Laptop,
  Cpu,
  HardDrive,
  BatteryCharging,
  Sparkles,
  Volume2,
  ShieldAlert,
  ArrowUpRight,
  SlidersHorizontal,
  Printer,
  Check,
  X,
  Info,
  Sun,
  Moon,
  HelpCircle,
  Lock,
  RefreshCw,
  Edit3,
  Eye,
  AlertCircle,
  CheckSquare,
  Square as SquareIcon,
  ArrowRight,
  Menu,
  Phone,
  MapPin,
  Building2,
  Layers,
  Timer,
  Flame,
  Ban,
  FastForward,
  FileCheck,
  History,
  Send
} from 'lucide-react';

// ============================================================================
// 1. FRONTEND DATA MODELS & TYPESCRIPT INTERFACES (Section 14 & Section 17)
// ============================================================================

export type JobStatus =
  | 'Pending'
  | 'Awaiting Customer Approval'
  | 'In Repair'
  | 'Waiting for Parts'
  | 'Ready for Delivery'
  | 'Completed'
  | 'Cancelled';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low' | 'Blocked';

export type DeviceCategory = 'Laptop' | 'Desktop PC' | 'All-in-One' | 'Workstation';

export type EstimateStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Changes Requested';

export type ReminderType =
  | 'start_repair'
  | 'deadline_risk'
  | 'parts_availability'
  | 'customer_update'
  | 'estimate_approval';

export type ReminderSeverity = 'urgent' | 'today' | 'upcoming';
export type ReminderStatus = 'active' | 'done' | 'snoozed' | 'dismissed';

export type ActivityType =
  | 'job_created'
  | 'estimate_approved'
  | 'estimate_changes_requested'
  | 'repair_started'
  | 'repair_completed'
  | 'job_ready'
  | 'job_delayed'
  | 'priority_changed'
  | 'parts_updated';

export type PriorityStrategy = 'least_slack' | 'earliest_deadline';

export interface RepairTask {
  id: string;
  description: string;
  completed: boolean;
  estimatedMinutes?: number;
}

export interface Technician {
  id: string;
  name: string;
  role: string;
  active: boolean;
  skills: string[];
}

export interface JobCard {
  id: string;
  shopId: string;
  customerName: string;
  customerPhone?: string;
  deviceCategory: DeviceCategory;
  deviceBrand: string;
  deviceModel?: string;
  reportedIssues: string[];
  repairTasks: RepairTask[];
  partsTotal: number;
  labourTotal: number;
  grandTotal: number;
  estimatedDurationMinutes: number;
  remainingDurationMinutes: number;
  promisedDeliveryAt: string; // ISO string
  projectedStartAt?: string;
  projectedFinishAt?: string;
  assignedTechnicianId?: string;
  partsAvailable: boolean;
  missingPartName?: string;
  status: JobStatus;
  manualPriorityOverride?: PriorityLevel | null;
  manualPriorityReason?: string;
  notes?: string;
  warrantyNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Estimate {
  id: string;
  jobId: string;
  revision: number;
  partsTotal: number;
  labourTotal: number;
  grandTotal: number;
  approvedItems: string[];
  status: EstimateStatus;
  customerNote?: string;
  createdAt: string;
  approvedAt?: string;
  previousApprovedSnapshot?: {
    revision: number;
    partsTotal: number;
    labourTotal: number;
    grandTotal: number;
    approvedAt: string;
  };
}

export interface Reminder {
  id: string;
  jobId: string;
  type: ReminderType;
  message: string;
  triggerReason: string;
  triggerAt?: string;
  severity: ReminderSeverity;
  status: ReminderStatus;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  jobId?: string;
  type: ActivityType;
  description: string;
  createdAt: string;
}

export interface WorkshopSettings {
  workshopName: string;
  businessCategory: string;
  contactPhone: string;
  workshopAddress: string;
  currency: 'INR';
  timezone: 'Asia/Kolkata';
  openingTime: string; // "09:00"
  closingTime: string; // "19:00"
  workingDays: string[];
  defaultRepairDurationMinutes: number;
  defaultReminderWindowMinutes: 15 | 30 | 60;
  priorityStrategy: PriorityStrategy;
  allowManualPriorityOverride: boolean;
  jobStartAlertsEnabled: boolean;
  partsRemindersEnabled: boolean;
  completionRemindersEnabled: boolean;
  apiMode: 'mock' | 'backend';
  apiBaseUrl: string;
}

export interface ScheduledJobResult {
  job: JobCard;
  rank: number | null;
  computedPriority: PriorityLevel;
  slackMinutes: number | null;
  latestStartAt: string | null;
  projectedStartAt: string | null;
  projectedFinishAt: string | null;
  delayMinutes: number;
  isOverdue: boolean;
  isBlocked: boolean;
  blockReason?: string;
  needsPlanning: boolean;
  recommendationReason: string;
  spansNextDay: boolean;
}

// ============================================================================
// 2. FUTURE FASTAPI BACKEND INTEGRATION CONTRACTS (Section 17)
// ============================================================================

export interface TranscribeVoiceRequest {
  audioBlobUrl?: string;
  languageHint: 'hi-IN' | 'en-IN' | 'hinglish';
}
export interface TranscribeVoiceResponse {
  transcript: string;
  confidence: number;
  provider: 'gnani-prisma';
}

export interface ExtractJobRequest {
  transcript: string;
  referenceTimeIso: string;
}
export interface ExtractJobResponse {
  customerName: string;
  customerPhone?: string;
  deviceCategory: DeviceCategory;
  deviceBrand: string;
  deviceModel?: string;
  reportedIssues: string[];
  proposedTasks: string[];
  partsTotal: number;
  labourTotal: number;
  estimatedDurationMinutes: number | null;
  promisedTimeText?: string;
  promisedHour24?: number;
  requiresDateConfirmation: boolean;
  requiresDurationInput: boolean;
  isRecognizedSample: boolean;
}

export const PROPOSED_FASTAPI_ENDPOINTS = [
  { method: 'POST', path: '/api/voice/transcribe', description: 'Gnani Prisma STT audio-to-text transcription' },
  { method: 'POST', path: '/api/jobs/extract', description: 'Structured Hinglish repair extraction into JobCard schema' },
  { method: 'GET', path: '/api/jobs', description: 'List workshop repair job cards with filtering & pagination' },
  { method: 'POST', path: '/api/jobs', description: 'Create a new repair job card and initialize estimate' },
  { method: 'GET', path: '/api/jobs/{id}', description: 'Fetch single job card details, checklist & timeline' },
  { method: 'PATCH', path: '/api/jobs/{id}', description: 'Update job card fields, duration, status or priority override' },
  { method: 'GET', path: '/api/jobs/queue', description: 'Compute minimum-slack / EDF priority repair schedule' },
  { method: 'GET', path: '/api/reminders', description: 'Fetch active technician alerts and deadline risk reminders' },
  { method: 'PATCH', path: '/api/reminders/{id}', description: 'Mark reminder done, snoozed, or dismissed' },
  { method: 'POST', path: '/api/jobs/{id}/speech', description: 'Gnani Timbre TTS customer voice update synthesis' },
  { method: 'GET', path: '/api/estimates/{id}', description: 'Retrieve customer-facing estimate preview payload' },
  { method: 'POST', path: '/api/estimates/{id}/respond', description: 'Record customer approval or change request' },
] as const;

// ============================================================================
// 3. PURE UTILITIES: CURRENCY, DATES & SCHEDULING ALGORITHM
// ============================================================================

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2, minimumFractionDigits: 2,
});

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '₹0';
  return inrFormatter.format(amount);
}

export function calculateGrandTotal(partsTotal: number, labourTotal: number): number {
  const p = Number.isFinite(partsTotal) && partsTotal >= 0 ? partsTotal : 0;
  const l = Number.isFinite(labourTotal) && labourTotal >= 0 ? labourTotal : 0;
  return Math.round(p + l);
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Invalid time';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDateTimeFriendly(iso: string | null | undefined, nowRef: Date): string {
  if (!iso) return 'Needs deadline';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Needs deadline';

  const isSameDay =
    d.getFullYear() === nowRef.getFullYear() &&
    d.getMonth() === nowRef.getMonth() &&
    d.getDate() === nowRef.getDate();

  const tomorrow = new Date(nowRef);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate();

  const timeStr = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  if (isSameDay) return `Today, ${timeStr}`;
  if (isTomorrow) return `Tomorrow, ${timeStr}`;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${timeStr}`;
}

function parseHM(hm: string): { hours: number; minutes: number } {
  const [h, m] = (hm || '09:00').split(':').map((n) => parseInt(n, 10));
  return {
    hours: Number.isFinite(h) ? h : 9,
    minutes: Number.isFinite(m) ? m : 0,
  };
}

/**
 * Advances a cursor across workshop working hours (e.g. 09:00 - 19:00).
 * When work exceeds closing time, carries remaining minutes to the next working day's opening time.
 */
export function advanceWithinWorkingHours(
  startCursor: Date,
  durationMinutes: number,
  openingTime: string,
  closingTime: string
): { projectedStart: Date; projectedFinish: Date; spansNextDay: boolean } {
  const open = parseHM(openingTime);
  const close = parseHM(closingTime);

  const normalizeCursor = (d: Date): Date => {
    const c = new Date(d);
    const dayOpen = new Date(c);
    dayOpen.setHours(open.hours, open.minutes, 0, 0);
    const dayClose = new Date(c);
    dayClose.setHours(close.hours, close.minutes, 0, 0);

    // If invalid window (close <= open), fallback to 9-19
    if (dayClose <= dayOpen) {
      dayOpen.setHours(9, 0, 0, 0);
      dayClose.setHours(19, 0, 0, 0);
    }

    if (c < dayOpen) return dayOpen;
    if (c >= dayClose) {
      const nextOpen = new Date(dayOpen);
      nextOpen.setDate(nextOpen.getDate() + 1);
      return nextOpen;
    }
    return c;
  };

  const projectedStart = normalizeCursor(startCursor);
  let cursor = new Date(projectedStart);
  let remaining = Math.max(0, durationMinutes);
  let spansNextDay = cursor.getDate() !== startCursor.getDate();

  let safetyCounter = 0;
  while (remaining > 0 && safetyCounter < 30) {
    safetyCounter++;
    const dayClose = new Date(cursor);
    dayClose.setHours(close.hours, close.minutes, 0, 0);
    if (dayClose <= cursor) {
      dayClose.setHours(19, 0, 0, 0);
    }

    const availableTodayMinutes = Math.max(0, Math.round((dayClose.getTime() - cursor.getTime()) / 60000));
    if (remaining <= availableTodayMinutes) {
      cursor = new Date(cursor.getTime() + remaining * 60000);
      remaining = 0;
    } else {
      remaining -= availableTodayMinutes;
      const nextOpen = new Date(cursor);
      nextOpen.setDate(nextOpen.getDate() + 1);
      nextOpen.setHours(open.hours, open.minutes, 0, 0);
      cursor = nextOpen;
      spansNextDay = true;
    }
  }

  return { projectedStart, projectedFinish: cursor, spansNextDay };
}

/**
 * Pure heuristic priority queue scheduler (Section 9).
 */
export function computeSmartQueue(
  jobs: JobCard[],
  settings: WorkshopSettings,
  referenceNow: Date
): {
  actionableQueue: ScheduledJobResult[];
  blockedJobs: ScheduledJobResult[];
  allEvaluated: Record<string, ScheduledJobResult>;
} {
  const activeJobs = jobs.filter((j) => j.status !== 'Completed' && j.status !== 'Cancelled');
  const actionableCandidates: JobCard[] = [];
  const blockedResults: ScheduledJobResult[] = [];
  const allEvaluated: Record<string, ScheduledJobResult> = {};

  for (const job of activeJobs) {
    const hasValidDeadline = Boolean(job.promisedDeliveryAt && !isNaN(new Date(job.promisedDeliveryAt).getTime()));
    const hasValidDuration = Number.isFinite(job.remainingDurationMinutes) && job.remainingDurationMinutes > 0;

    if (!job.partsAvailable || job.status === 'Waiting for Parts') {
      const res: ScheduledJobResult = {
        job,
        rank: null,
        computedPriority: 'Blocked',
        slackMinutes: null,
        latestStartAt: null,
        projectedStartAt: null,
        projectedFinishAt: null,
        delayMinutes: 0,
        isOverdue: false,
        isBlocked: true,
        blockReason: job.missingPartName
          ? `Waiting for part: ${job.missingPartName}`
          : 'Blocked — required replacement parts unavailable',
        needsPlanning: false,
        recommendationReason: 'Cannot start until replacement parts are marked available.',
        spansNextDay: false,
      };
      blockedResults.push(res);
      allEvaluated[job.id] = res;
      continue;
    }

    if (job.status === 'Awaiting Customer Approval') {
      const res: ScheduledJobResult = {
        job,
        rank: null,
        computedPriority: 'Blocked',
        slackMinutes: null,
        latestStartAt: null,
        projectedStartAt: null,
        projectedFinishAt: null,
        delayMinutes: 0,
        isOverdue: false,
        isBlocked: true,
        blockReason: 'Awaiting mandatory customer estimate approval',
        needsPlanning: false,
        recommendationReason: 'Customer must approve the estimate before repair begins.',
        spansNextDay: false,
      };
      blockedResults.push(res);
      allEvaluated[job.id] = res;
      continue;
    }

    if (!hasValidDeadline || (!hasValidDuration && job.status !== 'Ready for Delivery')) {
      const res: ScheduledJobResult = {
        job,
        rank: null,
        computedPriority: 'Blocked',
        slackMinutes: null,
        latestStartAt: null,
        projectedStartAt: null,
        projectedFinishAt: null,
        delayMinutes: 0,
        isOverdue: false,
        isBlocked: true,
        blockReason: !hasValidDeadline ? 'Needs Planning — missing promised delivery deadline' : 'Needs Planning — missing repair duration',
        needsPlanning: true,
        recommendationReason: 'Set delivery deadline and estimated repair duration to schedule.',
        spansNextDay: false,
      };
      blockedResults.push(res);
      allEvaluated[job.id] = res;
      continue;
    }

    // Ready for delivery jobs with 0 remaining minutes don't block the bench, but if they still have final QC minutes or we want to list actionable workbench jobs:
    if (job.status === 'Ready for Delivery' && job.remainingDurationMinutes <= 0) {
      const dueMs = new Date(job.promisedDeliveryAt).getTime();
      const res: ScheduledJobResult = {
        job,
        rank: null,
        computedPriority: 'Low',
        slackMinutes: Math.round((dueMs - referenceNow.getTime()) / 60000),
        latestStartAt: job.promisedDeliveryAt,
        projectedStartAt: referenceNow.toISOString(),
        projectedFinishAt: referenceNow.toISOString(),
        delayMinutes: 0,
        isOverdue: false,
        isBlocked: false,
        needsPlanning: false,
        recommendationReason: 'Repair work finished — ready for customer pickup.',
        spansNextDay: false,
      };
      allEvaluated[job.id] = res;
      continue;
    }

    actionableCandidates.push(job);
  }

  // Initial pass to compute Latest Start & Initial Slack from referenceNow
  const initialStart = advanceWithinWorkingHours(
    referenceNow,
    0,
    settings.openingTime,
    settings.closingTime
  ).projectedStart;

  const overrideWeight = (p?: PriorityLevel | null): number => {
    if (!settings.allowManualPriorityOverride || !p) return 0;
    if (p === 'Critical') return 4;
    if (p === 'High') return 3;
    if (p === 'Medium') return 2;
    if (p === 'Low') return 1;
    return 0;
  };

  const enriched = actionableCandidates.map((job) => {
    const dueMs = new Date(job.promisedDeliveryAt).getTime();
    const latestStartMs = dueMs - job.remainingDurationMinutes * 60000;
    const slackMinutes = Math.round((latestStartMs - initialStart.getTime()) / 60000);
    return {
      job,
      dueMs,
      latestStartMs,
      slackMinutes,
    };
  });

  // Sort rules:
  // 1. In-progress work ("In Repair") stays at the top of the bench unless status changes
  // 2. Manual Priority Override if enabled
  // 3. Chosen strategy: Least Slack First vs Earliest Deadline First
  enriched.sort((a, b) => {
    const aInRepair = a.job.status === 'In Repair' ? 1 : 0;
    const bInRepair = b.job.status === 'In Repair' ? 1 : 0;
    if (aInRepair !== bInRepair) return bInRepair - aInRepair;

    const aOverride = overrideWeight(a.job.manualPriorityOverride);
    const bOverride = overrideWeight(b.job.manualPriorityOverride);
    if (aOverride !== bOverride) return bOverride - aOverride;

    if (settings.priorityStrategy === 'earliest_deadline') {
      if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
      return a.slackMinutes - b.slackMinutes;
    }
    // Default: least_slack
    if (a.slackMinutes !== b.slackMinutes) return a.slackMinutes - b.slackMinutes;
    return a.dueMs - b.dueMs;
  });

  // Sequential single-technician scheduling across working hours
  let cursor = new Date(initialStart);
  const actionableQueue: ScheduledJobResult[] = [];

  enriched.forEach((item, index) => {
    const { job, dueMs, latestStartMs, slackMinutes } = item;
    const { projectedStart, projectedFinish, spansNextDay } = advanceWithinWorkingHours(
      cursor,
      job.remainingDurationMinutes,
      settings.openingTime,
      settings.closingTime
    );
    cursor = new Date(projectedFinish);

    const delayMinutes = Math.max(0, Math.round((projectedFinish.getTime() - dueMs) / 60000));
    const isOverdue = referenceNow.getTime() > dueMs || delayMinutes > 0;

    let computedPriority: PriorityLevel = 'Medium';
    if (settings.allowManualPriorityOverride && job.manualPriorityOverride) {
      computedPriority = job.manualPriorityOverride;
    } else if (delayMinutes > 0 || slackMinutes < 0) {
      computedPriority = 'Critical';
    } else if (slackMinutes <= 60) {
      computedPriority = 'High';
    } else if (slackMinutes <= 210) {
      computedPriority = 'Medium';
    } else {
      computedPriority = 'Low';
    }

    let recommendationReason = '';
    if (job.status === 'In Repair') {
      recommendationReason = `Currently active on workbench (${job.remainingDurationMinutes} mins left). Finish before switching tasks.`;
    } else if (settings.allowManualPriorityOverride && job.manualPriorityOverride) {
      recommendationReason = `Manually pinned to ${job.manualPriorityOverride} priority${job.manualPriorityReason ? `: "${job.manualPriorityReason}"` : '.'}`;
    } else if (delayMinutes > 0) {
      recommendationReason = `Needs ${job.remainingDurationMinutes} minutes and is projected ${delayMinutes} minutes past promised delivery.`;
    } else if (slackMinutes <= 60) {
      recommendationReason = `This job needs ${job.remainingDurationMinutes} minutes and has the least remaining delivery buffer (${Math.max(0, slackMinutes)}m slack).`;
    } else {
      recommendationReason = `Requires ${job.remainingDurationMinutes} minutes with ${slackMinutes} minutes of scheduling buffer before deadline.`;
    }

    const res: ScheduledJobResult = {
      job,
      rank: index + 1,
      computedPriority,
      slackMinutes,
      latestStartAt: new Date(latestStartMs).toISOString(),
      projectedStartAt: projectedStart.toISOString(),
      projectedFinishAt: projectedFinish.toISOString(),
      delayMinutes,
      isOverdue,
      isBlocked: false,
      needsPlanning: false,
      recommendationReason,
      spansNextDay,
    };

    actionableQueue.push(res);
    allEvaluated[job.id] = res;
  });

  return { actionableQueue, blockedJobs: blockedResults, allEvaluated };
}

// ============================================================================
// 4. REALISTIC 20 SAMPLE INDIAN LAPTOP REPAIR JOBS (Section 15)
// ============================================================================

export const DEFAULT_SETTINGS: WorkshopSettings = {
  workshopName: 'Workshop',
  businessCategory: 'Laptop & Computer Repair Center',
  contactPhone: '',
  workshopAddress: '',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  openingTime: '09:00',
  closingTime: '19:00',
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  defaultRepairDurationMinutes: 60,
  defaultReminderWindowMinutes: 30,
  priorityStrategy: 'least_slack',
  allowManualPriorityOverride: true,
  jobStartAlertsEnabled: true,
  partsRemindersEnabled: true,
  completionRemindersEnabled: true,
  apiMode: 'backend',
  apiBaseUrl: '/api/v1',
};

export const SAMPLE_HINGLISH_TRANSCRIPT =
  'Ramesh ji ka Lenovo laptop aaya hai, fan dead hai, thermal paste change karna hai, SSD 512GB lagani hai. Parts ka 3200, labour 400, shaam 7 baje tak ready.';

const PriorityBadge: React.FC<{
  priority: PriorityLevel;
  override?: boolean;
  reason?: string;
}> = ({ priority, override, reason }) => {
  const styles: Record<PriorityLevel, string> = {
    Critical: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    High: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    Medium: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    Blocked: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  };

  return (
    <span
      title={override ? `Manual Priority Override${reason ? `: ${reason}` : ''}` : `Computed Priority: ${priority}`}
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[priority]}`}
    >
      {priority === 'Critical' && <Flame className="w-3 h-3 shrink-0" />}
      {priority === 'Blocked' && <Ban className="w-3 h-3 shrink-0" />}
      <span>{priority}</span>
      {override && (
        <span className="ml-0.5 px-1 rounded bg-black/10 dark:bg-white/10 text-[10px] uppercase tracking-wider">
          Manual
        </span>
      )}
    </span>
  );
};

const JobStatusBadge: React.FC<{ status: JobStatus }> = ({ status }) => {
  const map: Record<JobStatus, string> = {
    Pending: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    'Awaiting Customer Approval':
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    'In Repair':
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    'Waiting for Parts':
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    'Ready for Delivery':
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    Completed:
      'bg-green-100 text-green-800 border-green-300 dark:bg-green-950/70 dark:text-green-300 dark:border-green-800',
    Cancelled:
      'bg-neutral-100 text-neutral-500 border-neutral-200 line-through dark:bg-neutral-900 dark:text-neutral-500 dark:border-neutral-800',
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border ${map[status]}`}>
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === 'In Repair'
            ? 'bg-blue-600 animate-pulse'
            : status === 'Ready for Delivery' || status === 'Completed'
            ? 'bg-emerald-600'
            : status === 'Waiting for Parts'
            ? 'bg-rose-600'
            : status === 'Awaiting Customer Approval'
            ? 'bg-amber-500'
            : 'bg-slate-400'
        }`}
      />
      {status}
    </span>
  );
};

// ============================================================================
// 7. MAIN APPLICATION COMPONENT
// ============================================================================

type RoutePage =
  | 'overview'
  | 'jobs'
  | 'create-job'
  | 'job-detail'
  | 'queue'
  | 'reminders'
  | 'estimates'
  | 'estimate-preview'
  | 'settings';

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'warning' | 'danger' | 'info';
}



export default function App({ user, onLogout }: { user: api.Me; onLogout: () => Promise<void> }) {
  const [referenceNow, setReferenceNow] = useState(() => new Date());
  const [server, setServer] = useState<api.WorkshopData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [technicianId, setTechnicianId] = useState('');
  const refresh = useCallback(async (replaceSettings = false) => {
    const data = await api.loadWorkshop();
    setServer(data); setJobs(data.jobs); setEstimates(data.estimates); setActivities(data.activities);
    setTechnicianId(data.technicians[0]?.id || '');
    if (replaceSettings) setSettings(api.mapSettings(data.workshop, DEFAULT_SETTINGS));
    setLoadError('');
  }, []);
  useEffect(() => {
    let active = true;
    refresh(true).catch(e => active && setLoadError(e.message));
    const timer = window.setInterval(() => {
      setReferenceNow(new Date());
      refresh().catch(e => active && setLoadError(e.message));
    }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [refresh]);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Navigation state
  const [activePage, setActivePage] = useState<RoutePage>('overview');
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [selectedEstimateJobId, setSelectedEstimateJobId] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState<boolean>(false);
  const [helpModalOpen, setHelpModalOpen] = useState<boolean>(false);

  const [jobs, setJobs] = useState<JobCard[]>([]);
  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [settings, setSettings] = useState<WorkshopSettings>(() => api.mapSettings(user.workshop, DEFAULT_SETTINGS));

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const addToast = useCallback(
    (title: string, description?: string, variant: ToastMessage['variant'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Activity logger
  const logActivity = useCallback((type: ActivityType, description: string, jobId?: string) => {
    const newAct: ActivityEvent = {
      id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      jobId,
      type,
      description,
      createdAt: new Date().toISOString(),
    };
    setActivities((prev) => [newAct, ...prev.slice(0, 29)]);
  }, []);

  // Confirmation Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    onConfirm: () => void;
  } | null>(null);

  const { actionableQueue, blockedJobs, allEvaluated } = server?.queue || { actionableQueue: [], blockedJobs: [], allEvaluated: {} };
  const reminders = server?.reminders || [];
  const unreadReminderCount = reminders.filter(r => r.status === 'active').length;
  const dashboardMetrics = {
    totalActive: server?.metrics.total_active || 0, dueTodayCount: server?.metrics.due_today || 0,
    atRiskCount: server?.metrics.high_risk || 0, waitingPartsCount: server?.metrics.waiting_for_parts || 0,
    completedTodayCount: server?.metrics.completed || 0,
    atRiskList: jobs.filter(j => allEvaluated[j.id]?.delayMinutes > 0).map(job => ({ job, eval: allEvaluated[job.id] })),
  };
  const mutate = async (work: () => Promise<unknown>, title: string) => {
    setBusy(true);
    try { await work(); await refresh(); addToast(title); }
    catch (e) { addToast('Could not save', (e as Error).message, 'danger'); await refresh().catch(() => {}); }
    finally { setBusy(false); }
  };
  const updateReminder = (id: string, status: string) => void mutate(() => api.request('/reminders/' + id,
    { status, snooze_minutes: 30 }, 'PATCH'), 'Reminder updated');
  const saveSettings = () => server && void mutate(async () => {
    await api.request('/workshops/current', api.settingsUpdate(settings, server.workshop), 'PATCH');
    await refresh(true);
  }, 'Workshop settings saved');

  // Global Header Search
  const [globalSearch, setGlobalSearch] = useState('');
  const [jobsPageSearch, setJobsPageSearch] = useState('');
  const [jobsStatusFilter, setJobsStatusFilter] = useState<string>('All Jobs');
  const [jobsPriorityFilter, setJobsPriorityFilter] = useState<string>('All');
  const [jobsDueFilter, setJobsDueFilter] = useState<string>('All');
  const [jobsSortBy, setJobsSortBy] = useState<'deadline' | 'created'>('deadline');

  // Navigation Helpers
  const openJobDetails = (jobId: string) => {
    setSelectedJobId(jobId);
    setActivePage('job-detail');
    setMobileMenuOpen(false);
    setNotificationDrawerOpen(false);
  };

  const openEstimatePreview = (jobId: string) => {
    setSelectedEstimateJobId(jobId);
    setActivePage('estimate-preview');
    setMobileMenuOpen(false);
  };

  // ============================================================================
  // 8. CORE MUTATION HANDLERS (Update state, queue, estimates & activity feed)
  // ============================================================================

  const updateJob = useCallback(
    (jobId: string, updater: (prev: JobCard) => JobCard, toastTitle?: string, activityText?: string, actType: ActivityType = 'priority_changed') => {
      const original = server?.rawJobs.find(j => j.id === jobId);
      if (!original || busy) return;
      const previous = api.mapJob(original), next = updater(previous);
      void mutate(async () => {
        await api.request('/jobs/' + jobId, api.jobUpdate(next, original), 'PATCH');
      }, toastTitle || 'Job saved');
    }, [server, busy, refresh]
  );

  const handleStatusChange = useCallback(
    (jobId: string, newStatus: JobStatus) => {
      const target = jobs.find((j) => j.id === jobId);
      if (!target) return;

      const applyChange = () => {
        updateJob(
          jobId,
          (j) => ({
            ...j,
            status: newStatus,
            partsAvailable: newStatus === 'Waiting for Parts' ? false : newStatus === 'In Repair' ? true : j.partsAvailable,
            remainingDurationMinutes:
              newStatus === 'Completed' || newStatus === 'Ready for Delivery'
                ? 0
                : j.remainingDurationMinutes === 0 && newStatus === 'In Repair'
                ? j.estimatedDurationMinutes || 45
                : j.remainingDurationMinutes,
            repairTasks:
              newStatus === 'Completed'
                ? j.repairTasks.map((t) => ({ ...t, completed: true }))
                : j.repairTasks,
          }),
          `${jobId} marked as ${newStatus}`,
          `${jobId} (${target.deviceBrand} ${target.deviceModel || ''}) status changed to ${newStatus}.`,
          newStatus === 'Completed'
            ? 'repair_completed'
            : newStatus === 'In Repair'
            ? 'repair_started'
            : newStatus === 'Ready for Delivery'
            ? 'job_ready'
            : 'priority_changed'
        );


      };

      if (newStatus === 'Cancelled' || newStatus === 'Completed') {
        setConfirmDialog({
          open: true,
          title: `Confirm ${newStatus}: ${jobId}`,
          description:
            newStatus === 'Completed'
              ? `Mark ${jobId} (${target.customerName}'s ${target.deviceBrand}) as Completed? This will remove it from the active repair queue and recalculate remaining job schedules.`
              : `Cancel ${jobId} (${target.customerName})? This will remove the job from active workshop scheduling.`,
          confirmLabel: newStatus === 'Completed' ? 'Mark Completed' : 'Cancel Job',
          variant: newStatus === 'Cancelled' ? 'danger' : 'primary',
          onConfirm: () => {
            applyChange();
            setConfirmDialog(null);
          },
        });
      } else {
        applyChange();
      }
    },
    [jobs, updateJob, addToast]
  );

  const handleApproveEstimate = (jobId: string) => {
    const original = server?.rawJobs.find(j => j.id === jobId); if (!original) return;
    setConfirmDialog({ open: true, title: 'Record customer approval?',
      description: 'Record approval only after the customer has authorized this estimate.', confirmLabel: 'Record approval',
      variant: 'primary', onConfirm: () => {
        setConfirmDialog(null);
        void mutate(() => api.request('/estimates/' + original.estimate.id + '/respond',
          { version: original.estimate.version, decision: 'approved', note: 'Approval recorded by authorized workshop staff' }), 'Approval recorded');
      } });
  };
  const handleRequestEstimateChanges = (jobId: string, note: string) => {
    const original = server?.rawJobs.find(j => j.id === jobId); if (!original) return;
    void mutate(() => api.request('/estimates/' + original.estimate.id + '/respond',
      { version: original.estimate.version, decision: 'changes_requested', note }), 'Changes requested');
  };

  // ============================================================================
  // 9. VOICE JOB CARD CREATOR STATE & WORKFLOW (Section 6)
  // ============================================================================

  const [voiceCreatorMode, setVoiceCreatorMode] = useState<'voice' | 'manual'>('voice');
  const [voiceStage, setVoiceStage] = useState<'idle' | 'transcribing' | 'extracting' | 'ready' | 'error'>('idle');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>([22, 35, 18, 48, 30, 65, 42, 25, 50, 38, 28, 60, 32, 44, 24, 52]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const waveformIntervalRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Clean up audio URL & mic stream on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (waveformIntervalRef.current) window.clearInterval(waveformIntervalRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  const stopRecordingInternal = useCallback(() => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (waveformIntervalRef.current) {
      window.clearInterval(waveformIntervalRef.current);
      waveformIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const handleStartRecording = async () => {
    setVoiceCreatorMode('voice');
    setMicPermissionError(null); setFormErrors([]); setVoiceStage('idle');
    setTranscriptText(''); setDraftCustomerName(''); setDraftBrand(''); setDraftPartsCost(''); setDraftLabourCost(''); setExtractionBanner(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicPermissionError(
        'Browser microphone recording (MediaRecorder) is unavailable in this environment. Type your repair note below instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        if (audioChunksRef.current.length > 0) {
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          void handleTranscribe(blob);
          const nextUrl = URL.createObjectURL(blob);
          setAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextUrl;
          });
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev + 1 >= 30) {
            stopRecordingInternal();
            return 30;
          }
          return prev + 1;
        });
      }, 1000);

      waveformIntervalRef.current = window.setInterval(() => {
        setWaveformBars((prev) => prev.map(() => Math.floor(15 + Math.random() * 75)));
      }, 140);
    } catch (err: any) {
      setMicPermissionError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access or enter the job manually.'
          : 'Could not access the microphone. Use manual entry instead.'
      );
      setIsRecording(false);
    }
  };

  const handleDeleteRecording = () => {
    stopRecordingInternal();
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setRecordingSeconds(0);
  };

  // Transcript & Extracted Job Card Form State
  const [transcriptText, setTranscriptText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [hasExtracted, setHasExtracted] = useState<boolean>(false);
  const [extractionBanner, setExtractionBanner] = useState<string | null>(null);

  const [draftCustomerName, setDraftCustomerName] = useState<string>('');
  const [draftCustomerPhone, setDraftCustomerPhone] = useState<string>('');
  const [draftCategory, setDraftCategory] = useState<DeviceCategory>('Laptop');
  const [draftBrand, setDraftBrand] = useState<string>('');
  const [draftModel, setDraftModel] = useState<string>('');
  const [draftIssueText, setDraftIssueText] = useState<string>('');
  const [draftTasksText, setDraftTasksText] = useState<string>('');
  const [draftPartsCost, setDraftPartsCost] = useState<string>('0');
  const [draftLabourCost, setDraftLabourCost] = useState<string>('0');
  const [draftDurationMins, setDraftDurationMins] = useState<string>('');
  const [draftDeliveryDateChoice, setDraftDeliveryDateChoice] = useState<'today' | 'tomorrow' | 'custom' | ''>('');
  const [draftCustomDate, setDraftCustomDate] = useState<string>(() => referenceNow.toISOString().slice(0, 10));
  const [draftDeliveryTime, setDraftDeliveryTime] = useState<string>('19:00');
  const [draftPartsAvailable, setDraftPartsAvailable] = useState<boolean>(true);
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const draftGrandTotal = useMemo(() => {
    const p = parseFloat(draftPartsCost) || 0;
    const l = parseFloat(draftLabourCost) || 0;
    return calculateGrandTotal(p, l);
  }, [draftPartsCost, draftLabourCost]);

  const handleLoadSampleTranscript = () => {
    setVoiceCreatorMode('voice');
    setTranscriptText(SAMPLE_HINGLISH_TRANSCRIPT);
    setExtractionBanner(null);
    addToast('Sample Transcript Loaded', 'Review this example before extraction; it is not a saved job.', 'info');
  };

  const handleRunDemoExtraction = async (text = transcriptText) => {
    if (!text.trim()) { setFormErrors(['Enter or transcribe a repair note first.']); return; }
    setIsExtracting(true); setFormErrors([]);
    try {
      const result = await api.request<{fields: Record<string, unknown>; warnings: string[]}>('/voice/extract', { transcript: text });
      const f = result.fields;
      if (f.multiple_jobs) throw new Error('This recording contains more than one job. Please record one customer and device at a time.');
      setDraftCustomerName(String(f.customer_name || '')); setDraftCustomerPhone(String(f.customer_phone || ''));
      setDraftBrand(String(f.brand || '')); setDraftModel(String(f.model || ''));
      setDraftIssueText((f.issues as string[] || []).join('\n')); setDraftTasksText((f.tasks as string[] || []).join('\n'));
      setDraftPartsCost(String(f.parts_total ?? '')); setDraftLabourCost(String(f.labour_total ?? ''));
      setDraftDurationMins(String(f.estimated_minutes ?? '')); setDraftDeliveryDateChoice('');
      setHasExtracted(true); setVoiceStage('ready'); setExtractionBanner(result.warnings.join(' '));
    } catch(e) { setVoiceStage('error'); setFormErrors([(e as Error).message]); } finally { setIsExtracting(false); }
  };
  const handleTranscribe = async (recorded?: Blob) => {
    if (!recorded && !audioUrl) return; setBusy(true); setVoiceStage('transcribing'); setFormErrors([]);
    try {
      const blob: Blob = recorded ?? await fetch(audioUrl!).then(r => r.blob());
      const wav = await api.toWav(blob);
      const form = new FormData(); form.append('audio', wav, 'recording.wav');
      const result = await api.request<{transcript:string}>('/voice/transcribe', form);
      if (!result.transcript.trim()) throw new Error('No speech was detected. Please record again, closer to the microphone.');
      setTranscriptText(result.transcript); setVoiceStage('extracting'); await handleRunDemoExtraction(result.transcript);
    } catch(e) { setVoiceStage('error'); setFormErrors([(e as Error).message]); } finally { setBusy(false); }
  };

  const resetCreatorForm = () => {
    setVoiceStage('idle');
    setTranscriptText('');
    setHasExtracted(false);
    setExtractionBanner(null);
    setDraftCustomerName('');
    setDraftCustomerPhone('');
    setDraftCategory('Laptop');
    setDraftBrand('');
    setDraftModel('');
    setDraftIssueText('');
    setDraftTasksText('');
    setDraftPartsCost('0');
    setDraftLabourCost('0');
    setDraftDurationMins('');
    setDraftDeliveryDateChoice('');
    setDraftDeliveryTime('19:00');
    setDraftPartsAvailable(true);
    setDraftNotes('');
    setFormErrors([]);
    handleDeleteRecording();
  };

  const handleSaveCreatedJob = async (mode: 'draft' | 'queue') => {
    const errs: string[] = [];
    if (!draftCustomerName.trim()) errs.push('Customer Name is required.');
    if (!draftBrand.trim()) errs.push('Device Brand is required.');

    const partsNum = Number(draftPartsCost);
    const labourNum = Number(draftLabourCost);
    if (!Number.isFinite(partsNum) || partsNum < 0) errs.push('Parts Cost must be 0 or a positive amount.');
    if (!Number.isFinite(labourNum) || labourNum < 0) errs.push('Labour Cost must be 0 or a positive amount.');

    const durNum = Number(draftDurationMins);
    if (mode === 'queue' && (!Number.isFinite(durNum) || durNum <= 0 || durNum > 1440)) {
      errs.push('Please enter a valid Expected Repair Duration (10–1440 minutes) to schedule in the queue.');
    }
    if (mode === 'queue' && !draftDeliveryDateChoice) {
      errs.push('Please confirm the promised delivery date and time.');
    }

    if (errs.length > 0) {
      setFormErrors(errs);
      return;
    }
    setFormErrors([]);

    // Compute promisedDeliveryAt ISO timestamp
    const targetDate = new Date(referenceNow);
    if (draftDeliveryDateChoice === 'tomorrow') {
      targetDate.setDate(targetDate.getDate() + 1);
    } else if (draftDeliveryDateChoice === 'custom' && draftCustomDate) {
      const [y, m, d] = draftCustomDate.split('-').map(Number);
      if (y && m && d) targetDate.setFullYear(y, m - 1, d);
    }
    const [hh, mm] = (draftDeliveryTime || '19:00').split(':').map(Number);
    targetDate.setHours(Number.isFinite(hh) ? hh : 19, Number.isFinite(mm) ? mm : 0, 0, 0);

    setBusy(true);
    try {
      const saved = await api.request<api.ServerJob>('/jobs', {
        confirmed: true, customer: { name: draftCustomerName.trim(), phone: draftCustomerPhone.trim() || null },
        device_type: draftCategory, brand: draftBrand.trim(), model: draftModel.trim() || null,
        title: `${draftBrand} repair`, description: draftIssueText, notes: draftNotes || null,
        estimated_minutes: durNum > 0 ? durNum : null, remaining_minutes: durNum > 0 ? durNum : null,
        promised_at: draftDeliveryDateChoice ? targetDate.toISOString() : null,
        parts_available: draftPartsAvailable, approval_required: mode === 'draft',
        status: mode === 'draft' ? 'waiting_for_approval' : draftPartsAvailable ? 'ready_to_start' : 'waiting_for_parts',
        technician_id: technicianId || null, source: voiceCreatorMode === 'voice' ? 'voice' : 'manual',
        tasks: draftTasksText.split('\n').filter(t => t.trim()).map(description => ({ description, completed: false })),
        items: api.items(draftPartsCost || '0', draftLabourCost || '0'),
      });
      await refresh(); addToast('Job saved', `Estimate ₹${saved.estimate.total}`);
    } catch(e) { setFormErrors([(e as Error).message]); return; } finally { setBusy(false); }
    resetCreatorForm();
    setJobsStatusFilter('All Jobs');
    setActivePage('jobs');
  };

  // ============================================================================
  // 10. QUICK EDIT DRAWER / MODAL FOR JOBS
  // ============================================================================

  const [editingJob, setEditingJob] = useState<JobCard | null>(null);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editParts, setEditParts] = useState('0');
  const [editLabour, setEditLabour] = useState('0');
  const [editRemainingMins, setEditRemainingMins] = useState('60');
  const [editPromisedIso, setEditPromisedIso] = useState('');
  const [editOverride, setEditOverride] = useState<string>('None');
  const [editOverrideReason, setEditOverrideReason] = useState('');

  const openEditDrawer = (job: JobCard) => {
    setEditingJob(job);
    setEditCustomerName(job.customerName);
    setEditPhone(job.customerPhone || '');
    setEditBrand(job.deviceBrand);
    setEditModel(job.deviceModel || '');
    setEditParts(String(job.partsTotal));
    setEditLabour(String(job.labourTotal));
    setEditRemainingMins(String(job.remainingDurationMinutes));
    // Format local datetime-local string
    const d = new Date(job.promisedDeliveryAt);
    const pad = (n: number) => String(n).padStart(2, '0');
    const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    setEditPromisedIso(localIso);
    setEditOverride(job.manualPriorityOverride || 'None');
    setEditOverrideReason(job.manualPriorityReason || '');
  };

  const handleSaveJobEdit = () => {
    if (!editingJob) return;
    const p = Number(editParts);
    const l = Number(editLabour);
    const rem = Math.max(0, Math.min(1440, Math.round(Number(editRemainingMins) || 0)));
    const parsedDate = editPromisedIso ? new Date(editPromisedIso) : new Date(editingJob.promisedDeliveryAt);
    const validIso = isNaN(parsedDate.getTime()) ? editingJob.promisedDeliveryAt : parsedDate.toISOString();

    const priceChanged = p !== editingJob.partsTotal || l !== editingJob.labourTotal;

    updateJob(
      editingJob.id,
      (j) => ({
        ...j,
        customerName: editCustomerName.trim() || j.customerName,
        customerPhone: editPhone.trim() || undefined,
        deviceBrand: editBrand.trim() || j.deviceBrand,
        deviceModel: editModel.trim() || undefined,
        partsTotal: p,
        labourTotal: l,
        grandTotal: calculateGrandTotal(p, l),
        remainingDurationMinutes: rem,
        promisedDeliveryAt: validIso,
        manualPriorityOverride:
          editOverride === 'None' ? null : (editOverride as PriorityLevel),
        manualPriorityReason:
          editOverride === 'None' ? undefined : editOverrideReason.trim() || 'Technician manual override',
      }),
      `Updated ${editingJob.id}`,
      `Updated details & schedule parameters for ${editingJob.id} (${editCustomerName}).`,
      'priority_changed'
    );

    setEditingJob(null);
  };

  // Greeting based on local hour
  const greetingText = useMemo(() => {
    const hr = referenceNow.getHours();
    if (hr < 12) return 'Good morning, Technician';
    if (hr < 17) return 'Good afternoon, Technician';
    return 'Good evening, Technician';
  }, [referenceNow]);

  // Filtered & sorted jobs for Page 3 (/jobs)
  const filteredJobs = useMemo(() => {
    const query = (jobsPageSearch || globalSearch).trim().toLowerCase();
    return jobs
      .filter((job) => {
        if (jobsStatusFilter !== 'All Jobs' && job.status !== jobsStatusFilter) return false;
        const ev = allEvaluated[job.id];
        const prio = ev?.computedPriority || 'Low';
        if (jobsPriorityFilter !== 'All' && prio !== jobsPriorityFilter) return false;

        if (jobsDueFilter === 'Due Today') {
          const d = new Date(job.promisedDeliveryAt);
          if (
            d.getFullYear() !== referenceNow.getFullYear() ||
            d.getMonth() !== referenceNow.getMonth() ||
            d.getDate() !== referenceNow.getDate()
          )
            return false;
        } else if (jobsDueFilter === 'Overdue / At Risk') {
          if (!ev || (!ev.isOverdue && ev.delayMinutes === 0)) return false;
        }

        if (query) {
          const hay = `${job.id} ${job.customerName} ${job.deviceBrand} ${job.deviceModel || ''} ${job.reportedIssues.join(' ')}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (jobsSortBy === 'deadline') {
          return new Date(a.promisedDeliveryAt).getTime() - new Date(b.promisedDeliveryAt).getTime();
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [
    jobs,
    jobsPageSearch,
    globalSearch,
    jobsStatusFilter,
    jobsPriorityFilter,
    jobsDueFilter,
    jobsSortBy,
    allEvaluated,
    referenceNow,
  ]);

  // Currently selected job for Page 4 (/jobs/:id)
  const currentDetailJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) || jobs[0],
    [jobs, selectedJobId]
  );
  const currentDetailEstimate = useMemo(
    () => estimates.find((e) => e.jobId === currentDetailJob?.id),
    [estimates, currentDetailJob]
  );
  const currentDetailEval = useMemo(
    () => (currentDetailJob ? allEvaluated[currentDetailJob.id] : undefined),
    [allEvaluated, currentDetailJob]
  );

  // Local state inside Job Details for adding a checklist item or editing draft estimate
  const [newChecklistTask, setNewChecklistTask] = useState('');
  const [detailRevisionNote, setDetailRevisionNote] = useState('');

  // ============================================================================
  // 11. RENDER NAVIGATION & PAGE VIEWS
  // ============================================================================

  const navItems: { id: RoutePage; label: string; icon: React.ReactNode; badge?: number | string }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'jobs', label: 'Job Cards', icon: <Wrench className="w-4 h-4" />, badge: jobs.filter((j) => j.status !== 'Completed' && j.status !== 'Cancelled').length },
    { id: 'create-job', label: 'Create Job', icon: <Mic className="w-4 h-4" />, badge: 'Voice' },
    { id: 'estimates', label: 'Estimates', icon: <FileText className="w-4 h-4" /> },
    ...(user.role !== 'technician' ? [{ id: 'settings' as RoutePage, label: 'Settings', icon: <Settings className="w-4 h-4" /> }] : []),
  ];

  const pageTitleMap: Record<RoutePage, { title: string; route: string }> = {
    overview: { title: 'Workshop Overview', route: '/' },
    jobs: { title: 'All Job Cards', route: '/jobs' },
    'create-job': { title: 'New repair job', route: '/jobs/new' },
    'job-detail': { title: `Job Details — ${currentDetailJob?.id || ''}`, route: `/jobs/${currentDetailJob?.id || ''}` },
    queue: { title: 'Smart Repair Priority Queue', route: '/queue' },
    reminders: { title: 'Technician Reminders & Alerts', route: '/reminders' },
    estimates: { title: 'Customer Estimates', route: '/estimates' },
    'estimate-preview': { title: `Customer Estimate Preview — ${selectedEstimateJobId}`, route: `/preview/estimate/${selectedEstimateJobId}` },
    settings: { title: 'Workshop & System Settings', route: '/settings' },
  };

  if (!server) return <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
    <h1 className="text-xl font-bold">MistriDesk</h1>
    <p role={loadError ? 'alert' : 'status'}>{loadError || 'Loading your workshop…'}</p>
    {loadError && <button type="button" onClick={() => void refresh(true).catch(e => setLoadError(e.message))}>Retry workshop connection</button>}
    <button type="button" onClick={() => void onLogout()}>Sign out</button>
  </main>;

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100 flex flex-col md:flex-row font-sans antialiased selection:bg-blue-600 selection:text-white">
        {/* ===================================================================
            DESKTOP SIDEBAR
        =================================================================== */}
        <aside
          className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-slate-900 border-r border-[#E2E8F0] dark:border-slate-800 transition-all duration-200 ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActivePage('overview')}
              className="flex items-center gap-2.5 text-left focus:outline-none group"
            >
              <div className="w-9 h-9 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shadow-sm group-hover:bg-[#1D4ED8] transition-colors shrink-0">
                <Wrench className="w-5 h-5" />
              </div>
              {!sidebarCollapsed && (
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
                      MistriDesk
                    </span>
                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      v1.0
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[155px]">
                    Bolo. Estimate Banao. Kaam Track Karo.
                  </p>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          {/* Primary CTA in Sidebar */}
          <div className="p-3">
            <button
              type="button"
              onClick={() => setActivePage('create-job')}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium text-sm shadow-sm transition-colors"
            >
              <Mic className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>New Voice Job Card</span>}
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const isActive =
                activePage === item.id ||
                (item.id === 'jobs' && activePage === 'job-detail') ||
                (item.id === 'estimates' && activePage === 'estimate-preview');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50/90 text-[#2563EB] dark:bg-blue-950/70 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {item.icon}
                    {!sidebarCollapsed && <span>{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge !== undefined && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                        item.id === 'reminders' && Number(item.badge) > 0
                          ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                          : item.id === 'create-job'
                          ? 'bg-blue-100 text-[#2563EB] dark:bg-blue-900/60 dark:text-blue-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Workshop Info, Demo Mode, Theme Toggle & Help */}
          <div className="p-3 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/50">
            {!sidebarCollapsed && (
              <div className="px-2 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {settings.workshopName}
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    WORKSHOP
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Speak the Repair. Plan the Work.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                title="Toggle Light / Dark theme"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                {!sidebarCollapsed && <span>{darkMode ? 'Light' : 'Dark'}</span>}
              </button>
              <button
                type="button"
                onClick={() => setHelpModalOpen(true)}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                title="Interactive Walkthrough & Help"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                {!sidebarCollapsed && <span>Workflow guide</span>}
              </button>
            </div>
          </div>
        </aside>

        {/* ===================================================================
            MAIN CONTENT COLUMN
        =================================================================== */}
        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
          {/* Top Navigation Bar */}
          <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-[#E2E8F0] dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    {pageTitleMap[activePage].title}
                  </h1>

                </div>
              </div>
            </div>

            {/* Right Controls: Workshop Selector Placeholder, Search, Bell, Date, Avatar */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Workshop selector visual placeholder */}
              <div
                title="Multi-workshop switching will be enabled with FastAPI backend"
                className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <Building2 className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{settings.workshopName}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold">
                  Workshop
                </span>
              </div>

              {/* Quick Global Search */}
              <div className="relative hidden sm:block w-48 lg:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    if (activePage !== 'jobs' && e.target.value.trim().length > 1) {
                      setActivePage('jobs');
                    }
                  }}
                  placeholder="Search job ID, customer, laptop..."
                  aria-label="Search jobs"
                  className="w-full pl-9 pr-7 py-1.5 text-xs sm:text-sm rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-slate-900 dark:text-slate-100"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Current Date */}
              <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium px-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {referenceNow.toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </div>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={() => setNotificationDrawerOpen(true)}
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-[#E2E8F0] dark:hover:border-slate-700 transition-colors"
                aria-label="Open notifications and reminders"
              >
                <Bell className="w-5 h-5" />
                {unreadReminderCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadReminderCount}
                  </span>
                )}
              </button>

              {/* Demo User Avatar */}
              <button
                type="button"
                onClick={() => setActivePage('settings')}
                title={user.user.display_name}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                  {user.user.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden xl:block text-left">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-none">
                    {user.user.display_name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Technician #1
                  </div>
                </div>
              </button>
            </div>
          </header>

          <div className="px-5 py-2 border-b bg-blue-50 flex flex-wrap items-center gap-3 print:hidden">
            <span>{user.user.display_name} · {user.role}</span>
            {user.memberships.length > 1 && <select aria-label="Active workshop" value={user.workshop.id} onChange={e => {
              void api.request('/auth/workshop', { workshop_id: e.target.value }).then(() => window.location.reload()).catch(e => setLoadError(e.message));
            }}>{user.memberships.map(m => <option key={m.workshop_id} value={m.workshop_id}>{m.workshop_id === user.workshop.id ? settings.workshopName : 'Workshop ' + m.workshop_id.slice(0, 8)} ({m.role})</option>)}</select>}
            <span role="status">{busy ? 'Saving…' : server ? 'Workshop ready' : 'Loading workshop…'}</span>
            {loadError && <span role="alert" className="text-red-700">{loadError}</span>}
            <button type="button" onClick={() => void refresh(true).catch(e => setLoadError(e.message))}>Refresh</button>
            <button type="button" onClick={() => void onLogout()}>Sign out</button>
          </div>
          {/* =================================================================
              PAGE 1: WORKSHOP OVERVIEW DASHBOARD (Route: /)
          ================================================================= */}

          {activePage === 'job-detail' && currentDetailJob && server && user.role !== 'technician' && (() => {
            const estimate = server.rawJobs.find(j => j.id === currentDetailJob.id)?.estimate;
            return estimate ? <EstimateEditor estimate={estimate} onSaved={refresh} /> : null;
          })()}
          {activePage === 'job-detail' && currentDetailJob && <div className="px-5 py-3"><button disabled={busy} type="button" onClick={() => void api.playSpeech(currentDetailJob.id).catch(e => addToast('Speech unavailable', e.message, 'danger'))}>Generate voice update</button></div>}
          {activePage === 'overview' && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
              {/* Top Greeting & Primary Quick Actions */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                    <span>Speak the Repair. Plan the Work. Deliver on Time.</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    {greetingText}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    Here's what's happening in your workshop today.
                  </p>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceCreatorMode('voice');
                      setActivePage('create-job');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors"
                  >
                    <Mic className="w-4 h-4" />
                    <span>New Voice Job</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceCreatorMode('manual');
                      setHasExtracted(true);
                      setActivePage('create-job');
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Create Manual Job</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('queue')}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors"
                  >
                    <ListOrdered className="w-4 h-4 text-[#2563EB]" />
                    <span>View Repair Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('reminders')}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors"
                  >
                    <Bell className="w-4 h-4 text-amber-500" />
                    <span>View Reminders ({unreadReminderCount})</span>
                  </button>
                </div>
              </div>

              {/* 5 Operational Metric Cards (Computed dynamically from application state) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setJobsStatusFilter('All Jobs');
                    setJobsDueFilter('All');
                    setActivePage('jobs');
                  }}
                  className="text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800 hover:border-blue-400 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Total Active Jobs</span>
                    <Wrench className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                    {dashboardMetrics.totalActive}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {actionableQueue.length} actionable · {blockedJobs.length} blocked
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setJobsStatusFilter('All Jobs');
                    setJobsDueFilter('Due Today');
                    setActivePage('jobs');
                  }}
                  className="text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800 hover:border-blue-400 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Jobs Due Today</span>
                    <Clock className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                    {dashboardMetrics.dueTodayCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Promised before {settings.closingTime}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('queue')}
                  className="text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-red-200 dark:border-red-900/60 hover:border-red-400 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#DC2626] dark:text-red-400">
                    <span>At-Risk Deliveries</span>
                    <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-[#DC2626] dark:text-red-400 mt-2 tabular-nums">
                    {dashboardMetrics.atRiskCount}
                  </div>
                  <div className="text-[11px] text-red-600/80 dark:text-red-300/80 mt-1">
                    Overdue or projected late
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setJobsStatusFilter('Waiting for Parts');
                    setJobsDueFilter('All');
                    setActivePage('jobs');
                  }}
                  className="text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 hover:border-amber-400 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <span>Waiting for Parts</span>
                    <HardDrive className="w-4 h-4 text-[#F59E0B]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">
                    {dashboardMetrics.waitingPartsCount}
                  </div>
                  <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-1">
                    Excluded from active bench
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setJobsStatusFilter('Completed');
                    setJobsDueFilter('All');
                    setActivePage('jobs');
                  }}
                  className="col-span-2 sm:col-span-1 text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 hover:border-emerald-400 transition-all shadow-sm"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-[#16A34A] dark:text-emerald-400">
                    <span>Completed repairs</span>
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-[#16A34A] dark:text-emerald-400 mt-2 tabular-nums">
                    {dashboardMetrics.completedTodayCount}
                  </div>
                  <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                    Delivered & closed
                  </div>
                </button>
              </div>

              {/* Main Two-Column Grid: Left = Today's Work (Top 5 Priority Jobs), Right = Deadline Risk Panel + Workshop Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Today's Work Section (Top 5 Actionable Repair Jobs) */}
                <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm flex flex-col">
                  <div className="p-4 sm:p-5 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Today's Work — Recommended Priority Order
                        </h3>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300 font-semibold">
                          Top 5 Actionable
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Ranked by {settings.priorityStrategy === 'least_slack' ? 'Minimum Scheduling Slack' : 'Earliest Delivery Deadline'} across {settings.openingTime}–{settings.closingTime}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePage('queue')}
                      className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                    >
                      <span>Full Queue ({actionableQueue.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                    {actionableQueue.slice(0, 5).map((item) => {
                      const { job } = item;
                      return (
                        <div
                          key={job.id}
                          className="p-4 sm:px-5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold">
                                {item.rank}
                              </span>
                              <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-blue-400">
                                {job.id}
                              </span>
                              <span className="font-semibold text-sm text-slate-900 dark:text-white">
                                {job.deviceBrand} {job.deviceModel}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                • {job.customerName}
                              </span>
                              <PriorityBadge
                                priority={item.computedPriority}
                                override={Boolean(job.manualPriorityOverride)}
                                reason={job.manualPriorityReason}
                              />
                              <JobStatusBadge status={job.status} />
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                              <span className="font-medium text-slate-700 dark:text-slate-200">Issue:</span>{' '}
                              {job.reportedIssues[0]}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Timer className="w-3.5 h-3.5 text-slate-400" />
                                Remaining: <strong className="text-slate-700 dark:text-slate-200">{formatDuration(job.remainingDurationMinutes)}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                Promised: <strong className="text-slate-700 dark:text-slate-200">{formatDateTimeFriendly(job.promisedDeliveryAt, referenceNow)}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <User className="w-3.5 h-3.5 text-slate-400" />
                                Tech: <strong className="text-slate-700 dark:text-slate-200">{user.user.display_name}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openJobDetails(job.id)}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors flex items-center gap-1"
                            >
                              <span>Open Job</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Deadline Risk Panel + Recent Workshop Activity */}
                <div className="space-y-6">
                  {/* Deadline Risk Panel */}
                  <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Deadline Risk Panel
                        </h3>
                      </div>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#DC2626] dark:bg-red-950 dark:text-red-300">
                        {dashboardMetrics.atRiskList.length} Alert{dashboardMetrics.atRiskList.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="p-3 space-y-2.5 max-h-80 overflow-y-auto">
                      {dashboardMetrics.atRiskList.length === 0 ? (
                        <div className="text-center py-6 text-xs text-slate-500">
                          No projected late repairs. Blocked and unplanned work require separate review.
                        </div>
                      ) : (
                        dashboardMetrics.atRiskList.map(({ job, eval: ev }) => {
                          const isRed = ev.delayMinutes > 0 || ev.isOverdue;
                          return (
                            <div
                              key={job.id}
                              className={`p-3 rounded-lg border text-xs ${
                                isRed
                                  ? 'bg-red-50/70 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-900/70 dark:text-red-200'
                                  : 'bg-amber-50/70 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/70 dark:text-amber-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-bold">
                                  {job.id}: {job.deviceBrand} {job.deviceModel} —{' '}
                                  {ev.delayMinutes > 0
                                    ? `Estimated ${ev.delayMinutes} minutes late.`
                                    : ev.isOverdue
                                    ? 'Past promised delivery time.'
                                    : `Low slack (${ev.slackMinutes}m buffer).`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openJobDetails(job.id)}
                                  className="underline font-semibold shrink-0"
                                >
                                  Inspect
                                </button>
                              </div>
                              <div className="mt-1 text-[11px] opacity-85 flex items-center justify-between">
                                <span>Customer: {job.customerName}</span>
                                <span>
                                  Due {formatTimeShort(job.promisedDeliveryAt)} · Finishes{' '}
                                  {formatTimeShort(ev.projectedFinishAt)}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Workshop Activity Feed */}
                  <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm overflow-hidden">
                    <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-[#2563EB]" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Workshop Activity
                        </h3>
                      </div>
                      <span className="text-[11px] text-slate-400">Workshop audit log</span>
                    </div>
                    <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 max-h-72 overflow-y-auto">
                      {activities.slice(0, 8).map((act) => (
                        <div key={act.id} className="p-3 text-xs flex items-start gap-2.5">
                          <span className="w-2 h-2 rounded-full bg-[#2563EB] mt-1.5 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-slate-800 dark:text-slate-200 leading-snug">
                              {act.description}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                              <span>{formatTimeShort(act.createdAt)}</span>
                              {act.jobId && (
                                <button
                                  type="button"
                                  onClick={() => openJobDetails(act.jobId!)}
                                  className="text-[#2563EB] dark:text-blue-400 hover:underline font-medium"
                                >
                                  View {act.jobId}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 2: VOICE JOB CARD CREATOR (Route: /jobs/new)
          ================================================================= */}
          {activePage === 'create-job' && (
            <main className="flex-1 p-4 lg:p-6 max-w-4xl w-full mx-auto space-y-5 pb-24">
              <div className="flex items-center justify-between gap-3">
                <div><h1 className="text-2xl font-bold">New repair job</h1><p className="text-sm text-slate-500 mt-1">Record the repair, check the details, then save.</p></div>
                <button type="button" onClick={resetCreatorForm} disabled={busy || isRecording} className="px-3 py-2 border rounded-lg">Clear</button>
              </div>
              <section className="bg-white dark:bg-slate-900 border rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  {isRecording ? <button type="button" onClick={stopRecordingInternal} className="px-5 py-3 rounded-lg bg-red-600 text-white font-semibold">Stop recording · {recordingSeconds}s</button>
                  : <button type="button" disabled={busy || isExtracting} onClick={() => void handleStartRecording()} className="px-5 py-3 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Record repair</button>}
                  <span role="status" aria-live="polite" className="text-sm text-slate-600 dark:text-slate-300">{isRecording ? 'Listening… up to 30 seconds' : voiceStage === 'transcribing' ? 'Converting your voice to text…' : voiceStage === 'extracting' ? 'Preparing the job details…' : voiceStage === 'ready' ? 'Details ready. Please check before saving.' : 'Hindi, Hinglish or English · up to 30 seconds'}</span>
                </div>
                {(micPermissionError || formErrors.length > 0) && <div role="alert" className="rounded-lg p-3 bg-red-50 text-red-800 text-sm">{micPermissionError}{formErrors.map((e,i) => <p key={i}>{e}</p>)}{voiceStage === 'error' && <p className="mt-2">You can retry the recording or enter the details below.</p>}</div>}
                {audioUrl && <details><summary className="text-sm cursor-pointer">Listen to recording</summary><audio controls src={audioUrl} className="w-full mt-2" /></details>}
                {voiceStage === 'error' && audioUrl && <button type="button" disabled={busy} onClick={() => void handleTranscribe()} className="text-blue-700 font-semibold">Retry recording</button>}
                <details open={!!transcriptText}><summary className="text-sm font-semibold cursor-pointer">Type or edit the repair note</summary>
                  <textarea aria-label="Repair note" value={transcriptText} onChange={e => setTranscriptText(e.target.value)} rows={3} className="input dark:bg-slate-800" placeholder="Customer, device, problem, charges and promised delivery…" />
                  <button type="button" disabled={busy || isExtracting || !transcriptText.trim()} onClick={() => void handleRunDemoExtraction()} className="mt-3 px-4 py-2 border rounded-lg disabled:opacity-50">Fill details from note</button>
                </details>
              </section>
              <section className="bg-white dark:bg-slate-900 border rounded-xl p-5 space-y-4">
                <h2 className="text-lg font-bold">Check job details</h2>
                {extractionBanner && <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">{extractionBanner}</p>}
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="text-sm">Customer name *<input aria-label="Customer name" className="input dark:bg-slate-800" value={draftCustomerName} onChange={e=>setDraftCustomerName(e.target.value)} /></label>
                  <label className="text-sm">Phone (optional)<input type="tel" className="input dark:bg-slate-800" value={draftCustomerPhone} onChange={e=>setDraftCustomerPhone(e.target.value)} /></label>
                  <label className="text-sm">Device brand *<input aria-label="Device brand" className="input dark:bg-slate-800" value={draftBrand} onChange={e=>setDraftBrand(e.target.value)} /></label>
                  <label className="text-sm">Model (optional)<input className="input dark:bg-slate-800" value={draftModel} onChange={e=>setDraftModel(e.target.value)} /></label>
                </div>
                <label className="block text-sm">Problem / work required<textarea aria-label="Reported issues" className="input dark:bg-slate-800" rows={3} value={draftIssueText} onChange={e=>setDraftIssueText(e.target.value)} /></label>
                <div className="grid sm:grid-cols-3 gap-4">
                  <label className="text-sm">Parts cost (₹)<input aria-label="Parts cost" type="number" min="0" step="0.01" className="input dark:bg-slate-800" value={draftPartsCost} onChange={e=>setDraftPartsCost(e.target.value)} /></label>
                  <label className="text-sm">Labour cost (₹)<input aria-label="Labour cost" type="number" min="0" step="0.01" className="input dark:bg-slate-800" value={draftLabourCost} onChange={e=>setDraftLabourCost(e.target.value)} /></label>
                  <label className="text-sm">Repair time (minutes)<input aria-label="Repair duration" type="number" min="1" className="input dark:bg-slate-800" value={draftDurationMins} onChange={e=>setDraftDurationMins(e.target.value)} /></label>
                </div>
                <div className="flex flex-wrap items-center gap-3"><span className="text-sm">Promised delivery</span>
                  <button type="button" aria-pressed={draftDeliveryDateChoice==='today'} onClick={()=>setDraftDeliveryDateChoice('today')} className="px-3 py-2 border rounded-lg aria-pressed:bg-blue-100">Today</button>
                  <button type="button" aria-pressed={draftDeliveryDateChoice==='tomorrow'} onClick={()=>setDraftDeliveryDateChoice('tomorrow')} className="px-3 py-2 border rounded-lg aria-pressed:bg-blue-100">Tomorrow</button>
                  <input aria-label="Delivery date" type="date" value={draftDeliveryDateChoice==='custom' ? draftCustomDate : ''} onChange={e=>{setDraftCustomDate(e.target.value);setDraftDeliveryDateChoice('custom');}} className="border rounded-lg px-2 py-2 dark:bg-slate-800" />
                  <input aria-label="Delivery time" type="time" value={draftDeliveryTime} onChange={e=>setDraftDeliveryTime(e.target.value)} className="border rounded-lg px-2 py-2 dark:bg-slate-800" />
                </div>
                <details><summary className="cursor-pointer text-sm font-semibold">More details</summary><div className="mt-3 space-y-3">
                  <label className="block text-sm">Device type<select className="input dark:bg-slate-800" value={draftCategory} onChange={e=>setDraftCategory(e.target.value as DeviceCategory)}>{['Laptop','Desktop PC','All-in-One','Workstation'].map(v=><option key={v}>{v}</option>)}</select></label>
                  <label className="block text-sm">Repair checklist<textarea className="input dark:bg-slate-800" value={draftTasksText} onChange={e=>setDraftTasksText(e.target.value)} /></label>
                  <label className="block text-sm">Notes<textarea className="input dark:bg-slate-800" value={draftNotes} onChange={e=>setDraftNotes(e.target.value)} /></label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draftPartsAvailable} onChange={e=>setDraftPartsAvailable(e.target.checked)} />Parts available</label>
                </div></details>
                <div className="flex flex-wrap justify-between items-center gap-3 border-t pt-4"><p className="font-semibold">Estimate preview: {formatINR(draftGrandTotal)}</p>
                  <div className="flex flex-wrap gap-2"><button disabled={busy || isRecording || isExtracting} type="button" onClick={()=>void handleSaveCreatedJob('draft')} className="px-4 py-2 border rounded-lg disabled:opacity-50">Save Draft (Awaiting Approval)</button>
                  <button disabled={busy || isRecording || isExtracting} type="button" onClick={()=>void handleSaveCreatedJob('queue')} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">Save job</button></div>
                </div>
              </section>
            </main>
          )}

          {activePage === 'jobs' && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-5">
              {/* Status Filter Tabs */}
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {[
                    'All Jobs',
                    'Pending',
                    'Awaiting Customer Approval',
                    'In Repair',
                    'Waiting for Parts',
                    'Ready for Delivery',
                    'Completed',
                    'Cancelled',
                  ].map((tab) => {
                    const count =
                      tab === 'All Jobs'
                        ? jobs.length
                        : jobs.filter((j) => j.status === tab).length;
                    const active = jobsStatusFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setJobsStatusFilter(tab)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        <span>{tab}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                            active ? 'bg-white/20 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search, Priority Filter, Due Date Filter & Sort Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
                  <div className="sm:col-span-2 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={jobsPageSearch}
                      onChange={(e) => setJobsPageSearch(e.target.value)}
                      placeholder="Filter by customer name, device model, or job ID..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <select
                      value={jobsPriorityFilter}
                      onChange={(e) => setJobsPriorityFilter(e.target.value)}
                      aria-label="Filter by priority"
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs sm:text-sm"
                    >
                      <option value="All">All Priorities</option>
                      <option value="Critical">Critical Priority</option>
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                      <option value="Blocked">Blocked</option>
                    </select>
                  </div>

                  <div>
                    <select
                      value={jobsDueFilter}
                      onChange={(e) => setJobsDueFilter(e.target.value)}
                      aria-label="Filter by due date"
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs sm:text-sm"
                    >
                      <option value="All">All Due Dates</option>
                      <option value="Due Today">Due Today</option>
                      <option value="Overdue / At Risk">Overdue / Projected Late</option>
                    </select>
                  </div>

                  <div>
                    <select
                      value={jobsSortBy}
                      onChange={(e) => setJobsSortBy(e.target.value as 'deadline' | 'created')}
                      aria-label="Sort jobs"
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs sm:text-sm"
                    >
                      <option value="deadline">Sort: Delivery Deadline</option>
                      <option value="created">Sort: Newest Created</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Jobs Table */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm overflow-hidden">
                {filteredJobs.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                      <Search className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                      No repair jobs match your current filters
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Try clearing your search query or switching back to the All Jobs tab.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setJobsStatusFilter('All Jobs');
                        setJobsPriorityFilter('All');
                        setJobsDueFilter('All');
                        setJobsPageSearch('');
                        setGlobalSearch('');
                      }}
                      className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4">Job ID</th>
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Device & Repair Type</th>
                          <th className="py-3 px-3">Technician</th>
                          <th className="py-3 px-3 text-right">Est. Total</th>
                          <th className="py-3 px-4">Promised Delivery</th>
                          <th className="py-3 px-3">Remaining</th>
                          <th className="py-3 px-3">Priority</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-xs">
                        {filteredJobs.map((job) => {
                          const ev = allEvaluated[job.id];
                          const prio: PriorityLevel =
                            job.status === 'Completed' || job.status === 'Cancelled'
                              ? 'Low'
                              : ev?.computedPriority || 'Medium';

                          return (
                            <tr
                              key={job.id}
                              onClick={() => openJobDetails(job.id)}
                              className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                            >
                              <td className="py-3.5 px-4 font-mono font-bold text-[#2563EB] dark:text-blue-400 whitespace-nowrap">
                                {job.id}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {job.customerName}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {job.customerPhone || 'No phone'}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 max-w-[240px]">
                                <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {job.deviceBrand} {job.deviceModel}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {job.reportedIssues[0]}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                {user.user.display_name}
                              </td>
                              <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                                {formatINR(job.grandTotal)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {formatDateTimeFriendly(job.promisedDeliveryAt, referenceNow)}
                                </div>
                                {ev && ev.delayMinutes > 0 && (
                                  <span className="text-[11px] font-semibold text-[#DC2626] dark:text-red-400">
                                    Est. {ev.delayMinutes}m late
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-3 font-semibold tabular-nums whitespace-nowrap">
                                {formatDuration(job.remainingDurationMinutes)}
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap">
                                <PriorityBadge
                                  priority={prio}
                                  override={Boolean(job.manualPriorityOverride)}
                                  reason={job.manualPriorityReason}
                                />
                              </td>
                              <td className="py-3.5 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                <select
                                  value={job.status}
                                  onChange={(e) => handleStatusChange(job.id, e.target.value as JobStatus)}
                                  aria-label={`Change status for ${job.id}`}
                                  className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium"
                                >
                                  <option value="Pending">Pending</option>
                                  <option value="Awaiting Customer Approval">Awaiting Approval</option>
                                  <option value="In Repair">In Repair</option>
                                  <option value="Waiting for Parts">Waiting for Parts</option>
                                  <option value="Ready for Delivery">Ready for Delivery</option>
                                  <option value="Completed">Completed</option>
                                  <option value="Cancelled">Cancelled</option>
                                </select>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openJobDetails(job.id)}
                                    title="View Job Details"
                                    className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                                  >
                                    Details
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditDrawer(job)}
                                    title="Edit Job & Priority Override"
                                    className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {job.status !== 'Completed' && (
                                    <button
                                      type="button"
                                      onClick={() => handleStatusChange(job.id, 'Completed')}
                                      title="Mark Job Complete"
                                      className="p-1.5 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950 text-[#16A34A]"
                                    >
                                      <Check className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 4: JOB DETAILS (Route: /jobs/:id)
          ================================================================= */}
          {activePage === 'job-detail' && currentDetailJob && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
              {/* Header Card */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActivePage('jobs')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-[#2563EB]"
                  >
                    <span>← Back to All Jobs</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <JobStatusBadge status={currentDetailJob.status} />
                    <PriorityBadge
                      priority={currentDetailEval?.computedPriority || 'Low'}
                      override={Boolean(currentDetailJob.manualPriorityOverride)}
                      reason={currentDetailJob.manualPriorityReason}
                    />
                  </div>
                </div>

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-lg font-extrabold text-[#2563EB] dark:text-blue-400">
                        {currentDetailJob.id}
                      </span>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        {currentDetailJob.deviceBrand} {currentDetailJob.deviceModel} ({currentDetailJob.deviceCategory})
                      </h2>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      Customer: <strong>{currentDetailJob.customerName}</strong>{' '}
                      {currentDetailJob.customerPhone ? `(${currentDetailJob.customerPhone})` : ''} · Promised Delivery:{' '}
                      <strong>{formatDateTimeFriendly(currentDetailJob.promisedDeliveryAt, referenceNow)}</strong>
                    </p>
                  </div>

                  {/* Quick Workflow Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditDrawer(currentDetailJob)}
                      className="px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(currentDetailJob.id, 'In Repair')}
                      disabled={currentDetailJob.status === 'In Repair'}
                      className="px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300 text-xs font-semibold disabled:opacity-40"
                    >
                      Mark Repair Started
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(currentDetailJob.id, 'Ready for Delivery')}
                      disabled={currentDetailJob.status === 'Ready for Delivery'}
                      className="px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-semibold disabled:opacity-40"
                    >
                      Mark Ready
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(currentDetailJob.id, 'Completed')}
                      disabled={currentDetailJob.status === 'Completed'}
                      className="px-3.5 py-2 rounded-lg bg-[#16A34A] hover:bg-green-700 text-white text-xs font-semibold disabled:opacity-40"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => openEstimatePreview(currentDetailJob.id)}
                      className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Create Estimate Preview</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Detail Grid: Left = Checklist + Estimate Revision Manager, Right = Delivery Status + Timeline */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {/* Repair Information & Interactive Checklist */}
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Repair Checklist & Diagnostics
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Reported: {currentDetailJob.reportedIssues.join(' · ')}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#2563EB] dark:text-blue-400">
                        {currentDetailJob.repairTasks.filter((t) => t.completed).length} /{' '}
                        {currentDetailJob.repairTasks.length} Done
                      </span>
                    </div>

                    <div className="space-y-2">
                      {currentDetailJob.repairTasks.map((task) => (
                        <label
                          key={task.id}
                          className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                            task.completed
                              ? 'bg-emerald-50/40 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/50'
                              : 'bg-slate-50 border-[#E2E8F0] dark:bg-slate-800/50 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={task.completed}
                              onChange={() => {
                                updateJob(
                                  currentDetailJob.id,
                                  (j) => ({
                                    ...j,
                                    repairTasks: j.repairTasks.map((t) =>
                                      t.id === task.id ? { ...t, completed: !t.completed } : t
                                    ),
                                  }),
                                  `Checklist updated on ${currentDetailJob.id}`
                                );
                              }}
                              className="w-4 h-4 rounded text-[#2563EB] focus:ring-[#2563EB]"
                            />
                            <span
                              className={`text-sm ${
                                task.completed
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-200 font-medium'
                              }`}
                            >
                              {task.description}
                            </span>
                          </div>
                          {task.estimatedMinutes && (
                            <span className="text-xs text-slate-400 font-mono">~{task.estimatedMinutes}m</span>
                          )}
                        </label>
                      ))}
                    </div>

                    {/* Add Checklist Task */}
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        value={newChecklistTask}
                        onChange={(e) => setNewChecklistTask(e.target.value)}
                        placeholder="Add another repair step (e.g., Perform final quality check)..."
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs sm:text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newChecklistTask.trim()) return;
                          updateJob(
                            currentDetailJob.id,
                            (j) => ({
                              ...j,
                              repairTasks: [
                                ...j.repairTasks,
                                {
                                  id: `t-${Date.now()}`,
                                  description: newChecklistTask.trim(),
                                  completed: false,
                                  estimatedMinutes: 15,
                                },
                              ],
                            }),
                            'Added repair step'
                          );
                          setNewChecklistTask('');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                      >
                        Add Step
                      </button>
                    </div>
                  </div>

                  {/* Estimate Section with Snapshot & Revision Protection */}
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Estimate & Revision Control
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Modifying an approved estimate creates a new draft revision while preserving the approved snapshot.
                        </p>
                      </div>
                      {currentDetailEstimate && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Revision #{currentDetailEstimate.revision} · {currentDetailEstimate.status}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[#E2E8F0] dark:border-slate-700">
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Parts Total (₹)</label>
                        <input
                          type="number"
                          min="0"
                          value={currentDetailJob.partsTotal}
                          readOnly
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateJob(currentDetailJob.id, (j) => ({
                              ...j,
                              partsTotal: val,
                              grandTotal: calculateGrandTotal(val, j.labourTotal),
                            }));

                          }}
                          className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-sm font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Labour Total (₹)</label>
                        <input
                          type="number"
                          min="0"
                          value={currentDetailJob.labourTotal}
                          readOnly
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateJob(currentDetailJob.id, (j) => ({
                              ...j,
                              labourTotal: val,
                              grandTotal: calculateGrandTotal(j.partsTotal, val),
                            }));

                          }}
                          className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-sm font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <span className="block text-xs text-slate-500 mb-1">Calculated Grand Total</span>
                        <div className="text-2xl font-extrabold text-[#2563EB] dark:text-blue-400 tabular-nums pt-0.5">
                          {formatINR(currentDetailJob.grandTotal)}
                        </div>
                      </div>
                    </div>

                    {/* Previously Approved Snapshot Box */}
                    {currentDetailEstimate?.previousApprovedSnapshot && (
                      <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-emerald-900 dark:text-emerald-300">
                            Approved Estimate Snapshot (Rev #{currentDetailEstimate.previousApprovedSnapshot.revision}):
                          </span>{' '}
                          <span className="text-emerald-800 dark:text-emerald-200">
                            Parts {formatINR(currentDetailEstimate.previousApprovedSnapshot.partsTotal)} + Labour{' '}
                            {formatINR(currentDetailEstimate.previousApprovedSnapshot.labourTotal)} ={' '}
                            <strong>{formatINR(currentDetailEstimate.previousApprovedSnapshot.grandTotal)}</strong>
                          </span>
                        </div>
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Locked at {formatTimeShort(currentDetailEstimate.previousApprovedSnapshot.approvedAt)}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEstimatePreview(currentDetailJob.id)}
                        className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Open Customer Estimate Preview</span>
                      </button>
                      {currentDetailEstimate?.status !== 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleApproveEstimate(currentDetailJob.id)}
                          className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-green-700 text-white text-xs font-semibold"
                        >
                          Approve Current Estimate (Rev #{currentDetailEstimate?.revision || 1})
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Delivery Status + Live Job Timeline */}
                <div className="space-y-6">
                  {/* Delivery Status & Remaining Duration Adjuster */}
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#2563EB]" />
                      <span>Delivery Status & Schedule</span>
                    </h3>

                    <div className="space-y-2.5 text-xs">
                      <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-slate-500">Promised Delivery:</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatDateTimeFriendly(currentDetailJob.promisedDeliveryAt, referenceNow)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-slate-500">Projected Completion:</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {currentDetailEval?.projectedFinishAt
                            ? formatDateTimeFriendly(currentDetailEval.projectedFinishAt, referenceNow)
                            : 'Blocked / Unscheduled'}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-slate-500">Deadline Risk:</span>
                        <span
                          className={`font-bold ${
                            currentDetailEval?.delayMinutes && currentDetailEval.delayMinutes > 0
                              ? 'text-[#DC2626]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {currentDetailEval?.isBlocked
                            ? currentDetailEval.blockReason
                            : currentDetailEval?.delayMinutes && currentDetailEval.delayMinutes > 0
                            ? `${currentDetailEval.delayMinutes}m projected delay`
                            : 'On Track'}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5">
                        <span className="text-slate-500">Assigned Technician:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {user.user.display_name}
                        </span>
                      </div>
                    </div>

                    {/* Interactive Remaining Work Duration Control */}
                    <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Update Remaining Repair Duration ({currentDetailJob.remainingDurationMinutes} mins)
                      </label>
                      <div className="flex items-center gap-2">
                        {[15, 30, 45, 60, 90, 120].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() =>
                              updateJob(
                                currentDetailJob.id,
                                (j) => ({ ...j, remainingDurationMinutes: mins }),
                                `${currentDetailJob.id} remaining work set to ${mins}m — Queue recalculated`
                              )
                            }
                            className={`flex-1 py-1.5 rounded text-xs font-semibold border ${
                              currentDetailJob.remainingDurationMinutes === mins
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-slate-50 dark:bg-slate-800 border-[#E2E8F0] dark:border-slate-700'
                            }`}
                          >
                            {mins}m
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Job Event Timeline */}
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-[#2563EB]" />
                      <span>Repair Event Timeline</span>
                    </h3>
                    <div className="space-y-3 text-xs">
                      {activities
                        .filter((a) => !a.jobId || a.jobId === currentDetailJob.id)
                        .slice(0, 6)
                        .map((ev) => (
                          <div key={ev.id} className="flex items-start gap-2.5">
                            <div className="w-2 h-2 rounded-full bg-[#2563EB] mt-1.5 shrink-0" />
                            <div>
                              <p className="text-slate-800 dark:text-slate-200">{ev.description}</p>
                              <span className="text-[10px] text-slate-400">{formatTimeShort(ev.createdAt)}</span>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 5: SMART REPAIR PRIORITY QUEUE (Route: /queue)
          ================================================================= */}
          {activePage === 'queue' && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
              {/* Top Scheduling Controls Bar */}
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Single-Technician Sequential Repair Scheduler
                    </h2>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300 font-semibold">
                      Asia/Kolkata ({settings.openingTime}–{settings.closingTime})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Heuristic rule: <code className="font-mono">Slack = (Due Time − Remaining Work) − Available Start</code>. Work exceeding {settings.closingTime} automatically spills into tomorrow's shift.
                  </p>
                </div>

                {/* Interactive Strategy & Working Hours Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => {
                        setSettings((s) => ({ ...s, priorityStrategy: 'least_slack' }));
                        addToast('Switched to Least Slack First', 'Queue re-ranked by minimum delivery buffer.', 'info');
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        settings.priorityStrategy === 'least_slack'
                          ? 'bg-white dark:bg-slate-900 text-[#2563EB] shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Least Slack First
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addToast('Least-slack scheduling is active', 'The backend owns the queue order.', 'info');
                        addToast('Switched to Earliest Deadline First', 'Queue re-ranked strictly by promised due time.', 'info');
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        settings.priorityStrategy === 'earliest_deadline'
                          ? 'bg-white dark:bg-slate-900 text-[#2563EB] shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Earliest Deadline First
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                    <span className="text-slate-500 font-medium">Hours:</span>
                    <input
                      type="time"
                      value={settings.openingTime}
                      onChange={(e) => setSettings((s) => ({ ...s, openingTime: e.target.value }))}
                      aria-label="Workshop opening time"
                      className="bg-transparent font-semibold text-slate-800 dark:text-slate-200"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={settings.closingTime}
                      onChange={(e) => setSettings((s) => ({ ...s, closingTime: e.target.value }))}
                      aria-label="Workshop closing time"
                      className="bg-transparent font-semibold text-slate-800 dark:text-slate-200"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void refresh().catch(e => addToast('Refresh failed', e.message, 'danger'));
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Refresh Queue</span>
                  </button>
                </div>
              </div>

              {/* SECTION A: Recommended Next Repair Hero Card */}
              {actionableQueue.length > 0 && (
                <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-5 sm:p-6 rounded-2xl shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-xs font-bold uppercase tracking-wider">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Recommended Next Repair (Rank #1)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-xl sm:text-2xl font-extrabold">
                        {actionableQueue[0].job.id}: {actionableQueue[0].job.deviceBrand}{' '}
                        {actionableQueue[0].job.deviceModel} — {actionableQueue[0].job.customerName}
                      </h3>
                    </div>
                    <p className="text-sm text-blue-100 max-w-2xl">
                      {actionableQueue[0].recommendationReason}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-blue-100 pt-1">
                      <span>
                        Estimated Duration: <strong className="text-white">{formatDuration(actionableQueue[0].job.remainingDurationMinutes)}</strong>
                      </span>
                      <span>
                        Delivery Deadline: <strong className="text-white">{formatDateTimeFriendly(actionableQueue[0].job.promisedDeliveryAt, referenceNow)}</strong>
                      </span>
                      <span>
                        Predicted Completion: <strong className="text-white">{formatDateTimeFriendly(actionableQueue[0].projectedFinishAt, referenceNow)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openJobDetails(actionableQueue[0].job.id)}
                      className="px-4 py-2.5 rounded-xl bg-white text-[#2563EB] font-bold text-xs sm:text-sm shadow-sm hover:bg-blue-50 transition-colors"
                    >
                      Open Repair Checklist
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(actionableQueue[0].job.id, 'Completed')}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm shadow-sm transition-colors"
                    >
                      Mark Completed
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION C: Visual Work Schedule (Gantt / Timeline Bar Chart) */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Visual Work Schedule (Sequential Workbench Timeline)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Each horizontal bar shows projected start → finish relative to its promised deadline. Red bars breach their promised delivery window.
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-[#2563EB]" /> On Track
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-[#F59E0B]" /> Tight Slack (≤60m)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-[#DC2626]" /> Projected Late / Overdue
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {actionableQueue.map((item) => {
                    const { job } = item;
                    const startMs = item.projectedStartAt ? new Date(item.projectedStartAt).getTime() : referenceNow.getTime();
                    const finishMs = item.projectedFinishAt ? new Date(item.projectedFinishAt).getTime() : startMs + 3600000;
                    // Span over 12 hours window for clean visual scaling
                    const windowSpanMs = 12 * 3600 * 1000;
                    const offsetPct = Math.max(0, Math.min(78, ((startMs - referenceNow.getTime()) / windowSpanMs) * 100));
                    const widthPct = Math.max(8, Math.min(100 - offsetPct, ((finishMs - startMs) / windowSpanMs) * 100));

                    const barColor =
                      item.delayMinutes > 0 || item.isOverdue
                        ? 'bg-[#DC2626]'
                        : item.slackMinutes !== null && item.slackMinutes <= 60
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#2563EB]';

                    return (
                      <div
                        key={job.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-[#E2E8F0] dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs"
                      >
                        <div className="md:col-span-4 flex items-center justify-between md:justify-start gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 font-bold flex items-center justify-center text-[11px] shrink-0">
                              {item.rank}
                            </span>
                            <button
                              type="button"
                              onClick={() => openJobDetails(job.id)}
                              className="font-mono font-bold text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
                            >
                              {job.id}
                            </button>
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {job.deviceBrand} ({job.customerName})
                            </span>
                          </div>
                          {item.spansNextDay && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-semibold shrink-0">
                              Next-Day Shift
                            </span>
                          )}
                        </div>

                        <div className="md:col-span-5 relative h-6 bg-slate-200/70 dark:bg-slate-700/50 rounded-md overflow-hidden">
                          <div
                            style={{ left: `${offsetPct}%`, width: `${widthPct}%` }}
                            className={`absolute top-1 bottom-1 rounded ${barColor} text-white text-[10px] font-semibold flex items-center px-2 truncate shadow-sm`}
                          >
                            {formatTimeShort(item.projectedStartAt)} → {formatTimeShort(item.projectedFinishAt)}
                          </div>
                        </div>

                        <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2 text-[11px]">
                          <span className="text-slate-500">
                            Due: <strong className="text-slate-700 dark:text-slate-200">{formatDateTimeFriendly(job.promisedDeliveryAt, referenceNow)}</strong>
                          </span>
                          {item.delayMinutes > 0 ? (
                            <span className="text-[#DC2626] dark:text-red-400 font-bold">
                              +{item.delayMinutes}m late
                            </span>
                          ) : (
                            <span className="text-[#16A34A] dark:text-emerald-400 font-semibold">
                              On time
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SECTION B: Ranked Repair Queue Table with Inline Schedule Controls */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Ranked Repair Queue ({actionableQueue.length} Actionable Jobs)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Adjust remaining duration, pull a deadline earlier, or apply a manual priority override to see instant schedule recalculation.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Rank</th>
                        <th className="py-3 px-3">Job ID</th>
                        <th className="py-3 px-4">Customer & Device</th>
                        <th className="py-3 px-3">Remaining Work</th>
                        <th className="py-3 px-4">Promised Due Time</th>
                        <th className="py-3 px-4">Projected Finish</th>
                        <th className="py-3 px-3">Priority</th>
                        <th className="py-3 px-4">Delay Risk</th>
                        <th className="py-3 px-4 text-right">Interactive Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-xs">
                      {actionableQueue.map((item) => {
                        const { job } = item;
                        return (
                          <tr key={job.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                            <td className="py-3.5 px-4 font-bold">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs">
                                {item.rank}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 font-mono font-bold text-[#2563EB] dark:text-blue-400">
                              <button type="button" onClick={() => openJobDetails(job.id)} className="hover:underline">
                                {job.id}
                              </button>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {job.customerName} — {job.deviceBrand} {job.deviceModel}
                              </div>
                              <div className="text-[11px] text-slate-500">{ item.recommendationReason }</div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateJob(
                                      job.id,
                                      (j) => ({
                                        ...j,
                                        remainingDurationMinutes: Math.max(15, j.remainingDurationMinutes - 15),
                                      }),
                                      `${job.id} duration -15m`
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold"
                                  title="Decrease remaining duration by 15m"
                                >
                                  -15m
                                </button>
                                <span className="font-bold tabular-nums px-1">
                                  {formatDuration(job.remainingDurationMinutes)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateJob(
                                      job.id,
                                      (j) => ({
                                        ...j,
                                        remainingDurationMinutes: j.remainingDurationMinutes + 15,
                                      }),
                                      `${job.id} duration +15m`
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold"
                                  title="Increase remaining duration by 15m"
                                >
                                  +15m
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {formatDateTimeFriendly(job.promisedDeliveryAt, referenceNow)}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  // Scenario 2 helper: pull deadline earlier to demonstrate automatic reprioritization
                                  const earlier = new Date(referenceNow.getTime() + 60 * 60000).toISOString();
                                  updateJob(
                                    job.id,
                                    (j) => ({ ...j, promisedDeliveryAt: earlier }),
                                    `${job.id} promised delivery moved to 1 hour from now`,
                                    `Promised delivery for ${job.id} moved earlier — priority queue recalculated.`,
                                    'priority_changed'
                                  );
                                }}
                                className="text-[11px] text-[#2563EB] dark:text-blue-400 hover:underline font-medium"
                              >
                                Pull to +1h (Urgent)
                              </button>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-medium">
                              {formatDateTimeFriendly(item.projectedFinishAt, referenceNow)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <PriorityBadge
                                priority={item.computedPriority}
                                override={Boolean(job.manualPriorityOverride)}
                                reason={job.manualPriorityReason}
                              />
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {item.delayMinutes > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[#DC2626] dark:text-red-400 font-bold">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {item.delayMinutes}m Late
                                </span>
                              ) : item.slackMinutes !== null && item.slackMinutes <= 60 ? (
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                  Low buffer ({item.slackMinutes}m slack)
                                </span>
                              ) : (
                                <span className="text-[#16A34A] dark:text-emerald-400 font-medium">
                                  +{item.slackMinutes}m buffer
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateJob(
                                      job.id,
                                      (j) => ({
                                        ...j,
                                        manualPriorityOverride: j.manualPriorityOverride ? null : 'Critical',
                                        manualPriorityReason: j.manualPriorityOverride
                                          ? undefined
                                          : 'VIP customer urgent pickup',
                                      }),
                                      job.manualPriorityOverride
                                        ? `Removed manual override on ${job.id}`
                                        : `Pinned ${job.id} to Critical priority`
                                    )
                                  }
                                  className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold"
                                >
                                  {job.manualPriorityOverride ? 'Clear Override' : 'Pin Critical'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(job.id, 'Completed')}
                                  className="px-2.5 py-1 rounded bg-[#16A34A] hover:bg-green-700 text-white text-[11px] font-semibold"
                                >
                                  Complete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Blocked / Excluded Jobs Section */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Ban className="w-4 h-4 text-purple-600" />
                      <span>Blocked & Hold Queue ({blockedJobs.length} Jobs)</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Jobs waiting for unavailable parts, awaiting mandatory customer approval, or missing planning data are excluded from active bench scheduling until unblocked.
                    </p>
                  </div>
                </div>

                {blockedJobs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No blocked jobs at the moment.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {blockedJobs.map(({ job, blockReason }) => (
                      <div
                        key={job.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[#E2E8F0] dark:border-slate-700 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-blue-400">
                              {job.id}
                            </span>
                            <JobStatusBadge status={job.status} />
                          </div>
                          <div className="font-bold text-sm text-slate-900 dark:text-white">
                            {job.deviceBrand} {job.deviceModel} — {job.customerName}
                          </div>
                          <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                            {blockReason}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          {(!job.partsAvailable || job.status === 'Waiting for Parts') && (
                            <button
                              type="button"
                              onClick={() =>
                                updateJob(
                                  job.id,
                                  (j) => ({
                                    ...j,
                                    partsAvailable: true,
                                    status: 'Pending',
                                  }),
                                  `Parts marked available for ${job.id} — Added to active queue!`,
                                  `Parts arrived for ${job.id} (${job.deviceBrand}). Unblocked and added to repair queue.`,
                                  'parts_updated'
                                )
                              }
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                            >
                              Mark Parts Available
                            </button>
                          )}
                          {job.status === 'Awaiting Customer Approval' && (
                            <button
                              type="button"
                              onClick={() => openEstimatePreview(job.id)}
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                            >
                              Review / Approve Estimate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openJobDetails(job.id)}
                            className="py-1.5 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 6: TECHNICIAN REMINDERS (Route: /reminders)
          ================================================================= */}
          {activePage === 'reminders' && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
              {/* Top Reminder Configuration & Limitations Disclosure */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      In-App Technician Reminder & Alert Center
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Frontend-only reminders update dynamically while MistriDesk is open. Persistent background SMS/WhatsApp alerts will be powered by the future FastAPI worker.
                    </p>
                  </div>

                  {/* Configurable Alert Preferences */}
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                      <span className="text-slate-500 font-medium">Warning Window:</span>
                      {([15, 30, 60] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, defaultReminderWindowMinutes: w }))}
                          className={`px-2 py-0.5 rounded font-semibold ${
                            settings.defaultReminderWindowMinutes === w
                              ? 'bg-[#2563EB] text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {w}m
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                      <input
                        type="checkbox"
                        checked={settings.jobStartAlertsEnabled}
                        onChange={(e) => setSettings((s) => ({ ...s, jobStartAlertsEnabled: e.target.checked }))}
                        className="rounded text-[#2563EB]"
                      />
                      <span className="font-medium">Job-Start Alerts</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                      <input
                        type="checkbox"
                        checked={settings.partsRemindersEnabled}
                        onChange={(e) => setSettings((s) => ({ ...s, partsRemindersEnabled: e.target.checked }))}
                        className="rounded text-[#2563EB]"
                      />
                      <span className="font-medium">Parts Alerts</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                      <input
                        type="checkbox"
                        checked={settings.completionRemindersEnabled}
                        onChange={(e) => setSettings((s) => ({ ...s, completionRemindersEnabled: e.target.checked }))}
                        className="rounded text-[#2563EB]"
                      />
                      <span className="font-medium">Pickup Alerts</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Grouped Reminder Sections: Urgent, Today, Upcoming, Completed / Dismissed */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {(
                  [
                    {
                      key: 'urgent',
                      title: 'Urgent — Deadline Risk & Immediate Start',
                      badgeColor: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
                      items: reminders.filter((r) => r.status === 'active' && r.severity === 'urgent'),
                    },
                    {
                      key: 'today',
                      title: 'Today — Parts Hold, Ready for Pickup & Start Queue',
                      badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
                      items: reminders.filter((r) => r.status === 'active' && r.severity === 'today'),
                    },
                    {
                      key: 'upcoming',
                      title: 'Upcoming & Awaiting Customer Approval',
                      badgeColor: 'bg-blue-100 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300',
                      items: reminders.filter(
                        (r) => (r.status === 'active' && r.severity === 'upcoming') || r.status === 'snoozed'
                      ),
                    },
                    {
                      key: 'completed',
                      title: 'Completed / Dismissed Reminders',
                      badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                      items: reminders.filter((r) => r.status === 'done' || r.status === 'dismissed'),
                    },
                  ] as const
                ).map((group) => (
                  <div
                    key={group.key}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm flex flex-col"
                  >
                    <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{group.title}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${group.badgeColor}`}>
                        {group.items.length}
                      </span>
                    </div>

                    <div className="p-4 space-y-3 flex-1">
                      {group.items.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">No reminders in this group.</p>
                      ) : (
                        group.items.map((rem) => (
                          <div
                            key={rem.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-[#2563EB] dark:text-blue-400">
                                    {rem.jobId}
                                  </span>
                                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold">
                                    {rem.type.replace('_', ' ')}
                                  </span>
                                  {rem.status !== 'active' && (
                                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                                      {rem.status}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                                  {rem.message}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Trigger: {rem.triggerReason}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => openJobDetails(rem.jobId)}
                                className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                              >
                                Open Job
                              </button>
                              {rem.status !== 'done' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateReminder(rem.id, 'dismissed');

                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800"
                                >
                                  Mark Done
                                </button>
                              )}
                              {rem.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateReminder(rem.id, 'snoozed');

                                  }}
                                  className="px-2.5 py-1 rounded border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  Snooze 30m
                                </button>
                              )}
                              {rem.status !== 'dismissed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateReminder(rem.id, 'dismissed');

                                  }}
                                  className="px-2.5 py-1 rounded text-xs text-slate-500 hover:text-red-600"
                                >
                                  Dismiss
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 7A: TECHNICIAN'S ESTIMATE LIST (Route: /estimates)
          ================================================================= */}
          {activePage === 'estimates' && (
            <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-5">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Workshop Repair Estimates
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any estimate to open the Customer Estimate Preview (`/preview/estimate/:id`) and test customer approval or change requests.
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Estimate ID</th>
                        <th className="py-3 px-4">Job Ref</th>
                        <th className="py-3 px-4">Customer & Device</th>
                        <th className="py-3 px-3">Revision</th>
                        <th className="py-3 px-3 text-right">Parts</th>
                        <th className="py-3 px-3 text-right">Labour</th>
                        <th className="py-3 px-3 text-right">Grand Total</th>
                        <th className="py-3 px-4">Estimate Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-xs">
                      {estimates.map((est) => {
                        const job = jobs.find((j) => j.id === est.jobId);
                        if (!job) return null;
                        return (
                          <tr key={est.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                            <td className="py-3.5 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                              {est.id}
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-[#2563EB] dark:text-blue-400">
                              <button type="button" onClick={() => openJobDetails(job.id)} className="hover:underline">
                                {job.id}
                              </button>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {job.customerName} — {job.deviceBrand} {job.deviceModel}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-xs">
                                {job.reportedIssues[0]}
                              </div>
                            </td>
                            <td className="py-3.5 px-3">Rev #{est.revision}</td>
                            <td className="py-3.5 px-3 text-right tabular-nums">{formatINR(job.partsTotal)}</td>
                            <td className="py-3.5 px-3 text-right tabular-nums">{formatINR(job.labourTotal)}</td>
                            <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatINR(job.grandTotal)}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  est.status === 'Approved'
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    : est.status === 'Changes Requested'
                                    ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                }`}
                              >
                                {est.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEstimatePreview(job.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Customer Preview</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </main>
          )}

          {/* =================================================================
              PAGE 7B: CUSTOMER ESTIMATE PREVIEW (Route: /preview/estimate/:id)
          ================================================================= */}
          {activePage === 'estimate-preview' && (() => {
            const previewJob = jobs.find((j) => j.id === selectedEstimateJobId) || jobs[0];
            if (!previewJob) return <main className="p-6">No estimates yet. Create a repair job first.</main>;
            const previewEst = estimates.find((e) => e.jobId === previewJob.id);
            const firstName = previewJob.customerName.split(' ')[0];

            return (
              <main className="flex-1 p-4 lg:p-6 max-w-4xl w-full mx-auto space-y-5">
                {/* Top Action Bar & Demo Disclosure */}
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                  <button
                    type="button"
                    onClick={() => setActivePage('estimates')}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#2563EB]"
                  >
                    ← Back to Estimates List
                  </button>

                  <div className="flex items-center gap-2">
                    {/* Select any job to preview */}
                    <select
                      value={previewJob.id}
                      onChange={(e) => setSelectedEstimateJobId(e.target.value)}
                      aria-label="Select job estimate to preview"
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold"
                    >
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.id} — {j.customerName} ({formatINR(j.grandTotal)})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Estimate</span>
                    </button>
                  </div>
                </div>

                {/* Required Clear Label */}
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2 print:hidden">
                  <div className="flex items-center gap-2 font-semibold">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Authorized workshop preview. Public sharing is not enabled.</span>
                  </div>
                  <span className="font-mono text-[11px] opacity-80">
                    /preview/estimate/{previewJob.id}
                  </span>
                </div>

                {/* Polished Professional Estimate Document */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-md overflow-hidden p-6 sm:p-8 space-y-6">
                  {/* Document Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E2E8F0] dark:border-slate-800 pb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center font-bold">
                          <Wrench className="w-4 h-4" />
                        </div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                          {settings.workshopName}
                        </h2>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {settings.workshopAddress} · {settings.contactPhone}
                      </p>
                    </div>

                    <div className="sm:text-right space-y-1">
                      <span className="text-xs uppercase tracking-wider font-bold text-slate-400 block">
                        Repair Estimate Document
                      </span>
                      <div className="font-mono text-base font-bold text-[#2563EB] dark:text-blue-400">
                        {previewEst?.id || `EST-${previewJob.id}`} (Rev #{previewEst?.revision || 1})
                      </div>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          previewEst?.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : previewEst?.status === 'Changes Requested'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        Status: {previewEst?.status || 'Pending Approval'}
                      </span>
                    </div>
                  </div>

                  {/* Customer & Device Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 text-xs">
                    <div>
                      <span className="text-slate-400 block">Prepared For (Customer First Name)</span>
                      <strong className="text-sm text-slate-900 dark:text-white">{firstName}</strong>
                      <span className="block text-slate-500 mt-0.5">Job Ref: {previewJob.id}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Device Details</span>
                      <strong className="text-sm text-slate-900 dark:text-white">
                        {previewJob.deviceBrand} {previewJob.deviceModel}
                      </strong>
                      <span className="block text-slate-500 mt-0.5">{previewJob.deviceCategory}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Estimated Completion</span>
                      <strong className="text-sm text-slate-900 dark:text-white">
                        {formatDateTimeFriendly(previewJob.promisedDeliveryAt, referenceNow)}
                      </strong>
                      <span className="block text-slate-500 mt-0.5">
                        Work time: ~{formatDuration(previewJob.estimatedDurationMinutes)}
                      </span>
                    </div>
                  </div>

                  {/* Reported Issue & Proposed Repairs */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Reported Issue(s)
                      </h3>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-[#E2E8F0] dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200">
                        {previewJob.reportedIssues.join(' · ')}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Proposed Repairs & Service Checklist
                      </h3>
                      <ul className="divide-y divide-[#E2E8F0] dark:divide-slate-800 border border-[#E2E8F0] dark:border-slate-800 rounded-xl overflow-hidden text-sm">
                        {previewJob.repairTasks.map((task, idx) => (
                          <li key={task.id} className="p-3 flex items-center justify-between bg-white dark:bg-slate-900">
                            <span className="text-slate-800 dark:text-slate-200">
                              {idx + 1}. {task.description}
                            </span>
                            <span className="text-xs text-slate-400">Included</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Cost Breakdown */}
                  <div className="border-t border-[#E2E8F0] dark:border-slate-800 pt-4 space-y-2 text-sm">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Replacement Parts Total</span>
                      <span className="font-semibold tabular-nums">{formatINR(previewJob.partsTotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Workshop Labour & Diagnostics</span>
                      <span className="font-semibold tabular-nums">{formatINR(previewJob.labourTotal)}</span>
                    </div>
                    <div className="flex justify-between items-center text-lg font-extrabold text-slate-900 dark:text-white pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
                      <span>Grand Total (Inclusive)</span>
                      <span className="text-2xl text-[#2563EB] dark:text-blue-400 tabular-nums">
                        {formatINR(previewJob.grandTotal)}
                      </span>
                    </div>
                  </div>

                  {/* Warranty / Repair Notes */}
                  {(previewJob.warrantyNotes || previewJob.notes) && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[#E2E8F0] dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      {previewJob.warrantyNotes && (
                        <div>
                          <strong className="text-slate-800 dark:text-slate-200">Warranty Note:</strong>{' '}
                          {previewJob.warrantyNotes}
                        </div>
                      )}
                      {previewJob.notes && (
                        <div>
                          <strong className="text-slate-800 dark:text-slate-200">Technician Note:</strong>{' '}
                          {previewJob.notes}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Customer Interactive Actions (Demo Mode) */}
                  <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-800 space-y-3 print:hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex-1">
                        <input
                          type="text"
                          value={detailRevisionNote}
                          onChange={(e) => setDetailRevisionNote(e.target.value)}
                          placeholder="Optional note if requesting changes (e.g., 'Can we use a 256GB SSD instead?')"
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            handleRequestEstimateChanges(previewJob.id, detailRevisionNote);
                            setDetailRevisionNote('');
                          }}
                          className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 hover:bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold transition-colors"
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveEstimate(previewJob.id)}
                          className="px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-green-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve Estimate ({formatINR(previewJob.grandTotal)})</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </main>
            );
          })()}

          {/* =================================================================
              PAGE 8: SETTINGS (Route: /settings)
          ================================================================= */}
          {activePage === 'settings' && (
            <main className="flex-1 p-4 lg:p-6 max-w-5xl w-full mx-auto space-y-6">
              {/* Section 1 & 2: Workshop Profile + Working Hours */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#2563EB]" />
                    <span>Workshop Profile</span>
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Workshop Name
                      </label>
                      <input
                        type="text"
                        value={settings.workshopName}
                        onChange={(e) => setSettings((s) => ({ ...s, workshopName: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Business Category
                      </label>
                      <input
                        type="text"
                        value={settings.businessCategory}
                        onChange={(e) => setSettings((s) => ({ ...s, businessCategory: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Contact phone
                      </label>
                      <input
                        type="text"
                        value={settings.contactPhone}
                        onChange={(e) => setSettings((s) => ({ ...s, contactPhone: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Workshop Address
                      </label>
                      <input
                        type="text"
                        value={settings.workshopAddress}
                        onChange={(e) => setSettings((s) => ({ ...s, workshopAddress: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                        <span className="text-slate-400 block">Default Currency</span>
                        <strong className="text-slate-800 dark:text-slate-200">INR (₹)</strong>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                        <span className="text-slate-400 block">Timezone</span>
                        <strong className="text-slate-800 dark:text-slate-200">Asia/Kolkata (IST)</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Working Hours & Repair Preferences */}
                <div className="space-y-6">
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#2563EB]" />
                        <span>Working Hours & Shift Schedule</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Save workshop settings to recalculate projected finish times.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold mb-1">Opening Time</label>
                        <input
                          type="time"
                          value={settings.openingTime}
                          onChange={(e) => {
                            setSettings((s) => ({ ...s, openingTime: e.target.value }));
                            addToast('Unsaved changes', 'Save workshop settings to apply the opening time.', 'info');
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Closing Time</label>
                        <input
                          type="time"
                          value={settings.closingTime}
                          onChange={(e) => {
                            setSettings((s) => ({ ...s, closingTime: e.target.value }));
                            addToast('Unsaved changes', 'Save workshop settings to apply the closing time.', 'info');
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold"
                        />
                      </div>
                    </div>

                    <div className="text-xs">
                      <span className="font-semibold block mb-1.5">Working Days</span>
                      <div className="flex flex-wrap gap-1.5">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                          const active = settings.workingDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() =>
                                setSettings((s) => ({
                                  ...s,
                                  workingDays: active
                                    ? s.workingDays.filter((d) => d !== day)
                                    : [...s.workingDays, day],
                                }))
                              }
                              className={`px-2.5 py-1 rounded-md font-semibold border ${
                                active
                                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                  : 'bg-slate-50 dark:bg-slate-800 border-[#E2E8F0] dark:border-slate-700'
                              }`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Repair Preferences */}
                  <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm space-y-3 text-xs">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                      <span>Repair & Scheduling Preferences</span>
                    </h3>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Default Repair Duration (m)</label>
                        <input
                          type="number"
                          min="15"
                          max="480"
                          value={settings.defaultRepairDurationMinutes}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              defaultRepairDurationMinutes: Math.max(15, Number(e.target.value) || 60),
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Priority Strategy</label>
                        <select
                          value={settings.priorityStrategy}
                          onChange={(e) =>
                            setSettings((s) => ({
                              ...s,
                              priorityStrategy: e.target.value as PriorityStrategy,
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-semibold"
                        >
                          <option value="least_slack">Least Slack First</option>
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center justify-between pt-2 cursor-pointer">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Allow Manual Priority Override
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.allowManualPriorityOverride}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, allowManualPriorityOverride: e.target.checked }))
                        }
                        className="w-4 h-4 rounded text-[#2563EB]"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {user.role !== 'technician' && <StaffPanel role={user.role} onSaved={refresh} />}
              <div className="flex flex-wrap gap-3">
                <button disabled={busy} type="button" onClick={saveSettings} className="px-4 py-2 bg-blue-600 text-white rounded-lg">Save workshop settings</button>
                <button type="button" onClick={() => void onLogout()} className="px-4 py-2 border rounded-lg">Sign out</button>
              </div>
            </main>
          )}
        </div>

        {/* ===================================================================
            MOBILE BOTTOM NAVIGATION & FLOATING ACTION BUTTON (375px Friendly)
        =================================================================== */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-slate-900 border-t border-[#E2E8F0] dark:border-slate-800 px-2 py-1.5 flex items-center justify-around print:hidden">
          {[
            { id: 'overview' as RoutePage, label: 'Home', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'jobs' as RoutePage, label: 'Jobs', icon: <Wrench className="w-4 h-4" /> },
            { id: 'create-job' as RoutePage, label: 'Voice Job', icon: <Mic className="w-4 h-4" /> },
          ].map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[11px] font-semibold ${
                  active ? 'text-[#2563EB] dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex md:hidden">
            <div className="w-72 bg-white dark:bg-slate-900 h-full p-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">MistriDesk</div>
                      <div className="text-[10px] text-slate-500">Bolo. Estimate Banao.</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg text-slate-500"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {navItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActivePage(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
                        activePage === item.id
                          ? 'bg-blue-50 text-[#2563EB] dark:bg-blue-950 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {item.icon}
                        {item.label}
                      </span>
                      {item.badge !== undefined && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                >
                  {darkMode ? 'Switch to Light' : 'Switch to Dark'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setHelpModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#2563EB] text-xs font-semibold"
                >
                  Workflow guide
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            SLIDE-OVER NOTIFICATION / REMINDER DRAWER
        =================================================================== */}
        {notificationDrawerOpen && (
          <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-[#E2E8F0] dark:border-slate-800 flex flex-col">
              <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#2563EB]" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Active Workshop Alerts ({unreadReminderCount})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setNotificationDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {reminders.filter((r) => r.status === 'active').length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">No unread reminders.</p>
                ) : (
                  reminders
                    .filter((r) => r.status === 'active')
                    .map((rem) => (
                      <div
                        key={rem.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#2563EB] dark:text-blue-400">
                            {rem.jobId}
                          </span>
                          <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
                            {rem.severity}
                          </span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-white">{rem.message}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openJobDetails(rem.jobId)}
                            className="px-2.5 py-1 rounded bg-[#2563EB] text-white font-semibold"
                          >
                            Open Job
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateReminder(rem.id, 'dismissed')
                            }
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 font-medium"
                          >
                            Mark Done
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>

              <div className="p-4 border-t border-[#E2E8F0] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setNotificationDrawerOpen(false);
                    setActivePage('reminders');
                  }}
                  className="w-full py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                >
                  Open Full Reminder Center
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            EDIT JOB MODAL / DRAWER
        =================================================================== */}
        {editingJob && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 max-w-lg w-full p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit {editingJob.id} — {editingJob.deviceBrand}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Customer Phone</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Device Brand</label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Device Model</label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Parts Cost (₹)</label>
                  <input aria-label="Edit parts cost"
                    type="number"
                    min="0"
                    value={editParts}
                    onChange={(e) => setEditParts(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Labour Cost (₹)</label>
                  <input aria-label="Edit labour cost"
                    type="number"
                    min="0"
                    value={editLabour}
                    onChange={(e) => setEditLabour(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Remaining Duration (Mins)</label>
                  <input
                    type="number"
                    min="0"
                    max="1440"
                    value={editRemainingMins}
                    onChange={(e) => setEditRemainingMins(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Promised Delivery</label>
                  <input
                    type="datetime-local"
                    value={editPromisedIso}
                    onChange={(e) => setEditPromisedIso(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Manual Priority Override</label>
                  <select
                    value={editOverride}
                    onChange={(e) => setEditOverride(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold"
                  >
                    <option value="None">Automatic (Computed by Queue)</option>
                    <option value="Critical">Critical (Pin to Top)</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Override Reason</label>
                  <input
                    type="text"
                    value={editOverrideReason}
                    onChange={(e) => setEditOverrideReason(e.target.value)}
                    placeholder="e.g., Customer catching evening train"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveJobEdit}
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                >
                  Save Changes & Recalculate Queue
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            CONFIRMATION DIALOG MODAL
        =================================================================== */}
        {confirmDialog && confirmDialog.open && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {confirmDialog.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {confirmDialog.description}
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDialog.onConfirm}
                  className={`px-4 py-2 rounded-lg text-white text-xs font-semibold ${
                    confirmDialog.variant === 'danger'
                      ? 'bg-[#DC2626] hover:bg-red-700'
                      : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                  }`}
                >
                  {confirmDialog.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            INTERACTIVE DEMO SCENARIOS GUIDE MODAL
        =================================================================== */}
        {helpModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 max-w-2xl w-full p-6 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    MistriDesk — Workshop workflows
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any scenario below to jump directly to the screen and test the end-to-end frontend workflow.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                {[
                  { num: 1, title: 'Create a repair job', desc: 'Enter customer and device details, prices, duration and deadline. Review the fields before saving.', actionLabel: 'Create job', onRun: () => { setHelpModalOpen(false); setVoiceCreatorMode('manual'); setHasExtracted(true); setActivePage('create-job'); } },
                  { num: 2, title: 'Review the repair queue', desc: 'The backend orders eligible work by working-time slack. Parts and required approval block work.', actionLabel: 'Open queue', onRun: () => { setHelpModalOpen(false); setActivePage('queue'); } },
                  { num: 3, title: 'Record customer approval', desc: 'Review an estimate and record the customer decision. Price changes require renewed approval.', actionLabel: 'Open estimates', onRun: () => { setHelpModalOpen(false); setActivePage('estimates'); } },
                ].map((sc) => (
                  <div
                    key={sc.num}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white">{sc.title}</div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{sc.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={sc.onRun}
                      className="px-3 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold shrink-0"
                    >
                      {sc.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            NON-INTRUSIVE TOAST STACK
        =================================================================== */}
        <div className="fixed bottom-16 md:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none print:hidden">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto p-3.5 rounded-xl shadow-lg border text-xs flex items-start justify-between gap-3 transition-all ${
                t.variant === 'success'
                  ? 'bg-emerald-950 text-white border-emerald-800'
                  : t.variant === 'danger'
                  ? 'bg-red-950 text-white border-red-800'
                  : t.variant === 'warning'
                  ? 'bg-amber-950 text-white border-amber-800'
                  : 'bg-slate-900 text-white border-slate-700'
              }`}
            >
              <div className="space-y-0.5">
                <div className="font-bold">{t.title}</div>
                {t.description && <div className="text-slate-300 text-[11px]">{t.description}</div>}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
