import { allowFramework } from '../services/frameworkGuard';
import React, { useContext, useState } from 'react';
import { ScrollContext } from './ScrollContext';
import { findNodeById } from '../engine/domParser';
import type { CanvasNode, FrameworkId } from '../types/studio';
import { colorAt, scrollCode, scrollFile, wave } from '../exporters/scrollBounce';
import { Model3DView } from './Model3DView';
import { LibsModal } from './LibsModal';

export const ScrollEffectModal: React.FC<{ node: CanvasNode; language: 'ts' | 'js'; framework: FrameworkId; onClose: () => void }> = ({ node: initial, language, framework, onClose }) => {
  const { nodes, effects, apply } = useContext(ScrollContext);
  const [nodeId, setNodeId] = useState(initial.id);
  const previous = effects.find((e) => e.nodeId === initial.id);
  const [turns, setTurns] = useState(previous?.turns ?? 1);
  const [axis, setAxis] = useState<'x' | 'y' | 'z'>(previous?.axis ?? 'y');
  const [move, setMove] = useState(previous?.move ?? !initial.attrs['data-model3d']);
  const node = findNodeById(nodes, nodeId) ?? initial;
  const saved = effects.find((e) => e.nodeId === initial.id);
  const [area, setArea] = useState<'parent' | 'window'>(saved?.area ?? 'parent');
  const [speed, setSpeed] = useState(saved?.speed ?? 1);
  const [background, setBackground] = useState(!!saved?.colors);
  const [notice, setNotice] = useState('');
  const flat = (list: CanvasNode[], depth = 0): [CanvasNode, number][] =>
    list.flatMap((n) => (n.directive ? [] : [[n, depth] as [CanvasNode, number], ...flat(n.children, depth + 1)]));
  const [fw, setFw] = useState(framework);
  const [start, setStart] = useState({ x: saved?.startX ?? 0, y: saved?.startY ?? 0 });
  const clamp = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    const size = e.currentTarget.offsetWidth;
    setStart({ x: clamp((e.clientX - r.left - size / 2) / (r.width - size)), y: clamp((e.clientY - r.top - size / 2) / (r.height - size)) });
  };
  const [p, setP] = useState(0);
  const [hitsX, setHitsX] = useState(saved?.hitsX ?? 5);
  const [hitsY, setHitsY] = useState(saved?.hitsY ?? 3);
  const [colors, setColors] = useState(saved?.colors ?? ['#0f172a', '#4c1d95', '#be123c']);
  const [done, setDone] = useState(false);
  const code = scrollCode(node.id, { hitsX, hitsY, startX: start.x, startY: start.y, colors }, language, fw);
  const fileName = scrollFile(fw, language);
  const model = node.attrs['data-model3d'];
  const btn = 'px-3 py-1.5 rounded border border-studio-border';

  const copy = () => navigator.clipboard.writeText(code).then(() => setDone(true));
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(a.href);
    setDone(true);
  };
  const range = (label: string, value: number, set: (n: number) => void) => (
    <label className="flex items-center gap-2">{label}
      <input type="range" min={1} max={12} value={value} onChange={(e) => set(Number(e.target.value))} />{value}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Efecto scroll" className="w-full max-w-lg max-h-full overflow-auto rounded-xl bg-studio-panel border border-studio-border p-4 text-xs text-slate-200 space-y-3">
        <p className="text-sm font-semibold">Efecto scroll: arrastra el elemento y haz scroll</p>
        <div tabIndex={0} aria-label="Vista previa con scroll" className="h-64 overflow-y-auto rounded-lg"
          onScroll={(e) => { const t = e.currentTarget; setP(t.scrollTop / (t.scrollHeight - t.clientHeight)); }}>
          <div className="h-[1024px]">
            <div className="sticky top-0 h-64 overflow-hidden" style={{ background: background ? colorAt(p, colors) : '#fff' }}>
              <div className="absolute w-24 h-24 cursor-grab touch-none" tabIndex={0} aria-label="Posición inicial: arrastra o usa las flechas"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.closest('.overflow-y-auto')!.scrollTop = 0;
                  setP(0);
                }}
                onPointerMove={drag}
                onKeyDown={(e) => {
                  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
                  if (!d) return;
                  e.preventDefault();
                  setStart((s) => ({ x: clamp(s.x + d[0] * 0.05), y: clamp(s.y + d[1] * 0.05) }));
                }}
                style={model && !move
                  ? { left: 'calc(50% - 3rem)', top: 'calc(50% - 3rem)' }
                  : { left: `calc((100% - 6rem) * ${wave(start.x + p * speed * hitsX)})`, top: `calc((100% - 6rem) * ${wave(start.y + p * speed * hitsY)})` }}>
                {model ? <Model3DView url={model} format={node.attrs['data-format']} spin={{ axis, degrees: 360 * turns * speed }} progress={p} />
                  : <div className="w-full h-full rounded-xl bg-white/90 text-slate-900 flex items-center justify-center">{node.tag}</div>}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label>Componente{' '}
            <select value={nodeId} onChange={(e) => setNodeId(e.target.value)} className="bg-studio-panel border border-studio-border rounded max-w-[14rem]">
              {flat(nodes).map(([n, depth]) => (
                <option key={n.id} value={n.id}>{'— '.repeat(depth)}{n.attrs['data-model3d'] ? 'Modelo 3D' : `<${n.tag}>`} {n.text.slice(0, 24)}</option>
              ))}
            </select>
          </label>
          <label>Se mueve{' '}
            <select value={area} onChange={(e) => setArea(e.target.value as 'parent' | 'window')} className="bg-studio-panel border border-studio-border rounded">
              <option value="parent">Dentro de su padre</option>
              <option value="window">Por toda la ventana</option>
            </select>
          </label>
          <label className="flex items-center gap-1">Velocidad
            <input type="range" min={0.25} max={4} step={0.25} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />{speed}×
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={background} onChange={(e) => setBackground(e.target.checked)} />Cambiar fondo
          </label>
        </div>
        {model && (
          <div className="flex flex-wrap items-center gap-3 rounded border border-cyan-500/40 p-2">
            <label className="flex items-center gap-1">Vueltas del modelo
              <input type="range" min={0} max={10} step={0.25} value={turns} onChange={(e) => setTurns(Number(e.target.value))} />{turns}
            </label>
            <label>Eje{' '}
              <select value={axis} onChange={(e) => setAxis(e.target.value as 'x' | 'y' | 'z')} className="bg-studio-panel border border-studio-border rounded">
                <option value="y">Y (horizontal)</option>
                <option value="x">X (vertical)</option>
                <option value="z">Z (de frente)</option>
              </select>
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} />Además moverlo por la pantalla
            </label>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {range('Rebotes horizontales', hitsX, setHitsX)}
          {range('Rebotes verticales', hitsY, setHitsY)}
          <span className="flex items-center gap-1">Fondo
            {colors.map((c, i) => (
              <input key={i} type="color" aria-label={`Color ${i + 1}`} value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} />
            ))}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span>Posición inicial: {Math.round(start.x * 100)}%, {Math.round(start.y * 100)}%</span>
          <label>Framework{' '}
            <select value={fw} onChange={(e) => { const next = e.target.value as FrameworkId; if (allowFramework(fw, next)) setFw(next); }} className="bg-studio-panel border border-studio-border rounded">
              {['react', 'vue', 'angular', 'astro', 'html'].map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          {framework === 'react' && (
            <button autoFocus className={`${btn} bg-indigo-600 text-white`} onClick={() => {
              const ok = apply({ nodeId: node.id, area, hitsX, hitsY, startX: start.x, startY: start.y, speed, colors: background ? colors : null, ...(node.attrs['data-model3d'] ? { turns, axis, move } : {}) });
              if (ok) onClose();
              else setNotice('No encontré un `return (` en este componente.');
            }}>Aplicar al componente</button>
          )}
          <button className={btn} onClick={copy}>Copiar código</button>
          <button className={btn} onClick={download}>Descargar {fileName}</button>
          <button className={btn} onClick={onClose}>Cerrar</button>
        </div>
        {notice && <p role="status" className="text-amber-300">{notice}</p>}
      </div>
      {done && <LibsModal libs={model && framework !== 'react' ? ['@google/model-viewer (solo GLB/GLTF)'] : []} onClose={() => setDone(false)} />}
    </div>
  );
};
