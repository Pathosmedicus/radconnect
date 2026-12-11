import {
  type AppBackup,
  type EmailHistoryItem,
  type EmailTemplate,
  type MonthPayoutOverride,
  type PresetShift,
  type ResolvedClaimStatus,
  type SalaryConfig,
  type ShiftEntry,
  type UserProfile,
} from '../types';

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: '',
  vorname: '',
  personalnummer: '',
  abteilung: 'Universitätsinstitut für Radiologie, Neuroradiologie und Nuklearmedizin',
  klinik: 'Mühlenkreiskliniken Minden',
};

export const DEFAULT_PRESETS: PresetShift[] = [
  {
    id: 'fruh',
    name: 'Frühdienst',
    icon: '☀️',
    kommen: '07:30',
    gehen: '16:00',
    pauseMinuten: 30,
    description: '07:30 – 16:00 (8,0 h)',
  },
  {
    id: 'spat',
    name: 'Spätdienst',
    icon: '🌙',
    kommen: '13:30',
    gehen: '22:00',
    pauseMinuten: 30,
    description: '13:30 – 22:00 (8,0 h)',
  },
  {
    id: 'kurz',
    name: 'Kurzdienst',
    icon: '⚡',
    kommen: '08:00',
    gehen: '14:00',
    pauseMinuten: 0,
    description: '08:00 – 14:00 (6,0 h)',
  },
  {
    id: 'nacht',
    name: 'Nachtdienst',
    icon: '🦉',
    kommen: '20:00',
    gehen: '08:00',
    pauseMinuten: 60,
    description: '20:00 – 08:00 (11,0 h)',
  },
  {
    id: 'ruf',
    name: 'Rufbereitschaft',
    icon: '📞',
    kommen: '16:00',
    gehen: '20:00',
    pauseMinuten: 0,
    description: '16:00 – 20:00 (4,0 h)',
  },
];

export const DEFAULT_SALARY_CONFIG: SalaryConfig = {
  baseOld: 17.16,
  baseMid: 17.64,
  baseNew: 18.90,
  baseHours: 5.00,
  vblPercent: 1.81,
  minijobLimit: 603,
  annualLimit: 7230,
  sunRateOld: 4.67,
  sunRateNew: 4.80,
  satRate: 0.64,
  nightRate: 3.74,
  cutoffYear: 2026,
  cutoffMonth: 8,
  sunPercent: 27.21,
  satPercent: 3.73,
};

export const DEFAULT_EMAIL_TEMPLATE: EmailTemplate = {
  recipient: '',
  subject: 'Stundenübersicht {MONAT} {JAHR} – {VORNAME} {NAME}',
  body:
    'Sehr geehrte Damen und Herren,\n\n' +
    'anbei sende ich Ihnen meine Stundenübersicht für den Monat {MONAT} {JAHR}.\n' +
    'Personalnummer: {PERSONALNUMMER}\n\n' +
    'Mit freundlichen Grüßen\n{VORNAME} {NAME}',
};

export interface StampState {
  startIso: string;
  pauseMinuten: number;
}

const key = (actorId: string, name: string) => `rc_zeit_${actorId}_${name}`;

function readJson<T>(storageKey: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(storageKey: string, value: T): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // ignore storage quota issues
  }
}

