import { useEffect, useState } from 'react';
import { getDesignPhoto } from '../data/work';
import type { Design } from '../domain/types';

/**
 * Design ki photo.
 * - Photo alag doc mein hai, isliye list khulne par turant nahi aati; lazy load hoti hai.
 * - Ek baar load hui photo memory mein cache ho jati hai (dobara read nahi).
 * - Photo na ho to code ek RANGEEN box mein dikhta hai.
 */
const cache = new Map<string, string | null>();
const waiting = new Map<string, Promise<string | null>>();

function loadPhoto(designId: string): Promise<string | null> {
  if (cache.has(designId)) return Promise.resolve(cache.get(designId) ?? null);
  const existing = waiting.get(designId);
  if (existing) return existing;
  const p = getDesignPhoto(designId)
    .then((d) => {
      const b64 = d?.b64 ?? null;
      cache.set(designId, b64);
      waiting.delete(designId);
      return b64;
    })
    .catch(() => {
      cache.set(designId, null);
      waiting.delete(designId);
      return null;
    });
  waiting.set(designId, p);
  return p;
}

export function clearPhotoCache(designId?: string) {
  if (designId) cache.delete(designId);
  else cache.clear();
}

const COLORS = ['#0f766e', '#7c3aed', '#b45309', '#be123c', '#1d4ed8', '#047857', '#9d174d', '#4338ca'];

function colorFor(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) % 9973;
  return COLORS[h % COLORS.length];
}

export function DesignThumb({
  design, size = 'md',
}: {
  design: Pick<Design, 'id' | 'code' | 'hasPhoto'> | null | undefined;
  size?: 'md' | 'lg';
}) {
  const [src, setSrc] = useState<string | null>(() =>
    design ? cache.get(design.id) ?? null : null,
  );
  const cls = size === 'lg' ? 'thumb lg' : 'thumb';

  useEffect(() => {
    let alive = true;
    if (design?.hasPhoto) {
      loadPhoto(design.id).then((b64) => {
        if (alive) setSrc(b64);
      });
    } else {
      setSrc(null);
    }
    return () => {
      alive = false;
    };
  }, [design?.id, design?.hasPhoto]);

  if (!design) return <div className={`${cls} code`} style={{ background: '#9aa3ad' }}>?</div>;

  if (src) return <img className={cls} src={src} alt={design.code} loading="lazy" />;

  return (
    <div className={`${cls} code`} style={{ background: colorFor(design.code) }}>
      {design.code}
    </div>
  );
}
