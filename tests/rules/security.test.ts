import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type Firestore,
} from 'firebase/firestore';
import { ADMIN_UID, D1, DISABLED_UID, entryData, makeEnv, seed, STRANGER_UID, SUP_UID, YM } from './helpers';

let env: RulesTestEnvironment;

const asAdmin = () => env.authenticatedContext(ADMIN_UID).firestore() as unknown as Firestore;
const asSup = () => env.authenticatedContext(SUP_UID).firestore() as unknown as Firestore;
const asDisabled = () => env.authenticatedContext(DISABLED_UID).firestore() as unknown as Firestore;
const asStranger = () => env.authenticatedContext(STRANGER_UID).firestore() as unknown as Firestore;
const asGuest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

/** Saari paisa wali jagah ek list mein */
const MONEY_DOCS: [string, string][] = [
  ['staffSalaries', 'st-master'],
  ['designRates', 'd-g12'],
  ['globalRates', 'dhaga'],
  ['globalRates', 'press'],
  ['kharchi', 'k1'],
  ['advances', 'a1'],
  ['payments', `st-locked_${YM}`],
  ['meta', 'backup'],
];

beforeEach(async () => {
  if (!env) env = await makeEnv();
  await seed(env);
});

afterAll(async () => {
  if (env) await env.cleanup();
});

// =========================================================================
describe('Checklist 1: supervisor koi bhi paisa wala data nahi padh sakta', () => {
  for (const [col, id] of MONEY_DOCS) {
    it(`supervisor ${col}/${id} READ nahi kar sakta`, async () => {
      await assertFails(getDoc(doc(asSup(), col, id)));
    });

    it(`supervisor ${col} LIST nahi kar sakta`, async () => {
      await assertFails(getDocs(collection(asSup(), col)));
    });

    it(`supervisor ${col}/${id} LIKH nahi sakta`, async () => {
      await assertFails(setDoc(doc(asSup(), col, id), { current: 999, amount: 999 }));
    });
  }

  it('supervisor naya kharchi nahi bana sakta', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'kharchi', 'new-k'), {
        staffId: 'st-karigar', date: '2026-11-15', ym: YM, amount: 300,
      }),
    );
  });

  it('supervisor payments (hisab snapshot) nahi bana sakta', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'payments', `st-karigar_${YM}`), {
        staffId: 'st-karigar', ym: YM, netPay: 99999, paidAt: Date.now(), paidBy: SUP_UID,
      }),
    );
  });

  it('supervisor lock (paid) nahi laga sakta aur hata nahi sakta', async () => {
    await assertFails(setDoc(doc(asSup(), 'locks', `st-karigar_${YM}`), { paid: true, paidAt: 1 }));
    await assertFails(deleteDoc(doc(asSup(), 'locks', `st-locked_${YM}`)));
  });

  it('supervisor staff ki salary nahi daal sakta', async () => {
    await assertFails(setDoc(doc(asSup(), 'staffSalaries', 'st-master'), { current: 1 }));
  });

  it('LEKIN supervisor kaam ka data padh sakta hai (staff, design, lot, entry, hazri, lock-flag)', async () => {
    const db = asSup();
    await assertSucceeds(getDoc(doc(db, 'staff', 'st-karigar')));
    await assertSucceeds(getDocs(collection(db, 'staff')));
    await assertSucceeds(getDoc(doc(db, 'designs', 'd-g12')));
    await assertSucceeds(getDoc(doc(db, 'designPhotos', 'd-g12')));
    await assertSucceeds(getDoc(doc(db, 'lots', 'L1')));
    await assertSucceeds(getDocs(collection(db, 'entries')));
    await assertSucceeds(getDocs(collection(db, 'attendance')));
    await assertSucceeds(getDoc(doc(db, 'locks', `st-locked_${YM}`)));
  });

  it('supervisor staff ya design add/edit nahi kar sakta', async () => {
    const db = asSup();
    await assertFails(setDoc(doc(db, 'staff', 'st-new'), {
      name: 'Naya', role: 'karigar', active: true, joinedDate: '2026-11-01',
    }));
    await assertFails(updateDoc(doc(db, 'staff', 'st-karigar'), { name: 'Badla' }));
    await assertFails(setDoc(doc(db, 'designs', 'd-new'), {
      category: 'kurta', code: 'K-99', codeLower: 'k-99', active: true, hasPhoto: false,
    }));
  });

  it('supervisor users collection nahi dekh sakta aur role nahi bana sakta', async () => {
    const db = asSup();
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, 'users', ADMIN_UID)));
    // apne aap ko admin banane ki koshish
    await assertFails(updateDoc(doc(db, 'users', SUP_UID), { role: 'admin' }));
  });

  it('supervisor apna hi user doc padh sakta hai (naam/role dikhane ke liye)', async () => {
    await assertSucceeds(getDoc(doc(asSup(), 'users', SUP_UID)));
  });
});

