import React, { useState } from 'react';
import { X, Bot, Copy, Check, Terminal } from 'lucide-react';

interface McpInfoModalProps {
  open: boolean;
  mcpConnected: boolean;
  onClose: () => void;
}

export const McpInfoModal: React.FC<McpInfoModalProps> = ({
  open,
  mcpConnected,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        'motionforge-studio': {
          command: 'node',
          args: ['/RUTA/A/motionforge-studio/mcp-server/index.mjs'],
          env: {
            MOTIONFORGE_BRIDGE_URL: 'http://127.0.0.1:5173',
          },
        },
      },
    },
    null,
    2
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(configSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-studio-panel border border-studio-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Servidor MCP para IA Local (Control Total)</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-studio-elevated text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-300">
          <div className="flex items-center justify-between p-3 rounded-xl bg-studio-bg border border-studio-border">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  mcpConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <div>
                <div className="font-semibold text-white">
                  {mcpConnected
                    ? 'Puente en vivo activo (http://127.0.0.1:5173)'
                    : 'Modo autónomo disponible (inicia npm run dev para sincronía visual en vivo)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  Expone 20 herramientas MCP y 2 recursos para que tu IA local opere el estudio completo.
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-200 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                Configuración para Claude Desktop / Cursor / Windsurf / Cline / Ollama MCP:
              </span>
              <button
                onClick={handleCopy}
                className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] flex items-center gap-1"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copiado' : 'Copiar JSON'}
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#090c11] border border-studio-border font-mono text-[11px] text-indigo-100 overflow-x-auto">
              <code>{configSnippet}</code>
            </pre>
            <p className="text-[11px] text-slate-400">
              Cambia <code className="text-indigo-300">/RUTA/A/motionforge-studio/mcp-server/index.mjs</code> por la ruta real donde descomprimiste este proyecto.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] bg-studio-bg p-3 rounded-xl border border-studio-border">
            <div>
              <span className="text-emerald-300 font-semibold block mb-1">Diseño y Archivos:</span>
              <ul className="text-slate-400 space-y-0.5 list-disc list-inside">
                <li>Detectar y abrir proyectos locales</li>
                <li>Agregar, editar, mover y rotar bloques</li>
                <li>Cambiar framework y librería UI</li>
                <li>Guardar cambios en disco (Ctrl+S)</li>
              </ul>
            </div>
            <div>
              <span className="text-amber-300 font-semibold block mb-1">Timeline y Exportación:</span>
              <ul className="text-slate-400 space-y-0.5 list-disc list-inside">
                <li>Crear pistas y fijar keyframes</li>
                <li>Ajustar curvas Bézier, delay y loop</li>
                <li>Reproducir / pausar / mover cabezal</li>
                <li>Exportar a CSS, GSAP, Framer o Three.js</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
