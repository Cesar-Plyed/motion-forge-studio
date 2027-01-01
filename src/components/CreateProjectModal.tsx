import { FolderPicker, listDirs, type Listing } from './FolderPicker';
import React, { useState } from 'react';
import type { ProjectInfo } from '../types/studio';
import { createCommand, scaffold, TEMPLATES, TemplateId } from '../services/scaffold';
import { createInHandle, detectLocalProject, readLocalFile, supportsBrowserDirectoryPicker, writeLocalFile } from '../services/localFs';
import { CAN_SAVE } from '../services/env';

export const CreateProjectModal: React.FC<{
  onClose: () => void;
  onBlank: () => void;
  onCreated: (p: ProjectInfo) => void;
}> = ({ onClose, onBlank, onCreated }) => {
  const [name, setName] = useState('mi-app');
  const [template, setTemplate] = useState<TemplateId>('react');
  const [parent, setParent] = useState('');
  const [handle, setHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState<Listing | null>(null);
  const browse = () => listDirs(parent).then(setListing, () => setMessage('Elegir carpeta necesita npm run dev. Escribe la ruta.'));
  const validName = /^[a-z0-9][a-z0-9._-]*$/.test(name);
  const field = 'w-full mt-1 bg-studio-bg border border-studio-border rounded px-2 py-1.5';

  const pick = async () => {
    try {
      setHandle(await (window as any).showDirectoryPicker({ mode: 'readwrite' }));
      setParent('');
    } catch { /* cancelado */ }
  };

  const create = async () => {
    setBusy(true);
    setMessage('');
    try {
      const files = scaffold(template, name);
      if (handle) onCreated(await createInHandle(handle, name, files));
      else {
        const root = `${parent.trim().replace(/[\\/]+$/, '')}/${name}`;
        for (const rel of Object.keys(files)) {
          if (await readLocalFile(`${root}/${rel}`).then(() => true, () => false))
            throw new Error(`Ya existe ${rel} en esa carpeta. Elige otro nombre.`);
        }
        for (const [rel, content] of Object.entries(files)) await writeLocalFile(`${root}/${rel}`, content);
        onCreated(await detectLocalProject(root));
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo crear el proyecto.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      {listing && (
        <FolderPicker initial={listing} onClose={() => setListing(null)} onPick={(p) => { setParent(p); setListing(null); }} />
      )}
      <form role="dialog" aria-modal="true" aria-label="Crear proyecto" onSubmit={(e) => { e.preventDefault(); create(); }}
        className="w-full max-w-md rounded-xl bg-studio-panel border border-studio-border p-5 text-sm text-slate-200 space-y-3">
        <h2 className="font-semibold">Crear proyecto</h2>
        <label className="block">Nombre
          <input autoFocus className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">Framework
          <select className={field} value={template} onChange={(e) => setTemplate(e.target.value as TemplateId)}>
            {Object.entries(TEMPLATES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="block">¿Dónde se guardará?
          <input className={field} placeholder="Ruta completa, ej. /home/tu/proyectos" value={handle ? `Carpeta elegida: ${handle.name}` : parent}
            readOnly={!!handle} onChange={(e) => setParent(e.target.value)} />
        </label>
        {(handle || parent.trim()) && (
          <p className="text-xs break-all">
            Se guardará en: <code className="text-emerald-300">{handle ? handle.name : parent.trim().replace(/[\\/]+$/, '')}/{name}</code>
            {handle && ' (el navegador no revela la ruta completa; escríbela si quieres verla entera)'}
          </p>
        )}
        <div className="flex gap-3 text-xs underline">
          {CAN_SAVE && <button type="button" onClick={supportsBrowserDirectoryPicker() ? pick : browse}>Elegir carpeta…</button>}
          {handle && <button type="button" onClick={() => setHandle(null)}>Escribir ruta</button>}
        </div>
        <p className="text-xs text-slate-400">Después ejecuta <code>npm install</code> y <code>npm run dev</code>. Para la plantilla oficial completa: <code className="select-all">{createCommand(template, name)}</code></p>
        {!validName && <p className="text-amber-300">Usa minúsculas, números, puntos o guiones, sin espacios.</p>}
        {!CAN_SAVE && <p className="text-amber-300">Crear carpetas solo funciona ejecutando la app localmente.</p>}
        {message && <p role="alert" className="text-rose-300">{message}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!CAN_SAVE || busy || !validName || !(handle || parent.trim())} className="px-4 py-1.5 rounded bg-indigo-600 text-white disabled:opacity-40">{busy ? 'Creando…' : 'Crear'}</button>
          <button type="button" onClick={onBlank} className="px-3 py-1.5 rounded border border-studio-border">Lienzo en blanco</button>
          <button type="button" onClick={onClose} className="px-3 py-1.5">Cancelar</button>
        </div>
      </form>
    </div>
  );
};