// =========================================================================
describe('Checklist 2: khud se account banane wale ko kuch nahi milta', () => {
  const COLS = ['users', 'staff', 'designs', 'lots', 'entries', 'attendance',
    'kharchi', 'advances', 'payments', 'staffSalaries', 'designRates', 'globalRates'];

  for (const col of COLS) {
    it(`users/ doc ke bina ${col} READ nahi`, async () => {
      await assertFails(getDocs(collection(asStranger(), col)));
    });
    it(`users/ doc ke bina ${col} WRITE nahi`, async () => {
      await assertFails(setDoc(doc(asStranger(), col, 'hack'), { x: 1 }));
    });
  }

  it('apne liye users doc bana ke admin nahi ban sakta', async () => {
    await assertFails(
      setDoc(doc(asStranger(), 'users', STRANGER_UID), {
        username: 'hack', name: 'Hack', role: 'admin', disabled: false,
      }),
    );
  });

  it('bina login (logout) kuch bhi nahi', async () => {
    await assertFails(getDoc(doc(asGuest(), 'staff', 'st-karigar')));
    await assertFails(getDocs(collection(asGuest(), 'lots')));
    await assertFails(setDoc(doc(asGuest(), 'entries', 'x'), entryData('st-karigar', 'x')));
  });

  it('jo collection rules mein likhi hi nahi, wo bhi band hai', async () => {
    await assertFails(getDocs(collection(asStranger(), 'kuchBhiAur')));
    await assertFails(setDoc(doc(asSup(), 'kuchBhiAur', 'x'), { a: 1 }));
    await assertFails(setDoc(doc(asAdmin(), 'kuchBhiAur', 'x'), { a: 1 }));
  });
});

// =========================================================================
describe('Checklist 3: disabled supervisor ka access turant khatam', () => {
  it('disabled aadmi kaam ka data bhi nahi padh sakta', async () => {
    const db = asDisabled();
    await assertFails(getDoc(doc(db, 'staff', 'st-karigar')));
    await assertFails(getDocs(collection(db, 'lots')));
    await assertFails(getDocs(collection(db, 'entries')));
  });

  it('disabled aadmi entry nahi bana sakta', async () => {
    await assertFails(
      setDoc(doc(asDisabled(), 'entries', 'e-dis'), entryData('st-karigar', DISABLED_UID)),
    );
  });

  it('disabled aadmi hazri nahi laga sakta', async () => {
    await assertFails(
      setDoc(doc(asDisabled(), 'attendance', 'st-master_2026-11-12'), {
        staffId: 'st-master', date: '2026-11-12', ym: YM, kind: 'full',
      }),
    );
  });

  it('disabled aadmi paisa wala data bhi nahi', async () => {
    await assertFails(getDoc(doc(asDisabled(), 'kharchi', 'k1')));
    await assertFails(getDoc(doc(asDisabled(), 'staffSalaries', 'st-master')));
  });

  it('disabled ho jane par bhi apna user doc padh leta hai (app usko logout kar deti hai)', async () => {
    await assertSucceeds(getDoc(doc(asDisabled(), 'users', DISABLED_UID)));
  });
});

