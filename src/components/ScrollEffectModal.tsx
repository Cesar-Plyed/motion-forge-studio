import React, { useState } from 'react';
import type { CanvasNode, FrameworkId } from '../types/studio';
import { colorAt, scrollCode, scrollFile, wave } from '../exporters/scrollBounce';
import { Model3DView } from './Model3DView';
import { LibsModal } from './LibsModal';

export const ScrollEffectModal: React.FC<{ node: CanvasNode; language: 'ts' | 'js'; framework: FrameworkId; onClose: () => void }> = ({ node, language, framework, onClose }) => {
  const [fw, setFw] = useState(framework);
  const [start, setStart] = useState({ x: 0, y: 0 });
  const clamp = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    const size = e.currentTarget.offsetWidth;
    setStart({ x: clamp((e.clientX - r.left - size / 2) / (r.width - size)), y: clamp((e.clientY - r.top - size / 2) / (r.height - size)) });
  };
  const [p, setP] = useState(0);
  const [hitsX, setHitsX] = useState(5);
  const [hitsY, setHitsY] = useState(3);
  const [colors, setColors] = useState(['#0f172a', '#4c1d95', '#be123c']);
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
            <div className="sticky top-0 h-64 overflow-hidden" style={{ background: colorAt(p, colors) }}>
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
                style={{ left: `calc((100% - 6rem) * ${wave(start.x + p * hitsX)})`, top: `calc((100% - 6rem) * ${wave(start.y + p * hitsY)})` }}>
                {model ? <Model3DView url={model} format={node.attrs['data-format']} />
                  : <div className="w-full h-full rounded-xl bg-white/90 text-slate-900 flex items-center justify-center">{node.tag}</div>}
              </div>
            </div>
          </div>
        </div>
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
            <select value={fw} onChange={(e) => setFw(e.target.value as FrameworkId)} className="bg-studio-panel border border-studio-border rounded">
              {['react', 'vue', 'angular', 'astro', 'html'].map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <button autoFocus className={`${btn} bg-indigo-600 text-white`} onClick={copy}>Copiar código</button>
          <button className={btn} onClick={download}>Descargar {fileName}</button>
          <button className={btn} onClick={onClose}>Cerrar</button>
        </div>
      </div>
      {done && <LibsModal libs={model ? ['@google/model-viewer (solo GLB/GLTF)'] : []} onClose={() => setDone(false)} />}
    </div>
  );
};