export function deduplicateShifts(shifts: ShiftEntry[]): ShiftEntry[] {
  const map = new Map<string, ShiftEntry>();
  for (const s of shifts) {
    if (!s || !s.datum) continue;
    const prev = map.get(s.datum);
    if (!prev || (s.updatedAt ?? '') >= (prev.updatedAt ?? '')) {
      map.set(s.datum, s);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.datum.localeCompare(b.datum));
}

export function determineInitialMonth(shifts: ShiftEntry[]): string {
  const now = new Date();
  const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (shifts.some((s) => s.datum.startsWith(cur))) return cur;
  if (shifts.length > 0) {
    const sorted = [...shifts].sort((a, b) => b.datum.localeCompare(a.datum));
    return sorted[0].datum.slice(0, 7);
  }
  return cur;
}

export const zeitStorage = {
  getShifts(actorId: string): ShiftEntry[] {
    return deduplicateShifts(readJson<ShiftEntry[]>(key(actorId, 'shifts'), []));
  },

  saveShifts(actorId: string, shifts: ShiftEntry[]): ShiftEntry[] {
    const clean = deduplicateShifts(shifts);
    writeJson(key(actorId, 'shifts'), clean);
    return clean;
  },

  upsertShift(actorId: string, shift: ShiftEntry): ShiftEntry[] {
    const cur = this.getShifts(actorId);
    const stamped: ShiftEntry = {
      ...shift,
      id: shift.id ?? `${shift.datum}_${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    const next = cur.filter((s) => s.datum !== shift.datum);
    next.push(stamped);
    return this.saveShifts(actorId, next);
  },

  deleteShift(actorId: string, datum: string): ShiftEntry[] {
    const next = this.getShifts(actorId).filter((s) => s.datum !== datum);
    return this.saveShifts(actorId, next);
  },

  getProfile(actorId: string, fallbackFullName?: string | null): UserProfile {
    const saved = readJson<Partial<UserProfile> | null>(key(actorId, 'profile'), null);
    if (saved) return { ...DEFAULT_USER_PROFILE, ...saved };
    const parts = (fallbackFullName ?? '').trim().split(/\s+/).filter(Boolean);
    const vorname = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] ?? '';
    const name = parts.length > 1 ? parts[parts.length - 1] : '';
    return { ...DEFAULT_USER_PROFILE, vorname, name };
  },

  saveProfile(actorId: string, profile: UserProfile): void {
    writeJson(key(actorId, 'profile'), profile);
  },

  getPresets(actorId: string): PresetShift[] {
    const list = readJson<PresetShift[] | null>(key(actorId, 'presets'), null);
    return list && list.length > 0 ? list : DEFAULT_PRESETS;
  },

  savePresets(actorId: string, presets: PresetShift[]): void {
    writeJson(key(actorId, 'presets'), presets);
  },

  getSalaryConfig(actorId: string): SalaryConfig {
    const cfg = readJson<Partial<SalaryConfig> | null>(key(actorId, 'salary'), null);
    return cfg ? { ...DEFAULT_SALARY_CONFIG, ...cfg } : DEFAULT_SALARY_CONFIG;
  },

  saveSalaryConfig(actorId: string, config: SalaryConfig): void {
    writeJson(key(actorId, 'salary'), config);
  },

  getPayoutOverrides(actorId: string): Record<string, MonthPayoutOverride> {
    return readJson<Record<string, MonthPayoutOverride>>(key(actorId, 'overrides'), {});
  },

  savePayoutOverride(actorId: string, override: MonthPayoutOverride): Record<string, MonthPayoutOverride> {
    const cur = this.getPayoutOverrides(actorId);
    const next = {
      ...cur,
      [override.yearMonth]: { ...override, updatedAt: new Date().toISOString() },
    };
    writeJson(key(actorId, 'overrides'), next);
    return next;
  },

  deletePayoutOverride(actorId: string, yearMonth: string): Record<string, MonthPayoutOverride> {
    const next = { ...this.getPayoutOverrides(actorId) };
    delete next[yearMonth];
    writeJson(key(actorId, 'overrides'), next);
    return next;
  },

  getResolvedClaims(actorId: string): Record<string, ResolvedClaimStatus> {
    return readJson<Record<string, ResolvedClaimStatus>>(key(actorId, 'claims'), {});
  },

  toggleClaimResolved(actorId: string, claimId: string): Record<string, ResolvedClaimStatus> {
    const cur = this.getResolvedClaims(actorId);
    const was = Boolean(cur[claimId]?.isResolved);
    const now = new Date().toISOString();
    const next: Record<string, ResolvedClaimStatus> = {
      ...cur,
      [claimId]: {
        isResolved: !was,
        resolvedDate: !was ? now.slice(0, 10) : undefined,
        updatedAt: now,
        reopenedAt: was ? now : undefined,
      },
    };
    writeJson(key(actorId, 'claims'), next);
    return next;
  },

  getEmailTemplate(actorId: string): EmailTemplate {
    const tpl = readJson<Partial<EmailTemplate> | null>(key(actorId, 'email_tpl'), null);
    return tpl ? { ...DEFAULT_EMAIL_TEMPLATE, ...tpl } : DEFAULT_EMAIL_TEMPLATE;
  },

  saveEmailTemplate(actorId: string, tpl: EmailTemplate): void {
    writeJson(key(actorId, 'email_tpl'), tpl);
  },

  getEmailHistory(actorId: string): EmailHistoryItem[] {
    return readJson<EmailHistoryItem[]>(key(actorId, 'email_hist'), []);
  },

  addEmailHistory(actorId: string, zielMonat: string): EmailHistoryItem[] {
    const cur = this.getEmailHistory(actorId);
    const item: EmailHistoryItem = {
      id: `${zielMonat}_${Date.now()}`,
      zielMonat,
      datumGesendet: new Date().toISOString().slice(0, 10),
    };
    const next = [item, ...cur.filter((h) => h.zielMonat !== zielMonat)].slice(0, 24);
    writeJson(key(actorId, 'email_hist'), next);
    return next;
  },

  getStamp(actorId: string): StampState | null {
    return readJson<StampState | null>(key(actorId, 'stamp'), null);
  },

  saveStamp(actorId: string, stamp: StampState): void {
    writeJson(key(actorId, 'stamp'), stamp);
  },

  clearStamp(actorId: string): void {
    localStorage.removeItem(key(actorId, 'stamp'));
  },

  createBackup(actorId: string, fallbackFullName?: string | null): AppBackup {
    return {
      version: '3.3.0-radconnect',
      timestamp: new Date().toISOString(),
      userProfile: this.getProfile(actorId, fallbackFullName),
      salaryConfig: this.getSalaryConfig(actorId),
      presets: this.getPresets(actorId),
      shifts: this.getShifts(actorId),
      payoutOverrides: this.getPayoutOverrides(actorId),
      resolvedClaims: this.getResolvedClaims(actorId),
      emailTemplate: this.getEmailTemplate(actorId),
    };
  },

  restoreBackup(
    actorId: string,
    rawJson: string,
    fallbackFullName?: string | null,
  ): { ok: boolean; error?: string; shiftCount?: number } {
    try {
      const data = JSON.parse(rawJson) as Partial<AppBackup>;
      const rawShifts = Array.isArray(data.shifts)
        ? data.shifts
        : Array.isArray(data.meine_arbeitszeiten)
          ? data.meine_arbeitszeiten
          : null;
      if (!rawShifts) {
        return { ok: false, error: 'Keine gültigen Schichtdaten im Backup gefunden.' };
      }
      const cleanShifts = this.saveShifts(actorId, rawShifts);
      if (data.userProfile || data.ma_name || data.ma_vorname || data.ma_personalnummer) {
        const curProf = this.getProfile(actorId, fallbackFullName);
        this.saveProfile(actorId, {
          ...curProf,
          ...(data.userProfile ?? {}),
          ...(data.ma_name ? { name: data.ma_name } : {}),
          ...(data.ma_vorname ? { vorname: data.ma_vorname } : {}),
          ...(data.ma_personalnummer ? { personalnummer: data.ma_personalnummer } : {}),
        });
      }
      if (data.salaryConfig) {
        this.saveSalaryConfig(actorId, { ...DEFAULT_SALARY_CONFIG, ...data.salaryConfig });
      }
      if (Array.isArray(data.presets) && data.presets.length > 0) {
        this.savePresets(actorId, data.presets);
      }
      if (data.payoutOverrides && typeof data.payoutOverrides === 'object') {
        writeJson(key(actorId, 'overrides'), data.payoutOverrides);
      }
      if (data.resolvedClaims && typeof data.resolvedClaims === 'object') {
        writeJson(key(actorId, 'claims'), data.resolvedClaims);
      }
      if (data.emailTemplate && typeof data.emailTemplate === 'object') {
        this.saveEmailTemplate(actorId, { ...DEFAULT_EMAIL_TEMPLATE, ...data.emailTemplate });
      }
      return { ok: true, shiftCount: cleanShifts.length };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Ungültige JSON-Datei.' };
    }
  },
};