// =========================================================================
describe('Checklist 4: admin sab kuch kar sakta hai', () => {
  it('admin saara paisa wala data padh/likh sakta hai', async () => {
    const db = asAdmin();
    for (const [col, id] of MONEY_DOCS) {
      await assertSucceeds(getDoc(doc(db, col, id)));
      await assertSucceeds(getDocs(collection(db, col)));
    }
    await assertSucceeds(setDoc(doc(db, 'globalRates', 'dhaga'), {
      current: 3, history: [{ rate: 2, from: '2025-01-01' }, { rate: 3, from: '2026-12-01' }],
    }));
    await assertSucceeds(setDoc(doc(db, 'kharchi', 'k-new'), {
      staffId: 'st-karigar', date: '2026-11-15', ym: YM, amount: 300, createdBy: ADMIN_UID,
    }));
    await assertSucceeds(setDoc(doc(db, 'advances', 'a-new'), {
      staffId: 'st-karigar', date: '2026-11-15', ym: YM, amount: 1000,
    }));
  });

  it('admin staff aur design bana sakta hai', async () => {
    const db = asAdmin();
    await assertSucceeds(setDoc(doc(db, 'staff', 'st-new'), {
      name: 'Naya Karigar', role: 'karigar', active: true, joinedDate: '2026-11-01', createdAt: Date.now(),
    }));
    await assertSucceeds(setDoc(doc(db, 'designs', 'd-new'), {
      category: 'kurta', code: 'K-99', codeLower: 'k-99', active: true, hasPhoto: false, createdAt: Date.now(),
    }));
    await assertSucceeds(setDoc(doc(db, 'designPhotos', 'd-new'), {
      b64: 'abc', bytes: 100, w: 400, h: 300, updatedAt: Date.now(),
    }));
    await assertSucceeds(setDoc(doc(db, 'designRates', 'd-new'), {
      current: 60, history: [{ rate: 60, from: '2026-11-01' }],
    }));
  });

  it('admin supervisor ka login bana aur disable kar sakta hai', async () => {
    const db = asAdmin();
    await assertSucceeds(setDoc(doc(db, 'users', 'uid-new-sup'), {
      username: 'naya', name: 'Naya Supervisor', role: 'supervisor', disabled: false, createdAt: Date.now(),
    }));
    await assertSucceeds(updateDoc(doc(db, 'users', SUP_UID), { disabled: true }));
  });

  it('admin lot, entry, hazri sab kar sakta hai', async () => {
    const db = asAdmin();
    await assertSucceeds(setDoc(doc(db, 'lots', 'L-admin'), {
      lotNo: '555', lotNoLower: '555', designId: 'd-g12', designCode: 'G-12', category: 'gown',
      embVendor: 'x', fabricMeters: 100, targetPieces: 50, receivedDate: '2026-11-01',
      status: 'open', c: { cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0 },
      emb: { sent: 0, returned: 0 },
    }));
    await assertSucceeds(setDoc(doc(db, 'entries', 'e-admin'), entryData('st-karigar', ADMIN_UID)));
    await assertSucceeds(deleteDoc(doc(db, 'entries', 'e-free')));
    await assertSucceeds(setDoc(doc(db, 'attendance', 'st-master_2026-11-12'), {
      staffId: 'st-master', date: '2026-11-12', ym: YM, kind: 'half', createdBy: ADMIN_UID,
    }));
  });

  it('admin paid kar sakta hai aur undo bhi', async () => {
    const db = asAdmin();
    await assertSucceeds(setDoc(doc(db, 'payments', `st-karigar_${YM}`), {
      staffId: 'st-karigar', ym: YM, netPay: 3400, paidAt: Date.now(), paidBy: ADMIN_UID,
    }));
    await assertSucceeds(setDoc(doc(db, 'locks', `st-karigar_${YM}`), { paid: true, paidAt: Date.now() }));
    await assertSucceeds(deleteDoc(doc(db, 'locks', `st-karigar_${YM}`)));
    await assertSucceeds(deleteDoc(doc(db, 'payments', `st-karigar_${YM}`)));
  });
});

