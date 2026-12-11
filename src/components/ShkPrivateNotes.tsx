import React, { useEffect, useState } from 'react';
import { CheckSquare, Lock, Plus, Square, Trash2 } from 'lucide-react';

interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

interface NoteState {
  note: string;
  todos: TodoItem[];
  updatedAt?: string;
}

const storageKey = (actorId: string) => `rc_shk_notes_${actorId}`;

function loadProjectNote(actorId: string, projectId: string): NoteState {
  try {
    const raw = localStorage.getItem(storageKey(actorId));
    if (!raw) return { note: '', todos: [] };
    const map = JSON.parse(raw) as Record<string, NoteState>;
    return map[projectId] ?? { note: '', todos: [] };
  } catch {
    return { note: '', todos: [] };
  }
}

function saveProjectNote(actorId: string, projectId: string, state: NoteState): void {
  try {
    const raw = localStorage.getItem(storageKey(actorId));
    const map = raw ? (JSON.parse(raw) as Record<string, NoteState>) : {};
    map[projectId] = { ...state, updatedAt: new Date().toISOString() };
    localStorage.setItem(storageKey(actorId), JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const ShkPrivateNotes: React.FC<{ actorId: string; projectId: string }> = ({ actorId, projectId }) => {
  const [state, setState] = useState<NoteState>(() => loadProjectNote(actorId, projectId));
  const [todoText, setTodoText] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setState(loadProjectNote(actorId, projectId));
    setTodoText('');
    setSavedFlag(false);
  }, [actorId, projectId]);

  const persist = (next: NoteState) => {
    setState(next);
    saveProjectNote(actorId, projectId, next);
    setSavedFlag(true);
  };

  const addTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const t = todoText.trim();
    if (!t) return;
    persist({
      ...state,
      todos: [...state.todos, { id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: t, done: false }],
    });
    setTodoText('');
  };

  const toggleTodo = (id: string) => {
    persist({
      ...state,
      todos: state.todos.map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
    });
  };

  const deleteTodo = (id: string) => {
    persist({
      ...state,
      todos: state.todos.filter((x) => x.id !== id),
    });
  };

  const doneCount = state.todos.filter((t) => t.done).length;

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock size={14} className="text-emerald-700 dark:text-emerald-300" />
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
            Mein privater Arbeitsstand &amp; Checkliste
          </span>
        </div>
        <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
          {savedFlag ? 'Lokal gespeichert · ' : ''}Nur für dich sichtbar
        </span>
      </div>

      <div>
        <label className="sr-only" htmlFor={`priv-note-${projectId}`}>Private Arbeitsnotizen</label>
        <textarea
          id={`priv-note-${projectId}`}
          className="input min-h-[72px] text-xs"
          placeholder="z. B. Zuletzt bei Pat. #124 aufgehört, nächstes Mal 0,4 mm Kernel prüfen…"
          value={state.note}
          onChange={(e) => persist({ ...state, note: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Persönliche To-dos</span>
          {state.todos.length > 0 && <span>{doneCount} / {state.todos.length} erledigt</span>}
        </div>

        {state.todos.length > 0 && (
          <ul className="space-y-1.5">
            {state.todos.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => toggleTodo(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {item.done ? (
                    <CheckSquare size={15} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Square size={15} className="shrink-0 text-slate-400" />
                  )}
                  <span className={`truncate ${item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                    {item.text}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteTodo(item.id)}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                  aria-label="To-do löschen"
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addTodo} className="flex gap-2">
          <input
            className="input !py-1.5 text-xs"
            placeholder="Neuer Merkpunkt / Schritt…"
            value={todoText}
            onChange={(e) => setTodoText(e.target.value)}
          />
          <button type="submit" className="btn btn-ghost btn-sm shrink-0">
            <Plus size={13} /> Hinzufügen
          </button>
        </form>
      </div>
    </div>
  );
};
