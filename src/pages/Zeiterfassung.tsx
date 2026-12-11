import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3, CalendarDays, ChevronLeft, ChevronRight, FileSpreadsheet, Lock, Mail, RotateCcw, Scale, Settings, ShieldCheck, Upload,
} from 'lucide-react';
import { useApp } from '../lib/app';
import { useView } from '../lib/view';
import { PageHeader } from '../components/ui';
import type {
  EmailHistoryItem, EmailTemplate, MonthPayoutOverride, PresetShift, ResolvedClaimStatus, SalaryConfig, ShiftEntry, TabType, UserProfile,
} from '../zeiterfassung/types';
import { calculateMonthSalary } from '../zeiterfassung/services/salaryEngine';
import { determineInitialMonth, zeitStorage } from '../zeiterfassung/services/storage';
import { StampClock } from '../zeiterfassung/components/StampClock';
import { KpiCards } from '../zeiterfassung/components/KpiCards';
import { MonthTable } from '../zeiterfassung/components/MonthTable';
import { CalendarEntry } from '../zeiterfassung/components/CalendarEntry';
import { PayrollComparisonCard } from '../zeiterfassung/components/PayrollComparisonCard';
import { MinijobJahresradar } from '../zeiterfassung/components/MinijobJahresradar';
import { EmailTemplateCard } from '../zeiterfassung/components/EmailTemplateCard';
import { SettingsTab } from '../zeiterfassung/components/SettingsTab';
import type { ImportMergeMode } from '../zeiterfassung/components/ExcelImportModal';

const SalaryCharts = React.lazy(() =>
  import('../zeiterfassung/components/SalaryCharts').then((m) => ({ default: m.SalaryCharts })),
);
const ExportTab = React.lazy(() =>
  import('../zeiterfassung/components/ExportTab').then((m) => ({ default: m.ExportTab })),
);
const ExcelImportModal = React.lazy(() =>
  import('../zeiterfassung/components/ExcelImportModal').then((m) => ({ default: m.ExcelImportModal })),
);

const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

const TABS: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'stundenzettel', label: 'Stundenzettel', icon: <CalendarDays size={15} /> },
  { id: 'abgleich', label: 'Abgleich', icon: <Scale size={15} /> },
  { id: 'jahresradar', label: '7.230 € Radar', icon: <ShieldCheck size={15} /> },
  { id: 'statistik', label: 'Statistik', icon: <BarChart3 size={15} /> },
  { id: 'email', label: 'E-Mail', icon: <Mail size={15} /> },
  { id: 'export', label: 'Export', icon: <FileSpreadsheet size={15} /> },
  { id: 'settings', label: 'Optionen', icon: <Settings size={15} /> },
];

