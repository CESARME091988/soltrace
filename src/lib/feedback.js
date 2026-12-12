import { base44 } from '@/api/base44Client';

export const feedbackCategories = ['Feature Request', 'Bug Report', 'Investigation Idea', 'UX / Improvement', 'Other'];
export const feedbackStatuses = ['New', 'Reviewed', 'Planned', 'Shipped', 'Archived'];
export const feedbackSources = ['Manual', 'Grok Bot'];

// One submission per person per minute: enough to stop double clicks and bots,
// short enough that a real second thought still goes through.
export const FEEDBACK_COOLDOWN_MS = 60000;
const COOLDOWN_KEY = 'soltrace-feedback-at';

export function feedbackCooldownLeft() {
  if (typeof window === 'undefined') return 0;
  try {
    const at = Number(window.localStorage.getItem(COOLDOWN_KEY) ?? 0);
    return Number.isFinite(at) ? Math.max(0, at + FEEDBACK_COOLDOWN_MS - Date.now()) : 0;
  } catch {
    return 0;
  }
}

export function markFeedbackSent() {
  try {
    window.localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
  } catch {
    // Storage blocked: the server-side fields still carry the submission.
  }
}

export async function submitFeedback({ category, title, message, submittedVia, handle, traceAddress, includeTrace }) {
  return base44.entities.CommunityFeedback.create({
    category,
    title: title.trim(),
    message: message.trim(),
    submitted_via: submittedVia,
    handle: handle.trim(),
    include_trace_url: !!includeTrace && !!traceAddress,
    trace_context: includeTrace && traceAddress ? traceAddress : '',
    status: 'New',
    created_at: new Date().toISOString(),
  });
}

export function feedbackStamp(value) {
  const date = new Date(value ?? 0);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

// A triage sheet for a Grok Bot: open work only, newest first, no admin notes.
export function feedbackDigest(items, limit = 40) {
  const open = items
    .filter(item => item.status !== 'Shipped' && item.status !== 'Archived')
    .slice(0, limit);
  const lines = [];
  lines.push('# SolTrace community feedback digest', '');
  lines.push(`Generated ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`);
  lines.push(`${items.length} submission${items.length === 1 ? '' : 's'} total, ${open.length} open`, '');
  if (!open.length) {
    lines.push('No open feedback right now.');
    return lines.join('\n');
  }
  for (const item of open) {
    lines.push(`## [${item.category}] ${item.title}`);
    lines.push(`- Status: ${item.status} · Source: ${item.submitted_via} · Received: ${feedbackStamp(item.created_at || item.created_date)}`);
    if (item.handle) lines.push(`- Handle: ${item.handle}`);
    if (item.trace_context) lines.push(`- Trace context: \`${item.trace_context}\``);
    lines.push('', item.message.slice(0, 700), '');
  }
  lines.push('Group these into themes, flag duplicates, and propose the smallest useful change for each.');
  return lines.join('\n');
}

export function downloadFeedbackJson(items) {
  const payload = {
    schema: 'soltrace.feedback.v1',
    generated_at: new Date().toISOString(),
    count: items.length,
    submissions: items.map(item => ({
      id: item.id,
      category: item.category,
      title: item.title,
      message: item.message,
      submitted_via: item.submitted_via,
      handle: item.handle || '',
      trace_context: item.trace_context || '',
      status: item.status,
      admin_notes: item.admin_notes || '',
      created_at: item.created_at || item.created_date,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `soltrace-feedback-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}