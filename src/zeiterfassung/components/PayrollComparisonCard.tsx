import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Copy, Scale, Trash2 } from 'lucide-react';
import type { MonthPayoutOverride, ResolvedClaimStatus, SalaryConfig, ShiftEntry, UserProfile } from '../types';
import {
  generateHrClaimEmailText,
  getClinicPayrollRecords,
  getDynamicOpenClaims,
  getTotalOpenClaimsNetto,
} from '../services/clinicPayrollEngine';
import { calculateCashflowPayout } from '../services/salaryEngine';
import { Stat } from '../../components/ui';

interface PayrollComparisonCardProps {
  userProfile: UserProfile;
  currentYearMonth: string;
  shifts: ShiftEntry[];
  salaryConfig: SalaryConfig;
  payoutOverrides: Record<string, MonthPayoutOverride>;
  resolvedClaims: Record<string, ResolvedClaimStatus>;
  onSavePayoutOverride: (override: MonthPayoutOverride) => void;
  onDeletePayoutOverride: (yearMonth: string) => void;
  onToggleClaim: (claimId: string) => void;
  onSelectMonth: (ym: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const PayrollComparisonCard: React.FC<PayrollComparisonCardProps> = ({
  userProfile,
  currentYearMonth,
  shifts,
  salaryConfig,
  payoutOverrides,
  resolvedClaims,
  onSavePayoutOverride,
  onDeletePayoutOverride,
  onToggleClaim,
  onSelectMonth,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editBankIst, setEditBankIst] = useState('');
  const [editSonder, setEditSonder] = useState('');
  const [editSonderText, setEditSonderText] = useState('');
  const [editNotiz, setEditNotiz] = useState('');

  const [jStr, mStr] = currentYearMonth.split('-');
  const curCashflow = useMemo(
    () => calculateCashflowPayout(parseInt(jStr, 10), parseInt(mStr, 10), shifts, salaryConfig),
    [jStr, mStr, shifts, salaryConfig],
  );

  const records = useMemo(
    () => getClinicPayrollRecords(shifts, salaryConfig, payoutOverrides, resolvedClaims),
    [shifts, salaryConfig, payoutOverrides, resolvedClaims],
  );
  const claims = useMemo(() => getDynamicOpenClaims(records, resolvedClaims), [records, resolvedClaims]);
  const openClaimsTotal = useMemo(() => getTotalOpenClaimsNetto(claims), [claims]);

  const toggleExpand = (ym: string) => {
    if (expanded === ym) {
      setExpanded(null);
      return;
    }
    const ov = payoutOverrides[ym];
    const rec = records.find((r) => r.yearMonth === ym);
    setEditBankIst(ov?.bankIst !== undefined ? String(ov.bankIst) : rec && rec.bankIst > 0 ? String(rec.bankIst) : '');
    setEditSonder(ov?.sonderzahlungBetrag !== undefined ? String(ov.sonderzahlungBetrag) : '');
    setEditSonderText(ov?.sonderzahlungText ?? '');
    setEditNotiz(ov?.notiz ?? '');
    setExpanded(ym);
  };

  const handleSaveOverride = (ym: string) => {
    onSavePayoutOverride({
      yearMonth: ym,
      bankIst: editBankIst !== '' ? Number(editBankIst) : undefined,
      sonderzahlungBetrag: editSonder !== '' ? Number(editSonder) : undefined,
      sonderzahlungText: editSonderText.trim() || undefined,
      notiz: editNotiz.trim() || undefined,
    });
    onNotify(`Abgleich für ${ym} gespeichert.`);
    setExpanded(null);
  };

  const copyClaimEmail = async () => {
    const { subject, body } = generateHrClaimEmailText(userProfile, claims);
    try {
      await navigator.clipboard.writeText(`Betreff: ${subject}\n\n${body}`);
      onNotify('Klärungsschreiben in die Zwischenablage kopiert.');
    } catch {
      onNotify('Kopieren fehlgeschlagen.', 'err');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label={`Auszahlung Soll (${currentYearMonth})`}
          value={`${curCashflow.bankAuszahlungSoll.toFixed(2)} €`}
          hint="3-Stufen-Versatz (LA 200/208/Zuschläge)"
          icon={<Scale size={16} />}
        />
        <Stat
          label="Offene Nachforderungen"
          value={
            <span className={openClaimsTotal > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {openClaimsTotal.toFixed(2)} €
            </span>
          }
          hint={`${claims.filter((c) => !c.isResolved).length} offene Posten`}
          icon={<AlertTriangle size={16} />}
        />
        <Stat label="Erfasste Monate" value={records.length} hint="mit Schichten oder Bank-Ist" icon={<CheckCircle2 size={16} />} />
      </div>

      <div className="card p-5">
        <div className="mb-3 font-bold text-slate-900 dark:text-slate-100">
          3-Stufen-Versatz Berechnung ({currentYearMonth})
        </div>
        <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Monat M (LA 200, 5h)</div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-slate-100">{curCashflow.laufenderMonatLA200.toFixed(2)} €</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Vormonat M-1 (LA 208)</div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-slate-100">+ {curCashflow.vormonatMehrstundenLA208.toFixed(2)} €</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">Zuschläge M-2 (So/Sa/Nacht)</div>
            <div className="mt-1 font-mono text-base font-bold text-brand-700 dark:text-brand-300">
              + {(curCashflow.vorVormonatSonntagLA362 + curCashflow.vorVormonatSamstagLA332 + curCashflow.vorVormonatNachtLA360).toFixed(2)} €
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="text-slate-500 dark:text-slate-400">VBL-Abzug (1,81 %)</div>
            <div className="mt-1 font-mono text-base font-bold text-rose-600 dark:text-rose-400">- {curCashflow.vblAbzug.toFixed(2)} €</div>
          </div>
        </div>
      </div>

      {claims.length > 0 && (
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">Offene Nachforderungen &amp; Differenzen</h3>
            <button type="button" onClick={copyClaimEmail} className="btn btn-ghost btn-sm">
              <Copy size={13} /> Klärungsschreiben kopieren
            </button>
          </div>
          <div className="space-y-2">
            {claims.map((c) => (
              <div key={c.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <b className={c.isResolved ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}>{c.titel}</b>
                    <span className={`badge ${c.isResolved ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'}`}>
                      {c.betragNetto.toFixed(2)} € Netto
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{c.kurzBeschreibung}</p>
                </div>
                <button type="button" onClick={() => onToggleClaim(c.id)} className="btn btn-ghost btn-sm">
                  {c.isResolved ? 'Wieder öffnen' : 'Als beglichen markieren'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Monatlicher Soll-/Ist-Abgleich</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klicke auf einen Monat, um deine tatsächliche Bank-Überweisung (Ist) oder Sonderzahlungen zu erfassen.
          </p>
        </div>

        {records.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">Noch keine Schichten oder Bank-Daten erfasst.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Monat</th>
                  <th className="px-3 py-2.5">Stunden</th>
                  <th className="px-3 py-2.5">Bank-Soll</th>
                  <th className="px-3 py-2.5">Bank-Ist</th>
                  <th className="px-3 py-2.5">Differenz</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r) => {
                  const isOpen = expanded === r.yearMonth;
                  const statusColor =
                    r.status === 'ok'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : r.status === 'claim'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : r.status === 'anomaly'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300';
                  return (
                    <React.Fragment key={r.yearMonth}>
                      <tr onClick={() => toggleExpand(r.yearMonth)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{r.label}</td>
                        <td className="px-3 py-2.5 font-mono">{r.gesamtStunden.toFixed(2)} h</td>
                        <td className="px-3 py-2.5 font-mono">{r.bankSollRegulaer.toFixed(2)} €</td>
                        <td className="px-3 py-2.5 font-mono">{r.bankIst > 0 ? `${r.bankIst.toFixed(2)} €` : '—'}</td>
                        <td className={`px-3 py-2.5 font-mono font-bold ${r.differenz < -0.05 ? 'text-red-600 dark:text-red-400' : r.differenz > 0.05 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                          {r.bankIst > 0 ? `${r.differenz >= 0 ? '+' : ''}${r.differenz.toFixed(2)} €` : '—'}
                        </td>
                        <td className="px-3 py-2.5"><span className={`badge ${statusColor}`}>{r.statusBadge}</span></td>
                        <td className="px-3 py-2.5 text-right text-slate-400">{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                          <td colSpan={7} className="p-4">
                            <div className="grid gap-3 sm:grid-cols-4">
                              <div>
                                <label className="label" htmlFor={`ist-${r.yearMonth}`}>Bank-Ist Überweisung (€)</label>
                                <input id={`ist-${r.yearMonth}`} type="number" step="0.01" className="input" value={editBankIst} onChange={(e) => setEditBankIst(e.target.value)} placeholder="z. B. 482.10" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`sond-${r.yearMonth}`}>Sonderzahlung (€)</label>
                                <input id={`sond-${r.yearMonth}`} type="number" step="0.01" className="input" value={editSonder} onChange={(e) => setEditSonder(e.target.value)} placeholder="0.00" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`sondt-${r.yearMonth}`}>Grund Sonderzahlung</label>
                                <input id={`sondt-${r.yearMonth}`} className="input" value={editSonderText} onChange={(e) => setEditSonderText(e.target.value)} placeholder="z. B. Nachzahlung" />
                              </div>
                              <div>
                                <label className="label" htmlFor={`notiz-${r.yearMonth}`}>Eigene Notiz</label>
                                <input id={`notiz-${r.yearMonth}`} className="input" value={editNotiz} onChange={(e) => setEditNotiz(e.target.value)} />
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap justify-between gap-2">
                              <div className="flex gap-2">
                                <button type="button" onClick={() => onSelectMonth(r.yearMonth)} className="btn btn-ghost btn-sm">
                                  Im Stundenzettel öffnen
                                </button>
                                {payoutOverrides[r.yearMonth] && (
                                  <button type="button" onClick={() => { onDeletePayoutOverride(r.yearMonth); setExpanded(null); }} className="btn btn-danger btn-sm">
                                    <Trash2 size={13} /> Eingabe löschen
                                  </button>
                                )}
                              </div>
                              <button type="button" onClick={() => handleSaveOverride(r.yearMonth)} className="btn btn-primary btn-sm">
                                Speichern
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
