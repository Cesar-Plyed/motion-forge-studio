import React, { useState } from 'react';

export type NewFileKind = 'file' | 'angular';

export const NewFileForm: React.FC<{ angular: boolean; onCreate: (kind: NewFileKind, name: string) => Promise<void> }> = ({ angular, onCreate }) => {
  const [kind, setKind] = useState<NewFileKind>(angular ? 'angular' : 'file');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate(kind, name.trim());
      setName('');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo crear.');
    }
    setBusy(false);
  };
  const field = 'bg-studio-bg border border-studio-border rounded px-1.5 py-1 text-xs';
  return (
    <div className="flex flex-col gap-1 p-1.5">
      <select className={field} value={kind} onChange={(e) => setKind(e.target.value as NewFileKind)}>
        <option value="file">Archivo</option>
        <option value="angular">Componente Angular</option>
      </select>
      <input className={field} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()}
        placeholder={kind === 'angular' ? 'mi-tarjeta' : 'src/app/datos.ts'} />
      <button className={`${field} hover:bg-white/5`} disabled={busy} onClick={create}>Crear</button>
    </div>
  );
};
