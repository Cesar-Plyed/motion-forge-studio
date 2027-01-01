import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ProjectInfo } from '../types/studio';

type Recent = ProjectInfo & { alias?: string; pinned?: boolean; hidden?: boolean };
const KEY = 'mf-recents';
const load = (): Recent[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
};
const save = (list: Recent[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* sin almacenamiento */ }
};
export const rememberProject = (p: ProjectInfo) => {
  const old = load().find((r) => r.rootPath === p.rootPath);
  save([{ ...old, ...p, hidden: false }, ...load().filter((r) => r.rootPath !== p.rootPath)]);
};

const pill = 'rounded-full bg-studio-bg/80 px-2 py-0.5 text-[10px] text-slate-400 ring-1 ring-inset ring-white/5';

export const StartScreen: React.FC<{
  onCreate: () => void;
  onOpen: () => void;
  onOpenRecent: (p: ProjectInfo) => void;
}> = ({ onCreate, onOpen, onOpenRecent }) => {
  const [list, setList] = useState(load);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; p: Recent } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const cancelRename = useRef(false);

  // Búsqueda por letra: espera 50 ms de inactividad antes de filtrar.
  useEffect(() => {
    const id = setTimeout(() => setQuery(input.trim().toLowerCase()), 50);
    return () => clearTimeout(id);
  }, [input]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commit = (next: Recent[]) => { setList(next); save(next); };
  const patch = (p: Recent, c: Partial<Recent>) =>
    commit(list.map((r) => (r.rootPath === p.rootPath ? { ...r, ...c } : r)));
  const remove = (p: Recent) => commit(list.filter((r) => r.rootPath !== p.rootPath));
  const reveal = () => commit(list.map((p) => ({ ...p, hidden: false })));
  const name = (p: Recent) => p.alias || p.projectName;
  const context = (p: Recent) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, p });
  };
  const startRename = (p: Recent) => {
    cancelRename.current = false;
    setRenaming(p.rootPath);
  };

  const visible = useMemo(() => list.filter((p) => !p.hidden), [list]);
  const found = useMemo(() => {
    const q = query;
    return visible
      .filter(
        (p) =>
          !q ||
          [p.alias, p.projectName, p.rootPath, ...p.files.slice(0, 80)].some((v) =>
            (v || '').toLowerCase().includes(q)
          )
      )
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || name(a).localeCompare(name(b)));
  }, [visible, query]);
  const hiddenCount = list.filter((p) => p.hidden).length;
  const matchFiles = (files: string[]) =>
    query ? files.filter((f) => f.toLowerCase().includes(query)) : files;

  return (
    <div className="fixed inset-x-0 bottom-0 top-9 z-40 flex overflow-hidden bg-studio-bg text-sm text-slate-200">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-44 h-[30rem] w-[30rem] rounded-full bg-indigo-600/20 blur-[130px]" />
        <div className="absolute -bottom-52 right-0 h-[34rem] w-[34rem] rounded-full bg-fuchsia-600/10 blur-[150px]" />
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.13) 1px, transparent 0)',
            backgroundSize: '22px 22px',
          }}
        />
      </div>

      <aside className="relative z-10 flex w-80 shrink-0 flex-col border-r border-studio-border/80 bg-studio-panel/70 backdrop-blur-xl">
        <div className="flex h-14 items-center gap-2.5 border-b border-studio-border/70 px-4">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-fuchsia-500 shadow-lg shadow-indigo-900/40">
            <Sparkles className="h-4 w-4 text-white" />
          </span>
          <div className="leading-tight">
            <p className="text-[13px] font-semibold tracking-tight text-white">MotionForge</p>
            <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-slate-500">Studio</p>
          </div>
        </div>

        <div className="px-3 pb-1 pt-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Buscar proyecto o archivo…"
              aria-label="Buscar proyectos"
              className="w-full rounded-lg border border-studio-border bg-studio-bg/70 py-2 pl-9 pr-16 text-xs text-slate-200 outline-none transition placeholder:text-slate-500 focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
            />
            {input ? (
              <button
                type="button"
                onClick={() => { setInput(''); searchRef.current?.focus(); }}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 transition hover:bg-studio-elevated hover:text-slate-200"
              >
                <X className="h-3 w-3" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-studio-border bg-studio-elevated/70 px-1.5 py-0.5 font-mono text-[9px] text-slate-500">
                Ctrl K
              </kbd>
            )}
          </label>
          <p role="status" aria-live="polite" className="min-h-[1rem] px-1 pt-1.5 text-[10px] text-slate-500">
            {query ? `${found.length} de ${visible.length} coincidencias` : ''}
          </p>
        </div>

        <nav aria-label="Explorador de proyectos" className="min-h-0 flex-1 overflow-auto px-2 pb-2">
          {!found.length && (
            <p className="px-2 py-3 text-[11px] text-slate-500">
              {visible.length ? 'Sin coincidencias.' : 'Todavía no hay proyectos.'}
            </p>
          )}
          {found.map((p) => (
            <details key={p.rootPath} onContextMenu={context(p)} className="group" open={query ? true : undefined}>
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-300 transition hover:bg-studio-elevated/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400/70 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-3 w-3 shrink-0 text-slate-500 transition-transform group-open:rotate-90" />
                <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400/80" />
                <span className="truncate">{name(p)}</span>
                {p.pinned && <Pin className="h-3 w-3 shrink-0 fill-amber-400/20 text-amber-400" />}
                <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-600">
                  {matchFiles(p.files).length}
                </span>
              </summary>
              <ul className="mb-1 ml-6 space-y-0.5 border-l border-studio-border/60 pl-3">
                {matchFiles(p.files).slice(0, 60).map((f) => (
                  <li key={f} className="truncate py-0.5 font-mono text-[10px] text-slate-500">{f}</li>
                ))}
              </ul>
            </details>
          ))}
        </nav>

        <div className="flex items-center justify-between gap-2 border-t border-studio-border/70 px-3 py-2.5 text-[11px] text-slate-500">
          <span>
            {visible.length} {visible.length === 1 ? 'proyecto' : 'proyectos'}
          </span>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={reveal}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-slate-400 transition hover:bg-studio-elevated hover:text-slate-200"
            >
              <Eye className="h-3 w-3" />
              Mostrar ocultos ({hiddenCount})
            </button>
          )}
        </div>
      </aside>

      <main className="relative z-10 min-w-0 flex-1 overflow-auto">
        <div className="mx-auto w-full max-w-5xl px-8 py-10 lg:px-12">
          <header className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-indigo-400/80">
                Estudio de animación frontend
              </p>
              <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-white">
                MotionForge Studio
              </h1>
              <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-slate-400">
                Edita el DOM, anima capas en 2D y 3D y exporta el código en el framework que ya usas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-[13px] font-medium text-white shadow-lg shadow-indigo-900/30 transition hover:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/70"
              >
                <Plus className="h-4 w-4" />
                Crear proyecto
              </button>
              <button
                type="button"
                onClick={onOpen}
                className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-panel/70 px-4 py-2 text-[13px] text-slate-200 transition hover:border-slate-500/70 hover:bg-studio-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
              >
                <FolderOpen className="h-4 w-4 text-slate-400" />
                Importar proyecto
              </button>
            </div>
          </header>

          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-medium text-slate-300">Recientes</h2>
              {query && (
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="text-[11px] text-indigo-300 transition hover:text-indigo-200"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>

            {!visible.length ? (
              <div className="rounded-2xl border border-dashed border-studio-border/80 bg-studio-panel/30 px-6 py-14 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-studio-elevated/70 ring-1 ring-inset ring-white/5">
                  <FolderOpen className="h-5 w-5 text-slate-500" />
                </span>
                <p className="mt-4 text-[13px] text-slate-300">Aún no hay proyectos recientes.</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Abre uno y aparecerá aquí. La lista se guarda en este equipo.
                </p>
              </div>
            ) : !found.length ? (
              <div className="rounded-2xl border border-dashed border-studio-border/80 bg-studio-panel/30 px-6 py-12 text-center">
                <Search className="mx-auto h-5 w-5 text-slate-500" />
                <p className="mt-3 text-[13px] text-slate-300">Sin coincidencias para «{input.trim()}»</p>
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="mt-2 text-[11px] text-indigo-300 underline-offset-2 hover:text-indigo-200 hover:underline"
                >
                  Limpiar búsqueda
                </button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                {found.map((p) => (
                  <article
                    key={p.rootPath}
                    onClick={() => { if (!renaming) onOpenRecent(p); }}
                    onContextMenu={context(p)}
                    className="group relative flex cursor-pointer flex-col gap-3 rounded-xl border border-studio-border/90 bg-studio-panel/60 p-4 transition duration-150 hover:-translate-y-0.5 hover:border-indigo-500/60 hover:bg-studio-elevated/70 hover:shadow-xl hover:shadow-indigo-950/30"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500/25 to-fuchsia-500/20 ring-1 ring-inset ring-white/5">
                        <Folder className="h-4 w-4 text-indigo-300" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {renaming === p.rootPath ? (
                          <input
                            autoFocus
                            aria-label="Nuevo nombre"
                            defaultValue={p.alias || p.projectName}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={(e) => {
                              if (!cancelRename.current) patch(p, { alias: e.target.value.trim() });
                              cancelRename.current = false;
                              setRenaming(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                              else if (e.key === 'Escape') { cancelRename.current = true; e.currentTarget.blur(); }
                              e.stopPropagation();
                            }}
                            className="w-full rounded border border-indigo-500/50 bg-studio-bg px-2 py-1 text-[13px] text-white outline-none focus:ring-2 focus:ring-indigo-500/30"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onOpenRecent(p); }}
                            onDoubleClick={(e) => { e.stopPropagation(); startRename(p); }}
                            className="block w-full truncate text-left text-[13px] font-medium text-slate-100 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                          >
                            {name(p)}
                          </button>
                        )}
                        <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500" title={p.rootPath}>
                          {p.rootPath}
                        </p>
                      </div>
                      {p.pinned && <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-amber-400/20 text-amber-400" />}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={pill}>{p.detectedFramework}</span>
                      <span className={pill}>{p.detectedUiLib}</span>
                      <span className={pill}>
                        {p.files.length} {p.files.length === 1 ? 'archivo' : 'archivos'}
                      </span>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500 transition group-hover:text-slate-400">
                        Importar proyecto
                      </span>
                      <div className="flex items-center gap-0.5 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
                        <button
                          type="button"
                          aria-label={p.pinned ? `Desfijar ${p.projectName}` : `Fijar ${p.projectName}`}
                          onClick={(e) => { e.stopPropagation(); patch(p, { pinned: !p.pinned }); }}
                          className={`rounded p-1.5 transition hover:bg-studio-bg ${p.pinned ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'}`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Ocultar ${p.projectName}`}
                          onClick={(e) => { e.stopPropagation(); patch(p, { hidden: true }); }}
                          className="rounded p-1.5 text-slate-500 transition hover:bg-studio-bg hover:text-slate-200"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Opciones de ${p.projectName}`}
                          onClick={(e) => { e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, p }); }}
                          className="rounded p-1.5 text-slate-500 transition hover:bg-studio-bg hover:text-slate-200"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Quitar ${p.projectName} de la lista`}
                          onClick={(e) => { e.stopPropagation(); remove(p); }}
                          className="rounded p-1.5 text-slate-500 transition hover:bg-studio-bg hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <p className="mt-8 text-[10px] text-slate-600">
            Clic derecho en un proyecto para fijarlo, renombrarlo u ocultarlo. Quitarlo de la lista no
            borra archivos del disco.
          </p>
        </div>
      </main>

      {menu && (
        <div className="fixed inset-0 z-50" onClick={() => setMenu(null)} onContextMenu={() => setMenu(null)}>
          <div
            role="menu"
            aria-label={`Opciones de ${menu.p.projectName}`}
            style={{
              left: Math.min(menu.x, window.innerWidth - 200),
              top: Math.min(menu.y, window.innerHeight - 180),
            }}
            className="absolute flex w-48 flex-col gap-0.5 rounded-lg border border-studio-border bg-studio-elevated p-1 text-xs text-slate-200 shadow-2xl shadow-black/50"
          >
            <button
              type="button"
              autoFocus
              role="menuitem"
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition hover:bg-indigo-600 focus-visible:bg-indigo-600 focus-visible:outline-none"
              onClick={() => patch(menu.p, { pinned: !menu.p.pinned })}
            >
              <Pin className="h-3.5 w-3.5" />
              {menu.p.pinned ? 'Desfijar' : 'Fijar'}
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition hover:bg-indigo-600 focus-visible:bg-indigo-600 focus-visible:outline-none"
              onClick={() => startRename(menu.p)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Renombrar
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition hover:bg-indigo-600 focus-visible:bg-indigo-600 focus-visible:outline-none"
              onClick={() => patch(menu.p, { hidden: true })}
            >
              <EyeOff className="h-3.5 w-3.5" />
              Dejar de mostrar
            </button>
            <div className="my-0.5 h-px bg-studio-border/80" />
            <button
              type="button"
              role="menuitem"
              className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left text-rose-300 transition hover:bg-rose-600/90 hover:text-white focus-visible:bg-rose-600/90 focus-visible:text-white focus-visible:outline-none"
              onClick={() => remove(menu.p)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Borrar de la lista
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
