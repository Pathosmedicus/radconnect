import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, ClipboardCheck, HelpCircle, MessageSquare, Sparkles } from 'lucide-react';
import { useApp } from '../lib/app';
import { useView } from '../lib/view';
import { fmtDate, getUnansweredQuestions, nameOf, projectDeadlineStatus } from '../lib/logic';

interface NotifItem {
  id: string;
  title: string;
  subtitle: string;
  to: string;
  tone: 'amber' | 'purple' | 'red' | 'brand' | 'emerald';
  icon: React.ReactNode;
}

const readKey = (actorId: string) => `rc_notif_read_${actorId}`;

function loadReadIds(actorId: string): Set<string> {
  try {
    const raw = localStorage.getItem(readKey(actorId));
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(actorId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(readKey(actorId), JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

export const NotificationBell: React.FC = () => {
  const { db } = useApp();
  const { actor, viewRole } = useView();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadReadIds(actor.id));
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setReadIds(loadReadIds(actor.id));
    setOpen(false);
  }, [actor.id]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = useMemo<NotifItem[]>(() => {
    const list: NotifItem[] = [];

    if (viewRole === 'arzt') {
      const mine = db.projects.filter((p) => p.owner_id === actor.id);
      mine
        .filter((p) => p.status === 'review')
        .forEach((p) => {
          list.push({
            id: `rev:${p.id}`,
            title: `Review ausstehend: ${p.title}`,
            subtitle: 'Bereit zur Prüfung & Abnahme',
            to: `/projekte?open=${p.id}`,
            tone: 'purple',
            icon: <CheckCircle2 size={14} />,
          });
        });

      getUnansweredQuestions(mine).forEach(({ project, comment }) => {
        list.push({
          id: `q:${comment.id}`,
          title: `Rückfrage in „${project.title}“`,
          subtitle: `${comment.author_name}: ${comment.text.slice(0, 65)}${comment.text.length > 65 ? '…' : ''}`,
          to: `/projekte?open=${project.id}&tab=comments`,
          tone: 'amber',
          icon: <HelpCircle size={14} />,
        });
      });

      mine
        .filter((p) => p.status !== 'abgeschlossen' && p.status !== 'abgelehnt')
        .forEach((p) => {
          const ds = projectDeadlineStatus(p);
          if (ds.overdue || ds.dueSoon) {
            list.push({
              id: `dl:${p.id}:${p.deadline}`,
              title: ds.overdue ? `Frist überschritten: ${p.title}` : `Frist bald fällig: ${p.title}`,
              subtitle: `Deadline ${fmtDate(p.deadline)}`,
              to: `/projekte?open=${p.id}`,
              tone: 'red',
              icon: <AlertTriangle size={14} />,
            });
          }
        });
    } else if (viewRole === 'shk') {
      const myAssigns = db.assignments.filter((a) => a.shk_id === actor.id && a.status === 'aktiv');
      const myProjIds = new Set(myAssigns.map((a) => a.project_id));

      myAssigns.forEach((a) => {
        const p = db.projects.find((x) => x.id === a.project_id);
        if (!p) return;
        const comments = (p.comments ?? []).filter((c) => c.author_role === 'arzt' || c.author_role === 'admin');
        const latest = comments[comments.length - 1];
        if (latest) {
          list.push({
            id: `upd:${latest.id}`,
            title: `Update in „${p.title}“`,
            subtitle: `${latest.author_name}: ${latest.text.slice(0, 65)}${latest.text.length > 65 ? '…' : ''}`,
            to: `/projekte?open=${p.id}&tab=comments`,
            tone: 'brand',
            icon: <MessageSquare size={14} />,
          });
        }
        list.push({
          id: `asg:${a.id}`,
          title: `Zugewiesen: ${p.title}`,
          subtitle: `Deadline ${fmtDate(p.deadline)}`,
          to: `/projekte?open=${p.id}`,
          tone: 'emerald',
          icon: <CheckCircle2 size={14} />,
        });
      });

      const learning = new Set((actor.learning_skills ?? []).filter((s) => !actor.skills.includes(s)));
      if (learning.size > 0) {
        db.projects
          .filter((p) => p.status === 'offen' && !myProjIds.has(p.id) && p.skills.some((s) => learning.has(s)))
          .forEach((p) => {
            const hits = p.skills.filter((s) => learning.has(s));
            list.push({
              id: `learn:${p.id}`,
              title: `Lernchance im Marktplatz: ${p.title}`,
              subtitle: `Wunsch-Skill: ${hits.join(', ')}`,
              to: `/projekte?open=${p.id}`,
              tone: 'purple',
              icon: <Sparkles size={14} />,
            });
          });
      }
    } else {
      db.projects
        .filter((p) => p.status === 'beantragt')
        .forEach((p) => {
          list.push({
            id: `app-p:${p.id}`,
            title: `Projekt zur Freigabe: ${p.title}`,
            subtitle: `Eingereicht · Deadline ${fmtDate(p.deadline)}`,
            to: '/freigaben',
            tone: 'amber',
            icon: <ClipboardCheck size={14} />,
          });
        });

      db.assignments
        .filter((a) => a.status === 'beworben')
        .forEach((a) => {
          const p = db.projects.find((x) => x.id === a.project_id);
          const s = db.profiles.find((x) => x.id === a.shk_id);
          if (!p) return;
          list.push({
            id: `app-a:${a.id}`,
            title: `Neue Bewerbung: ${nameOf(s)}`,
            subtitle: `auf „${p.title}“`,
            to: '/freigaben',
            tone: 'brand',
            icon: <ClipboardCheck size={14} />,
          });
        });

      getUnansweredQuestions(db.projects).forEach(({ project, comment }) => {
        list.push({
          id: `q:${comment.id}`,
          title: `Offene Rückfrage: ${project.title}`,
          subtitle: `${comment.author_name}: ${comment.text.slice(0, 60)}…`,
          to: `/projekte?open=${project.id}&tab=comments`,
          tone: 'amber',
          icon: <HelpCircle size={14} />,
        });
      });

      db.projects
        .filter((p) => p.status === 'review')
        .forEach((p) => {
          list.push({
            id: `rev:${p.id}`,
            title: `Im Review: ${p.title}`,
            subtitle: 'Wartet auf Abnahme',
            to: `/projekte?open=${p.id}`,
            tone: 'purple',
            icon: <CheckCircle2 size={14} />,
          });
        });
    }

    return list;
  }, [db, actor, viewRole]);

  const unreadCount = items.filter((i) => !readIds.has(i.id)).length;

  const markRead = (id: string) => {
    const next = new Set(readIds);
    next.add(id);
    setReadIds(next);
    saveReadIds(actor.id, next);
  };

  const markAllRead = () => {
    const next = new Set(readIds);
    items.forEach((i) => next.add(i.id));
    setReadIds(next);
    saveReadIds(actor.id, next);
  };

  const toneCls: Record<NotifItem['tone'], string> = {
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    purple: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    brand: 'bg-brand-100 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300',
    emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        aria-label="Benachrichtigungen öffnen"
        title="Benachrichtigungen"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-pop absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Benachrichtigungen {unreadCount > 0 && `(${unreadCount})`}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
              >
                <CheckCheck size={13} /> Alle gelesen
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Alles auf dem neuesten Stand.</div>
            ) : (
              items.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      markRead(item.id);
                      setOpen(false);
                      navigate(item.to);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isUnread ? 'bg-brand-50/30 dark:bg-brand-950/15' : ''
                    }`}
                  >
                    <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${toneCls[item.tone]}`}>
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isUnread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />}
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">{item.title}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
