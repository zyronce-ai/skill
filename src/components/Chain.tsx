import { bottleneck, stageRows, type StageRow } from '../domain/chain';
import type { LotCounters, Stage } from '../domain/types';
import { useT } from '../i18n';
import { stageLabel } from '../i18n/labels';
import { num } from '../lib/money';

/** Ek stage ki line: done/base, progress bar aur "X baaki" */
export function ProgressRow({
  row, stuck, onClick,
}: { row: StageRow; stuck: boolean; onClick?: () => void }) {
  const t = useT();
  const cls = stuck ? 'prow stuck' : row.complete ? 'prow done' : 'prow';
  return (
    <div className={cls} onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="ptop">
        <span>
          {stageLabel(t, row.stage)}
          {stuck ? ' \u2022' : ''}
        </span>
        <span className="nowrap">
          {num(row.done)}/{num(row.base)}
          {row.pending > 0 ? <span className="muted">{`  ${t('maal.pending', { n: num(row.pending) })}`}</span> : null}
        </span>
      </div>
      <div className="pbar">
        <div className="pfill" style={{ width: `${row.pct}%` }} />
      </div>
    </div>
  );
}

/** Pura chain (5 line) + kaun atka hai */
export function ChainRows({
  counters, target, onStage,
}: {
  counters: LotCounters;
  target: number;
  onStage?: (s: Stage) => void;
}) {
  const rows = stageRows(counters, target);
  const stuck = bottleneck(rows);
  return (
    <div>
      {rows.map((r) => (
        <ProgressRow
          key={r.stage}
          row={r}
          stuck={stuck === r.stage}
          onClick={onStage ? () => onStage(r.stage) : undefined}
        />
      ))}
    </div>
  );
}
