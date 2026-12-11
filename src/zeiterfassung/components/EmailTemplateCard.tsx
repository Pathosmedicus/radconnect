import React, { useEffect, useState } from 'react';
import { Check, Copy, Mail, Send } from 'lucide-react';
import type { EmailHistoryItem, EmailTemplate, ShiftEntry, UserProfile } from '../types';
import { downloadTimesheetPDF } from '../services/pdfService';

interface EmailTemplateCardProps {
  currentYearMonth: string;
  userProfile: UserProfile;
  shifts: ShiftEntry[];
  template: EmailTemplate;
  history: EmailHistoryItem[];
  onSaveTemplate: (tpl: EmailTemplate) => void;
  onMarkSent: (yearMonth: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export const EmailTemplateCard: React.FC<EmailTemplateCardProps> = ({
  currentYearMonth,
  userProfile,
  shifts,
  template,
  history,
  onSaveTemplate,
  onMarkSent,
  onNotify,
}) => {
  const [tpl, setTpl] = useState<EmailTemplate>(template);
  useEffect(() => { setTpl(template); }, [template]);

  const [jStr, mStr] = currentYearMonth.split('-');
  const jahr = parseInt(jStr, 10);
  const monat = parseInt(mStr, 10);
  const monatName = MONTHS[monat - 1] ?? '';

  const fill = (text: string) =>
    text
      .replace(/{MONAT}/g, monatName)
      .replace(/{JAHR}/g, String(jahr))
      .replace(/{VORNAME}/g, userProfile.vorname || '')
      .replace(/{NAME}/g, userProfile.name || '')
      .replace(/{PERSONALNUMMER}/g, userProfile.personalnummer || '');

  const renderedSubject = fill(tpl.subject);
  const renderedBody = fill(tpl.body);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveTemplate(tpl);
    onNotify('E-Mail-Vorlage gespeichert.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`Betreff: ${renderedSubject}\n\n${renderedBody}`);
      onNotify('E-Mail-Text kopiert.');
    } catch {
      onNotify('Kopieren fehlgeschlagen.', 'err');
    }
  };

  const handleDownloadAndMail = () => {
    downloadTimesheetPDF(jahr, monat, shifts, userProfile);
    onSaveTemplate(tpl);
    onMarkSent(currentYearMonth);
    onNotify('PDF heruntergeladen – E-Mail-Programm wird geöffnet.');
    setTimeout(() => {
      window.location.href = `mailto:${encodeURIComponent(tpl.recipient)}?subject=${encodeURIComponent(renderedSubject)}&body=${encodeURIComponent(renderedBody)}`;
    }, 500);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <form onSubmit={handleSave} className="card space-y-3 p-5 lg:col-span-3">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
          <Mail size={16} className="text-brand-600 dark:text-brand-400" />
          <span>E-Mail-Vorlage für Stundenzettel</span>
        </div>
        <div>
          <label className="label" htmlFor="em-rec">Empfänger (Personalabteilung / Koordination)</label>
          <input id="em-rec" type="email" className="input" value={tpl.recipient} onChange={(e) => setTpl({ ...tpl, recipient: e.target.value })} placeholder="abrechnung@klinik.de" />
        </div>
        <div>
          <label className="label" htmlFor="em-sub">Betreff</label>
          <input id="em-sub" className="input" value={tpl.subject} onChange={(e) => setTpl({ ...tpl, subject: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="em-body">Nachricht</label>
          <textarea id="em-body" className="input min-h-[150px]" value={tpl.body} onChange={(e) => setTpl({ ...tpl, body: e.target.value })} />
          <p className="mt-1 text-xs text-slate-400">
            Platzhalter: {'{MONAT}'}, {'{JAHR}'}, {'{VORNAME}'}, {'{NAME}'}, {'{PERSONALNUMMER}'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-ghost">Vorlage speichern</button>
          <button type="button" onClick={handleCopy} className="btn btn-ghost"><Copy size={14} /> Text kopieren</button>
          <button type="button" onClick={handleDownloadAndMail} className="btn btn-primary"><Send size={14} /> PDF laden &amp; E-Mail öffnen</button>
        </div>
      </form>

      <div className="space-y-4 lg:col-span-2">
        <div className="card p-5 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Vorschau ({monatName} {jahr})</div>
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{renderedSubject}</div>
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">{renderedBody}</pre>
          <button
            type="button"
            onClick={() => { onMarkSent(currentYearMonth); onNotify(`${monatName} ${jahr} als eingereicht markiert.`); }}
            className="btn btn-ghost btn-sm w-full"
          >
            <Check size={14} /> Als eingereicht markieren
          </button>
        </div>

        <div className="card p-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Eingereichte Monate</div>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">Noch keine Einreichung protokolliert.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {history.map((h) => (
                <li key={h.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-800/60">
                  <b className="text-slate-800 dark:text-slate-200">{h.zielMonat}</b>
                  <span className="text-slate-500 dark:text-slate-400">{h.datumGesendet}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
