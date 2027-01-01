import { CAN_SAVE } from '../services/env';
import React, { createContext, useState } from 'react';

/** Hueco en la barra de Editar / Vista real donde el lienzo coloca su menú. */
export const ToolbarSlot = createContext<HTMLElement | null>(null);

const KEY = 'mf-preview-url';
const initialUrl = () => {
  try { return localStorage.getItem(KEY) || 'http://localhost:3000'; } catch { return 'http://localhost:3000'; }
};

/** Muestra el lienzo de edición o la página que entrega el servidor del proyecto. */
export const RealPreview: React.FC<{ version: string; children: React.ReactNode }> = ({ version, children }) => {
  const [real, setReal] = useState(false);
  const [url, setUrl] = useState(initialUrl);
  const [src, setSrc] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'down' | 'invalid'>('idle');
  const [reload, setReload] = useState(0);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const open = async () => {
    const target = url.trim();
    if (!/^https?:\/\//i.test(target)) return setState('invalid');
    setState('checking');
    try {
      // no-cors: no deja leer la respuesta, pero falla si no hay servidor.
      await fetch(target, { mode: 'no-cors', cache: 'no-store' });
      try { localStorage.setItem(KEY, target); } catch { /* sin almacenamiento */ }
      setSrc(target);
      setReload((n) => n + 1);
      setState('ok');
    } catch {
      setState('down');
    }
  };
  const tab = (active: boolean) => `px-3 py-1 rounded text-xs ${active ? 'bg-indigo-600 text-white' : 'text-slate-300'}`;

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col">
      <div className="flex items-center gap-2 p-1 border-b border-studio-border bg-studio-panel">
        <button className={tab(!real)} aria-pressed={!real} onClick={() => setReal(false)}>Editar</button>
        {CAN_SAVE && <button className={tab(real)} aria-pressed={real} onClick={() => { setReal(true); if (!src) open(); }}>Vista real</button>}
        {real && (
          <>
            <input
              aria-label="Dirección de tu aplicación"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && open()}
              className="flex-1 min-w-0 bg-studio-bg border border-studio-border rounded px-2 py-1 text-xs text-slate-200"
            />
            <button className={tab(false)} onClick={open}>Cargar</button>
          </>
        )}
        <div ref={setSlot} className={`flex items-center gap-2 ${real ? '' : 'ml-auto'}`} />
      </div>
      {!real ? (
        <ToolbarSlot.Provider value={slot}>
          <div className="flex-1 min-h-0 flex flex-col">{children}</div>
        </ToolbarSlot.Provider>
      ) : state === 'ok' ? (
        <iframe key={`${reload}-${version}`} src={src} title="Vista real de tu aplicación" className="flex-1 w-full bg-white" />
      ) : (
        <p role="status" className="m-auto max-w-sm p-4 text-center text-sm text-slate-300">
          {state === 'checking' && 'Conectando…'}
          {state === 'invalid' && 'Escribe una dirección que empiece con http:// o https://'}
          {(state === 'down' || state === 'idle') &&
            'Asegúrate de que tu aplicación esté corriendo (por ejemplo, con npm run dev), revisa la dirección y pulsa Cargar.'}
        </p>
      )}
    </div>
  );
};
