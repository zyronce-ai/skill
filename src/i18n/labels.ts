import type { DictKey, TFunc } from './index';
import type { Category, Stage, StaffRole } from '../domain/types';

/** Enum values ko translated label mein badalne ke chhote helper */

export function stageLabel(t: TFunc, s: Stage): string {
  return t(`stage.${s}` as DictKey);
}

export function roleLabel(t: TFunc, r: StaffRole): string {
  return t(`staffRole.${r}` as DictKey);
}

export function catLabel(t: TFunc, c: Category): string {
  return t(`cat.${c}` as DictKey);
}
