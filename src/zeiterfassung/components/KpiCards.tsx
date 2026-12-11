import React from 'react';
import { CalendarCheck, Clock, Coins, TrendingUp } from 'lucide-react';
import type { MonthSalaryStats, SalaryConfig } from '../types';
import { ProgressBar, Stat } from '../../components/ui';

interface KpiCardsProps {
  stats: MonthSalaryStats;
  salaryConfig: SalaryConfig;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ stats, salaryConfig }) => {
  const limit = salaryConfig.minijobLimit || 603;
  const ratio = Math.min(1, stats.erwartetesNetto / limit);
  const progressPercent = Math.round((stats.erwartetesNetto / limit) * 100);
  const remainingEur = Math.max(0, limit - stats.erwartetesNetto);
  const remainingHours = stats.activeBaseWage > 0 ? (remainingEur / stats.activeBaseWage).toFixed(1) : '0';
  const isExceeded = stats.erwartetesNetto > limit;
  const isClose = progressPercent >= 90 && !isExceeded;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Gesamtstunden" value={`${stats.gesamtDezimal.toFixed(2)} Std.`} hint="im gewählten Monat" icon={<Clock size={16} />} />
        <Stat label="Dienste" value={stats.anzahlDienste} hint="erfasste Einsätze" icon={<CalendarCheck size={16} />} />
        <Stat
          label="Leistungswert"
          value={<span className="text-emerald-600 dark:text-emerald-400">{stats.erwartetesNetto.toFixed(2)} €</span>}
          hint="erarbeitetes Netto"
          icon={<Coins size={16} />}
        />
      </div>

      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <TrendingUp size={16} className="text-brand-600 dark:text-brand-400" />
            <span>TVöD-K Aufschlüsselung (Leistungswert)</span>
          </div>
          <span className="badge bg-brand-100 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300">
            {stats.tariffName} ({stats.activeBaseWage.toFixed(2)} €/h)
          </span>
        </div>

        <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          <div className="flex justify-between py-2 text-slate-600 dark:text-slate-300">
            <span>Feste Grundvergütung (LA 200, {salaryConfig.baseHours.toFixed(2)} Std.)</span>
            <b className="font-mono text-slate-900 dark:text-slate-100">{stats.grundLohnLA200.toFixed(2)} €</b>
          </div>
          {stats.mehrStunden > 0 && (
            <div className="flex justify-between py-2 text-slate-600 dark:text-slate-300">
              <span>Mehrstunden / Aushilfe (LA 208, {stats.mehrStunden.toFixed(2)} h)</span>
              <b className="font-mono text-slate-900 dark:text-slate-100">+ {stats.mehrLohnLA208.toFixed(2)} €</b>
            </div>
          )}
          <div className="flex justify-between py-2 text-slate-600 dark:text-slate-300">
            <span>
              Sonn- &amp; Feiertagszuschlag (LA 362, {stats.sonntagStunden.toFixed(2)} h){' '}
              <span className="text-xs text-emerald-600 dark:text-emerald-400">(steuer-/VBL-frei)</span>
            </span>
            <b className="font-mono text-brand-700 dark:text-brand-300">+ {stats.sonntagLohn.toFixed(2)} €</b>
          </div>
          <div className="flex justify-between py-2 text-slate-600 dark:text-slate-300">
            <span>
              Samstagszuschlag 13–21 Uhr (LA 332, {stats.samstagBonusStunden.toFixed(2)} h){' '}
              <span className="text-xs text-slate-400">(VBL-pflichtig)</span>
            </span>
            <b className="font-mono text-brand-700 dark:text-brand-300">+ {stats.samstagLohn.toFixed(2)} €</b>
          </div>
          {stats.nachtStunden > 0 && (
            <div className="flex justify-between py-2 text-slate-600 dark:text-slate-300">
              <span>
                Nachtzuschlag (LA 360, {stats.nachtStunden.toFixed(2)} h){' '}
                <span className="text-xs text-emerald-600 dark:text-emerald-400">(steuer-/VBL-frei)</span>
              </span>
              <b className="font-mono text-brand-700 dark:text-brand-300">+ {stats.nachtLohn.toFixed(2)} €</b>
            </div>
          )}
          <div className="flex justify-between py-2 text-rose-700 dark:text-rose-300">
            <span>VBL-Arbeitnehmeranteil ({salaryConfig.vblPercent.toFixed(2)} % auf {stats.vblBrutto.toFixed(2)} €)</span>
            <b className="font-mono">- {stats.vblAbzug.toFixed(2)} €</b>
          </div>
          <div className="flex items-center justify-between pt-3 font-bold">
            <div>
              <span className="text-slate-900 dark:text-slate-100">Erarbeitetes Netto</span>
              <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                Auszahlung erfolgt im 3-Stufen-Versatz (siehe Tab „Abgleich“)
              </div>
            </div>
            <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.erwartetesNetto.toFixed(2)} €
            </span>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Minijob-Monatsreferenz ({limit} €): {progressPercent} %
            </span>
            <span className={isExceeded ? 'font-bold text-red-600 dark:text-red-400' : isClose ? 'font-bold text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}>
              {isExceeded
                ? `Um ${(stats.erwartetesNetto - limit).toFixed(2)} € über Monatsreferenz`
                : `Noch ${remainingEur.toFixed(2)} € (~${remainingHours} Std.) frei`}
            </span>
          </div>
          <ProgressBar ratio={ratio} tone={isExceeded ? 'red' : isClose ? 'amber' : 'green'} />
        </div>
      </div>
    </div>
  );
};