// =========================================================================
describe('Checklist 10: Paid mahina lock ho jata hai', () => {
  it('paid staff ki nayi entry nahi banti', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-new-locked'), entryData('st-locked', SUP_UID)),
    );
  });

  it('paid staff ki purani entry delete nahi hoti', async () => {
    await assertFails(deleteDoc(doc(asSup(), 'entries', 'e-locked')));
  });

  it('admin bhi paid mahine ki entry nahi chhu sakta (snapshot bachane ke liye)', async () => {
    await assertFails(
      setDoc(doc(asAdmin(), 'entries', 'e-new-locked2'), entryData('st-locked', ADMIN_UID)),
    );
    await assertFails(deleteDoc(doc(asAdmin(), 'entries', 'e-locked')));
  });

  it('paid staff ki hazri add/delete nahi hoti', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'attendance', 'st-lockmaster_2026-11-12'), {
        staffId: 'st-lockmaster', date: '2026-11-12', ym: YM, kind: 'full', createdBy: SUP_UID,
      }),
    );
    await assertFails(deleteDoc(doc(asSup(), 'attendance', `st-lockmaster_${D1}`)));
  });

  it('paid staff ki kharchi add/delete nahi hoti', async () => {
    await assertFails(
      setDoc(doc(asAdmin(), 'kharchi', 'k-new-locked'), {
        staffId: 'st-locked', date: '2026-11-20', ym: YM, amount: 400, createdBy: ADMIN_UID,
      }),
    );
    await assertFails(deleteDoc(doc(asAdmin(), 'kharchi', 'k-locked')));
  });

  it('lock se BAHAR ke staff par koi rok nahi', async () => {
    await assertSucceeds(
      setDoc(doc(asSup(), 'entries', 'e-free2'), entryData('st-karigar', SUP_UID)),
    );
    await assertSucceeds(deleteDoc(doc(asSup(), 'entries', 'e-free')));
  });

  it('agle mahine par lock nahi lagta', async () => {
    await assertSucceeds(
      setDoc(doc(asSup(), 'entries', 'e-next-month'),
        entryData('st-locked', SUP_UID, { date: '2026-12-05', ym: '2026-12' })),
    );
  });

  it('"Paid hatao" ke baad dobara entry chalti hai', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-try1'), entryData('st-locked', SUP_UID)),
    );
    // admin undo paid kare
    await assertSucceeds(deleteDoc(doc(asAdmin(), 'locks', `st-locked_${YM}`)));
    await assertSucceeds(
      setDoc(doc(asSup(), 'entries', 'e-try2'), entryData('st-locked', SUP_UID)),
    );
    await assertSucceeds(deleteDoc(doc(asSup(), 'entries', 'e-locked')));
  });

  it('cutting / office jama (staff null) par lock ka asar nahi', async () => {
    await assertSucceeds(
      setDoc(doc(asSup(), 'entries', 'e-jama'),
        entryData(null, SUP_UID, { stage: 'jama', staffRole: null })),
    );
  });
});

// =========================================================================
describe('Entry ke andar paisa likhna HI mana hai', () => {
  it('rate ka field daalne par entry reject', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-rate'), entryData('st-karigar', SUP_UID, { rate: 40 })),
    );
  });

  it('amount ka field daalne par entry reject', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-amt'), entryData('st-karigar', SUP_UID, { amount: 400 })),
    );
  });

  it('admin bhi entry mein rate nahi likh sakta', async () => {
    await assertFails(
      setDoc(doc(asAdmin(), 'entries', 'e-rate2'), entryData('st-karigar', ADMIN_UID, { rate: 40 })),
    );
  });

  it('pieces 0 ya minus nahi ho sakta', async () => {
    await assertFails(setDoc(doc(asSup(), 'entries', 'e-z'), entryData('st-karigar', SUP_UID, { pieces: 0 })));
    await assertFails(setDoc(doc(asSup(), 'entries', 'e-m'), entryData('st-karigar', SUP_UID, { pieces: -5 })));
    await assertFails(setDoc(doc(asSup(), 'entries', 'e-f'), entryData('st-karigar', SUP_UID, { pieces: 2.5 })));
  });

  it('aage ki date wali entry reject', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-future'),
        entryData('st-karigar', SUP_UID, { date: '2099-01-01', ym: '2099-01' })),
    );
  });

  it('ym aur date match na karein to reject', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-bad-ym'),
        entryData('st-karigar', SUP_UID, { date: '2026-11-10', ym: '2026-10' })),
    );
  });

  it('band (closed) lot mein nayi entry nahi', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-closed'),
        entryData('st-karigar', SUP_UID, { lotId: 'L-closed' })),
    );
  });

  it('doosre ke naam se entry nahi bana sakta (createdBy jhooth)', async () => {
    await assertFails(
      setDoc(doc(asSup(), 'entries', 'e-fake'), entryData('st-karigar', ADMIN_UID)),
    );
  });

  it('entry edit nahi hoti, sirf delete + dobara (supervisor)', async () => {
    await assertFails(updateDoc(doc(asSup(), 'entries', 'e-free'), { pieces: 999 }));
  });
});

