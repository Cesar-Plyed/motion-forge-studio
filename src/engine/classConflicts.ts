/**
 * Decide qué clases CSS ocupan la misma propiedad, para que solo quede una.
 * Cubre Tailwind, shadcn, Bootstrap, MUI (mui-*) y Bulma.
 */
const HUES = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const NAMED = 'white|black|transparent|current|inherit|primary|secondary|success|danger|warning|info|light|dark|body|muted|accent|destructive|card|background|foreground|popover|link|surface|paper';
const COLOR = `(?:(?:${HUES})-\\d{2,3}|(?:${NAMED})(?:-foreground)?)(?:\\/\\d+)?`;

const SIDES: Record<string, string[]> = {
  '': ['t', 'r', 'b', 'l'], x: ['r', 'l'], y: ['t', 'b'], t: ['t'], r: ['r'], b: ['b'], l: ['l'], s: ['l'], e: ['r'],
};

const RULES: [RegExp, string][] = [
  [new RegExp(`^(bg-${COLOR}|bg-gradient-to-\\w+|bg-none|mui-bg-[\\w-]+|has-background-[\\w-]+|text-bg-\\w+)$`), 'background'],
  [/^from-/, 'gradient-from'],
  [/^via-/, 'gradient-via'],
  [/^to-/, 'gradient-to'],
  [new RegExp(`^(text-${COLOR}|mui-text-(white|muted|primary|secondary)|has-text-(white|black|light|dark|primary|link|info|success|warning|danger|grey[\\w-]*))$`), 'text-color'],
  [/^(text-(xs|sm|base|lg|[2-9]?xl)|fs-[1-6]|is-size-[1-7]|mui-(h[1-6]|body[12]))$/, 'text-size'],
  [/^(font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)|fw-\w+|has-text-weight-\w+)$/, 'font-weight'],
  [/^(text-(left|center|right|justify|start|end)|has-text-(centered|left|right|justified))$/, 'text-align'],
  [/^(mui-)?rounded(-(none|sm|md|lg|xl|[23]xl|full|pill|circle|\d))?$/, 'radius'],
  [/^(shadow(-(none|sm|md|lg|xl|2xl|inner))?|mui-elev-\d+)$/, 'shadow'],
  [/^(block|inline|inline-block|flex|inline-flex|grid|inline-grid|hidden|d-(none|block|inline|inline-block|flex|grid)|mui-stack-(col|row)|mui-grid-\d)$/, 'display'],
  [/^flex-(row|col)(-reverse)?$|^flex-(column|row)$/, 'direction'],
  [/^(items|align-items)-/, 'align'],
  [/^justify-/, 'justify'],
  [/^gap-(?![xy]-)/, 'gap'],
  [/^grid-cols-/, 'columns'],
  [/^(w|h)-(?!auto$)|^(w|h)-auto$/, 'size'],
];

function keys(token: string): string[] {
  const cut = token.lastIndexOf(':');
  const variant = token.slice(0, cut + 1);
  const name = token.slice(cut + 1).replace(/^!/, '');
  const space = name.match(/^(?:mui-)?-?([pm])([xytrblse]?)-(\d+(\.\d+)?|auto|px|\[.+\])$/);
  if (space) return SIDES[space[2]].map((s) => `${variant}${space[1]}-${s}`);
  const rule = RULES.find(([re]) => re.test(name));
  if (!rule) return [];
  const key = rule[1] === 'size' ? `size-${name[0]}` : rule[1];
  return [variant + key];
}

const split = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** Agrega clases; cada una reemplaza a las que ocupaban la misma propiedad. */
export function mergeClasses(current: string, added: string): string {
  let tokens = split(current);
  for (const t of split(added)) {
    const own = keys(t);
    tokens = tokens.filter((x) => x !== t && !keys(x).some((k) => own.includes(k)));
    tokens.push(t);
  }
  return tokens.join(' ');
}

/** Limpia una lista escrita a mano: gana la última de cada propiedad. */
export const dedupeClasses = (classes: string) => mergeClasses('', classes);

export function toggleClasses(current: string, cls: string): string {
  const tokens = split(current);
  const wanted = split(cls);
  return wanted.every((t) => tokens.includes(t))
    ? tokens.filter((t) => !wanted.includes(t)).join(' ')
    : mergeClasses(current, cls);
}
