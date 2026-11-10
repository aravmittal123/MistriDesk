import type { ActivityEvent, Estimate, JobCard, Reminder, ScheduledJobResult, WorkshopSettings } from '../../App';

export interface Item { description: string; category: 'part' | 'labour'; quantity: string; unit_price: string }
export interface ServerEstimate { id: string; job_id: string; version: number; status: string; total: string; tax: string; discount: string; items: Item[] }
export interface ServerJob {
  id: string; workshop_id: string; version: number; title: string; description: string; status: string;
  customer: { name: string; phone: string | null }; device: { device_type: string; brand: string; model: string | null };
  tasks: { id: string; description: string; completed: boolean; estimated_minutes: number | null }[];
  estimate: ServerEstimate; technician_id: string | null; promised_at: string | null;
  estimated_minutes: number | null; remaining_minutes: number | null; parts_available: boolean;
  approval_required: boolean; priority: JobCard['manualPriorityOverride']; priority_reason: string | null;
  notes: string | null; created_at: string; updated_at: string;
}
export interface ServerWorkshop { id: string; version: number; name: string; phone: string | null;
  address: string | null; timezone: string; opening_time: string; closing_time: string;
  working_days: number[]; holidays: string[]; breaks: string[][]; preferences: Record<string, unknown> }
export interface Me { user: { id: string; display_name: string; email: string }; role: string; workshop: ServerWorkshop;
  memberships: { workshop_id: string; role: string }[] }
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

