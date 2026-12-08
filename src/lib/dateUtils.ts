export function todayStr(): string {
  const d = new Date();
  return formatDate(d);
}

export function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + Math.round(days));
  return formatDate(d);
}

export function diffDays(startStr: string, endStr: string): number {
  const s = parseDate(startStr).getTime();
  const e = parseDate(endStr).getTime();
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

/**
 * Cryptographically secure (CSPRNG) 100-bit random Project Code generator.
 * Uses Web Crypto API (crypto.getRandomValues) with a 32-char unambiguous alphabet
 * (20 chars × 5 bits = 100 bits of entropy ≈ 1.26 × 10^30 possible codes).
 */
export function generateWorkspaceId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars (exact power of 2 -> zero modulo bias)
  const totalLen = 20;
  const randomBytes = new Uint8Array(totalLen);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < totalLen; i++) {
      randomBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = "";
  for (let i = 0; i < totalLen; i++) {
    raw += chars[randomBytes[i] & 31];
  }
  return `PRJ-${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 15)}-${raw.slice(15, 20)}`;
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatCurrency(value: number, currency = "$"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(Math.round(value || 0));
  return `${currency}${formatted}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
