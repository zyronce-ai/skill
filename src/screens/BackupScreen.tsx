import { useEffect, useRef, useState } from 'react';
import { Screen } from '../components/Shell';
import { Btn, Field, Spinner, useToast } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { backupSummary, exportAll, isBackupFile, restoreAll, type BackupFile } from '../data/backup';
import { getBackupMeta, touchBackupMeta } from '../data/money';
import { useAppData } from '../data/AppData';
import { useT } from '../i18n';
import { errKey } from '../lib/errors';
import { excelBase64, EXCEL_MIME, type Row } from '../lib/sheet';
import { saveAndShare, saveAndShareBinary } from '../lib/share';
import { fmtDateTime, todayIST } from '../lib/tz';

export function BackupScreen() {
  const t = useT();
  const { appUser } = useAuth();
  const { reload } = useAppData();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [last, setLast] = useState<number | null | undefined>(undefined);
  const [working, setWorking] = useState<string | null>(null);
  const [picked, setPicked] = useState<BackupFile | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getBackupMeta()
      .then((m) => setLast(m?.lastBackupAt ?? null))
      .catch(() => setLast(null));
  }, []);

  const takeBackup = async () => {
    setErr(null);
    setWorking(t('backup.taking'));
    try {
      const data = await exportAll();
      const day = todayIST();

      // 1) JSON (restore ke liye)
      await saveAndShare(
        `karkhana-backup-${day}.json`,
        JSON.stringify(data),
        'application/json',
      );

      // 2) Excel (padhne ke liye) -- photo wali collection chhod dete hain
      const sheets = Object.entries(data.data)
        .filter(([name]) => name !== 'designPhotos')
        .map(([name, rows]) => ({
          name,
          rows: rows.map((r) => {
            const out: Row = {};
            for (const [k, v] of Object.entries(r)) {
              out[k] =
                v === null || v === undefined
                  ? ''
                  : typeof v === 'object'
                    ? JSON.stringify(v)
                    : (v as string | number);
            }
            return out;
          }),
        }));
      await saveAndShareBinary(`karkhana-backup-${day}.xlsx`, await excelBase64(sheets), EXCEL_MIME);

      await touchBackupMeta(appUser!.uid);
      setLast(Date.now());
      toast.ok(t('backup.done'));
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setWorking(null);
    }
  };

  const onFile = async (f: File) => {
    setErr(null);
    setConfirmText('');
    try {
      const text = await f.text();
      const json = JSON.parse(text);
      if (!isBackupFile(json)) {
        setErr(t('backup.badFile'));
        return;
      }
      setPicked(json);
    } catch {
      setErr(t('backup.badFile'));
    }
  };

  const doRestore = async () => {
    if (!picked) return;
    setWorking(t('backup.restoring'));
    setErr(null);
    try {
      const n = await restoreAll(picked);
      await reload();
      setPicked(null);
      setConfirmText('');
      toast.ok(t('backup.restored', { n }));
    } catch (e) {
      setErr(t(errKey(e)));
    } finally {
      setWorking(null);
    }
  };

  return (
    <Screen title={t('backup.title')} back>
      <div className="banner info">{t('backup.whereIsData')}</div>

      <div className="card">
        <div className="row between">
          <span>{t('backup.lastBackup')}</span>
          <strong>
            {last === undefined ? '...' : last === null ? t('backup.never') : fmtDateTime(last)}
          </strong>
        </div>
        <div className="small muted mt">
          {t('backup.jsonFile')} + {t('backup.excelFile')}
        </div>
        <div className="mt">
          <Btn onClick={takeBackup} disabled={Boolean(working)}>
            {working ?? t('backup.take')}
          </Btn>
        </div>
      </div>

      <h2>{t('backup.restore')}</h2>
      <div className="card">
        <div className="banner">{t('backup.restoreWarn')}</div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
            e.target.value = '';
          }}
        />
        <Btn kind="ghost" onClick={() => fileRef.current?.click()}>{t('backup.pickFile')}</Btn>

        {picked ? (
          <div className="mt">
            <strong>{t('backup.restoreSummary')}</strong>
            <table className="tbl">
              <tbody>
                {backupSummary(picked).map((s) => (
                  <tr key={s.name}>
                    <td>{s.name}</td>
                    <td className="n">{t('backup.records', { n: s.n })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Field label={t('backup.typeToConfirm')}>
              <input
                value={confirmText}
                autoCapitalize="characters"
                onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
              />
            </Field>
            <Btn
              kind="danger"
              disabled={confirmText !== 'RESTORE' || Boolean(working)}
              onClick={doRestore}
            >
              {working ?? t('backup.restore')}
            </Btn>
          </div>
        ) : null}

        {err ? <div className="banner red mt">{err}</div> : null}
        {working ? <Spinner /> : null}
      </div>

      {toast.node}
    </Screen>
  );
}
