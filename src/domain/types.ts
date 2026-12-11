/**
 * Saare data ke types ek hi jagah.
 * NOTE: WorkEntry mein rate / amount ka field JAAN-BOOJH KE nahi hai.
 * Rupaya sirf admin-only collections se nikalta hai.
 */

export type Role = 'admin' | 'supervisor';

export type StaffRole = 'karigar' | 'dhaga' | 'press' | 'master' | 'helper';

export const SALARIED_ROLES: StaffRole[] = ['master', 'helper'];
export const PIECE_ROLES: StaffRole[] = ['karigar', 'dhaga', 'press'];

export type Stage = 'cutting' | 'silai' | 'dhaga' | 'press' | 'jama';

export const STAGES: Stage[] = ['cutting', 'silai', 'dhaga', 'press', 'jama'];

/**
 * Kis stage par kaun kaam karta hai.
 *
 * Office jama par KOI BHI aadmi maal office le ja sakta hai (karigar,
 * press man, helper, master -- koi bhi), isliye wahan saare role chalte
 * hain. Uska naam sirf RECORD ke liye hai: "kaun le ke gaya".
 * Office jama ka koi piece-rate NAHI hai (dekho earnings.ts), isliye
 * naam likhne se kisi ko paisa nahi banta.
 */
export const STAGE_ROLES: Record<Stage, StaffRole[]> = {
  cutting: ['master', 'helper'],
  silai: ['karigar'],
  dhaga: ['dhaga'],
  press: ['press'],
  jama: ['karigar', 'dhaga', 'press', 'master', 'helper'],
};

/** Jis stage par aadmi likhna optional hai. */
export const STAGE_STAFF_OPTIONAL: Record<Stage, boolean> = {
  cutting: true,
  silai: false,
  dhaga: false,
  press: false,
  jama: true,
};

export type Category = 'kurta' | 'set' | 'gown';
export const CATEGORIES: Category[] = ['kurta', 'set', 'gown'];

/**
 * Lot ke andar size.
 *
 * Ek lot mein kai size hoti hain (S, M, L...). Malik ko ye pata hona
 * chahiye ki KAUN SI SIZE kat gayi aur kaun si size karigar ne sili.
 * Isliye har entry ke saath size bhi rakhte hain, aur lot par size-wise
 * counter bhi.
 *
 * Purane lot (jinme size nahi daali) waise hi chalte rehte hain --
 * unme size khali rehti hai.
 */
export type Size = 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'Free';
export const SIZES: Size[] = ['S', 'M', 'L', 'XL', 'XXL', 'Free'];

export type SizeMap<T> = Partial<Record<Size, T>>;

export interface AppUser {
  uid: string;
  username: string;
  name: string;
  role: Role;
  disabled: boolean;
  createdAt?: number;
}

export interface Staff {
  id: string;
  name: string;
  phone?: string;
  role: StaffRole;
  active: boolean;
  joinedDate: string; // YYYY-MM-DD
  createdAt?: number;
}

/** Admin-only: staffSalaries/{staffId} */
export interface SalaryDoc {
  id: string;
  current: number;
  history: RatePoint[];
}

export interface Design {
  id: string;
  category: Category;
  code: string;
  codeLower: string;
  name?: string;
  active: boolean;
  hasPhoto: boolean;
  createdAt?: number;
}

export interface DesignPhoto {
  id: string;
  b64: string;
  bytes: number;
  w: number;
  h: number;
  updatedAt?: number;
}

/** Ek rate, kis date se laagu. */
export interface RatePoint {
  rate: number;
  from: string; // YYYY-MM-DD
}

/** Admin-only: designRates/{designId} ya globalRates/{dhaga|press} */
export interface RateDoc {
  id: string;
  current: number;
  history: RatePoint[];
}

export interface LotCounters {
  cutting: number;
  silai: number;
  dhaga: number;
  press: number;
  jama: number;
}

export interface Lot {
  id: string;
  lotNo: string;
  lotNoLower: string;
  designId: string;
  designCode: string;
  category: Category;
  embVendor: string;
  fabricMeters: number;
  /** Kul target. Size daali ho to ye sab size ka jod hota hai. */
  targetPieces: number;
  /** Size-wise target, jaise { S: 30, M: 50, L: 40 }. Khali = size nahi rakhi. */
  sizeTargets?: SizeMap<number>;
  /** Size-wise counters: cs.M.silai = M size ki kitni silai hui */
  cs?: SizeMap<LotCounters>;
  receivedDate: string;
  notes?: string;
  status: 'open' | 'closed';
  c: LotCounters;
  emb: { sent: number; returned: number };
  createdAt?: number;
  updatedAt?: number;
}

export interface WorkEntry {
  id: string;
  date: string; // YYYY-MM-DD (IST)
  ym: string; // YYYY-MM
  stage: Stage;
  lotId: string;
  lotNo: string;
  designId: string;
  designCode: string;
  staffId: string | null;
  staffRole: StaffRole | null;
  /** Kaun si size. Purani entries mein khali ho sakti hai. */
  size?: Size | null;
  pieces: number;
  createdBy: string;
  createdAt?: number;
}

export interface EmbIssue {
  id: string;
  lotId: string;
  kind: 'sent' | 'returned';
  date: string;
  pieces: number;
  note?: string;
  createdBy?: string;
}

export interface Attendance {
  id: string; // `${staffId}_${date}`
  staffId: string;
  date: string;
  ym: string;
  kind: 'full' | 'half';
  createdBy?: string;
}

/** Admin-only */
export interface Kharchi {
  id: string;
  staffId: string;
  date: string;
  ym: string;
  amount: number;
  createdBy?: string;
}

/** Admin-only */
export interface Advance {
  id: string;
  staffId: string;
  date: string;
  ym: string;
  amount: number;
  note?: string;
  createdBy?: string;
}

/** Admin-only: payments/{staffId}_{ym} -- Paid karte waqt sab number freeze */
export interface PaymentSnapshot {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  ym: string;
  stagePieces: Partial<Record<Stage, number>>;
  perDesign: { stage: Stage; designId: string; designCode: string; pieces: number; rate: number; amount: number }[];
  pieceEarnings: number;
  salary: number;
  leaveDays: number;
  leaveDeduction: number;
  kharchi: number;
  advanceBalanceBefore: number;
  advanceCut: number;
  /** Pichhle mahine se aaya hua minus (carry forward) */
  carryInDeduction: number;
  /** Is mahine se agle mahine jane wala minus */
  carryOut: number;
  netPay: number;
  paidAt: number;
  paidBy: string;
  appVersion?: string;
}

export interface LockDoc {
  id: string; // `${staffId}_${ym}`
  paid: true;
  paidAt: number;
}
