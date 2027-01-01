import { createPortal } from 'react-dom';
import { DepthModal } from './DepthModal';
import { ToolbarSlot } from './RealPreview';
import { MoreHorizontal } from 'lucide-react';
import { MODEL_EXT } from '../services/models';
import { ScrollEffectModal } from './ScrollEffectModal';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CanvasNode, FrameworkId, ProjectInfo } from '../types/studio';
import { parseCodeToNodes } from '../engine/domParser';
import { readLocalFile } from '../services/localFs';
import { ACTIONS, ActionId, comboFor, comboFrom, isTyping, matches, resetCombos, setCombo } from '../services/shortcuts';

export const LayoutContext = createContext<{
  project: ProjectInfo | null;
  activeFilePath: string | null;
  importModel?: (file: File) => void;
  openFile?: (relativePath: string) => void;
}>({
  project: null, activeFilePath: null,
});

// {children} solo cuenta dentro del JSX, no en la firma de la función ni en una asignación.
const SLOT = /<slot\b[^>]*\/>|<slot\b[^>]*>[\s\S]*?<\/slot>|(?<![(,=:?]\s*|\b(?:const|let|var)\s+)\{\s*(?:props\.)?children\s*\}|<(Outlet|router-outlet|router-view|RouterView|NuxtPage)\b[^>]*?(?:\/>|>\s*<\/\1>)/;
export const withSlot = (code: string) => (SLOT.test(code) ? code.replace(SLOT, '<div data-mf-slot="1"></div>') : null);
const HIDDEN = ['head', 'meta', 'title', 'link', 'script', 'style'];
const VOID = ['img', 'input', 'br', 'hr', 'source', 'wbr', 'area', 'col', 'embed', 'track'];

const draw = (n: CanvasNode, view: React.ReactNode): React.ReactNode => {
  if (n.attrs['data-mf-slot']) return <React.Fragment key={n.id}>{view}</React.Fragment>;
  if (HIDDEN.includes(n.tag)) return null;
  const Tag: any = /^[a-z][a-z0-9-]*$/i.test(n.tag) && !['html', 'body'].includes(n.tag) ? n.tag.toLowerCase() : 'div';
  return (
    <Tag key={n.id} className={n.classes} style={n.inlineStyle}>
      {VOID.includes(Tag) ? undefined : <>{n.text}{n.children.map((c) => draw(c, view))}</>}
    </Tag>
  );
};

// Se conserva al cambiar de vista, aunque el lienzo se vuelva a montar.
const memory = { hidden: false, chosen: '' };

export const LayoutFrame: React.FC<{ framework: FrameworkId; selected?: CanvasNode | null; children: React.ReactNode }> = ({ framework, selected, children }) => {
  const [scrolling, setScrolling] = useState<CanvasNode | null>(null);
  const { project, activeFilePath, importModel, openFile } = useContext(LayoutContext);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(false);
  const [notice, setNotice] = useState('');
  const receive = (file?: File | null) => {
    if (!file) return;
    if (!MODEL_EXT.test(file.name)) return setNotice('Formato no compatible. Usa .glb, .gltf, .fbx u .obj');
    setNotice(/\.glb$/i.test(file.name) ? '' : 'Recomendado .glb: otros formatos pueden fallar al exportar.');
    importModel?.(file);
  };
  const receiveRef = useRef(receive);
  receiveRef.current = receive;
  useEffect(() => {
    // En toda la ventana, para que soltar fuera del lienzo no abra el archivo en el navegador.
    const over = (e: DragEvent) => e.dataTransfer?.types.includes('Files') && e.preventDefault();
    const drop = (e: DragEvent) => {
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      e.preventDefault();
      receiveRef.current(file);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);
  const [layouts, setLayouts] = useState<{ path: string; code: string }[]>([]);
  const [chosen, setChosen] = useState(memory.chosen);
  const [hidden, setHidden] = useState(memory.hidden);
  useEffect(() => { memory.hidden = hidden; memory.chosen = chosen; }, [hidden, chosen]);
  const [editing, setEditing] = useState(false);
  const [waiting, setWaiting] = useState<ActionId | null>(null);
  const slot = useContext(ToolbarSlot);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let alive = true;
    const paths = (project?.files ?? []).filter((f) => /layout|(^|\/)(App|app\.component)\./i.test(f));
    Promise.all(paths.map(async (path) => {
      try {
        const code = withSlot((await readLocalFile(`${project!.rootPath}/${path}`)).content);
        return code ? { path, code } : null;
      } catch { return null; }
    })).then((found) => alive && setLayouts(found.filter((x): x is { path: string; code: string } => !!x)));
    return () => { alive = false; };
  }, [project, activeFilePath]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (waiting) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
        if (e.key !== 'Escape') setCombo(waiting, comboFrom(e));
        setWaiting(null);
      } else if (!isTyping(e) && matches(e, 'toggleLayout')) {
        e.preventDefault();
        setHidden((h) => !h);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [waiting]);

  const usable = layouts.filter((l) => !activeFilePath?.endsWith(l.path));
  const layout = usable.find((l) => l.path === chosen) ?? usable[0];
  const parsed = useMemo(() => (layout ? parseCodeToNodes(layout.code, framework).nodes : null), [layout?.code, framework]);
  // Si el layout no conserva el hueco, se muestra la vista sola: nunca debe desaparecer.
  const hasSlot = (list: CanvasNode[]): boolean => list.some((n) => !!n.attrs['data-mf-slot'] || hasSlot(n.children));
  const nodes = !hidden && parsed && hasSlot(parsed) ? parsed : null;
  const item = 'block w-full text-left px-3 py-1.5 rounded hover:bg-studio-elevated disabled:opacity-40 disabled:hover:bg-transparent';
  const btn = 'px-2 py-1 rounded border border-studio-border bg-studio-panel text-slate-200';
  const run = (action: () => void) => () => { setMenu(false); action(); };
  const pop = 'absolute right-0 top-full mt-1 z-50 w-64 p-1 rounded-lg border border-studio-border bg-studio-panel shadow-2xl text-xs text-slate-200';

  const toolbar = (
    /* El fondo del lienzo deselecciona al presionar: el menú y sus diálogos no deben llegar a él. */
    <div className="relative flex items-center gap-2 text-xs" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      {notice && <span role="status" className="text-amber-300">{notice}</span>}
      <button className={btn} aria-label="Más herramientas" title="Más herramientas" aria-expanded={menu} onClick={() => { setMenu(!menu); setEditing(false); }}>
        <MoreHorizontal className="w-4 h-4" />
      </button>
      <input ref={fileInput} type="file" accept=".glb,.gltf,.fbx,.obj" className="hidden"
        onChange={(e) => { receive(e.target.files?.[0]); e.target.value = ''; }} />
      {(menu || editing) && <div className="fixed inset-0 z-40" onClick={() => { setMenu(false); setEditing(false); setWaiting(null); }} />}
      {menu && (
        <div className={pop}>
          <button className={item} onClick={run(() => setHidden(!hidden))}>
            {hidden ? 'Mostrar' : 'Ocultar'} layout ({comboFor('toggleLayout')})
          </button>
          {usable.length > 1 && (
            <select aria-label="Layout" className={`${btn} w-full`} value={layout?.path} onChange={(e) => setChosen(e.target.value)}>
              {usable.map((l) => <option key={l.path}>{l.path}</option>)}
            </select>
          )}
          {layout ? (
            <button className={item} onClick={run(() => openFile?.(layout.path))}>Editar layout</button>
          ) : (
            <div className="px-3 py-1.5 text-slate-500">{activeFilePath && /layout|app\.component|\/App\./i.test(activeFilePath) ? 'Editando el layout' : 'Sin layout detectado'}</div>
          )}
          <button className={item} onClick={run(() => setEditing(true))}>Atajos</button>
          <button className={item} onClick={run(() => setPhoto(true))}>Foto 3D</button>
          <button className={item} onClick={run(() => fileInput.current?.click())}>Importar 3D</button>
          <button className={item} disabled={!selected} title="Selecciona un elemento" onClick={run(() => setScrolling(selected ?? null))}>
            Efecto scroll
          </button>
        </div>
      )}
      {editing && (
        <div className={pop}>
          {(Object.keys(ACTIONS) as ActionId[]).map((id) => (
            <div key={id} className="flex items-center justify-between px-2 py-1">
              <span>{ACTIONS[id].label}</span>
              <button className={btn} onClick={() => setWaiting(id)}>{waiting === id ? 'Pulsa las teclas…' : comboFor(id)}</button>
            </div>
          ))}
          <button className="underline px-2 py-1" onClick={() => { resetCombos(); setEditing(false); }}>Restablecer</button>
        </div>
      )}
      {scrolling && createPortal(
        <ScrollEffectModal node={scrolling} framework={framework} language={project?.language ?? 'js'} onClose={() => setScrolling(null)} />,
        document.body
      )}
      {photo && createPortal(<DepthModal language={project?.language ?? 'js'} onClose={() => setPhoto(false)} />, document.body)}
    </div>
  );

  return (
    <div className="w-full flex flex-col items-center gap-3">
      {slot && createPortal(toolbar, slot)}
      {nodes ? (
        <div className="w-full" onClickCapture={(e) => e.preventDefault()}>{nodes.map((n) => draw(n, children))}</div>
      ) : <div className="w-full [&>*]:mx-auto">{children}</div>}
    </div>
  );
};
