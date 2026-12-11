import React from 'react';
import { useApp } from '../lib/app';
import { useView } from '../lib/view';
import { addDays, ampel, fmtDate, nameOf, todayIso } from '../lib/logic';
import { AmpelDot, PageHeader, SkillTag } from '../components/ui';

/** Neutrale Team-Übersicht + anonyme 12-Wochen-Teamprognose (ohne Einzelpersonen-Überwachung). */
export default function Capacity() {
  const { db } = useApp();
  const { viewRole } = useView();
  const admin = viewRole === 'admin';
  const shks = db.profiles.filter((p) => p.role === 'shk').sort((a, b) => b.free_hours - a.free_hours);

  const weeks = Array.from({ length: 12 }, (_, i) => addDays(todayIso(), i * 7));
  const cellBlocked = (id: string, w: string) =>
    db.absences.some((a) => a.shk_id === id && a.available_pct < 50 && a.start_date <= addDays(w, 6) && a.end_date >= w);

  return (
    <>
      <PageHeader
        title={admin ? 'SHK-Team & Kapazitäts-Forecast' : 'Kapazitätsübersicht'}
        subtitle={admin ? 'Skills, freie Kapazität und anonyme 12-Wochen-Teamprognose' : 'Freie Kapazität und Skills des SHK-Teams'}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shks.map((s) => {
          const a = ampel(db, s);
          return (
            <div key={s.id} className="card p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">{nameOf(s)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">@{s.username}</div>
                </div>
                <AmpelDot level={a.level} label={a.label} />
              </div>
              <div className="mb-3 text-sm font-semibold text-brand-700 dark:text-brand-400">
                Freie Kapazität: {s.free_hours} Std./Monat
              </div>
              <div className="flex flex-wrap gap-1.5">{s.skills.map((k) => <SkillTag key={k}>{k}</SkillTag>)}</div>
            </div>
          );
        })}
      </div>

      {admin && (
        <div className="card mt-6 overflow-x-auto p-4">
          <h2 className="mb-3 font-bold text-slate-900 dark:text-slate-100">Anonymer Team-Kapazitäts-Forecast (12 Wochen)</h2>
          <table className="w-full min-w-[640px] text-xs">
            <thead>
              <tr className="text-left text-slate-400">
                <th className="py-1 pr-2">Woche ab</th>
                {weeks.map((w) => <th key={w} className="px-0.5 text-center font-medium">{fmtDate(w).slice(0, 5)}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-2 pr-2 font-semibold text-slate-600 dark:text-slate-300">Team-Status</td>
                {weeks.map((w) => {
                  const p = Math.round((shks.filter((s) => cellBlocked(s.id, w)).length / Math.max(1, shks.length)) * 100);
                  const cls = p > 40
                    ? 'bg-red-400 dark:bg-red-600/80'
                    : p >= 25
                      ? 'bg-amber-300 dark:bg-amber-500/80'
                      : 'bg-emerald-200 dark:bg-emerald-900/70';
                  return <td key={w} className="p-0.5"><div className={`h-6 rounded ${cls}`} /></td>;
                })}
              </tr>
              <tr>
                <td className="pt-2 pr-2 font-semibold text-slate-500 dark:text-slate-400">% eingeschränkt</td>
                {weeks.map((w) => {
                  const p = Math.round((shks.filter((s) => cellBlocked(s.id, w)).length / Math.max(1, shks.length)) * 100);
                  return <td key={w} className={`pt-2 text-center font-bold ${p > 40 ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}>{p} %</td>;
                })}
              </tr>
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-400">
            Anonyme Team-Prognose (ohne Einzelzuordnung): Grün = gute Team-Verfügbarkeit · Gelb = 25–40 % eingeschränkt · Rot = &gt; 40 % eingeschränkt.
          </p>
        </div>
      )}
    </>
  );
}
