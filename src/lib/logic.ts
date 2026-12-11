import { STATUS_LABEL, type Absence, type Assignment, type DB, type Profile, type Project, type ProjectComment } from '../types';

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const iso = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const todayIso = () => iso(new Date());
export const addDays = (dateIso: string, n: number) => {
  const d = new Date(dateIso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
export const fmtDate = (s: string) =>
  new Date(s + 'T12:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const nameOf = (p?: Profile | null) => (p ? p.full_name || p.username : 'Unbekannt');

// ---- Kapazität ----------------------------------------------------------------

/** Spiegelt den DB-Trigger: freie Stunden = Vertrag − Σ Kontingent aktiver Zuweisungen. */
export function recalcFree(profiles: Profile[], assignments: Assignment[]): Profile[] {
  return profiles.map((p) => {
    if (p.role !== 'shk') return p;
    const used = assignments
      .filter((a) => a.shk_id === p.id && a.status === 'aktiv')
      .reduce((s, a) => s + a.hours_month, 0);
    return { ...p, free_hours: Math.max(0, p.contract_hours - used) };
  });
}

const BLOCK_THRESHOLD = 50; // < 50 % verfügbar gilt als "blockiert"

export const isBlocking = (a: Absence) => a.available_pct < BLOCK_THRESHOLD;
const overlaps = (a: Absence, from: string, to: string) => a.start_date <= to && a.end_date >= from;

export function blockedIn(db: DB, shkId: string, from: string, to: string): Absence[] {
  return db.absences.filter((a) => a.shk_id === shkId && isBlocking(a) && overlaps(a, from, to));
}

export function blockedNow(db: DB, shkId: string): Absence | undefined {
  const t = todayIso();
  return blockedIn(db, shkId, t, t)[0];
}

export type Ampel = 'gruen' | 'gelb' | 'rot';

export function ampel(db: DB, p: Profile): { level: Ampel; label: string } {
  if (blockedNow(db, p.id)) return { level: 'rot', label: 'Aktuell nicht verfügbar' };
  if (p.free_hours >= 10) return { level: 'gruen', label: 'Gut verfügbar' };
  if (p.free_hours >= 4) return { level: 'gelb', label: 'Begrenzt verfügbar' };
  return { level: 'rot', label: 'Ausgelastet' };
}

export interface Warning {
  level: 'none' | 'yellow' | 'red';
  message: string;
  share: number;
  blocked: Profile[];
}

/** Konflikt-Warnung für eine Deadline (Fenster: 21 Tage vor Deadline bis Deadline). */
export function deadlineWarning(db: DB, deadline: string, shkId?: string): Warning {
  const none: Warning = { level: 'none', message: '', share: 0, blocked: [] };
  if (!deadline) return none;
  const t = todayIso();
  if (deadline < t) return none;
  const from = addDays(deadline, -21) < t ? t : addDays(deadline, -21);
  const shks = db.profiles.filter((p) => p.role === 'shk');
  if (shks.length === 0) return none;

  if (shkId) {
    const p = shks.find((s) => s.id === shkId);
    if (p && blockedIn(db, p.id, from, deadline).length > 0)
      return {
        level: 'red',
        share: 1,
        blocked: [p],
        message: `Achtung: ${nameOf(p)} ist im Zielzeitraum blockiert (Klausuren/Urlaub) – Kapazität eingeschränkt!`,
      };
    return none;
  }
  const blocked = shks.filter((s) => blockedIn(db, s.id, from, deadline).length > 0);
  const share = blocked.length / shks.length;
  const pct = Math.round(share * 100);
  if (share > 0.4)
    return {
      level: 'red', share, blocked,
      message: `Achtung: Hohe Klausurendichte im Zielzeitraum – Kapazität eingeschränkt! ${pct} % der SHKs (${blocked.length} von ${shks.length}) sind blockiert.`,
    };
  if (share >= 0.25)
    return {
      level: 'yellow', share, blocked,
      message: `Hinweis: Im Zielzeitraum sind ${pct} % der SHKs teilweise blockiert (Klausuren/Urlaub).`,
    };
  return none;
}

// ---- Matching -----------------------------------------------------------------

export interface Match {
  shk: Profile;
  score: number;
  hits: string[];
  blocked: boolean;
  free: number;
}

export function matchSuggestions(db: DB, project: Project): Match[] {
  const from = todayIso();
  return db.profiles
    .filter((p) => p.role === 'shk')
    .map((shk) => {
      const hits = project.skills.filter((s) => shk.skills.includes(s));
      const skillScore = project.skills.length ? hits.length / project.skills.length : 0.5;
      const capScore = Math.min(1, shk.free_hours / 12);
      const blocked = blockedIn(db, shk.id, from, project.deadline).length > 0;
      const score = Math.round((skillScore * 60 + capScore * 40) * (blocked ? 0.5 : 1));
      return { shk, score, hits, blocked, free: shk.free_hours };
    })
    .filter((m) => m.free > 0)
    .sort((a, b) => b.score - a.score);
}

// ---- Meilenstein / Zeitplan -------------------------------------------------------

export function milestoneInfo(p: Project) {
  const ratio = p.milestone_target > 0 ? Math.min(1, p.milestone_current / p.milestone_target) : 0;
  const total = Math.max(1, daysBetween(p.created_at.slice(0, 10), p.deadline));
  const elapsed = Math.min(total, Math.max(0, daysBetween(p.created_at.slice(0, 10), todayIso())));
  const expected = elapsed / total;
  let state: 'done' | 'ok' | 'late' | 'risk' = 'ok';
  if (ratio >= 1) state = 'done';
  else if (ratio < expected - 0.25) state = 'risk';
  else if (ratio < expected - 0.1) state = 'late';
  return { ratio, expected, state };
}

export const scheduleLabel = {
  done: 'Ziel erreicht',
  ok: 'Im Zeitplan',
  late: 'Leichter Verzug',
  risk: 'Gefährdet',
} as const;

export function projectDeadlineStatus(p: Project) {
  const daysLeft = daysBetween(todayIso(), p.deadline);
  const milestone = p.milestone_target > 0 ? milestoneInfo(p) : null;
  const activeLike = p.status !== 'abgeschlossen' && p.status !== 'abgelehnt';
  const overdue = activeLike && daysLeft < 0;
  const dueSoon = activeLike && daysLeft >= 0 && daysLeft <= 7;
  const behindSchedule =
    (p.status === 'aktiv' || p.status === 'review') &&
    milestone !== null &&
    (milestone.state === 'risk' || milestone.state === 'late');
  const isCritical = overdue || dueSoon || behindSchedule;
  return { daysLeft, overdue, dueSoon, behindSchedule, isCritical, milestone };
}

export function getUnansweredQuestions(projects: Project[]): { project: Project; comment: ProjectComment }[] {
  const result: { project: Project; comment: ProjectComment }[] = [];
  for (const project of projects) {
    if (project.status === 'abgelehnt' || project.status === 'abgeschlossen') continue;
    const comments = project.comments ?? [];
    let lastQIdx = -1;
    for (let i = comments.length - 1; i >= 0; i--) {
      if (comments[i].kind === 'question' && comments[i].author_role === 'shk') {
        lastQIdx = i;
        break;
      }
    }
    if (lastQIdx < 0) continue;
    const hasReplyAfter = comments
      .slice(lastQIdx + 1)
      .some((c) => c.author_role === 'arzt' || c.author_role === 'admin');
    if (!hasReplyAfter) {
      result.push({ project, comment: comments[lastQIdx] });
    }
  }
  return result;
}

// ---- CSV & Bericht-Export ----------------------------------------------------------

function downloadCsv(rows: string[][], filename: string) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportHoursCsv(db: DB) {
  const rows: string[][] = [
    ['SHK', 'Benutzername', 'Projekt', 'Arzt', 'Kontingent Std./Monat', 'Geleistet gesamt (Std.)', 'Vertragsstunden/Monat'],
  ];
  db.assignments
    .filter((a) => a.status === 'aktiv')
    .forEach((a) => {
      const shk = db.profiles.find((p) => p.id === a.shk_id);
      const pr = db.projects.find((p) => p.id === a.project_id);
      const arzt = db.profiles.find((p) => p.id === pr?.owner_id);
      rows.push([
        nameOf(shk), shk?.username ?? '', pr?.title ?? '', nameOf(arzt),
        String(a.hours_month), String(a.hours_total).replace('.', ','), String(shk?.contract_hours ?? 0),
      ]);
    });
  downloadCsv(rows, `radconnect_stunden_${todayIso().slice(0, 7)}.csv`);
}

export function exportProjectCsv(db: DB, project: Project, includeShkDetails = true) {
  const owner = db.profiles.find((p) => p.id === project.owner_id);
  const assigns = db.assignments.filter((a) => a.project_id === project.id);
  const activeAssigns = assigns.filter((a) => a.status === 'aktiv');
  const totalContingent = activeAssigns.reduce((s, a) => s + a.hours_month, 0);
  const totalLogged = activeAssigns.reduce((s, a) => s + a.hours_total, 0);
  const msText = project.milestone_target > 0
    ? `${project.milestone_current} / ${project.milestone_target} ${project.milestone_unit}`
    : 'Keine Meilensteine';
  const schedText = project.milestone_target > 0 ? scheduleLabel[milestoneInfo(project).state] : '—';
  const assignStatusLabel = (s: Assignment['status']) =>
    s === 'aktiv' ? 'Zugewiesen' : s === 'beworben' ? 'Bewerbung' : 'Abgelehnt';

  const rows: string[][] = [
    ['Feld', 'Wert'],
    ['Titel', project.title],
    ['Status', STATUS_LABEL[project.status]],
    ['Priorität', project.priority ?? 'Mittel'],
    ['Projektleitung', nameOf(owner)],
    ['Ansprechperson', project.technicalContactName || nameOf(owner)],
    ['DECT / Telefon', project.technicalContactPhone || owner?.phone || '—'],
    ['Deadline', fmtDate(project.deadline)],
    ['Erstellt am', fmtDate(project.created_at.slice(0, 10))],
    ['Geschätztes Budget (Std.)', String(project.estimated_hours)],
    ...(includeShkDetails ? [['Kontingent Std./Monat', String(totalContingent)]] : []),
    ['Geleistet gesamt (Std.)', String(totalLogged).replace('.', ',')],
    ['Meilenstein', msText],
    ['Zeitplan-Status', schedText],
    [],
    ...(includeShkDetails
      ? [
          ['SHK', 'Benutzername', 'Status', 'Kontingent Std./Monat', 'Geleistet gesamt (Std.)'],
          ...assigns.map((a) => {
            const s = db.profiles.find((p) => p.id === a.shk_id);
            return [
              nameOf(s),
              s?.username ?? '',
              assignStatusLabel(a.status),
              String(a.hours_month),
              String(a.hours_total).replace('.', ','),
            ];
          }),
        ]
      : [
          ['Zugewiesene SHK', 'Status'],
          ...activeAssigns.map((a) => {
            const s = db.profiles.find((p) => p.id === a.shk_id);
            return [nameOf(s), 'Zugewiesen'];
          }),
        ]),
  ];
  const slug = project.title.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '_').replace(/^_|_$/g, '').slice(0, 40) || 'projekt';
  downloadCsv(rows, `radconnect_projekt_${slug}_${todayIso()}.csv`);
}

export function exportArztProjectsCsv(db: DB, ownerId: string) {
  const projects = db.projects.filter((p) => p.owner_id === ownerId);
  const rows: string[][] = [
    ['Projekt', 'Status', 'Priorität', 'Deadline', 'Verbleibende Tage', 'Meilenstein', 'Zeitplan', 'Geleistet gesamt (Std.)', 'Budget (Std.)'],
  ];
  projects.forEach((p) => {
    const activeAssigns = db.assignments.filter((a) => a.project_id === p.id && a.status === 'aktiv');
    const logged = activeAssigns.reduce((s, a) => s + a.hours_total, 0);
    const ds = projectDeadlineStatus(p);
    const msText = p.milestone_target > 0 ? `${p.milestone_current} / ${p.milestone_target} ${p.milestone_unit}` : '—';
    const schedText = ds.milestone ? scheduleLabel[ds.milestone.state] : '—';
    rows.push([
      p.title,
      STATUS_LABEL[p.status],
      p.priority ?? 'Mittel',
      fmtDate(p.deadline),
      String(ds.daysLeft),
      msText,
      schedText,
      String(logged).replace('.', ','),
      String(p.estimated_hours),
    ]);
  });
  downloadCsv(rows, `radconnect_meine_projekte_${todayIso()}.csv`);
}

const escHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function printProjectReport(db: DB, project: Project, includeShkDetails = true): boolean {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return false;

  const owner = db.profiles.find((p) => p.id === project.owner_id);
  const assigns = db.assignments.filter((a) => a.project_id === project.id);
  const activeAssigns = assigns.filter((a) => a.status === 'aktiv');
  const totalContingent = activeAssigns.reduce((s, a) => s + a.hours_month, 0);
  const totalLogged = activeAssigns.reduce((s, a) => s + a.hours_total, 0);
  const ms = project.milestone_target > 0 ? milestoneInfo(project) : null;
  const assignStatusLabel = (s: Assignment['status']) =>
    s === 'aktiv' ? 'Zugewiesen' : s === 'beworben' ? 'Bewerbung' : 'Abgelehnt';
  const comments = (project.comments ?? []).slice(-10);

  const assignRows = includeShkDetails
    ? assigns.length
      ? assigns.map((a) => {
          const s = db.profiles.find((p) => p.id === a.shk_id);
          return `<tr>
            <td>${escHtml(nameOf(s))} <span class="muted">@${escHtml(s?.username ?? '')}</span></td>
            <td>${escHtml(assignStatusLabel(a.status))}</td>
            <td class="num">${a.hours_month} Std.</td>
            <td class="num">${a.hours_total} Std.</td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="4" class="muted">Keine SHK-Zuweisungen vorhanden.</td></tr>'
    : activeAssigns.length
      ? activeAssigns.map((a) => {
          const s = db.profiles.find((p) => p.id === a.shk_id);
          return `<tr><td>${escHtml(nameOf(s))}</td><td>Zugewiesen</td></tr>`;
        }).join('')
      : '<tr><td colspan="2" class="muted">Noch keine SHK zugewiesen.</td></tr>';

  const commentRows = comments.length
    ? comments.map((c) => `<li><b>${escHtml(c.author_name)}</b> <span class="muted">(${fmtDate(c.created_at.slice(0, 10))})</span>: ${escHtml(c.text)}</li>`).join('')
    : '<li class="muted">Keine Kommentare vorhanden.</li>';

  const html = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <title>Projektbericht – ${escHtml(project.title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 0; padding: 24px; line-height: 1.45; }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 16px; }
    .btn { background: #0f766e; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer; }
    .header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .brand { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #0f766e; }
    h1 { margin: 4px 0 0; font-size: 22px; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .05em; color: #475569; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .muted { color: #64748b; font-size: 12px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; font-size: 13px; }
    .cards { display: grid; grid-template-columns: repeat(${includeShkDetails ? 3 : 2}, minmax(0, 1fr)); gap: 10px; margin-top: 8px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
    .card .lbl { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .card .val { font-size: 18px; font-weight: 800; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 6px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; }
    th { font-size: 11px; text-transform: uppercase; color: #64748b; background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .tag { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 999px; padding: 2px 9px; font-size: 12px; }
    ul { margin: 6px 0; padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 4px; }
    @media print { .toolbar { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn" onclick="window.print()">Als PDF drucken / speichern</button>
  </div>
  <div class="header">
    <div>
      <div class="brand">RadConnect · Radiologie Forschungsbericht</div>
      <h1>${escHtml(project.title)}</h1>
    </div>
    <div class="muted">Export: ${escHtml(fmtDate(todayIso()))}</div>
  </div>

  <div class="grid">
    <div><b>Status:</b> ${escHtml(STATUS_LABEL[project.status])}</div>
    <div><b>Priorität:</b> ${escHtml(project.priority ?? 'Mittel')}</div>
    <div><b>Projektleitung:</b> ${escHtml(nameOf(owner))}</div>
    <div><b>Deadline:</b> ${escHtml(fmtDate(project.deadline))}</div>
    <div><b>Ansprechperson:</b> ${escHtml(project.technicalContactName || nameOf(owner))}</div>
    <div><b>DECT / Telefon:</b> ${escHtml(project.technicalContactPhone || owner?.phone || '—')}</div>
  </div>

  ${project.description ? `<h2>Beschreibung</h2><p style="font-size:13px;white-space:pre-line">${escHtml(project.description)}</p>` : ''}

  <h2>Stunden &amp; Meilensteine</h2>
  <div class="cards">
    ${includeShkDetails ? `<div class="card"><div class="lbl">Kontingent / Monat</div><div class="val">${totalContingent} Std.</div></div>` : ''}
    <div class="card"><div class="lbl">Geleistet Gesamt</div><div class="val">${totalLogged} Std.</div></div>
    <div class="card"><div class="lbl">Budget / Geschätzt</div><div class="val">${project.estimated_hours} Std.</div></div>
  </div>
  ${ms ? `<p style="font-size:13px;margin-top:10px"><b>Meilenstein:</b> ${project.milestone_current} / ${project.milestone_target} ${escHtml(project.milestone_unit)} (${Math.round(ms.ratio * 100)} %) · <b>Zeitplan:</b> ${escHtml(scheduleLabel[ms.state])}</p>` : ''}

  <h2>${includeShkDetails ? 'Beteiligte SHKs &amp; Einzelstunden' : 'Zugewiesenes Team'}</h2>
  <table>
    <thead>${includeShkDetails ? '<tr><th>SHK</th><th>Status</th><th class="num">Kontingent / Monat</th><th class="num">Geleistet Gesamt</th></tr>' : '<tr><th>SHK</th><th>Status</th></tr>'}</thead>
    <tbody>${assignRows}</tbody>
  </table>

  ${project.skills.length ? `<h2>Benötigte Skills</h2><div class="tags">${project.skills.map((s) => `<span class="tag">${escHtml(s)}</span>`).join('')}</div>` : ''}

  <h2>Letzte Updates &amp; Kommentare</h2>
  <ul>${commentRows}</ul>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
  return true;
}
