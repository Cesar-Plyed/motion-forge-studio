import { allowFramework } from '../services/frameworkGuard';
import { peekModel } from '../services/models';
import { toJs, type Language } from '../services/language';
import React, { useState } from 'react';
import { X, Copy, Check, Download } from 'lucide-react';
import type {
  AnimationTrack,
  ExportEngineId,
  ImportedModel3D,
  RigTrack,
} from '../types/studio';
import { EXPORT_ENGINES, generateAnimationExport } from '../exporters/animationExporters';
import { buildComponent, requiredLibs, modelNodes, modelFile, COMPONENT_EXT } from '../exporters/componentExporter';
import type { ParsedDocument } from '../engine/domParser';
import type { FrameworkId, UiLibraryId } from '../types/studio';
import { LibsModal } from './LibsModal';

interface ExportModalProps {
  open: boolean;
  doc: ParsedDocument;
  framework: FrameworkId;
  uiLib: UiLibraryId;
  language?: Language;
  locked?: boolean;
  tracks: AnimationTrack[];
  rigTracks: RigTrack[];
  modelInfo: ImportedModel3D | null;
  duration: number;
  loop: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  doc,
  framework,
  uiLib,
  language = 'ts',
  locked,
  tracks,
  rigTracks,
  modelInfo,
  duration,
  loop,
  onClose,
}) => {
  const [engine, setEngine] = useState<ExportEngineId>('component');
  const [showLibs, setShowLibs] = useState(false);
  const [chosen, setChosen] = useState<Language | null>(null);
  const lang = chosen ?? language;
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const activeSpec = EXPORT_ENGINES.find((e) => e.id === engine)!;
  const models = modelNodes(doc.nodes);
  const rawExt = engine === 'component' ? COMPONENT_EXT[framework] : activeSpec.language;
  const react = engine === 'component' && framework === 'react';
  const ext = lang === 'js' ? rawExt.replace(/^ts/, 'js') : react ? 'tsx' : rawExt;
  const generated = engine === 'component'
    ? buildComponent(doc, framework, uiLib, tracks, duration, loop, rigTracks)
    : generateAnimationExport(
    engine,
    tracks,
    duration,
    loop,
    rigTracks,
    modelInfo
  );
  const outputCode = lang === 'js'
    ? toJs(generated)
    : react && generated.includes('<model-viewer')
      ? `${generated}\ndeclare module 'react' {\n  namespace JSX {\n    interface IntrinsicElements { 'model-viewer': any }\n  }\n}\n`
      : generated;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(outputCode);
    setCopied(true);
    setShowLibs(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    setShowLibs(true);
    const blob = new Blob([outputCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `motionforge-${engine}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl h-[78vh] bg-studio-panel border border-studio-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Exportador Multi-Motor de Animaciones (2D y 3D)</h3>
            <p className="text-xs text-slate-400">
              Compila tus pistas 2D ({tracks.length}) y 3D/Rig ({rigTracks.length}) en {duration}s al formato que prefieras.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-studio-elevated text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex overflow-hidden">
          <div className="w-64 border-r border-studio-border p-2.5 space-y-1 overflow-y-auto bg-studio-bg/50">
            {EXPORT_ENGINES.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  // Estas salidas solo sirven en React.
                  const reactOnly = ['framer-motion', 'react-spring', 'threejs-tsx'].includes(item.id);
                  if (locked && reactOnly && !allowFramework(framework, 'react')) return;
                  setEngine(item.id);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition border ${
                  engine === item.id
                    ? 'bg-indigo-600/25 border-indigo-500/50 text-white'
                    : 'border-transparent text-slate-300 hover:bg-studio-elevated'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{item.label}</span>
                  {item.status === 'planned' ? (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      Próx.
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono text-slate-500">.{item.language}</span>
                  )}
                </div>
              </button>
            ))}
          </div>

          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-studio-border flex items-center justify-between bg-studio-panel">
              <span className="text-xs text-slate-400">{activeSpec.description}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopy}
                  className="px-3 py-1 rounded-md text-xs bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar código'}
                </button>
                <button
                  onClick={handleDownload}
                  className="px-2.5 py-1 rounded-md text-xs bg-studio-elevated hover:bg-slate-700 text-slate-200 border border-studio-border flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Guardar .{ext}
                </button>
              </div>
            </div>
            {models.map((m) => (
              <a key={m.id} href={peekModel(m.attrs['data-model3d'])} download={modelFile(m)} className="px-4 py-1 text-xs underline text-amber-200">
                Descargar {modelFile(m)} (colócalo en public/models)
              </a>
            ))}
            {showLibs && (
              <LibsModal libs={requiredLibs(engine, framework, uiLib, models.length > 0)} onClose={() => setShowLibs(false)} />
            )}
            <label className="px-4 py-1 text-xs text-slate-300">
              Lenguaje{' '}
              <select value={lang} onChange={(e) => setChosen(e.target.value as Language)} className="bg-studio-panel border border-studio-border rounded px-1">
                <option value="ts">TypeScript</option>
                <option value="js">JavaScript</option>
              </select>
            </label>
            <pre className="flex-1 overflow-auto p-4 bg-[#090c11] text-xs font-mono text-indigo-100 leading-relaxed">
              <code>{outputCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
