// SEC CIK normalisation, shared by the sign-up form and the admin edit flows.
// SEC CIKs are up to 10 digits and lose their leading zeros if stored as numbers,
// so they're kept as a zero-padded 10-character string.
//
// normalizeCik(raw, { allowBlank }) -> { value, error }
//   value: the 10-digit padded string, or null when blank is allowed and given
//   error: a human-readable message, or null when valid
export function normalizeCik(raw, { allowBlank = false } = {}) {
  const s = String(raw ?? '').trim();
  if (!s) {
    return allowBlank ? { value: null, error: null } : { value: null, error: 'A CIK is required.' };
  }
  if (!/^\d+$/.test(s)) {
    return { value: null, error: 'A CIK must contain digits only.' };
  }
  if (s.length > 10) {
    return { value: null, error: 'A CIK can be at most 10 digits.' };
  }
  return { value: s.padStart(10, '0'), error: null };
}
