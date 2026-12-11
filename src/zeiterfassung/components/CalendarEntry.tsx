import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Plus, Trash2 } from 'lucide-react';
import type { PresetShift, SalaryConfig, ShiftEntry } from '../types';
import { berechneNetto, calculateMonthSalary } from '../services/salaryEngine';
import { getDayInfo } from '../services/holidayEngine';
import { annualLimitStatus, checkRestTime } from '../services/shiftUtils';

interface CalendarEntryProps {
  currentYearMonth: string;
  selectedDate: string;
  onSelectDate: (datum: string) => void;
  shifts: ShiftEntry[];
  presets: PresetShift[];
  salaryConfig: SalaryConfig;
  onSaveShift: (shift: ShiftEntry) => void;
  onDeleteShift: (datum: string) => void;
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export const CalendarEntry: React.FC<CalendarEntryProps> = ({
  currentYearMonth,
  selectedDate,
  onSelectDate,
  shifts,
  presets,
  salaryConfig,
  onSaveShift,
  onDeleteShift,
}) => {
  const [jStr, mStr] = currentYearMonth.split('-');
  const jahr = parseInt(jStr, 10);
  const monat = parseInt(mStr, 10);
  const daysInMonth = new Date(jahr, monat, 0).getDate();
  const firstDayJs = new Date(jahr, monat - 1, 1).getDay(); // 0=So..6=Sa
  const offset = firstDayJs === 0 ? 6 : firstDayJs - 1;

  const shiftMap = useMemo(() => new Map(shifts.map((s) => [s.datum, s])), [shifts]);
  const existing = shiftMap.get(selectedDate);

  const [kommen, setKommen] = useState(existing?.kommen ?? '07:30');
  const [gehen, setGehen] = useState(existing?.gehen ?? '16:00');
  const [pauseMinuten, setPauseMinuten] = useState(existing?.pauseMinuten ?? 30);
  const [schichtTyp, setSchichtTyp] = useState(existing?.schichtTyp ?? '');
  const [notiz, setNotiz] = useState(existing?.notiz ?? '');
  const [nachtStunden, setNachtStunden] = useState<string>(existing?.nachtStunden !== undefined ? String(existing.nachtStunden) : '');

  useEffect(() => {
    const e = shiftMap.get(selectedDate);
    setKommen(e?.kommen ?? '07:30');
    setGehen(e?.gehen ?? '16:00');
    setPauseMinuten(e?.pauseMinuten ?? 30);
    setSchichtTyp(e?.schichtTyp ?? '');
    setNotiz(e?.notiz ?? '');
    setNachtStunden(e?.nachtStunden !== undefined ? String(e.nachtStunden) : '');
  }, [selectedDate, shiftMap]);

  const liveNet = berechneNetto(kommen, gehen, pauseMinuten);
  const candidate: ShiftEntry = {
    datum: selectedDate,
    kommen,
    gehen,
    pauseMinuten,
    nettoStunden: liveNet,
    schichtTyp: schichtTyp.trim() || undefined,
    notiz: notiz.trim() || undefined,
    nachtStunden: nachtStunden !== '' ? Math.max(0, Number(nachtStunden)) : undefined,
  };
  const restWarn = useMemo(() => checkRestTime(shifts, candidate, 11), [shifts, candidate]);

  const annualBasis = useMemo(() => {
    let total = 0;
    for (let m = 1; m <= 12; m++) {
      total += calculateMonthSalary(jahr, m, shifts, salaryConfig).basisLohn;
    }
    return Math.round(total * 100) / 100;
  }, [jahr, shifts, salaryConfig]);
  const limitStatus = annualLimitStatus(annualBasis, salaryConfig.annualLimit || 7230);

  const dayInfo = getDayInfo(selectedDate);

  const applyPreset = (p: PresetShift) => {
    setKommen(p.kommen);
    setGehen(p.gehen);
    setPauseMinuten(p.pauseMinuten);
    setSchichtTyp(p.name);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveNet <= 0) return;
    onSaveShift(candidate);
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="card p-4 lg:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Calendar size={16} className="text-brand-600 dark:text-brand-400" />
            <span>Monatskalender</span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">Tag antippen zum Erfassen</span>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
          {WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {Array.from({ length: offset }).map((_, i) => <div key={`empty-${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const datum = `${currentYearMonth}-${String(d).padStart(2, '0')}`;
            const entry = shiftMap.get(datum);
            const info = getDayInfo(datum);
            const isSel = selectedDate === datum;
            const isToday = datum === todayIso;
            return (
              <button
                key={datum}
                type="button"
                onClick={() => onSelectDate(datum)}
                title={info.holidayName ?? undefined}
                className={`flex min-h-[54px] flex-col items-center justify-between rounded-xl border p-1.5 text-xs transition ${
                  isSel
                    ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/30 dark:border-brand-400 dark:bg-brand-950/60'
                    : entry && entry.nettoStunden > 0
                      ? 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/30'
                      : info.isHoliday
                        ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900/50 dark:bg-rose-950/25'
                        : info.isWeekend
                          ? 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
                }`}
              >
                <span className={`font-bold ${isToday ? 'rounded-full bg-brand-600 px-1.5 text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                  {d}
                </span>
                {entry && entry.nettoStunden > 0 ? (
                  <span className="rounded bg-emerald-600/15 px-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    {entry.nettoStunden.toFixed(1)}h
                  </span>
                ) : info.isHoliday ? (
                  <span className="text-[9px] font-semibold text-rose-500">Feiertag</span>
                ) : (
                  <span className="text-[10px] text-slate-300 dark:text-slate-600">·</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-3.5 p-5 lg:col-span-2">
        <div>
          <div className="font-bold text-slate-900 dark:text-slate-100">Schnelleingabe</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {dayInfo.dayOfWeekShort}, {selectedDate.split('-').reverse().join('.')}
            {dayInfo.holidayName && <span className="ml-1.5 font-semibold text-rose-600 dark:text-rose-400">· {dayInfo.holidayName}</span>}
          </div>
        </div>

        <div>
          <span className="label">Klinik-Vorlagen</span>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className={`badge cursor-pointer ${
                  schichtTyp === p.name
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {p.icon} {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="qe-start">Kommen</label>
            <input id="qe-start" type="time" className="input" value={kommen} onChange={(e) => setKommen(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="qe-end">Gehen</label>
            <input id="qe-end" type="time" className="input" value={gehen} onChange={(e) => setGehen(e.target.value)} required />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="qe-pause">Pause (Min.)</label>
            <input id="qe-pause" type="number" min={0} max={240} className="input" value={pauseMinuten} onChange={(e) => setPauseMinuten(Number(e.target.value) || 0)} />
            <div className="mt-1 flex gap-1">
              {[0, 30, 45, 60].map((m) => (
                <button key={m} type="button" onClick={() => setPauseMinuten(m)} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300">
                  {m}m
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="qe-night">Nachtstd. (opt.)</label>
            <input id="qe-night" type="number" min={0} max={12} step="0.25" className="input" placeholder="auto" value={nachtStunden} onChange={(e) => setNachtStunden(e.target.value)} />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="qe-note">Dienst / Notiz (optional)</label>
          <input id="qe-note" className="input" placeholder="z. B. CT-Auswertung, Spätdienst" value={notiz} onChange={(e) => setNotiz(e.target.value)} />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-brand-50/70 px-3 py-2 text-sm dark:bg-brand-950/30">
          <span className="text-slate-600 dark:text-slate-300">Netto-Arbeitszeit:</span>
          <b className="font-mono text-brand-700 dark:text-brand-300">{liveNet.toFixed(2)} Std.</b>
        </div>

        {restWarn && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>{restWarn}</span>
          </div>
        )}

        {limitStatus.level !== 'ok' && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>Jahres-Grundlohn {jahr}: {annualBasis.toFixed(2)} € ({Math.round(limitStatus.ratio * 100)} % der Grenze).</span>
          </div>
        )}

        <div className="flex gap-2">
          <button type="submit" disabled={liveNet <= 0} className="btn btn-primary flex-1">
            <Plus size={15} /> {existing ? 'Aktualisieren' : 'Eintragen'}
          </button>
          {existing && (
            <button type="button" onClick={() => onDeleteShift(selectedDate)} className="btn btn-danger" title="Dienst löschen">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
