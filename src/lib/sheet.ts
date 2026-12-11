export type Row = Record<string, string | number | null | undefined>;

export const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Excel (xlsx) file, base64 mein.
 *
 * Excel ki library BHAARI hai, isliye wo app khulte waqt load NAHI hoti --
 * sirf jab aap "Excel banao" dabate ho tab load hoti hai. Saste phone par
 * app isse jaldi khulti hai.
 */
export async function excelBase64(sheets: { name: string; rows: Row[] }[]): Promise<string> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.rows.length ? s.rows : [{ '-': '' }]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string;
}

/** CSV (Excel India mein theek khulti hai) */
export function toCsv(rows: Row[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(','));
  return `\uFEFF${lines.join('\n')}`; // BOM se Excel mein Hindi aur rupaya theek dikhta hai
}
