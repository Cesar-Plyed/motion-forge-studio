import type { AutocompletePlugin, AutocompleteSuggestion } from './types';

const TAG_TEMPLATES: { tag: string; detail: string; body: (clsAttr: string) => string }[] = [
  {
    tag: 'div',
    detail: 'Contenedor flexible <div>',
    body: (c) => `<div ${c}="p-4 rounded-xl">\n  \n</div>`,
  },
  {
    tag: 'section',
    detail: 'Sección semántica <section>',
    body: (c) => `<section ${c}="p-6 flex flex-col gap-3">\n  \n</section>`,
  },
  {
    tag: 'button',
    detail: 'Botón interactivo <button>',
    body: (c) => `<button ${c}="px-4 py-2 rounded-lg font-semibold">Acción</button>`,
  },
  {
    tag: 'h2',
    detail: 'Encabezado principal <h2>',
    body: (c) => `<h2 ${c}="text-2xl font-bold">Título</h2>`,
  },
  {
    tag: 'h3',
    detail: 'Subtítulo <h3>',
    body: (c) => `<h3 ${c}="text-lg font-semibold">Subtítulo</h3>`,
  },
  {
    tag: 'p',
    detail: 'Párrafo de texto <p>',
    body: (c) => `<p ${c}="text-sm">Texto descriptivo</p>`,
  },
  {
    tag: 'span',
    detail: 'Etiqueta inline <span>',
    body: (c) => `<span ${c}="text-xs font-medium">Etiqueta</span>`,
  },
  {
    tag: 'input',
    detail: 'Campo de entrada <input />',
    body: (c) => `<input type="text" placeholder="Escribe aquí..." ${c}="px-3 py-2 rounded-md" />`,
  },
];

export const htmlJsxTagsPlugin: AutocompletePlugin = {
  id: 'plugin-html-jsx-tags',
  name: 'HTML5 & JSX Tags',
  description: 'Autocompleta etiquetas HTML/JSX adaptando automáticamente class o className según el framework.',
  version: '1.0.0',
  enabledByDefault: true,
  getSuggestions(ctx) {
    if (ctx.insideClassAttr) return [];

    const clsAttr = ctx.framework === 'react' ? 'className' : 'class';
    const tagMatch = ctx.lineTextBeforeCursor.match(/<([a-zA-Z0-9]*)$/);

    if (tagMatch) {
      const typed = tagMatch[1].toLowerCase();
      return TAG_TEMPLATES.filter((t) => t.tag.startsWith(typed)).map<AutocompleteSuggestion>(
        (t) => ({
          label: `<${t.tag}>`,
          insertText: t.body(clsAttr),
          detail: t.detail,
          kind: 'tag',
          pluginId: 'plugin-html-jsx-tags',
          replaceLength: tagMatch[0].length,
        })
      );
    }

    if (ctx.insideTagOpen && ctx.currentWord.length >= 1) {
      const attrs = [
        { label: `${clsAttr}=""`, insert: `${clsAttr}=""`, detail: 'Atributo de clases CSS' },
        { label: 'data-mf-id=""', insert: 'data-mf-id="node-custom"', detail: 'Identificador de capa MotionForge' },
        { label: 'style=""', insert: 'style=""', detail: 'Estilos CSS en línea' },
      ];
      return attrs
        .filter((a) => a.label.toLowerCase().startsWith(ctx.currentWord.toLowerCase()))
        .map<AutocompleteSuggestion>((a) => ({
          label: a.label,
          insertText: a.insert,
          detail: a.detail,
          kind: 'attr',
          pluginId: 'plugin-html-jsx-tags',
          replaceLength: ctx.currentWord.length,
        }));
    }

    return [];
  },
};
