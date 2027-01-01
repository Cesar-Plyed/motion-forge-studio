import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Sun, Wifi, WifiOff } from 'lucide-react';
import type { CanvasThemeMode } from '../types/studio';

const PRESETS: [string, number, number][] = [
  ['Adaptable', 0, 0],
  ['Móvil 375×667', 375, 667],
  ['Móvil grande 430×932', 430, 932],
  ['Tablet 768×1024', 768, 1024],
  ['Laptop 1366×768', 1366, 768],
  ['Escritorio 1920×1080', 1920, 1080],
];

// Sin conexión solo se permite lo que sirve el propio editor.
const OFFLINE_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob: 'unsafe-inline'">`;

export const pageHtml = (tailwind: boolean, offline: boolean) =>
  `<!doctype html><html lang="es"><head><meta charset="utf-8">${offline ? OFFLINE_CSP : ''}${
    tailwind ? '<script src="/vendor/tailwind.js"></script><script>window.tailwind||document.write(\'<script src="https://cdn.tailwindcss.com/3.4.17"><\\/script>\')</script>' : ''
  }</head><body></body></html>`;

// Estilos base de un navegador: fondo blanco y texto negro.
const PAGE_CSS = 'html,body{margin:0;min-height:100%;background:#fff;color:#000}::-webkit-scrollbar-track{background:transparent}';

const originalMedia = new WeakMap<CSSMediaRule, string>();

/** Hace que `prefers-color-scheme` responda al tema elegido y no al del sistema. */
function applyScheme(rules: CSSRuleList, theme: CanvasThemeMode) {
  for (const rule of Array.from(rules)) {
    const media = rule as CSSMediaRule;
    if (media.media) {
      const original = originalMedia.get(media) ?? media.media.mediaText;
      originalMedia.set(media, original);
      const next = original.replace(/\(prefers-color-scheme:\s*(dark|light)\)/g, (_, s) =>
        s === theme ? '(min-width: 0px)' : '(max-width: 0px)'
      );
      if (next !== media.media.mediaText) media.media.mediaText = next;
    }
    if ((rule as CSSGroupingRule).cssRules) applyScheme((rule as CSSGroupingRule).cssRules, theme);
  }
}

interface Props {
  theme: CanvasThemeMode;
  onChangeTheme: (theme: CanvasThemeMode) => void;
  tailwind: boolean;
  children: (toParent: (x: number, y: number) => { x: number; y: number }) => React.ReactNode;
}

export const BrowserFrame: React.FC<Props> = ({ theme, onChangeTheme, tailwind, children }) => {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [offline, setOffline] = useState(false);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const areaRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const el = areaRef.current!;
    const observer = new ResizeObserver(() => setArea({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const width = size.width || area.width;
  const height = size.height || area.height;
  const scale = size.width && area.width ? Math.min(1, area.width / width) : 1;

  // Copia los estilos del editor (incluidos los de la librería de UI) y aplica el tema.
  useEffect(() => {
    const doc = body?.ownerDocument;
    if (!doc) return;
    const base = doc.createElement('style');
    base.textContent = PAGE_CSS;

    const scheme = () => {
      doc.documentElement.classList.toggle('dark', theme === 'dark');
      for (const sheet of Array.from(doc.styleSheets)) {
        try { applyScheme(sheet.cssRules, theme); } catch { /* hoja de otro origen */ }
      }
    };
    const copy = () => {
      doc.head.querySelectorAll('[data-mf-copy]').forEach((n) => n.remove());
      const nodes = Array.from(document.head.querySelectorAll('style, link[rel="stylesheet"]'))
        .map((n) => n.cloneNode(true) as HTMLElement);
      for (const n of [...nodes, base]) {
        n.setAttribute('data-mf-copy', '');
        doc.head.appendChild(n);
      }
      scheme();
    };
    copy();

    const parentStyles = new MutationObserver(copy);
    parentStyles.observe(document.head, { childList: true, subtree: true, characterData: true });
    // Tailwind genera su CSS dentro del marco después de cargar.
    const frameStyles = new MutationObserver(scheme);
    frameStyles.observe(doc.head, { childList: true, subtree: true, characterData: true });
    return () => {
      parentStyles.disconnect();
      frameStyles.disconnect();
    };
  }, [body, theme]);

  // Los atajos y el cierre de menús escuchan en la ventana del editor.
  useEffect(() => {
    const doc = body?.ownerDocument;
    if (!doc) return;
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea');
      if (typing && !e.ctrlKey && !e.metaKey) return;
      if (!window.dispatchEvent(new KeyboardEvent(e.type, e))) e.preventDefault();
    };
    const press = () => frameRef.current?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    doc.addEventListener('keydown', key);
    doc.addEventListener('mousedown', press, true);
    return () => {
      doc.removeEventListener('keydown', key);
      doc.removeEventListener('mousedown', press, true);
    };
  }, [body]);

  const toParent = (x: number, y: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    return { x: (rect?.left ?? 0) + x * scale, y: (rect?.top ?? 0) + y * scale };
  };

  const control = 'bg-studio-bg border border-studio-border rounded px-1.5 py-0.5 text-[10px] text-slate-300 flex items-center gap-1';
  const dimension = (name: 'width' | 'height', label: string) => (
    <input
      type="number"
      min={200}
      aria-label={label}
      value={Math.round(name === 'width' ? width : height)}
      onChange={(e) => setSize({ width, height, [name]: Number(e.target.value) })}
      className={`${control} w-16`}
    />
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 bg-studio-panel border-b border-studio-border shrink-0">
        <select
          aria-label="Resolución"
          className={control}
          value={PRESETS.findIndex(([, w, h]) => w === size.width && h === size.height)}
          onChange={(e) => {
            const [, w, h] = PRESETS[Number(e.target.value)];
            setSize({ width: w, height: h });
          }}
        >
          <option value={-1} hidden>Personalizada</option>
          {PRESETS.map(([name], i) => <option key={name} value={i}>{name}</option>)}
        </select>
        {dimension('width', 'Ancho')}
        <span className="text-[10px] text-slate-500">×</span>
        {dimension('height', 'Alto')}
        {scale < 1 && <span className="text-[10px] text-slate-500">{Math.round(scale * 100)}%</span>}
        <button
          type="button"
          className={`${control} ml-auto`}
          onClick={() => onChangeTheme(theme === 'dark' ? 'light' : 'dark')}
          title="Emula prefers-color-scheme"
        >
          {theme === 'dark' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
          {theme === 'dark' ? 'Oscuro' : 'Claro'}
        </button>
        <button
          type="button"
          aria-pressed={offline}
          className={`${control} ${offline ? '!bg-rose-600 !text-white' : ''}`}
          onClick={() => { setBody(null); setOffline((v) => !v); }}
          title="Bloquea los recursos externos del lienzo"
        >
          {offline ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
          {offline ? 'Sin conexión' : 'En línea'}
        </button>
      </div>
      <div ref={areaRef} className="flex-1 min-h-0 overflow-auto bg-slate-700">
        <div className="mx-auto overflow-hidden" style={{ width: width * scale, height: height * scale }}>
          <iframe
            ref={frameRef}
            key={`${offline}-${tailwind}`}
            title="Lienzo"
            srcDoc={pageHtml(tailwind, offline)}
            onLoad={(e) => setBody(e.currentTarget.contentDocument!.body)}
            style={{ width, height, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          />
        </div>
      </div>
      {body && createPortal(children(toParent), body)}
    </div>
  );
};
