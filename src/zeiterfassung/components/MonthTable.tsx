import React, { useMemo, useState } from 'react';
import { Check, Pencil, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { ShiftEntry } from '../types';
import { berechneMinuten, berechneNetto } from '../services/salaryEngine';
import { getDayInfo } from '../services/holidayEngine';

interface MonthTableProps {
  currentYearMonth: string;
  shifts: ShiftEntry[];
  onSaveShift: (shift: ShiftEntry) => void;
  onDeleteShift: (datum: string) => void;
  onCleanDuplicates: () => void;
  onOpenImport: () => void;
}

export const MonthTable: React.FC<MonthTableProps> = ({
  currentYearMonth,
  shifts,
  onSaveShift,
  onDeleteShift,
  onCleanDuplicates,
  onOpenImport,
}) => {
  const [jStr, mStr] = currentYearMonth.split('-');
  const jahr = parseInt(jStr, 10);
  const monat = parseInt(mStr, 10);
  const daysInMonth = new Date(jahr, monat, 0).getDate();

  const [editDate, setEditDate] = useState<string | null>(null);
  const [draft, setDraft] = useState({ kommen: '08:00', gehen: '16:00', pauseMinuten: 30, schichtTyp: '', notiz: '' });

  const { shiftMap, hasDuplicates } = useMemo(() => {
    const map = new Map<string, ShiftEntry>();
    let dup = false;
    for (const s of shifts) {
      if (s.datum.startsWith(currentYearMonth)) {
        if (map.has(s.datum)) dup = true;
        map.set(s.datum, s);
      }
    }
    return { shiftMap: map, hasDuplicates: dup };
  }, [shifts, currentYearMonth]);

  const startEdit = (datum: string, existing?: ShiftEntry) => {
    setEditDate(datum);
    setDraft({
      kommen: existing?.kommen || '08:00',
      gehen: existing?.gehen || '16:00',
      pauseMinuten: existing?.pauseMinuten ?? 30,
      schichtTyp: existing?.schichtTyp ?? '',
      notiz: existing?.notiz ?? '',
    });
  };

  const saveDraft = () => {
    if (!editDate) return;
    const nettoStunden = berechneNetto(draft.kommen, draft.gehen, draft.pauseMinuten);
    onSaveShift({
      datum: editDate,
      kommen: draft.kommen,
      gehen: draft.gehen,
      pauseMinuten: draft.pauseMinuten,
      nettoStunden,
      schichtTyp: draft.schichtTyp.trim() || undefined,
      notiz: draft.notiz.trim() || undefined,
    });
    setEditDate(null);
  };

  let totalMinutes = 0;
  let totalDecimal = 0;
  let activeDays = 0;

  const rows = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dStr = String(day).padStart(2, '0');
    const datum = `${currentYearMonth}-${dStr}`;
    const entry = shiftMap.get(datum);
    const info = getDayInfo(datum);
    let hhmm = '—';
    if (entry && entry.nettoStunden > 0) {
      const mins = berechneMinuten(entry.kommen, entry.gehen, entry.pauseMinuten);
      totalMinutes += mins > 0 ? mins : Math.round(entry.nettoStunden * 60);
      totalDecimal += entry.nettoStunden;
      activeDays += 1;
      const used = mins > 0 ? mins : Math.round(entry.nettoStunden * 60);
      hhmm = `${Math.floor(used / 60)}:${String(used % 60).padStart(2, '0')}`;
    }
    return { day, dStr, datum, entry, info, hhmm };
  });

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Monatsübersicht ({activeDays} Dienste)</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Klicke auf das Stift-Symbol, um einen Tag direkt in der Tabelle zu bearbeiten.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasDuplicates && (
            <button type="button" onClick={onCleanDuplicates} className="btn btn-ghost btn-sm">
              <Sparkles size={13} /> Duplikate bereinigen
            </button>
          )}
          <button type="button" onClick={onOpenImport} className="btn btn-ghost btn-sm">
            <Upload size={13} /> Excel / Tabelle importieren
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2.5">Tag</th>
              <th className="px-3 py-2.5">Kommen</th>
              <th className="px-3 py-2.5">Gehen</th>
              <th className="px-3 py-2.5">Pause</th>
              <th className="px-3 py-2.5">Netto (h:mm)</th>
              <th className="px-3 py-2.5">Dezimal</th>
              <th className="px-3 py-2.5">Dienst / Notiz</th>
              <th className="px-3 py-2.5 text-right">Aktion</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ dStr, datum, entry, info, hhmm }) => {
              const isEditing = editDate === datum;
              const rowBg = info.isHoliday
                ? 'bg-rose-50/70 dark:bg-rose-950/25'
                : info.isSunday
                  ? 'bg-amber-50/60 dark:bg-amber-950/20'
                  : info.isSaturday
                    ? 'bg-sky-50/50 dark:bg-sky-950/20'
                    : '';

              if (isEditing) {
                const liveNet = berechneNetto(draft.kommen, draft.gehen, draft.pauseMinuten);
                return (
                  <tr key={datum} className="bg-brand-50/70 dark:bg-brand-950/30">
                    <td className="px-3 py-2 font-semibold">
                      {dStr}.{mStr}. <span className="text-slate-400">{info.dayOfWeekShort}</span>
                    </td>
                    <td className="px-2 py-2">
                      <input type="time" className="input !py-1 text-xs" value={draft.kommen} onChange={(e) => setDraft({ ...draft, kommen: e.target.value })} />
                    </td>
                    <td className="px-2 py-2">
                      <input type="time" className="input !py-1 text-xs" value={draft.gehen} onChange={(e) => setDraft({ ...draft, gehen: e.target.value })} />
                    </td>
                    <td className="px-2 py-2">
                      <input type="number" min={0} max={240} className="input !w-20 !py-1 text-xs" value={draft.pauseMinuten} onChange={(e) => setDraft({ ...draft, pauseMinuten: Number(e.target.value) || 0 })} />
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">—</td>
                    <td className="px-3 py-2 font-mono font-bold text-brand-700 dark:text-brand-300">{liveNet.toFixed(2)} h</td>
                    <td className="px-2 py-2">
                      <input className="input !py-1 text-xs" placeholder="Typ / Notiz" value={draft.notiz || draft.schichtTyp} onChange={(e) => setDraft({ ...draft, notiz: e.target.value })} />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={saveDraft} className="btn btn-primary btn-sm !px-2" title="Speichern"><Check size={13} /></button>
                        <button type="button" onClick={() => setEditDate(null)} className="btn btn-ghost btn-sm !px-2" title="Abbrechen"><X size={13} /></button>
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={datum} className={`${rowBg} hover:bg-slate-50/80 dark:hover:bg-slate-800/40`}>
                  <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                    {dStr}.{mStr}. <span className="text-slate-400">{info.dayOfWeekShort}</span>
                    {info.holidayName && <span className="ml-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">· {info.holidayName}</span>}
                  </td>
                  <td className="px-3 py-2 font-mono">{entry?.kommen || '—'}</td>
                  <td className="px-3 py-2 font-mono">{entry?.gehen || '—'}</td>
                  <td className="px-3 py-2 font-mono">{entry && entry.pauseMinuten > 0 ? `${entry.pauseMinuten} m` : '—'}</td>
                  <td className="px-3 py-2 font-mono">{hhmm}</td>
                  <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-slate-100">
                    {entry && entry.nettoStunden > 0 ? `${entry.nettoStunden.toFixed(2)} h` : '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                    {[entry?.schichtTyp, entry?.notiz].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(datum, entry)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        title="Bearbeiten"
                        aria-label={`Tag ${dStr} bearbeiten`}
                      >
                        <Pencil size={13} />
                      </button>
                      {entry && (
                        <button
                          type="button"
                          onClick={() => onDeleteShift(datum)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          title="Löschen"
                          aria-label={`Tag ${dStr} löschen`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100">
            <tr>
              <td className="px-3 py-2.5" colSpan={4}>Summe ({activeDays} Dienste)</td>
              <td className="px-3 py-2.5 font-mono">
                {Math.floor(totalMinutes / 60)}:{String(totalMinutes % 60).padStart(2, '0')}
              </td>
              <td className="px-3 py-2.5 font-mono text-brand-700 dark:text-brand-300">{totalDecimal.toFixed(2)} h</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
