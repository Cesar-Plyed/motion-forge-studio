import { UI_LIBRARIES } from '../../adapters/uiLibraries';
import type { AutocompletePlugin, AutocompleteSuggestion } from './types';

const EXTRA_TAILWIND_CLASSES = [
  'flex',
  'flex-col',
  'items-center',
  'justify-between',
  'justify-center',
  'gap-2',
  'gap-4',
  'gap-6',
  'w-full',
  'max-w-md',
  'max-w-xl',
  'border',
  'border-slate-700',
  'bg-indigo-600',
  'hover:bg-indigo-500',
  'text-white',
  'text-slate-300',
  'rounded-xl',
  'rounded-2xl',
  'shadow-xl',
  'transition-all',
];

export const uiClassesPlugin: AutocompletePlugin = {
  id: 'plugin-ui-classes',
  name: 'UI Library Classes (Tailwind / Bootstrap / MUI / Bulma / shadcn)',
  description: 'Sugiere clases y tokens de diseño de la librería UI activa dentro de class="" o className="".',
  version: '1.0.0',
  enabledByDefault: true,
  getSuggestions(ctx) {
    if (!ctx.insideClassAttr) return [];

    const spec = UI_LIBRARIES[ctx.uiLib];
    const pool = new Set<string>();
    for (const arr of Object.values(spec.quickClasses)) {
      if (!arr) continue;
      for (const entry of arr) {
        for (const token of entry.split(/\s+/)) {
          if (token) pool.add(token);
        }
      }
    }
    if (ctx.uiLib === 'tailwind') {
      for (const c of EXTRA_TAILWIND_CLASSES) pool.add(c);
    }

    const prefix = ctx.currentWord.toLowerCase();
    return Array.from(pool)
      .filter((cls) => (prefix ? cls.toLowerCase().startsWith(prefix) : true))
      .slice(0, 14)
      .map<AutocompleteSuggestion>((cls) => ({
        label: cls,
        insertText: cls,
        detail: `${spec.label} utility`,
        kind: 'class',
        pluginId: 'plugin-ui-classes',
        replaceLength: ctx.currentWord.length,
      }));
  },
};
