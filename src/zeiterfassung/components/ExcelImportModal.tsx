import React, { useState } from 'react';
import { CheckCircle2, ClipboardPaste, Upload } from 'lucide-react';
import type { ShiftEntry } from '../types';
import {
  type ImportedShiftRow,
  parsePastedTimesheetText,
  parseTimesheetFiles,
  type TimesheetParseResult,
} from '../services/timesheetImporter';
import { Modal } from '../../components/ui';

export type ImportMergeMode = 'merge_overwrite' | 'merge_skip' | 'replace';

interface ExcelImportModalProps {
  currentYearMonth: string;
  onClose: () => void;
  onConfirmImport: (shifts: ShiftEntry[], mode: ImportMergeMode) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  currentYearMonth,
  onClose,
  onConfirmImport,
  onNotify,
}) => {
  const [pasteText, setPasteText] = useState('');
  const [parsed, setParsed] = useState<TimesheetParseResult | null>(null);
  const [rows, setRows] = useState<ImportedShiftRow[]>([]);
  const [mode, setMode] = useState<ImportMergeMode>('merge_overwrite');
  const [busy, setBusy] = useState(false);

  const applyResult = (res: TimesheetParseResult) => {
    setParsed(res);
    setRows(res.shifts);
    if (res.shifts.length === 0) {
      onNotify('Keine gültigen Schichten erkannt.', 'err');
    }
  };

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const res = await parseTimesheetFiles(files, currentYearMonth);
      applyResult(res);
    } catch (err) {
      onNotify(`Import-Fehler: ${err instanceof Error ? err.message : ''}`, 'err');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleParsePaste = () => {
    if (!pasteText.trim()) return;
    const res = parsePastedTimesheetText(pasteText, currentYearMonth);
    applyResult(res);
  };

  const toggleRow = (rowId: string) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, selected: !r.selected } : r)));
  };

  const selected = rows.filter((r) => r.selected);

  const confirm = () => {
    if (selected.length === 0) return;
    onConfirmImport(
      selected.map(({ datum, kommen, gehen, pauseMinuten, nettoStunden, schichtTyp, notiz, nachtStunden }) => ({
        datum, kommen, gehen, pauseMinuten, nettoStunden, schichtTyp, notiz, nachtStunden,
      })),
      mode,
    );
    onClose();
  };

  return (
    <Modal title="Stundenzettel importieren (Excel / CSV / PDF / Copy-Paste)" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 p-5 text-center transition hover:border-brand-500 hover:bg-brand-50/40 dark:border-slate-700 dark:hover:border-brand-400 dark:hover:bg-brand-950/20">
            <Upload size={22} className="mb-2 text-brand-600 dark:text-brand-400" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {busy ? 'Lese Dateien…' : 'Dateien auswählen'}
            </span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">.xlsx, .xls, .csv, .txt, .json</span>
            <input type="file" multiple accept=".xlsx,.xls,.csv,.txt,.json" className="hidden" onChange={handleFiles} />
          </label>

          <div className="space-y-2">
            <label className="label" htmlFor="imp-paste">Oder Zeilen aus Excel einfügen</label>
            <textarea
              id="imp-paste"
              className="input min-h-[84px] text-xs"
              placeholder="Datum, Kommen, Gehen, Pause … direkt aus Excel kopieren & hier einfügen"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <button type="button" onClick={handleParsePaste} className="btn btn-ghost btn-sm w-full">
              <ClipboardPaste size={13} /> Eingefügten Text auslesen
            </button>
          </div>
        </div>

        {parsed && (
          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Erkannt: <b>{rows.length}</b> Schichten ({parsed.monthsRangeLabel || currentYearMonth}) · Ausgewählt: <b>{selected.length}</b>
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: true })))} className="text-brand-700 hover:underline dark:text-brand-400">Alle</button>
                <button type="button" onClick={() => setRows((p) => p.map((r) => ({ ...r, selected: false })))} className="text-slate-500 hover:underline">Keine</button>
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="p-2 w-8" />
                    <th className="p-2">Datum</th>
                    <th className="p-2">Zeit</th>
                    <th className="p-2">Pause</th>
                    <th className="p-2">Netto</th>
                    <th className="p-2">Quelle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((r) => (
                    <tr key={r.rowId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2">
                        <input type="checkbox" checked={r.selected} onChange={() => toggleRow(r.rowId)} />
                      </td>
                      <td className="p-2 font-mono font-semibold">{r.datum}</td>
                      <td className="p-2 font-mono">{r.kommen} – {r.gehen}</td>
                      <td className="p-2 font-mono">{r.pauseMinuten}m</td>
                      <td className="p-2 font-mono font-bold text-brand-700 dark:text-brand-300">{r.nettoStunden.toFixed(2)}h</td>
                      <td className="p-2 text-slate-400">{r.sourceSheet}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2 sm:grid-cols-3 text-xs">
              {([
                ['merge_overwrite', 'Zusammenführen & überschreiben'],
                ['merge_skip', 'Nur neue Tage ergänzen'],
                ['replace', 'Bestehende Daten ersetzen'],
              ] as const).map(([val, label]) => (
                <label key={val} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 ${mode === val ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40' : 'border-slate-200 dark:border-slate-700'}`}>
                  <input type="radio" name="imp-mode" checked={mode === val} onChange={() => setMode(val)} />
                  <span className="font-semibold">{label}</span>
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn btn-ghost">Abbrechen</button>
              <button type="button" disabled={selected.length === 0} onClick={confirm} className="btn btn-primary">
                <CheckCircle2 size={15} /> {selected.length} Schichten importieren
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
