import { LibsModal } from './LibsModal';
import { requiredLibs } from '../exporters/componentExporter';
import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Download,
  Wand2,
  Puzzle,
  Sparkles,
} from 'lucide-react';
import type { FrameworkId, UiLibraryId } from '../types/studio';
import { FRAMEWORK_ADAPTERS } from '../adapters/frameworks';
import { formatStudioCode } from '../engine/codeFormatter';
import {
  BUILTIN_AUTOCOMPLETE_PLUGINS,
  buildAutocompleteContext,
  collectPluginSuggestions,
  type AutocompleteSuggestion,
} from '../plugins/autocomplete';

interface CodeEditorPanelProps {
  code: string;
  framework: FrameworkId;
  uiLib: UiLibraryId;
  activeFilePath: string | null;
  isDirty: boolean;
  onChangeCode: (nextCode: string) => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCodeHtml(source: string): string {
  const escaped = escapeHtml(source);
  return escaped.replace(
    /(&lt;!--[\s\S]*?--&gt;|\/\/[^\n]*|&lt;\/?[a-zA-Z0-9-]+|\/?&gt;|\b(?:className|class|style|data-mf-id|type|placeholder|role|id|src|href)(?==)|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|@[a-zA-Z]+|\b(?:import|export|from|function|return|const|let|var|new|if|else)\b)/g,
    (token) => {
      if (token.startsWith('&lt;!--') || token.startsWith('//')) {
        return `<span class="text-slate-500 italic">${token}</span>`;
      }
      if (token.startsWith('&lt;/') || token.startsWith('&lt;') || token === '&gt;' || token === '/&gt;') {
        return `<span class="text-sky-400 font-semibold">${token}</span>`;
      }
      if (token.startsWith('"') || token.startsWith("'")) {
        return `<span class="text-amber-300">${token}</span>`;
      }
      if (token.startsWith('@')) {
        return `<span class="text-rose-400 font-semibold">${token}</span>`;
      }
      if (
        /^(import|export|from|function|return|const|let|var|new|if|else)$/.test(token)
      ) {
        return `<span class="text-purple-400 font-medium">${token}</span>`;
      }
      return `<span class="text-emerald-300">${token}</span>`;
    }
  );
}

export const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({
  code,
  framework,
  uiLib,
  activeFilePath,
  isDirty,
  onChangeCode,
}) => {
  const [copied, setCopied] = useState(false);
  const [formattedToast, setFormattedToast] = useState(false);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [enabledPlugins, setEnabledPlugins] = useState<Set<string>>(
    () =>
      new Set(
        BUILTIN_AUTOCOMPLETE_PLUGINS.filter((p) => p.enabledByDefault).map((p) => p.id)
      )
  );
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const adapter = FRAMEWORK_ADAPTERS[framework];
  const lines = useMemo(() => code.split('\n'), [code]);
  const highlightedHtml = useMemo(() => highlightCodeHtml(code) + '\n', [code]);

  const [showLibs, setShowLibs] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setShowLibs(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleFormat = () => {
    const formatted = formatStudioCode(code, framework);
    if (formatted !== code) {
      onChangeCode(formatted);
    }
    setFormattedToast(true);
    setTimeout(() => setFormattedToast(false), 1400);
  };

  const handleDownload = () => {
    setShowLibs(true);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vista-motionforge${adapter.extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursorAndAutocomplete = (nextCode: string, offset: number, forceOpen = false) => {
    const before = nextCode.slice(0, offset);
    const lineNum = before.split('\n').length;
    const colNum = offset - before.lastIndexOf('\n');
    setCursorPos({ line: lineNum, col: colNum });

    const ctx = buildAutocompleteContext(nextCode, offset, framework, uiLib);
    const shouldTrigger =
      forceOpen ||
      ctx.lineTextBeforeCursor.endsWith('<') ||
      ctx.lineTextBeforeCursor.endsWith('@') ||
      (ctx.insideClassAttr && ctx.currentWord.length >= 1) ||
      (ctx.currentWord.length >= 2);

    if (shouldTrigger) {
      const list = collectPluginSuggestions(ctx, enabledPlugins);
      setSuggestions(list);
      setSelectedSuggestionIdx(0);
    } else {
      setSuggestions([]);
    }
  };

  const applySuggestion = (sug: AutocompleteSuggestion) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const offset = ta.selectionStart;
    const start = Math.max(0, offset - sug.replaceLength);
    const nextCode = code.slice(0, start) + sug.insertText + code.slice(offset);
    onChangeCode(nextCode);
    setSuggestions([]);
    const nextCursor = start + sug.insertText.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      updateCursorAndAutocomplete(code, e.currentTarget.selectionStart, true);
      return;
    }

    if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      handleFormat();
      return;
    }

    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIdx((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySuggestion(suggestions[selectedSuggestionIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestions([]);
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const nextCode = code.slice(0, start) + '  ' + code.slice(end);
      onChangeCode(nextCode);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const togglePlugin = (id: string) => {
    setEnabledPlugins((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0b0e14] border-l border-studio-border min-w-[290px] overflow-hidden relative">
      {/* Editor Top Bar */}
      <div className="h-9 px-3 bg-studio-panel/85 border-b border-studio-border flex items-center justify-between text-[11px] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${adapter.badgeColor}`}>
            {adapter.label}
          </span>
          <span className="text-slate-400 font-mono truncate">
            {activeFilePath || `vista-independiente${adapter.extension}`}
          </span>
          {isDirty && (
            <span className="text-[10px] text-amber-400 font-medium shrink-0">
              • Sin guardar
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleFormat}
            className="px-2 py-1 rounded bg-studio-elevated hover:bg-indigo-600/30 border border-studio-border hover:border-indigo-500/40 text-slate-200 flex items-center gap-1 transition"
            title="Formatear e indentar código (Shift+Alt+F)"
          >
            <Wand2 className="w-3 h-3 text-indigo-400" />
            <span>{formattedToast ? 'Formateado' : 'Formatear'}</span>
          </button>

          <button
            onClick={() => setPluginsOpen((o) => !o)}
            className={`px-2 py-1 rounded border flex items-center gap-1 transition ${
              pluginsOpen
                ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-200'
                : 'bg-studio-elevated hover:bg-slate-700 border-studio-border text-slate-300'
            }`}
            title="Gestionar plugins de autocompletado"
          >
            <Puzzle className="w-3 h-3 text-emerald-400" />
            <span>Plugins ({enabledPlugins.size})</span>
          </button>

          <button
            onClick={handleCopy}
            className="px-2 py-1 rounded bg-studio-elevated hover:bg-slate-700 text-slate-300 flex items-center gap-1 transition"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            onClick={handleDownload}
            className="px-1.5 py-1 rounded bg-studio-elevated hover:bg-slate-700 text-slate-300 flex items-center gap-1 transition"
            title="Descargar archivo de vista"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Plugins Manager Drawer */}
      {pluginsOpen && (
        <div className="bg-studio-panel border-b border-studio-border p-3 text-xs space-y-2 z-30">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Puzzle className="w-3.5 h-3.5 text-emerald-400" />
              Plugins de Autocompletado Activos
            </span>
            <span className="text-[10px] text-slate-400">
              Atajo: <kbd className="px-1 py-0.5 bg-studio-bg rounded border border-slate-700">Ctrl+Space</kbd>
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {BUILTIN_AUTOCOMPLETE_PLUGINS.map((plugin) => {
              const active = enabledPlugins.has(plugin.id);
              return (
                <label
                  key={plugin.id}
                  className="flex items-start justify-between gap-3 p-2 rounded-lg bg-studio-bg border border-studio-border cursor-pointer hover:border-slate-600"
                >
                  <div>
                    <div className="font-medium text-slate-200 flex items-center gap-1.5">
                      <span>{plugin.name}</span>
                      <span className="text-[9px] font-mono text-slate-500">v{plugin.version}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{plugin.description}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => togglePlugin(plugin.id)}
                    className="mt-1 accent-emerald-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* IDE Code Area: Line Numbers + Syntax Highlight Layer + Transparent Textarea */}
      <div className="flex-1 flex overflow-hidden relative font-mono text-xs leading-6">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 py-4 pr-2.5 text-right text-slate-600 bg-[#090c12] border-r border-slate-800/80 select-none overflow-hidden shrink-0"
        >
          {lines.map((_, i) => (
            <div key={i} className={cursorPos.line === i + 1 ? 'text-indigo-400 font-semibold' : ''}>
              {i + 1}
            </div>
          ))}
        </div>

        <div className="flex-1 relative overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-4 font-mono text-xs leading-6 whitespace-pre overflow-hidden pointer-events-none text-slate-200"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => {
              const val = e.target.value;
              onChangeCode(val);
              updateCursorAndAutocomplete(val, e.target.selectionStart, false);
            }}
            onClick={(e) =>
              updateCursorAndAutocomplete(code, e.currentTarget.selectionStart, false)
            }
            onKeyUp={(e) => {
              if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
                updateCursorAndAutocomplete(code, e.currentTarget.selectionStart, false);
              }
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="absolute inset-0 w-full h-full m-0 p-4 font-mono text-xs leading-6 whitespace-pre bg-transparent text-transparent caret-indigo-400 selection:bg-indigo-500/35 resize-none focus:outline-none overflow-auto"
            placeholder="Escribe o pega aquí tu código..."
          />

          {/* Floating Plugin Autocomplete Popup */}
          {suggestions.length > 0 && (
            <div className="absolute left-6 bottom-4 z-40 w-80 max-h-56 overflow-y-auto bg-[#141923] border border-indigo-500/50 rounded-xl shadow-2xl py-1 text-xs">
              <div className="px-2.5 py-1 border-b border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  Autocompletado (Plugins)
                </span>
                <span>Enter / Tab</span>
              </div>
              {suggestions.map((sug, idx) => (
                <button
                  key={`${sug.pluginId}-${sug.label}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(sug);
                  }}
                  className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                    idx === selectedSuggestionIdx
                      ? 'bg-indigo-600/35 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold truncate">{sug.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">{sug.detail}</div>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase shrink-0">
                    {sug.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* IDE Status Bar */}
      <div className="px-3 py-1 bg-studio-panel border-t border-studio-border text-[10px] text-slate-400 flex items-center justify-between shrink-0">
        <span>
          Ln {cursorPos.line}, Col {cursorPos.col} • {lines.length} líneas
        </span>
        <span>Ctrl+Space autocompletar • Shift+Alt+F formatear • Ctrl+S guardar</span>
      </div>
      {showLibs && (
        <LibsModal libs={requiredLibs('markup', framework, uiLib, code.includes('data-model3d'))} onClose={() => setShowLibs(false)} />
      )}
    </div>
  );
};
