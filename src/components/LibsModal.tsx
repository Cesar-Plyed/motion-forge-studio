import React, { useState } from 'react';

export const installCommand = (libs: string[]) => {
  const names = libs
    .map((l) => l.split(/[ ,]/)[0])
    .filter((n) => !n.endsWith(':'))
    .map((n) => (n === 'animejs' ? 'animejs@4' : n));
  return names.length ? `npm install ${names.join(' ')}` : '';
};

export const LibsModal: React.FC<{ libs: string[]; onClose: () => void }> = ({ libs, onClose }) => {
  const [copied, setCopied] = useState(false);
  const command = installCommand(libs);
  return (
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Librerías necesarias" className="max-w-md w-full rounded-xl bg-studio-panel border border-studio-border p-5 text-sm text-slate-200">
        <h3 className="font-semibold mb-2">Librerías necesarias</h3>
        {libs.length ? (
          <ul className="list-disc pl-5 space-y-1">{libs.map((l) => <li key={l}>{l}</li>)}</ul>
        ) : (
          <p>No necesitas instalar nada.</p>
        )}
        {command && (
          <>
            <p className="mt-3 mb-1">Ejecuta esto en la carpeta de tu proyecto:</p>
            <code className="block select-all break-all rounded bg-studio-bg p-2 text-xs">{command}</code>
            <button onClick={() => navigator.clipboard.writeText(command).then(() => setCopied(true))} className="mt-2 text-xs underline">
              {copied ? 'Comando copiado' : 'Copiar comando'}
            </button>
            {command.includes('tailwindcss') && (
              <p className="mt-2 text-xs text-slate-400">Tailwind necesita además configurarse: sigue su guía de instalación para tu framework.</p>
            )}
          </>
        )}
        <button autoFocus onClick={onClose} className="mt-4 block px-4 py-1.5 rounded bg-indigo-600 text-white">Entendido</button>
      </div>
    </div>
  );
};
