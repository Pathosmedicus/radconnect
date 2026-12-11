import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import type { SalaryConfig, ShiftEntry } from '../types';
import { calculateMonthSalary, getTariffForMonth } from '../services/salaryEngine';
import { annualLimitStatus } from '../services/shiftUtils';
import { ProgressBar } from '../../components/ui';

interface MinijobJahresradarProps {
  shifts: ShiftEntry[];
  salaryConfig: SalaryConfig;
  currentYearMonth: string;
  onSaveSalaryConfig: (config: SalaryConfig) => void;
  onSelectMonth: (ym: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const MinijobJahresradar: React.FC<MinijobJahresradarProps> = ({
  shifts,
  salaryConfig,
  currentYearMonth,
  onSaveSalaryConfig,
  onSelectMonth,
  onNotify,
}) => {
  const [year, setYear] = useState(() => parseInt(currentYearMonth.split('-')[0], 10));
  const [editingLimits, setEditingLimits] = useState(false);
  const [minijobLimit, setMinijobLimit] = useState(salaryConfig.minijobLimit || 603);
  const [annualLimit, setAnnualLimit] = useState(salaryConfig.annualLimit || 7230);

  const months = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const ym = `${year}-${String(m).padStart(2, '0')}`;
      const stats = calculateMonthSalary(year, m, shifts, salaryConfig);
      const tariff = getTariffForMonth(year, m, salaryConfig);
      return { m, ym, label: MONTHS[idx], stats, tariff };
    });
  }, [year, shifts, salaryConfig]);

  const ytdBasis = useMemo(
    () => Math.round(months.reduce((s, x) => s + x.stats.basisLohn, 0) * 100) / 100,
    [months],
  );
  const ytdHours = useMemo(
    () => Math.round(months.reduce((s, x) => s + x.stats.gesamtDezimal, 0) * 100) / 100,
    [months],
  );
  const ytdNet = useMemo(
    () => Math.round(months.reduce((s, x) => s + x.stats.erwartetesNetto, 0) * 100) / 100,
    [months],
  );

  const limit = salaryConfig.annualLimit || 7230;
  const status = annualLimitStatus(ytdBasis, limit);
  const remainingEur = Math.max(0, limit - ytdBasis);
  const avgWage = getTariffForMonth(year, 8, salaryConfig).hourlyWage || 18.9;
  const remainingHours = Math.round((remainingEur / avgWage) * 10) / 10;

  const saveLimits = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSalaryConfig({ ...salaryConfig, minijobLimit: Number(minijobLimit), annualLimit: Number(annualLimit) });
    setEditingLimits(false);
    onNotify('Minijob-Grenzen aktualisiert.');
  };

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-brand-600 dark:text-brand-400" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">Minijob-Jahresradar {year}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Steuerfreie Zuschläge (Sonntag/Feiertag/Nacht) zählen nicht auf die {limit.toLocaleString('de-DE')} € Jahresgrenze.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setYear((y) => y - 1)} className="btn btn-ghost btn-sm !px-2" aria-label="Vorheriges Jahr">
              <ChevronLeft size={15} />
            </button>
            <span className="font-bold text-slate-800 dark:text-slate-200">{year}</span>
            <button type="button" onClick={() => setYear((y) => y + 1)} className="btn btn-ghost btn-sm !px-2" aria-label="Nächstes Jahr">
              <ChevronRight size={15} />
            </button>
            <button type="button" onClick={() => setEditingLimits((v) => !v)} className="btn btn-ghost btn-sm">
              Grenzen anpassen
            </button>
          </div>
        </div>

        {editingLimits && (
          <form onSubmit={saveLimits} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3 dark:border-slate-700 dark:bg-slate-800/50">
            <div>
              <label className="label" htmlFor="mr-m">Monatsreferenz (€)</label>
              <input id="mr-m" type="number" className="input" value={minijobLimit} onChange={(e) => setMinijobLimit(Number(e.target.value))} />
            </div>
            <div>
              <label className="label" htmlFor="mr-y">Jahresgrenze (€)</label>
              <input id="mr-y" type="number" className="input" value={annualLimit} onChange={(e) => setAnnualLimit(Number(e.target.value))} />
            </div>
            <div className="flex items-end">
              <button type="submit" className="btn btn-primary w-full">Übernehmen</button>
            </div>
          </form>
        )}

        <div>
          <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Grundlohn-Verbrauch {year}: <b>{ytdBasis.toFixed(2)} €</b> / {limit.toFixed(0)} € ({Math.round(status.ratio * 100)} %)
            </span>
            <span className={status.level === 'over' ? 'font-bold text-red-600 dark:text-red-400' : status.level === 'warn' ? 'font-bold text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {status.level === 'over'
                ? `Überschritten um ${(ytdBasis - limit).toFixed(2)} €`
                : `Noch ${remainingEur.toFixed(2)} € (~${remainingHours} Std.) Puffer`}
            </span>
          </div>
          <ProgressBar
            ratio={Math.min(1, status.ratio)}
            tone={status.level === 'over' ? 'red' : status.level === 'warn' ? 'amber' : 'green'}
          />
        </div>

        {status.level !== 'ok' && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle size={16} className="shrink-0" />
            <span>Achtung: Mindestens 90 % der jährlichen Minijob-Verdienstgrenze sind ausgeschöpft.</span>
          </div>
        )}

        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Gesamtstunden {year}</div>
            <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100">{ytdHours.toFixed(2)} Std.</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Minijob-relevanter Grundlohn</div>
            <div className="mt-1 text-lg font-extrabold text-brand-700 dark:text-brand-300">{ytdBasis.toFixed(2)} €</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Gesamt-Netto inkl. Zuschläge</div>
            <div className="mt-1 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{ytdNet.toFixed(2)} €</div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {months.map(({ ym, label, stats, tariff }) => {
          const isCurrent = ym === currentYearMonth;
          return (
            <button
              key={ym}
              type="button"
              onClick={() => onSelectMonth(ym)}
              className={`card p-3.5 text-left transition hover:shadow-md ${isCurrent ? 'ring-2 ring-brand-500/40' : ''}`}
            >
              <div className="flex items-center justify-between">
                <b className="text-slate-900 dark:text-slate-100">{label} {year}</b>
                <span className="text-[11px] font-semibold text-slate-400">{tariff.hourlyWage.toFixed(2)} €/h</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-mono text-sm font-bold text-brand-700 dark:text-brand-300">{stats.gesamtDezimal.toFixed(1)} h</span>
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">{stats.erwartetesNetto.toFixed(2)} €</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Basis: {stats.basisLohn.toFixed(2)} € · {stats.anzahlDienste} Dienste
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