export default function Zeiterfassung() {
  const { dark, notify } = useApp();
  const { actor } = useView();
  const actorId = actor.id;

  const [activeTab, setActiveTab] = useState<TabType>('stundenzettel');
  const [subView, setSubView] = useState<'tabelle' | 'kalender'>('tabelle');
  const [importOpen, setImportOpen] = useState(false);

  const [shifts, setShifts] = useState<ShiftEntry[]>(() => zeitStorage.getShifts(actorId));
  const [currentYearMonth, setCurrentYearMonth] = useState<string>(() => determineInitialMonth(zeitStorage.getShifts(actorId)));
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [userProfile, setUserProfile] = useState<UserProfile>(() => zeitStorage.getProfile(actorId, actor.full_name));
  const [presets, setPresets] = useState<PresetShift[]>(() => zeitStorage.getPresets(actorId));
  const [salaryConfig, setSalaryConfig] = useState<SalaryConfig>(() => zeitStorage.getSalaryConfig(actorId));
  const [payoutOverrides, setPayoutOverrides] = useState<Record<string, MonthPayoutOverride>>(() => zeitStorage.getPayoutOverrides(actorId));
  const [resolvedClaims, setResolvedClaims] = useState<Record<string, ResolvedClaimStatus>>(() => zeitStorage.getResolvedClaims(actorId));
  const [emailTemplate, setEmailTemplate] = useState<EmailTemplate>(() => zeitStorage.getEmailTemplate(actorId));
  const [emailHistory, setEmailHistory] = useState<EmailHistoryItem[]>(() => zeitStorage.getEmailHistory(actorId));
  const [undoShift, setUndoShift] = useState<ShiftEntry | null>(null);

  const reloadAll = useCallback(() => {
    const s = zeitStorage.getShifts(actorId);
    setShifts(s);
    setUserProfile(zeitStorage.getProfile(actorId, actor.full_name));
    setPresets(zeitStorage.getPresets(actorId));
    setSalaryConfig(zeitStorage.getSalaryConfig(actorId));
    setPayoutOverrides(zeitStorage.getPayoutOverrides(actorId));
    setResolvedClaims(zeitStorage.getResolvedClaims(actorId));
    setEmailTemplate(zeitStorage.getEmailTemplate(actorId));
    setEmailHistory(zeitStorage.getEmailHistory(actorId));
  }, [actorId, actor.full_name]);

  useEffect(() => {
    reloadAll();
    const s = zeitStorage.getShifts(actorId);
    const ym = determineInitialMonth(s);
    setCurrentYearMonth(ym);
    setUndoShift(null);
  }, [actorId, reloadAll]);

  const handleMonthChange = (ym: string) => {
    setCurrentYearMonth(ym);
    if (!selectedDate.startsWith(ym)) {
      setSelectedDate(`${ym}-01`);
    }
  };

  const stepMonth = (delta: number) => {
    const [y, m] = currentYearMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    handleMonthChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleSaveShift = (shift: ShiftEntry) => {
    const next = zeitStorage.upsertShift(actorId, shift);
    setShifts(next);
    setUndoShift(null);
    notify(`Dienst für ${shift.datum.split('-').reverse().join('.')} gespeichert.`);
  };

  const handleDeleteShift = (datum: string) => {
    const prev = shifts.find((s) => s.datum === datum) ?? null;
    const next = zeitStorage.deleteShift(actorId, datum);
    setShifts(next);
    setUndoShift(prev);
    notify('Schicht gelöscht.');
  };

  const handleUndoDelete = () => {
    if (!undoShift) return;
    const next = zeitStorage.upsertShift(actorId, undoShift);
    setShifts(next);
    setUndoShift(null);
    notify('Schicht wiederhergestellt.');
  };

  const handleCleanDuplicates = () => {
    const clean = zeitStorage.saveShifts(actorId, shifts);
    setShifts(clean);
    notify('Duplikate bereinigt.');
  };

  const handleConfirmImport = (imported: ShiftEntry[], mode: ImportMergeMode) => {
    let next: ShiftEntry[];
    if (mode === 'replace') {
      next = zeitStorage.saveShifts(actorId, imported);
    } else {
      const map = new Map(shifts.map((s) => [s.datum, s]));
      for (const imp of imported) {
        if (!imp.datum) continue;
        if (mode === 'merge_skip' && map.has(imp.datum)) continue;
        map.set(imp.datum, { ...imp, updatedAt: new Date().toISOString() });
      }
      next = zeitStorage.saveShifts(actorId, Array.from(map.values()));
    }
    setShifts(next);
    const targetMonth = determineInitialMonth(imported);
    if (targetMonth) handleMonthChange(targetMonth);
    notify(`${imported.length} Schichten importiert.`);
  };

  const [jStr, mStr] = currentYearMonth.split('-');
  const jahr = parseInt(jStr, 10);
  const monat = parseInt(mStr, 10);
  const stats = useMemo(
    () => calculateMonthSalary(jahr, monat, shifts, salaryConfig),
    [jahr, monat, shifts, salaryConfig],
  );

  // Monatsabschluss-Erinnerung (>= 24. oder <= 6. Folgemonat)
  const showMonthEndReminder = useMemo(() => {
    const today = new Date();
    const day = today.getDate();
    if (day < 24 && day > 6) return false;
    const targetDate = day <= 6 ? new Date(today.getFullYear(), today.getMonth() - 1, 1) : today;
    const targetYm = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
    const hasShifts = shifts.some((s) => s.datum.startsWith(targetYm) && s.nettoStunden > 0);
    const alreadySent = emailHistory.some((h) => h.zielMonat === targetYm);
    return hasShifts && !alreadySent;
  }, [shifts, emailHistory]);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Zeiterfassung"
          subtitle={`${MONTHS_DE[monat - 1] ?? ''} ${jahr} · Stundenzettel, TVöD-K Lohn- & Minijob-Rechner`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setImportOpen(true)} className="btn btn-ghost btn-sm">
                <Upload size={14} /> Import
              </button>
              <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button type="button" onClick={() => stepMonth(-1)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700" aria-label="Vorheriger Monat">
                  <ChevronLeft size={15} />
                </button>
                <input
                  type="month"
                  value={currentYearMonth}
                  onChange={(e) => e.target.value && handleMonthChange(e.target.value)}
                  className="bg-transparent px-2 text-xs font-bold text-slate-800 outline-none dark:text-slate-100"
                  aria-label="Monat wählen"
                />
                <button type="button" onClick={() => stepMonth(1)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700" aria-label="Nächster Monat">
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          }
        />

        {/* Datenschutz-Hinweis */}
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          <Lock size={14} className="shrink-0" />
          <span>
            <b>Privatbereich:</b> Deine Arbeitszeiten, Stempeluhr-Einträge, Lohn- und Kontoabgleiche sind nur für dich sichtbar (kein Zugriff für Ärzte).
          </span>
        </div>

        {/* Monatsabschluss-Erinnerung */}
        {showMonthEndReminder && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200">
            <span>Monatsende: Stundenzettel exportieren und per E-Mail einreichen?</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setActiveTab('export')} className="btn btn-ghost btn-sm">Zum Export</button>
              <button type="button" onClick={() => setActiveTab('email')} className="btn btn-primary btn-sm">Zur E-Mail</button>
            </div>
          </div>
        )}

        {/* Undo-Banner */}
        {undoShift && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
            <span>Schicht vom {undoShift.datum.split('-').reverse().join('.')} gelöscht.</span>
            <button type="button" onClick={handleUndoDelete} className="btn btn-ghost btn-sm">
              <RotateCcw size={13} /> Rückgängig
            </button>
          </div>
        )}

        {/* Tab-Navigation */}
        <div className="mb-5 flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                activeTab === t.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab-Inhalte */}
      {activeTab === 'stundenzettel' && (
        <div className="space-y-5">
          <StampClock actorId={actorId} shifts={shifts} onSaveShift={handleSaveShift} onNotify={notify} />
          <KpiCards stats={stats} salaryConfig={salaryConfig} />

          <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setSubView('tabelle')}
              className={`rounded-lg py-2 transition ${subView === 'tabelle' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
            >
              Tabellenansicht
            </button>
            <button
              type="button"
              onClick={() => setSubView('kalender')}
              className={`rounded-lg py-2 transition ${subView === 'kalender' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
            >
              Kalender &amp; Schnelleingabe
            </button>
          </div>

          {subView === 'tabelle' ? (
            <MonthTable
              currentYearMonth={currentYearMonth}
              shifts={shifts}
              onSaveShift={handleSaveShift}
              onDeleteShift={handleDeleteShift}
              onCleanDuplicates={handleCleanDuplicates}
              onOpenImport={() => setImportOpen(true)}
            />
          ) : (
            <CalendarEntry
              currentYearMonth={currentYearMonth}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              shifts={shifts}
              presets={presets}
              salaryConfig={salaryConfig}
              onSaveShift={handleSaveShift}
              onDeleteShift={handleDeleteShift}
            />
          )}
        </div>
      )}

      {activeTab === 'abgleich' && (
        <PayrollComparisonCard
          userProfile={userProfile}
          currentYearMonth={currentYearMonth}
          shifts={shifts}
          salaryConfig={salaryConfig}
          payoutOverrides={payoutOverrides}
          resolvedClaims={resolvedClaims}
          onSavePayoutOverride={(ov) => setPayoutOverrides(zeitStorage.savePayoutOverride(actorId, ov))}
          onDeletePayoutOverride={(ym) => setPayoutOverrides(zeitStorage.deletePayoutOverride(actorId, ym))}
          onToggleClaim={(id) => setResolvedClaims(zeitStorage.toggleClaimResolved(actorId, id))}
          onSelectMonth={(ym) => { handleMonthChange(ym); setActiveTab('stundenzettel'); }}
          onNotify={notify}
        />
      )}

      {activeTab === 'jahresradar' && (
        <MinijobJahresradar
          shifts={shifts}
          salaryConfig={salaryConfig}
          currentYearMonth={currentYearMonth}
          onSaveSalaryConfig={(c) => { zeitStorage.saveSalaryConfig(actorId, c); setSalaryConfig(c); }}
          onSelectMonth={(ym) => { handleMonthChange(ym); setActiveTab('stundenzettel'); }}
          onNotify={notify}
        />
      )}

      {activeTab === 'statistik' && (
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Lade Diagramme …</div>}>
          <SalaryCharts currentYearMonth={currentYearMonth} shifts={shifts} salaryConfig={salaryConfig} isDarkMode={dark} />
        </Suspense>
      )}

      {activeTab === 'email' && (
        <EmailTemplateCard
          currentYearMonth={currentYearMonth}
          userProfile={userProfile}
          shifts={shifts}
          template={emailTemplate}
          history={emailHistory}
          onSaveTemplate={(tpl) => { zeitStorage.saveEmailTemplate(actorId, tpl); setEmailTemplate(tpl); }}
          onMarkSent={(ym) => setEmailHistory(zeitStorage.addEmailHistory(actorId, ym))}
          onNotify={notify}
        />
      )}

      {activeTab === 'export' && (
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Lade Export-Modul …</div>}>
          <ExportTab
            currentYearMonth={currentYearMonth}
            userProfile={userProfile}
            shifts={shifts}
            salaryConfig={salaryConfig}
            emailTemplate={emailTemplate}
            onMarkSent={(ym) => setEmailHistory(zeitStorage.addEmailHistory(actorId, ym))}
            onNotify={notify}
          />
        </Suspense>
      )}

      {activeTab === 'settings' && (
        <SettingsTab
          actorId={actorId}
          fallbackFullName={actor.full_name}
          userProfile={userProfile}
          presets={presets}
          salaryConfig={salaryConfig}
          onSaveProfile={(p) => { zeitStorage.saveProfile(actorId, p); setUserProfile(p); }}
          onSavePresets={(p) => { zeitStorage.savePresets(actorId, p); setPresets(p); }}
          onSaveSalaryConfig={(c) => { zeitStorage.saveSalaryConfig(actorId, c); setSalaryConfig(c); }}
          onReloadAll={reloadAll}
          onOpenImport={() => setImportOpen(true)}
          onNotify={notify}
        />
      )}

      {importOpen && (
        <Suspense fallback={null}>
          <ExcelImportModal
            currentYearMonth={currentYearMonth}
            onClose={() => setImportOpen(false)}
            onConfirmImport={handleConfirmImport}
            onNotify={notify}
          />
        </Suspense>
      )}
    </>
  );
}
