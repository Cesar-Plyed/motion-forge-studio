import { FolderPicker, listDirs, type Listing } from './FolderPicker';
import React, { useRef, useState } from 'react';
import { X, FolderOpen, Cpu, Check, FolderSearch, Globe } from 'lucide-react';
import type { FrameworkId, ProjectInfo, UiLibraryId } from '../types/studio';
import {
  detectLocalProject,
  isDesktopRuntime,
  loadBrowserFileList,
  pickBrowserDirectory,
  pickLocalDirectory,
  supportsBrowserDirectoryPicker,
} from '../services/localFs';
import { FRAMEWORK_LIST } from '../adapters/frameworks';
import { UI_LIBRARIES } from '../adapters/uiLibraries';

interface ProjectDetectModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmProject: (project: ProjectInfo, framework: FrameworkId, uiLib: UiLibraryId) => void;
}

export const ProjectDetectModal: React.FC<ProjectDetectModalProps> = ({
  open,
  onClose,
  onConfirmProject,
}) => {
  const [dirPath, setDirPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<ProjectInfo | null>(null);
  const [chosenFw, setChosenFw] = useState<FrameworkId>('react');
  const [chosenUi, setChosenUi] = useState<UiLibraryId>('tailwind');
  const fallbackInputRef = useRef<HTMLInputElement>(null);
  const [listing, setListing] = useState<Listing | null>(null);

  if (!open) return null;

  const desktopMode = isDesktopRuntime();

  const applyDetectedInfo = (info: ProjectInfo) => {
    setDetected(info);
    setChosenFw(info.detectedFramework);
    setChosenUi(info.detectedUiLib);
  };

  const runDetection = async (targetPath: string) => {
    if (!targetPath.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const info = await detectLocalProject(targetPath.trim());
      applyDetectedInfo(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error analizando la carpeta.');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    await runDetection(dirPath);
  };

  const handleBrowseFolder = async () => {
    setError(null);
    if (desktopMode) {
      const picked = await pickLocalDirectory();
      if (picked) {
        setDirPath(picked);
        await runDetection(picked);
      }
      return;
    }

    // Web Browser Directory Picker (File System Access API + fallback)
    if (supportsBrowserDirectoryPicker()) {
      setLoading(true);
      try {
        const info = await pickBrowserDirectory();
        if (info) {
          setDirPath(info.rootPath);
          applyDetectedInfo(info);
        }
      } catch (err) {
        // Ignore user cancel (AbortError)
        if (err instanceof Error && err.name !== 'AbortError') {
          setError(err.message);
        }
      } finally {
        setLoading(false);
      }
    } else {
      // Con npm run dev se elige la ruta real y así se puede guardar; si no, se suben los archivos.
      listDirs().then(setListing, () => fallbackInputRef.current?.click());
    }
  };

  const pickPath = async (path: string) => {
    setListing(null);
    setDirPath(path);
    setError(null);
    setLoading(true);
    try {
      applyDetectedInfo(await detectLocalProject(path));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer la carpeta.');
    } finally {
      setLoading(false);
    }
  };

  const handleFallbackFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const info = await loadBrowserFileList(files);
      if (info) {
        setDirPath(info.rootPath);
        applyDetectedInfo(info);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo carpeta desde el navegador.');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      {listing && <FolderPicker initial={listing} onClose={() => setListing(null)} onPick={pickPath} />}
      <div className="w-full max-w-xl bg-studio-panel border border-studio-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-white">Abrir Proyecto Local y Detectar Stack</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-studio-elevated text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <form onSubmit={handleAnalyze} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-slate-300 font-medium">
                Carpeta del proyecto en tu equipo
              </label>
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                <Globe className="w-3 h-3 text-indigo-400" />
                {desktopMode ? 'Modo Nativo Tauri' : 'Explorador Web o Ruta Local'}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={dirPath}
                onChange={(e) => setDirPath(e.target.value)}
                placeholder="Ej: C:\proyectos\mi-app-react o /Users/tu/mi-app"
                className="flex-1 bg-studio-bg border border-studio-border rounded-lg px-3 py-2 text-slate-100 font-mono text-xs focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleBrowseFolder}
                disabled={loading}
                className="px-3 py-2 rounded-lg bg-studio-elevated hover:bg-slate-700 disabled:opacity-50 border border-indigo-500/40 text-indigo-200 font-medium flex items-center gap-1.5 shrink-0 transition"
                title={
                  desktopMode
                    ? 'Abrir explorador de carpetas del sistema (Tauri)'
                    : 'Buscar carpeta usando el explorador del navegador'
                }
              >
                <FolderSearch className="w-3.5 h-3.5 text-indigo-400" />
                <span>Explorar</span>
              </button>
              <button
                type="submit"
                disabled={loading || !dirPath.trim() || dirPath.startsWith('browser://')}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold shrink-0 transition"
              >
                {loading ? 'Analizando...' : 'Detectar'}
              </button>
            </div>

            {/* Hidden fallback input for browsers without showDirectoryPicker */}
            <input
              ref={fallbackInputRef}
              type="file"
              multiple
              // @ts-expect-error webkitdirectory is supported by Chromium/Firefox/Safari
              webkitdirectory=""
              directory=""
              onChange={handleFallbackFiles}
              className="hidden"
            />

            <p className="text-[11px] text-slate-400">
              Usa <strong className="text-slate-200">Explorar</strong> para elegir la carpeta directamente desde tu navegador (con lectura/guardado real), o pega la ruta absoluta y pulsa <strong className="text-slate-200">Detectar</strong>.
            </p>
          </form>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}

          {detected && (
            <div className="p-4 rounded-xl bg-studio-bg border border-studio-border space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <Cpu className="w-4 h-4" />
                <span>
                  Proyecto detectado: {detected.projectName} ({detected.files.length} vistas)
                </span>
              </div>

              <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                {detected.signals.map((sig, idx) => (
                  <li key={idx}>{sig}</li>
                ))}
              </ul>

              <div className="pt-2 border-t border-studio-border space-y-3">
                <p className="text-slate-200 font-medium">
                  ¿Confirmas el framework y librería UI para este proyecto?
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Framework</label>
                    <select
                      value={chosenFw}
                      onChange={(e) => setChosenFw(e.target.value as FrameworkId)}
                      className="w-full bg-studio-panel border border-studio-border rounded-md px-2 py-1.5 text-white"
                    >
                      {FRAMEWORK_LIST.map((fw) => (
                        <option key={fw.id} value={fw.id}>
                          {fw.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400">Librería UI / CSS</label>
                    <select
                      value={chosenUi}
                      onChange={(e) => setChosenUi(e.target.value as UiLibraryId)}
                      className="w-full bg-studio-panel border border-studio-border rounded-md px-2 py-1.5 text-white"
                    >
                      {Object.values(UI_LIBRARIES).map((lib) => (
                        <option key={lib.id} value={lib.id}>
                          {lib.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {detected.files.length === 0 && (
                  <p role="alert" className="text-xs text-amber-300">
                    No hay vistas compatibles. Se admiten React, Vue, Astro, Angular y HTML; Blade (Laravel) ya no.
                  </p>
                )}
                <button
                  onClick={() => {
                    onConfirmProject(detected, chosenFw, chosenUi);
                    onClose();
                  }}
                  disabled={detected.files.length === 0}
                  className="disabled:opacity-40 disabled:cursor-not-allowed w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirmar y abrir proyecto</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
