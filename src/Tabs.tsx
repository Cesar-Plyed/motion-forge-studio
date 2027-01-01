import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FolderClock, Plus, X } from 'lucide-react';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CAN_SAVE } from './services/env';
import { isDirtyState, persistWorkspace, readDrafts, writeDrafts, type Draft, type WorkspaceState } from './services/workspace';

type State = Partial<WorkspaceState>;
interface Meta { id: string; title: string; dirty: boolean }
const KEY = 'mf-tabs';
const newId = () => `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const describe = (id: string, s: State): Meta => {
  const file = s.activeFilePath ?? s.pendingFile;
  const title = s.showStart !== false ? 'Inicio' : file?.split(/[\\/]/).pop() ?? s.project?.projectName ?? 'Vista aparte';
  return { id, title, dirty: isDirtyState(s) };
};

const loadSession = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { active: string; tabs: [string, State][] } | null;
    if (s?.tabs.length) return { states: new Map(s.tabs), active: s.active };
  } catch { /* sesión dañada: se empieza de cero */ }
  const id = newId();
  return { states: new Map<string, State>([[id, { showStart: true }]]), active: id };
};

export const Tabs: React.FC = () => {
  const [initial] = useState(loadSession);
  const states = useRef(initial.states);
  const [tabs, setTabs] = useState<Meta[]>(() => [...initial.states].map(([id, s]) => describe(id, s)));
  const [active, setActive] = useState(initial.active);
  const [closing, setClosing] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [error, setError] = useState('');
  const activeRef = useRef(active);
  activeRef.current = active;
  const timer = useRef<number>();

  const store = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    // El modelo 3D usa una URL temporal que no sobrevive a una recarga.
    const list = [...states.current].map(([id, s]) => [id, { ...s, model3D: null }]);
    try { localStorage.setItem(KEY, JSON.stringify({ active: activeRef.current, tabs: list })); }
    catch { setError('No hay espacio para recordar las pestañas: guarda tus cambios antes de recargar.'); }
  }, []);
  const schedule = useCallback(() => {
    // Sin reiniciar la espera: durante la reproducción también se guarda.
    timer.current ??= window.setTimeout(store, 300);
  }, [store]);
  useEffect(schedule, [active, tabs.length, schedule]);
  useEffect(() => {
    window.addEventListener('pagehide', store);
    return () => window.removeEventListener('pagehide', store);
  }, [store]);

  const report = useCallback((id: string, state: WorkspaceState) => {
    if (!states.current.has(id)) return;
    states.current.set(id, state);
    schedule();
    const next = describe(id, state);
    setTabs((prev) => {
      const old = prev.find((t) => t.id === id);
      return old && old.title === next.title && old.dirty === next.dirty ? prev : prev.map((t) => (t.id === id ? next : t));
    });
  }, [schedule]);

  const open = useCallback((state: State) => {
    const found = [...states.current].find(([, s]) =>
      (state.pendingFile && (s.activeFilePath ?? s.pendingFile) === state.pendingFile) ||
      (state.showStart && s.showStart) ||
      (state.draftId && s.draftId === state.draftId));
    if (found) return setActive(found[0]);
    const id = newId();
    states.current.set(id, state);
    setTabs((prev) => [...prev, describe(id, state)]);
    setActive(id);
  }, []);

  const remove = (id: string) => {
    const index = tabs.findIndex((t) => t.id === id);
    states.current.delete(id);
    const rest = tabs.filter((t) => t.id !== id);
    setClosing(null);
    setTabs(rest);
    if (!rest.length) open({ showStart: true });
    else if (id === active) setActive(rest[Math.max(0, index - 1)].id);
  };

  const requestClose = (id: string) => (isDirtyState(states.current.get(id)) ? setClosing(id) : remove(id));

  const saveAndClose = async () => {
    const state = states.current.get(closing!) as WorkspaceState;
    try {
      const res = await persistWorkspace(state);
      if (res.downloaded) alert('El archivo se descargó porque el proyecto se subió como copia.');
      remove(closing!);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setClosing(null);
    }
  };

  const pending = tabs.find((t) => t.id === closing);
  const cannotWrite = !!states.current.get(closing ?? '')?.activeFilePath && !CAN_SAVE;
  const button = 'px-3 py-1.5 rounded-md text-xs border border-studio-border';

  return (
    <div className="h-screen w-screen flex flex-col bg-studio-bg text-slate-100 overflow-hidden">
      <nav className="relative z-50 h-9 shrink-0 flex items-stretch bg-studio-bg border-b border-studio-border text-xs select-none">
        <div role="tablist" className="flex min-w-0 overflow-x-auto">
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-1 pl-3 pr-1 border-r border-studio-border shrink-0 ${
                t.id === active ? 'bg-studio-panel text-white border-t-2 border-t-indigo-500' : 'text-slate-400'
              }`}
              onAuxClick={(e) => e.button === 1 && requestClose(t.id)}
            >
              <button role="tab" aria-selected={t.id === active} className="max-w-[180px] truncate" onClick={() => setActive(t.id)}>
                {t.title}
              </button>
              {t.dirty && <span title="Cambios sin guardar" className="w-2 h-2 rounded-full bg-amber-400" />}
              <button aria-label={`Cerrar ${t.title}`} className="p-1 rounded hover:bg-slate-700" onClick={() => requestClose(t.id)}>
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <button aria-label="Nueva pestaña" title="Nueva pestaña" className="px-2.5 text-slate-400 hover:text-white" onClick={() => open({ showStart: true })}>
          <Plus className="w-4 h-4" />
        </button>
        <button className="ml-auto px-3 flex items-center gap-1.5 text-slate-400 hover:text-white" onClick={() => setDrafts(drafts ? null : readDrafts())}>
          <FolderClock className="w-3.5 h-3.5" /> Guardados
        </button>
        {drafts && (
          <div className="absolute right-1 top-full mt-1 w-72 max-h-80 overflow-auto p-1 rounded-lg border border-studio-border bg-studio-panel shadow-2xl">
            {!drafts.length && <p className="p-2 text-slate-400">Aquí aparecen las vistas sin archivo que guardes.</p>}
            {drafts.map((d) => (
              <div key={d.id} className="flex items-center">
                <button className="flex-1 min-w-0 truncate text-left px-2 py-1.5 rounded hover:bg-studio-elevated" onClick={() => { open(d.state); setDrafts(null); }}>
                  {d.name}
                </button>
                <button
                  aria-label={`Borrar ${d.name}`}
                  className="p-1 text-slate-500 hover:text-rose-300"
                  onClick={() => { const rest = drafts.filter((x) => x.id !== d.id); writeDrafts(rest); setDrafts(rest); }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </nav>

      {error && (
        <button className="shrink-0 bg-rose-950 text-rose-100 text-xs px-4 py-1.5 text-left" onClick={() => setError('')}>
          {error} (clic para cerrar)
        </button>
      )}

      <div className="flex-1 min-h-0">
        <ErrorBoundary key={active}>
          <App tabId={active} initial={states.current.get(active) ?? {}} onState={report} onOpenTab={open} />
        </ErrorBoundary>
      </div>

      {pending && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div role="alertdialog" aria-labelledby="mf-close-title" className="w-full max-w-sm rounded-xl border border-studio-border bg-studio-panel p-4 space-y-3">
            <h2 id="mf-close-title" className="text-sm font-semibold">¿Guardar los cambios de «{pending.title}»?</h2>
            <p className="text-xs text-slate-400">Si cierras sin guardar, se perderán.</p>
            <div className="flex justify-end gap-2 flex-wrap">
              <button className={button} onClick={() => setClosing(null)}>Cancelar</button>
              <button className={`${button} text-rose-300`} onClick={() => remove(pending.id)}>No guardar cambios</button>
              <button autoFocus disabled={cannotWrite} className={`${button} bg-amber-500 text-slate-950 font-semibold disabled:opacity-40`} onClick={saveAndClose}>
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
