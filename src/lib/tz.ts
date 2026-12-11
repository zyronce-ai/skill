/**
 * Time zone ka ek hi sach: India (Asia/Kolkata).
 * "Aaj", mahine ki hadd, aur Sunday sab yahin se.
 */

export const IST = 'Asia/Kolkata';

const istParts = (d: Date) => {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) out[p.type] = p.value;
  return out;
};

/** Aaj ki date India time mein, YYYY-MM-DD */
export function todayIST(now: Date = new Date()): string {
  const p = istParts(now);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Abhi ka mahina India time mein, YYYY-MM */
export function currentYM(now: Date = new Date()): string {
  return todayIST(now).slice(0, 7);
}

/** Mahine ka din (1-31) India time mein */
export function dayOfMonthIST(now: Date = new Date()): number {
  return Number(todayIST(now).slice(8, 10));
}

export function ymOf(date: string): string {
  return date.slice(0, 7);
}

export function addMonths(ym: string, delta: number): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}`;
}

export function prevYM(ym: string): string {
  return addMonths(ym, -1);
}

export function monthStart(ym: string): string {
  return `${ym}-01`;
}

export function monthEnd(ym: string): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, '0')}`;
}

/**
 * Hisab screen ka default mahina:
 * 1 se 10 tareekh tak pichhla mahina, warna chalu mahina.
 */
export function defaultHisabYM(now: Date = new Date()): string {
  const day = dayOfMonthIST(now);
  const ym = currentYM(now);
  return day <= 10 ? prevYM(ym) : ym;
}

/** Sabse pichhla (ya aaj ka) Sunday, India time, YYYY-MM-DD */
export function lastSundayIST(now: Date = new Date()): string {
  const today = todayIST(now);
  const [y, m, d] = today.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay(); // 0 = Sunday
  utc.setUTCDate(utc.getUTCDate() - dow);
  return isoOf(utc);
}

function isoOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`;
}

/** YYYY-MM-DD -> DD/MM/YYYY */
export function fmtDate(date?: string | null): string {
  if (!date || date.length < 10) return '-';
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** YYYY-MM -> MM/YYYY */
export function fmtMonth(ym: string): string {
  return `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
}

export function fmtDateTime(ms?: number | null): string {
  if (!ms) return '-';
  const d = new Date(ms);
  const date = todayIST(d);
  const t = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  return `${fmtDate(date)} ${t}`;
}

export function isFuture(date: string, now: Date = new Date()): boolean {
  return date > todayIST(now);
}

export function daysBetween(a: string, b: string): number {
  const toMs = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toMs(b) - toMs(a)) / 86400000);
}

/** Date ko N din aage/piche */
export function shiftDate(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const u = new Date(Date.UTC(y, m - 1, d));
  u.setUTCDate(u.getUTCDate() + delta);
  return isoOf(u);
}
