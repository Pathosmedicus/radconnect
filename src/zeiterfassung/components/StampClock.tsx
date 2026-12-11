import React, { useEffect, useState } from 'react';
import { Play, Square, Timer, X } from 'lucide-react';
import type { ShiftEntry } from '../types';
import { berechneNetto } from '../services/salaryEngine';
import { zeitStorage } from '../services/storage';

interface StampClockProps {
  actorId: string;
  shifts: ShiftEntry[];
  onSaveShift: (shift: ShiftEntry) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toDatum = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const toHHMM = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

export const StampClock: React.FC<StampClockProps> = ({ actorId, shifts, onSaveShift, onNotify }) => {
  const [stamp, setStamp] = useState(() => zeitStorage.getStamp(actorId));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setStamp(zeitStorage.getStamp(actorId));
  }, [actorId]);

  useEffect(() => {
    if (!stamp) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stamp?.startIso]);

  const handleStart = () => {
    const next = { startIso: new Date().toISOString(), pauseMinuten: 30 };
    zeitStorage.saveStamp(actorId, next);
    setStamp(next);
  };

  const handlePauseChange = (minutes: number) => {
    if (!stamp) return;
    const next = { ...stamp, pauseMinuten: Math.max(0, Math.min(240, minutes)) };
    zeitStorage.saveStamp(actorId, next);
    setStamp(next);
  };

  const handleDiscard = () => {
    if (!window.confirm('Laufende Zeiterfassung verwerfen? Es wird nichts gespeichert.')) return;
    zeitStorage.clearStamp(actorId);
    setStamp(null);
  };

  const handleStop = () => {
    if (!stamp) return;
    const start = new Date(stamp.startIso);
    const end = new Date();
    const elapsedMin = (end.getTime() - start.getTime()) / 60000;

    if (elapsedMin >= 24 * 60 - 1) {
      onNotify('Die Erfassung läuft seit über 24 Stunden – bitte verwerfen und den Dienst manuell eintragen.', 'err');
      return;
    }

    const kommen = toHHMM(start);
    const gehen = toHHMM(end);
    const nettoStunden = berechneNetto(kommen, gehen, stamp.pauseMinuten);
    if (nettoStunden <= 0) {
      onNotify('Keine Arbeitszeit erfasst (zu kurz oder Pause länger als Dienst). Der Dienst läuft weiter.', 'err');
      return;
    }

    const datum = toDatum(start);
    if (shifts.some((s) => s.datum === datum && s.nettoStunden > 0)) {
      const [y, m, d] = datum.split('-');
      if (!window.confirm(`Für den ${d}.${m}.${y} existiert bereits ein Dienst. Überschreiben?`)) return;
    }

    onSaveShift({
      datum,
      kommen,
      gehen,
      pauseMinuten: stamp.pauseMinuten,
      nettoStunden,
      schichtTyp: 'Stempeluhr',
    });
    zeitStorage.clearStamp(actorId);
    setStamp(null);
  };

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            <Timer size={18} />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100">Live-Stempeluhr</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {stamp ? `Läuft seit ${toHHMM(new Date(stamp.startIso))} Uhr` : 'Dienst live starten & automatisch berechnen'}
            </div>
          </div>
        </div>

        {stamp ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-extrabold text-brand-700 tabular-nums dark:text-brand-300">
              {formatElapsed(now - new Date(stamp.startIso).getTime())}
            </span>
            <button type="button" onClick={handleStop} className="btn btn-danger btn-sm">
              <Square size={14} /> Stopp &amp; Speichern
            </button>
          </div>
        ) : (
          <button type="button" onClick={handleStart} className="btn btn-primary btn-sm">
            <Play size={14} /> Dienst starten
          </button>
        )}
      </div>

      {stamp && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pause (Min.):</span>
            {[0, 15, 30, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handlePauseChange(m)}
                className={`badge cursor-pointer ${
                  stamp.pauseMinuten === m
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
            <input
              type="number"
              min={0}
              max={240}
              value={stamp.pauseMinuten}
              onChange={(e) => handlePauseChange(Number(e.target.value) || 0)}
              className="input !w-20 !py-1 text-xs"
              aria-label="Pause in Minuten"
            />
          </div>
          <button type="button" onClick={handleDiscard} className="btn btn-ghost btn-sm" title="Erfassung verwerfen">
            <X size={14} /> Verwerfen
          </button>
        </div>
      )}
    </div>
  );
};
