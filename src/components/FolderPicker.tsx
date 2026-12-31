import React, { useEffect, useState } from 'react';

export interface Listing { path: string; parent: string; dirs: string[] }

/** Pide las carpetas al servidor local (npm run dev). Falla si no hay servidor. */
export async function listDirs(dirPath = ''): Promise<Listing> {
  const res = await fetch('/api/fs/dirs', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dirPath }),
  });
  if (!res.ok) throw new Error('No se pudo leer la carpeta');
  return res.json();
}

export const FolderPicker: React.FC<{ initial: Listing; onPick: (path: string) => void; onClose: () => void }> = ({ initial, onPick, onClose }) => {
  const [at, setAt] = useState(initial);
  const [error, setError] = useState('');
  useEffect(() => setAt(initial), [initial]);
  const go = (path: string) => listDirs(path).then((l) => { setAt(l); setError(''); }, (e) => setError(e.message));
  const row = 'block w-full text-left px-2 py-1 rounded hover:bg-indigo-600';

  return (
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Elegir carpeta" className="w-full max-w-md rounded-xl bg-studio-panel border border-studio-border p-4 text-sm text-slate-200">
        <p className="font-semibold break-all mb-2">{at.path}</p>
        <div className="h-64 overflow-auto border border-studio-border rounded p-1">
          {at.parent !== at.path && <button type="button" className={row} onClick={() => go(at.parent)}>⬆ Subir</button>}
          {at.dirs.map((d) => (
            <button type="button" key={d} className={row} onClick={() => go(`${at.path.replace(/[\\/]$/, '')}/${d}`)}>📁 {d}</button>
          ))}
        </div>
        {error && <p role="alert" className="text-rose-300 text-xs mt-1">{error}</p>}
        <div className="flex gap-2 mt-3">
          <button type="button" autoFocus className="px-3 py-1.5 rounded bg-indigo-600 text-white" onClick={() => onPick(at.path)}>Elegir esta carpeta</button>
          <button type="button" className="px-3 py-1.5" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
};