// =========================================================================
describe('Lot ke niyam', () => {
  it('supervisor lot bana aur edit kar sakta hai', async () => {
    const db = asSup();
    await assertSucceeds(setDoc(doc(db, 'lots', 'L-sup'), {
      lotNo: '777', lotNoLower: '777', designId: 'd-g12', designCode: 'G-12', category: 'gown',
      embVendor: 'Imran', fabricMeters: 200, targetPieces: 100, receivedDate: '2026-11-05',
      status: 'open', c: { cutting: 0, silai: 0, dhaga: 0, press: 0, jama: 0 },
      emb: { sent: 0, returned: 0 },
    }));
    await assertSucceeds(updateDoc(doc(db, 'lots', 'L1'), { targetPieces: 160 }));
    await assertSucceeds(updateDoc(doc(db, 'lots', 'L1'), { status: 'closed' }));
  });

  it('entry aane ke baad lot ka design nahi badal sakta', async () => {
    await assertFails(updateDoc(doc(asSup(), 'lots', 'L1'), { designId: 'd-other' }));
    await assertFails(updateDoc(doc(asAdmin(), 'lots', 'L1'), { designId: 'd-other' }));
  });

  it('khaali lot (koi entry nahi) ka design badal sakta hai', async () => {
    await assertSucceeds(updateDoc(doc(asSup(), 'lots', 'L-empty'), { designId: 'd-other' }));
  });

  it('counter minus mein nahi ja sakta', async () => {
    await assertFails(updateDoc(doc(asSup(), 'lots', 'L1'), {
      c: { cutting: -5, silai: 110, dhaga: 80, press: 60, jama: 50 },
    }));
  });

  it('lot delete sirf admin', async () => {
    await assertFails(deleteDoc(doc(asSup(), 'lots', 'L-empty')));
    await assertSucceeds(deleteDoc(doc(asAdmin(), 'lots', 'L-empty')));
  });

  it('supervisor embroidery problem likh sakta hai', async () => {
    await assertSucceeds(setDoc(doc(asSup(), 'embIssues', 'em1'), {
      lotId: 'L1', kind: 'sent', date: D1, pieces: 8, note: 'kadhai kharab', createdBy: SUP_UID,
    }));
    await assertSucceeds(setDoc(doc(asSup(), 'embIssues', 'em2'), {
      lotId: 'L1', kind: 'returned', date: D1, pieces: 5, createdBy: SUP_UID,
    }));
    await assertSucceeds(deleteDoc(doc(asSup(), 'embIssues', 'em1')));
  });

  it('staff kabhi delete nahi hote (admin bhi nahi kar sakta)', async () => {
    await assertFails(deleteDoc(doc(asSup(), 'staff', 'st-karigar')));
    await assertFails(deleteDoc(doc(asAdmin(), 'staff', 'st-karigar')));
  });
});

// =========================================================================
describe('logins mapping (username -> email alias) ke niyam', () => {
  it('login se pehle ek doc padha ja sakta hai (bina login)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'logins', 'raju'), {
        email: 'raju@karkhana.app', uid: SUP_UID, aliasN: 1,
      });
    });
    await assertSucceeds(getDoc(doc(asGuest(), 'logins', 'raju')));
  });

  it('puri list sirf admin dekh sakta hai (username ki list leak na ho)', async () => {
    await assertFails(getDocs(collection(asGuest(), 'logins')));
    await assertFails(getDocs(collection(asSup(), 'logins')));
    await assertSucceeds(getDocs(collection(asAdmin(), 'logins')));
  });

  it('mapping sirf admin likh sakta hai', async () => {
    await assertFails(setDoc(doc(asGuest(), 'logins', 'hack'), { email: 'h@x.com', uid: 'x' }));
    await assertFails(setDoc(doc(asSup(), 'logins', 'hack'), { email: 'h@x.com', uid: 'x' }));
    await assertSucceeds(setDoc(doc(asAdmin(), 'logins', 'naya'), {
      email: 'naya@karkhana.app', uid: 'uid-naya', aliasN: 1, updatedAt: Date.now(),
    }));
  });

  it('mapping mein role/password likh ke bhi access nahi milta (role sirf users/ se)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore() as unknown as Firestore, 'logins', 'chor'), {
        email: 'chor@karkhana.app', uid: STRANGER_UID, role: 'admin',
      });
    });
    await assertFails(getDoc(doc(asStranger(), 'kharchi', 'k1')));
    await assertFails(getDocs(collection(asStranger(), 'staff')));
  });

  it('password reset ke baad purana uid disabled ho jata hai aur access khatam', async () => {
    // admin purane supervisor ko disable karta hai (reset flow ka step)
    await assertSucceeds(updateDoc(doc(asAdmin(), 'users', SUP_UID), { disabled: true }));
    await assertFails(getDocs(collection(asSup(), 'lots')));
    await assertFails(setDoc(doc(asSup(), 'entries', 'e-after-reset'), entryData('st-karigar', SUP_UID)));
  });
});
