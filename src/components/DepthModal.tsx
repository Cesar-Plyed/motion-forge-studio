import React, { useEffect, useRef, useState } from 'react';
import { depthParallax } from '../runtime/depthParallax.js';
import { depthCode } from '../exporters/depthCode';
import { estimateDepth } from '../services/estimateDepth';
import { LibsModal } from './LibsModal';

export const DepthModal: React.FC<{ language: 'ts' | 'js'; onClose: () => void }> = ({ language, onClose }) => {
  const [image, setImage] = useState('');
  const [depth, setDepth] = useState('');
  const [strength, setStrength] = useState(0.03);
  const [invert, setInvert] = useState(false);
  const [mode, setMode] = useState<'mouse' | 'scroll'>('mouse');
  const [status, setStatus] = useState('');
  const [done, setDone] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const value = invert ? -strength : strength;

  useEffect(() => {
    if (!image || !depth) return;
    return depthParallax(stage.current!, { image, depth, strength: value, mode });
  }, [image, depth, value, mode]);

  const pick = (set: (url: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) set(URL.createObjectURL(file));
  };
  const generate = async () => {
    setStatus('Generando mapa… la primera vez descarga el modelo.');
    try {
      setDepth(await estimateDepth(image));
      setStatus('');
    } catch {
      setStatus('No se pudo generar. Revisa tu conexión o sube tu propio mapa.');
    }
  };
  const save = (href: string, name: string) => Object.assign(document.createElement('a'), { href, download: name }).click();
  const code = () => depthCode(value, mode, language);
  const btn = 'px-3 py-1.5 rounded border border-studio-border disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Foto 3D" className="w-full max-w-lg max-h-full overflow-auto rounded-xl bg-studio-panel border border-studio-border p-4 text-xs text-slate-200 space-y-3">
        <p className="text-sm font-semibold">Foto 3D con mapa de profundidad</p>
        <label className="block">Imagen <input autoFocus type="file" accept="image/*" onChange={pick(setImage)} /></label>
        <label className="block">Mapa de profundidad <input type="file" accept="image/*" onChange={pick(setDepth)} /></label>
        <button className={btn} disabled={!image} onClick={generate}>Generar mapa automáticamente</button>
        {status && <p role="status" className="text-amber-300">{status}</p>}
        <div ref={stage} className="mx-auto max-w-sm" />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">Intensidad
            <input type="range" min={0.01} max={0.08} step={0.005} value={strength} onChange={(e) => setStrength(Number(e.target.value))} />
          </label>
          <label>Reacciona a{' '}
            <select value={mode} onChange={(e) => setMode(e.target.value as 'mouse' | 'scroll')} className="bg-studio-panel border border-studio-border rounded">
              <option value="mouse">Mouse</option>
              <option value="scroll">Scroll</option>
            </select>
          </label>
          <label><input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Lo oscuro está cerca</label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={`${btn} bg-indigo-600 text-white`} onClick={() => navigator.clipboard.writeText(code()).then(() => setDone(true))}>Copiar código</button>
          <button className={btn} onClick={() => { const url = URL.createObjectURL(new Blob([code()])); save(url, `depthParallax.${language}`); URL.revokeObjectURL(url); setDone(true); }}>Descargar .{language}</button>
          <button className={btn} disabled={!depth} onClick={() => save(depth, 'foto-depth.png')}>Descargar mapa</button>
          <button className={btn} onClick={onClose}>Cerrar</button>
        </div>
      </div>
      {done && <LibsModal libs={[]} onClose={() => setDone(false)} />}
    </div>
  );
};