function csrf(): string {
  return decodeURIComponent(document.cookie.split('; ').find(v => v.startsWith('mistridesk_csrf='))?.split('=').slice(1).join('=') || '');
}
export async function request<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = csrf();
  let response: Response;
  try {
    response = await fetch('/api/v1' + path, { method, credentials: 'include', headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(45000) });
  } catch { throw new ApiError('Cannot reach the server. Check the connection and retry.', 0); }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-expired'));
    const error = await response.json().catch(() => null);
    throw new ApiError(error?.error?.message || `Request failed (${response.status})`, response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export const statuses: Record<string, JobCard['status']> = {
  new: 'Pending', diagnosing: 'Pending', ready_to_start: 'Pending', waiting_for_approval: 'Awaiting Customer Approval',
  waiting_for_parts: 'Waiting for Parts', in_progress: 'In Repair', ready_for_pickup: 'Ready for Delivery',
  completed: 'Completed', cancelled: 'Cancelled',
};
const toServer: Record<JobCard['status'], string> = { Pending: 'ready_to_start', 'Awaiting Customer Approval': 'waiting_for_approval',
  'Waiting for Parts': 'waiting_for_parts', 'In Repair': 'in_progress', 'Ready for Delivery': 'ready_for_pickup',
  Completed: 'completed', Cancelled: 'cancelled' };
export function mapJob(j: ServerJob): JobCard {
  const sum = (category: string) => j.estimate.items.filter(i => i.category === category)
    .reduce((total, i) => total + Number(i.quantity) * Number(i.unit_price), 0);
  return { id: j.id, shopId: j.workshop_id, customerName: j.customer.name, customerPhone: j.customer.phone || undefined,
    deviceCategory: j.device.device_type as JobCard['deviceCategory'], deviceBrand: j.device.brand,
    deviceModel: j.device.model || undefined, reportedIssues: j.description.split('\n').filter(Boolean),
    repairTasks: j.tasks.map(t => ({ id: t.id, description: t.description, completed: t.completed,
      estimatedMinutes: t.estimated_minutes ?? undefined })), partsTotal: sum('part'), labourTotal: sum('labour'),
    grandTotal: Number(j.estimate.total), estimatedDurationMinutes: j.estimated_minutes ?? 0,
    remainingDurationMinutes: j.remaining_minutes ?? 0, promisedDeliveryAt: j.promised_at || '',
    assignedTechnicianId: j.technician_id || undefined, partsAvailable: j.parts_available,
    status: statuses[j.status], manualPriorityOverride: j.priority, manualPriorityReason: j.priority_reason || undefined,
    notes: j.notes || undefined, createdAt: j.created_at, updatedAt: j.updated_at };
}
export function mapEstimate(j: ServerJob): Estimate {
  const mapped = mapJob(j), e = j.estimate;
  return { id: e.id, jobId: j.id, revision: e.version, partsTotal: mapped.partsTotal,
    labourTotal: mapped.labourTotal, grandTotal: Number(e.total), approvedItems: [],
    status: ({ draft: 'Draft', approved: 'Approved', changes_requested: 'Changes Requested' } as const)[e.status as 'draft'] || 'Pending Approval',
    createdAt: j.created_at };
}
export function items(parts: string | number, labour: string | number): Item[] {
  return [{ description: 'Combined parts amount', category: 'part', quantity: '1', unit_price: String(parts) },
    { description: 'Labour', category: 'labour', quantity: '1', unit_price: String(labour) }];
}
export function jobUpdate(next: JobCard, original: ServerJob) {
  const previous = mapJob(original);
  return { version: original.version, title: original.title, description: next.reportedIssues.join('\n'),
    technician_id: next.assignedTechnicianId || null, status: next.status === statuses[original.status] ? original.status : toServer[next.status],
    priority: next.manualPriorityOverride || null, priority_reason: next.manualPriorityReason || null,
    promised_at: next.promisedDeliveryAt || null, estimated_minutes: next.estimatedDurationMinutes || null,
    remaining_minutes: next.remainingDurationMinutes, parts_available: next.partsAvailable,
    approval_required: original.approval_required, notes: next.notes || null,
    tasks: next.repairTasks.map(t => ({ description: t.description, completed: t.completed, estimated_minutes: t.estimatedMinutes ?? null })),
    customer_change: next.customerName !== previous.customerName || next.customerPhone !== previous.customerPhone
      ? { name: next.customerName, phone: next.customerPhone || null } : null,
    device_change: next.deviceBrand !== previous.deviceBrand || next.deviceModel !== previous.deviceModel
      ? { brand: next.deviceBrand, model: next.deviceModel || null } : null,
    estimate_change: next.partsTotal !== previous.partsTotal || next.labourTotal !== previous.labourTotal
      ? { version: original.estimate.version, items: items(next.partsTotal, next.labourTotal), discount: '0', tax: '0' } : null };
}
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function mapSettings(w: ServerWorkshop, defaults: WorkshopSettings): WorkshopSettings {
  return { ...defaults, ...w.preferences, workshopName: w.name, contactPhone: w.phone || '',
    workshopAddress: w.address || '', timezone: w.timezone as WorkshopSettings['timezone'],
    openingTime: w.opening_time.slice(0, 5), closingTime: w.closing_time.slice(0, 5),
    workingDays: w.working_days.map(i => weekdays[i]), apiMode: 'backend', apiBaseUrl: '/api/v1' };
}
export function settingsUpdate(w: WorkshopSettings, original: ServerWorkshop) {
  return { version: original.version, name: w.workshopName, phone: w.contactPhone || null,
    address: w.workshopAddress || null, timezone: w.timezone, opening_time: w.openingTime,
    closing_time: w.closingTime, working_days: w.workingDays.map(d => weekdays.indexOf(d.slice(0, 3))),
    holidays: original.holidays, breaks: original.breaks,
    preferences: { defaultRepairDurationMinutes: w.defaultRepairDurationMinutes,
      defaultReminderWindowMinutes: w.defaultReminderWindowMinutes, jobStartAlertsEnabled: w.jobStartAlertsEnabled,
      allowManualPriorityOverride: w.allowManualPriorityOverride,
      partsRemindersEnabled: w.partsRemindersEnabled, completionRemindersEnabled: w.completionRemindersEnabled } };
}
interface QueueRow { job_id: string; queue_position: number | null; slack_minutes: number | null;
  manual_priority: JobCard['manualPriorityOverride'];
  projected_start: string | null; projected_finish: string | null; projected_late_minutes: number;
  deadline_risk: string; blocked: boolean; reason: string }
export function mapQueue(rows: QueueRow[], jobs: JobCard[]) {
  const allEvaluated: Record<string, ScheduledJobResult> = {};
  for (const r of rows) {
    const job = jobs.find(j => j.id === r.job_id); if (!job) continue;
    allEvaluated[job.id] = { job, rank: r.queue_position, computedPriority: r.blocked ? 'Blocked' : r.manual_priority ||
      (r.deadline_risk === 'high' ? 'Critical' : (r.slack_minutes ?? 999) < 60 ? 'High' : 'Low'),
      slackMinutes: r.slack_minutes, latestStartAt: null, projectedStartAt: r.projected_start,
      projectedFinishAt: r.projected_finish, delayMinutes: r.projected_late_minutes,
      isOverdue: !!job.promisedDeliveryAt && new Date(job.promisedDeliveryAt) < new Date(),
      isBlocked: r.blocked, blockReason: r.blocked ? r.reason : undefined, needsPlanning: !job.remainingDurationMinutes,
      recommendationReason: r.reason, spansNextDay: !!r.projected_finish && r.projected_finish.slice(0, 10) !== new Date().toISOString().slice(0, 10) };
  }
  const values = Object.values(allEvaluated);
  return { allEvaluated, actionableQueue: values.filter(v => !v.isBlocked).sort((a,b) => (a.rank || 0) - (b.rank || 0)),
    blockedJobs: values.filter(v => v.isBlocked) };
}
interface ServerReminder { id: string; job_id: string; kind: Reminder['type']; status: string; scheduled_at: string; message: string; created_at: string }
async function allPages<T>(path: string): Promise<T[]> {
  const result: T[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await request<T[]>(`${path}?offset=${offset}&limit=200`);
    result.push(...page); if (page.length < 200) return result;
  }
}
export async function loadWorkshop() {
  const [rawJobs, workshop, queue, rawReminders, events, metrics, technicians] = await Promise.all([
    allPages<ServerJob>('/jobs'), request<ServerWorkshop>('/workshops/current'), request<QueueRow[]>('/queue'),
    allPages<ServerReminder>('/reminders'), request<{ id: string; job_id: string; action: string; created_at: string }[]>('/activities'),
    request<{ total_active: number; due_today: number; high_risk: number; completed: number; waiting_for_parts: number }>('/dashboard/summary'),
    request<{ id: string; name: string }[]>('/technicians'),
  ]);
  const jobs = rawJobs.map(mapJob);
  const reminders: Reminder[] = rawReminders.map(r => ({ id: r.id, jobId: r.job_id, type: r.kind,
    message: r.message, triggerReason: r.message, triggerAt: r.scheduled_at,
    severity: new Date(r.scheduled_at) <= new Date() ? 'urgent' : 'upcoming',
    status: r.status === 'dismissed' ? 'dismissed' : r.status === 'snoozed' ? 'snoozed' : 'active', createdAt: r.created_at }));
  const activities: ActivityEvent[] = events.map(e => ({ id: e.id, jobId: e.job_id,
    type: e.action as ActivityEvent['type'], description: e.action.split('_').join(' '), createdAt: e.created_at }));
  return { rawJobs, workshop, jobs, estimates: rawJobs.map(mapEstimate), queue: mapQueue(queue, jobs), reminders, activities, metrics, technicians };
}
export type WorkshopData = Awaited<ReturnType<typeof loadWorkshop>>;

export async function toWav(blob: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    if (audio.duration > 31) throw new Error('Record at most 30 seconds.');
    // Recorder stop events can arrive late; trim timer overshoot to the provider's 30-second limit.
    const offline = new OfflineAudioContext(1, Math.ceil(Math.min(audio.duration, 30) * 16000), 16000);
    const source = offline.createBufferSource(); source.buffer = audio; source.connect(offline.destination); source.start();
    const mono = (await offline.startRendering()).getChannelData(0);
    const bytes = new ArrayBuffer(44 + mono.length * 2), view = new DataView(bytes);
    const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true);
    view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, mono.length * 2, true);
    mono.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * (sample < 0 ? 32768 : 32767), true));
    return new Blob([bytes], { type: 'audio/wav' });
  } finally { await context.close(); }
}

export async function playSpeech(id: string) {
  const response = await fetch('/api/v1/jobs/' + id + '/speech', { method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() }, body: JSON.stringify({ confirmed: true }),
    signal: AbortSignal.timeout(45000) });
  if (!response.ok) { const body = await response.json(); throw new Error(body.error?.message || 'Speech failed'); }
  const url = URL.createObjectURL(await response.blob());
  const audio = new Audio(url); audio.onended = () => URL.revokeObjectURL(url);
  audio.onerror = () => URL.revokeObjectURL(url);
  try { await audio.play(); } catch (e) { URL.revokeObjectURL(url); throw e; }
}
