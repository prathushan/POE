// Shared validation for the "Date Submitted to Company" field, used on both the
// client (form) and server (endpoints) so the rule can't be bypassed.
//
// A date on which a proposal was submitted to the company must:
//   1. not be in the future — it describes something that already happened, and
//   2. not be after the annual meeting date — a proposal is submitted to the
//      company before the meeting (so it can be included in the proxy).
// `meetingDateStr` is optional; the meeting-date rule is skipped when it's absent
// (e.g. the meeting date hasn't been set yet).
// The ceiling for a "Date Submitted to Company" picker (its `max` attribute):
// the earlier of today or a past meeting date, so the calendar greys out any
// date that the validation would reject.
export function submittedDateMax(meetingDateStr, today = new Date().toISOString().slice(0, 10)) {
  const m = meetingDateStr ? String(meetingDateStr).slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(m) && m < today ? m : today;
}

// Like submittedDateError, but the field is MANDATORY (proposal filings, per the
// 2.2 scope). Rejects a missing or malformed date, then applies the same
// future / after-meeting checks. Used server-side on proposal create + edit so
// the requirement can't be bypassed by posting directly to the API.
export function submittedDateRequiredError(dateStr, meetingDateStr) {
  const d = dateStr ? String(dateStr).slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return 'The “Date Submitted to Company” is required for a proposal.';
  }
  return submittedDateError(d, meetingDateStr);
}

export function submittedDateError(dateStr, meetingDateStr) {
  if (!dateStr) return null; // the field is optional
  const d = String(dateStr).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; // not a date we recognise; leave other checks to the DB
  // YYYY-MM-DD strings compare chronologically, so this is timezone-safe.
  const today = new Date().toISOString().slice(0, 10);
  if (d > today) return 'The "Date Submitted to Company" can’t be in the future.';
  if (meetingDateStr) {
    const m = String(meetingDateStr).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(m) && d > m) {
      return 'The "Date Submitted to Company" can’t be after the annual meeting date.';
    }
  }
  return null;
}
