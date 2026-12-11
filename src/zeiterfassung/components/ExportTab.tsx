import React, { useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet, FileText, Mail, Printer, TrendingUp } from 'lucide-react';
import type { EmailTemplate, SalaryConfig, ShiftEntry, UserProfile } from '../types';
import { downloadTimesheetPDF } from '../services/pdfService';
import { exportSalaryReportExcel, exportTimesheetExcel } from '../services/excelService';
import { berechneMinuten } from '../services/salaryEngine';
import { shiftsToCsv, shiftsToIcs } from '../services/shiftUtils';

interface ExportTabProps {
  currentYearMonth: string;
  userProfile: UserProfile;
  shifts: ShiftEntry[];
  salaryConfig: SalaryConfig;
  emailTemplate: EmailTemplate;
  onMarkSent: (yearMonth: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ExportTab: React.FC<ExportTabProps> = ({
  currentYearMonth,
  userProfile,
  shifts,
  salaryConfig,
  emailTemplate,
  onMarkSent,
  onNotify,
}) => {
  const [jStr, mStr] = currentYearMonth.split('-');
  const jahr = parseInt(jStr, 10);
  const monat = parseInt(mStr, 10);
  const monatName = MONTHS[monat - 1] ?? '';
  const [busy, setBusy] = useState<string | null>(null);

  const handlePdf = () => {
    try {
      setBusy('pdf');
      const file = downloadTimesheetPDF(jahr, monat, shifts, userProfile);
      onNotify(`${file} heruntergeladen.`);
    } catch (e) {
      onNotify(`Fehler beim PDF-Export: ${e instanceof Error ? e.message : ''}`, 'err');
    } finally {
      setBusy(null);
    }
  };

  const handleExcel = async () => {
    try {
      setBusy('excel');
      await exportTimesheetExcel(jahr, monat, shifts, userProfile);
      onNotify('Excel-Stundenzettel (.xlsx) heruntergeladen.');
    } catch (e) {
      onNotify(`Fehler beim Excel-Export: ${e instanceof Error ? e.message : ''}`, 'err');
    } finally {
      setBusy(null);
    }
  };

  const handleYearExcel = async () => {
    try {
      setBusy('year');
      await exportSalaryReportExcel(jahr, shifts, salaryConfig);
      onNotify(`Jahres-Gehaltsabgleich ${jahr} (.xlsx) heruntergeladen.`);
    } catch (e) {
      onNotify(`Fehler beim Jahresabgleich: ${e instanceof Error ? e.message : ''}`, 'err');
    } finally {
      setBusy(null);
    }
  };

  const handleCsv = () => {
    if (!shifts.some((s) => s.datum.startsWith(currentYearMonth) && s.nettoStunden > 0)) {
      onNotify(`Keine Dienste im ${monatName} ${jahr} vorhanden.`, 'err');
      return;
    }
    downloadTextFile(`Stundenzettel_${currentYearMonth}.csv`, shiftsToCsv(shifts, currentYearMonth), 'text/csv');
    onNotify('CSV-Stundenzettel heruntergeladen.');
  };

  const handleIcs = () => {
    if (!shifts.some((s) => s.nettoStunden > 0)) {
      onNotify('Keine Dienste für den Kalender-Export vorhanden.', 'err');
      return;
    }
    downloadTextFile('Dienstplan.ics', shiftsToIcs(shifts), 'text/calendar');
    onNotify('Kalenderdatei (.ics) heruntergeladen.');
  };

  const handleMail = () => {
    downloadTimesheetPDF(jahr, monat, shifts, userProfile);
    onMarkSent(currentYearMonth);
    const fill = (t: string) =>
      t
        .replace(/{MONAT}/g, monatName)
        .replace(/{JAHR}/g, String(jahr))
        .replace(/{VORNAME}/g, userProfile.vorname || '')
        .replace(/{NAME}/g, userProfile.name || '')
        .replace(/{PERSONALNUMMER}/g, userProfile.personalnummer || '');
    onNotify('PDF heruntergeladen – E-Mail-Programm öffnet sich.');
    setTimeout(() => {
      window.location.href = `mailto:${encodeURIComponent(emailTemplate.recipient)}?subject=${encodeURIComponent(fill(emailTemplate.subject))}&body=${encodeURIComponent(fill(emailTemplate.body))}`;
    }, 500);
  };

  // Offizielle Stundenzettel-Vorschau
  const daysInMonth = new Date(jahr, monat, 0).getDate();
  const shiftMap = new Map(shifts.map((s) => [s.datum, s]));
  let sumMin = 0;
  let sumDec = 0;

  const previewRows = Array.from({ length: daysInMonth }, (_, i) => {
    const tag = i + 1;
    const tagStr = String(tag).padStart(2, '0');
    const monatStr = String(monat).padStart(2, '0');
    const jahrKurz = String(jahr).slice(-2);
    const anzeigeDatum = `${tagStr}.${monatStr}.${jahrKurz}`;
    const eintrag = shiftMap.get(`${jahr}-${monatStr}-${tagStr}`);

    let arbeitszeitHHMM = '0:00';
    let dezimalStr = '0,00';
    let pauseHHMM = '';

    if (eintrag && (eintrag.kommen || eintrag.nettoStunden > 0)) {
      const netM = berechneMinuten(eintrag.kommen, eintrag.gehen, eintrag.pauseMinuten);
      const usedM = netM > 0 ? netM : Math.round(eintrag.nettoStunden * 60);
      sumMin += usedM;
      sumDec += eintrag.nettoStunden;
      arbeitszeitHHMM = `${Math.floor(usedM / 60)}:${String(usedM % 60).padStart(2, '0')}`;
      dezimalStr = eintrag.nettoStunden.toFixed(2).replace('.', ',');
      if (eintrag.pauseMinuten > 0) {
        pauseHHMM = `${String(Math.floor(eintrag.pauseMinuten / 60)).padStart(2, '0')}:${String(eintrag.pauseMinuten % 60).padStart(2, '0')}`;
      }
    }
    return { anzeigeDatum, eintrag, arbeitszeitHHMM, dezimalStr, pauseHHMM };
  });

  const abt =
    userProfile.abteilung && userProfile.abteilung !== 'Radiologie' && userProfile.abteilung !== 'Radiologie & Nuklearmedizin'
      ? userProfile.abteilung
      : 'Universitätsinstitut für Radiologie, Neuroradiologie und Nuklearmedizin';
  const klinik =
    userProfile.klinik && userProfile.klinik !== 'Klinikum' && userProfile.klinik !== 'Universitätsklinikum'
      ? userProfile.klinik
      : 'Mühlenkreiskliniken Minden';

  return (
    <div className="space-y-5">
      <div className="card print:hidden p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100">Offizielle Exporte ({monatName} {jahr})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">1:1 Stundenzettel für Klinik-Personalabteilung, Kalender und Steuerunterlagen.</p>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <button type="button" onClick={handlePdf} disabled={busy !== null} className="btn btn-primary">
            <FileText size={15} /> Vektor-PDF herunterladen
          </button>
          <button type="button" onClick={handleExcel} disabled={busy !== null} className="btn btn-ghost">
            <FileSpreadsheet size={15} /> Excel-Stundenzettel (.xlsx)
          </button>
          <button type="button" onClick={handleYearExcel} disabled={busy !== null} className="btn btn-ghost">
            <TrendingUp size={15} /> Jahresabgleich {jahr} (.xlsx)
          </button>
          <button type="button" onClick={handleCsv} className="btn btn-ghost">
            <Download size={15} /> CSV-Export
          </button>
          <button type="button" onClick={handleIcs} className="btn btn-ghost">
            <CalendarDays size={15} /> Kalender (.ics)
          </button>
          <button type="button" onClick={() => window.print()} className="btn btn-ghost">
            <Printer size={15} /> Drucken / Browser-PDF
          </button>
        </div>

        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <button type="button" onClick={handleMail} className="btn btn-ghost btn-sm">
            <Mail size={14} /> PDF laden &amp; direkt per E-Mail senden
          </button>
        </div>
      </div>

      {/* Offizielle A4-Druckvorschau (immer helles Papierlayout für 1:1 Drucktreue) */}
      <div className="card print-sheet p-5">
        <div className="print:hidden mb-3 flex items-center justify-between">
          <span className="font-bold text-slate-900 dark:text-slate-100">Stundenzettel-Vorschau (A4)</span>
          <span className="badge bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300">{klinik}</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white p-5 text-xs text-slate-900 print:border-0 print:p-0">
          <div className="mb-3 space-y-1">
            <div className="flex gap-2">
              <span className="w-32 font-semibold">Name:</span>
              <span className="font-bold underline">{`${userProfile.vorname} ${userProfile.name}`.trim() || '—'}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-32 font-semibold">Personalnummer:</span>
              <span className="font-bold underline">{userProfile.personalnummer || '—'}</span>
            </div>
            <div className="pt-1 text-center text-[11px] font-medium text-slate-600">
              {abt} · {klinik}
            </div>
          </div>

          <div className="border border-black">
            <div className="border-b border-black bg-slate-50 py-1.5 text-center text-sm font-bold">
              Stundenübersichtstabelle – {monatName} {jahr}
            </div>
            <table className="w-full border-collapse text-center text-[11px]">
              <thead>
                <tr className="border-b border-black bg-slate-50 font-semibold">
                  <th className="w-20 border-r border-black p-1" />
                  <th className="w-10 border-r border-black p-1" />
                  <th className="w-16 border-r border-black p-1" />
                  <th className="w-10 border-r border-black p-1" />
                  <th className="w-16 border-r border-black p-1" />
                  <th className="w-16 border-r border-black p-1">Pause</th>
                  <th className="w-24 border-r border-black p-1">Geleistete Stunden</th>
                  <th className="w-24 p-1">Stunden in Zahl</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={r.anzeigeDatum} className="border-b border-black/30">
                    <td className="border-r border-black p-0.5 font-medium">{r.anzeigeDatum}</td>
                    {i === 0 && (
                      <td rowSpan={daysInMonth} className="border-r border-black bg-slate-50 p-1 align-middle font-medium">Von</td>
                    )}
                    <td className={`border-r border-black p-0.5 font-bold ${r.eintrag?.kommen ? 'bg-[#92D050]' : ''}`}>
                      {r.eintrag?.kommen || ''}
                    </td>
                    {i === 0 && (
                      <td rowSpan={daysInMonth} className="border-r border-black bg-slate-50 p-1 align-middle font-medium">Bis</td>
                    )}
                    <td className={`border-r border-black p-0.5 font-bold ${r.eintrag?.gehen ? 'bg-[#92D050]' : ''}`}>
                      {r.eintrag?.gehen || ''}
                    </td>
                    <td className={`border-r border-black p-0.5 font-bold ${r.pauseHHMM ? 'bg-rose-500 text-white' : ''}`}>
                      {r.pauseHHMM}
                    </td>
                    <td className={`border-r border-black p-0.5 font-bold ${r.eintrag?.nettoStunden ? 'bg-[#92D050]' : ''}`}>
                      {r.arbeitszeitHHMM}
                    </td>
                    <td className={`p-0.5 font-bold ${r.eintrag?.nettoStunden ? 'bg-[#92D050]' : ''}`}>
                      {r.dezimalStr}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={8} className="h-1.5 border-y border-black bg-black" />
                </tr>
                <tr className="border-b border-black bg-slate-50 font-bold">
                  <td colSpan={6} className="border-r border-black p-1.5 text-center">Gesamt</td>
                  <td className="border-r border-black bg-[#92D050] p-1.5">{Math.floor(sumMin / 60)}:{String(sumMin % 60).padStart(2, '0')}</td>
                  <td className="bg-[#92D050] p-1.5">{sumDec.toFixed(2).replace('.', ',')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-8 flex justify-between pt-4">
            <div className="w-5/12">
              <div className="mb-1 h-6 border-b border-black" />
              <span className="text-xs font-bold">Datum und Ort</span>
            </div>
            <div className="w-5/12">
              <div className="mb-1 h-6 border-b border-black" />
              <span className="text-xs font-bold">Unterschrift</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
