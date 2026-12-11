import { useEffect, useState } from 'react';
import { onSnapshotsInSync, waitForPendingWrites } from 'firebase/firestore';
import { db } from '../firebase/app';

export type NetState = 'online' | 'offline' | 'syncing';

/**
 * Chhota offline / sync indicator.
 * - navigator.onLine se net ka pata
 * - waitForPendingWrites se pata chalta hai ki kuch chadhna baaki hai
 */
export function useNetState(): NetState {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;

    const check = () => {
      setPending(true);
      waitForPendingWrites(db())
        .then(() => {
          if (alive) setPending(false);
        })
        .catch(() => {
          if (alive) setPending(false);
        });
    };

    // Jab bhi local data badle, dekho kuch bhejna baaki hai ya nahi
    const unsub = onSnapshotsInSync(db(), () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 300);
    });
    check();

    return () => {
      alive = false;
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  if (!online) return 'offline';
  return pending ? 'syncing' : 'online';
}
