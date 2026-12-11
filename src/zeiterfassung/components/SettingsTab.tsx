import React, { useEffect, useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { PresetShift, SalaryConfig, UserProfile } from '../types';
import { DEFAULT_PRESETS, DEFAULT_SALARY_CONFIG, zeitStorage } from '../services/storage';
import { berechneNetto } from '../services/salaryEngine';

interface SettingsTabProps {
  actorId: string;
  fallbackFullName?: string | null;
  userProfile: UserProfile;
  presets: PresetShift[];
  salaryConfig: SalaryConfig;
  onSaveProfile: (p: UserProfile) => void;
  onSavePresets: (p: PresetShift[]) => void;
  onSaveSalaryConfig: (c: SalaryConfig) => void;
  onReloadAll: () => void;
  onOpenImport: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  actorId,
  fallbackFullName,
  userProfile,
  presets,
  salaryConfig,
  onSaveProfile,
  onSavePresets,
  onSaveSalaryConfig,
  onReloadAll,
  onOpenImport,
  onNotify,
}) => {
  const [prof, setProf] = useState(userProfile);
  const [cfg, setCfg] = useState(salaryConfig);
  const [newPreset, setNewPreset] = useState({ icon: '🩺', name: '', kommen: '08:00', gehen: '16:00', pauseMinuten: 30 });
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { setProf(userProfile); }, [userProfile]);
  useEffect(() => { setCfg(salaryConfig); }, [salaryConfig]);

  const saveProf = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(prof);
    onNotify('Stammdaten gespeichert.');
  };

  const saveCfg = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSalaryConfig(cfg);
    onNotify('Tarif- & Lohnkonfiguration gespeichert.');
  };

  const addPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPreset.name.trim()) return;
    const net = berechneNetto(newPreset.kommen, newPreset.gehen, newPreset.pauseMinuten);
    const next: PresetShift = {
      id: `p_${Date.now()}`,
      name: newPreset.name.trim(),
      icon: newPreset.icon || '⏱️',
      kommen: newPreset.kommen,
      gehen: newPreset.gehen,
      pauseMinuten: newPreset.pauseMinuten,
      description: `${newPreset.kommen} – ${newPreset.gehen} (${net.toFixed(1)} h)`,
    };
    onSavePresets([...presets, next]);
    setNewPreset({ icon: '🩺', name: '', kommen: '08:00', gehen: '16:00', pauseMinuten: 30 });
    onNotify('Schicht-Vorlage hinzugefügt.');
  };

  const downloadBackup = () => {
    const backup = zeitStorage.createBackup(actorId, fallbackFullName);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zeiterfassung_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('JSON-Backup heruntergeladen.');
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = zeitStorage.restoreBackup(actorId, text, fallbackFullName);
    if (res.ok) {
      onReloadAll();
      onNotify(`Backup wiederhergestellt (${res.shiftCount ?? 0} Schichten).`);
    } else {
      onNotify(res.error ?? 'Backup konnte nicht geladen werden.', 'err');
    }
    e.target.value = '';
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Stammdaten */}
      <form onSubmit={saveProf} className="card space-y-3 p-5">
        <h3 className="font-bold text-slate-900 dark:text-slate-100">Stammdaten (für Stundenzettel-PDF/Excel)</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="st-vn">Vorname</label>
            <input id="st-vn" className="input" value={prof.vorname} onChange={(e) => setProf({ ...prof, vorname: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="st-nn">Nachname</label>
            <input id="st-nn" className="input" value={prof.name} onChange={(e) => setProf({ ...prof, name: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="st-pn">Personalnummer</label>
          <input id="st-pn" className="input" value={prof.personalnummer} onChange={(e) => setProf({ ...prof, personalnummer: e.target.value })} placeholder="z. B. 123456" />
        </div>
        <div>
          <label className="label" htmlFor="st-abt">Abteilung / Institut</label>
          <input id="st-abt" className="input" value={prof.abteilung} onChange={(e) => setProf({ ...prof, abteilung: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="st-kl">Klinik</label>
          <input id="st-kl" className="input" value={prof.klinik} onChange={(e) => setProf({ ...prof, klinik: e.target.value })} />
        </div>
        <button type="submit" className="btn btn-primary">Stammdaten speichern</button>
      </form>

      {/* Schicht-Vorlagen */}
      <div className="card space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Schicht-Vorlagen</h3>
          <button
            type="button"
            onClick={() => { onSavePresets(DEFAULT_PRESETS); onNotify('Standard-Vorlagen wiederhergestellt.'); }}
            className="btn btn-ghost btn-sm"
          >
            <RotateCcw size={13} /> Standards
          </button>
        </div>

        <div className="space-y-1.5">
          {presets.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
              <div>
                <b>{p.icon} {p.name}</b>
                <span className="ml-2 text-slate-500 dark:text-slate-400">{p.kommen} – {p.gehen} ({p.pauseMinuten}m Pause)</span>
              </div>
              <button
                type="button"
                onClick={() => onSavePresets(presets.filter((x) => x.id !== p.id))}
                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                aria-label="Vorlage löschen"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={addPreset} className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-5 dark:border-slate-800">
          <input className="input text-xs" value={newPreset.icon} onChange={(e) => setNewPreset({ ...newPreset, icon: e.target.value })} placeholder="Icon" aria-label="Icon" />
          <input className="input col-span-1 text-xs sm:col-span-2" value={newPreset.name} onChange={(e) => setNewPreset({ ...newPreset, name: e.target.value })} placeholder="Name (z. B. CT-Dienst)" required />
          <input type="time" className="input text-xs" value={newPreset.kommen} onChange={(e) => setNewPreset({ ...newPreset, kommen: e.target.value })} aria-label="Kommen" />
          <input type="time" className="input text-xs" value={newPreset.gehen} onChange={(e) => setNewPreset({ ...newPreset, gehen: e.target.value })} aria-label="Gehen" />
          <div className="col-span-2 flex gap-2 sm:col-span-5">
            <input type="number" min={0} max={240} className="input !w-28 text-xs" value={newPreset.pauseMinuten} onChange={(e) => setNewPreset({ ...newPreset, pauseMinuten: Number(e.target.value) || 0 })} placeholder="Pause Min." />
            <button type="submit" className="btn btn-primary btn-sm flex-1"><Plus size={13} /> Vorlage hinzufügen</button>
          </div>
        </form>
      </div>

      {/* Tarif-Konfiguration */}
      <form onSubmit={saveCfg} className="card space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Tarif- &amp; Zuschlagsregeln (TVöD-K EG 03)</h3>
          <button
            type="button"
            onClick={() => { setCfg(DEFAULT_SALARY_CONFIG); onSaveSalaryConfig(DEFAULT_SALARY_CONFIG); onNotify('Tarifwerte zurückgesetzt.'); }}
            className="btn btn-ghost btn-sm"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label" htmlFor="cf-b1">Lohn bis 04/26 (€)</label><input id="cf-b1" type="number" step="0.01" className="input" value={cfg.baseOld} onChange={(e) => setCfg({ ...cfg, baseOld: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-b2">Lohn 05–07/26 (€)</label><input id="cf-b2" type="number" step="0.01" className="input" value={cfg.baseMid} onChange={(e) => setCfg({ ...cfg, baseMid: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-b3">Lohn ab 08/26 (€)</label><input id="cf-b3" type="number" step="0.01" className="input" value={cfg.baseNew} onChange={(e) => setCfg({ ...cfg, baseNew: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-bh">Grundvertrag (Std.)</label><input id="cf-bh" type="number" step="0.5" className="input" value={cfg.baseHours} onChange={(e) => setCfg({ ...cfg, baseHours: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-vbl">VBL-Abzug (%)</label><input id="cf-vbl" type="number" step="0.01" className="input" value={cfg.vblPercent} onChange={(e) => setCfg({ ...cfg, vblPercent: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-so">Sonntag (€/h)</label><input id="cf-so" type="number" step="0.01" className="input" value={cfg.sunRateNew} onChange={(e) => setCfg({ ...cfg, sunRateNew: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-sa">Samstag (€/h)</label><input id="cf-sa" type="number" step="0.01" className="input" value={cfg.satRate} onChange={(e) => setCfg({ ...cfg, satRate: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-na">Nacht (€/h)</label><input id="cf-na" type="number" step="0.01" className="input" value={cfg.nightRate} onChange={(e) => setCfg({ ...cfg, nightRate: Number(e.target.value) })} /></div>
          <div><label className="label" htmlFor="cf-yr">Jahresgrenze (€)</label><input id="cf-yr" type="number" className="input" value={cfg.annualLimit} onChange={(e) => setCfg({ ...cfg, annualLimit: Number(e.target.value) })} /></div>
        </div>
        <button type="submit" className="btn btn-primary">Tarifregeln speichern</button>
      </form>

      {/* Backup & Import */}
      <div className="card space-y-3 p-5">
        <h3 className="font-bold text-slate-900 dark:text-slate-100">Datensicherung &amp; Import</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Deine Zeiterfassungs-Daten werden privat in deinem Profil gespeichert (kompatibel mit Backups aus der eigenständigen Zeiterfassung-App).
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadBackup} className="btn btn-primary btn-sm">
            <Download size={14} /> JSON-Backup speichern
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost btn-sm">
            <Upload size={14} /> JSON-Backup wiederherstellen
          </button>
          <button type="button" onClick={onOpenImport} className="btn btn-ghost btn-sm">
            <Upload size={14} /> Excel / CSV / Tabelle importieren
          </button>
          <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleRestore} />
        </div>
      </div>
    </div>
  );
};
