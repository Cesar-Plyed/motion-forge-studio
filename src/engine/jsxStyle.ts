/** Traduce `style` entre JSX (objeto) y el `style="..."` que entiende el parser HTML. */

/** Atributo donde se guarda un style dinámico para no perderlo al guardar. */
export const STYLE_EXPR_ATTR = 'data-mf-style-expr';

const UNITLESS = /^(--|opacity$|zIndex$|fontWeight$|lineHeight$|flex$|flexGrow$|flexShrink$|order$|zoom$|scale$|aspectRatio$|columnCount$|gridColumn|gridRow|fillOpacity$|strokeOpacity$)/;

// Solo pares `clave: literal`; variables, spreads o plantillas no coinciden.
const ENTRY = /\s*(?:([A-Za-z_$][\w$]*)|'([^'\\]*)'|"([^"\\]*)")\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(-?\d*\.?\d+))\s*(?:,|$)/y;

const toKebab = (k: string) =>
  k.startsWith('--') ? k : k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^ms-/, '-ms-');

const toCamel = (k: string) =>
  k.startsWith('--') ? k : k.replace(/^-ms-/, 'ms-').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

function literalToCss(body: string): string | null {
  const src = body.trim();
  const decls: string[] = [];
  ENTRY.lastIndex = 0;
  while (ENTRY.lastIndex < src.length) {
    const m = ENTRY.exec(src);
    if (!m) return null;
    const key = m[1] ?? m[2] ?? m[3];
    const num = m[6];
    const value = num === undefined
      ? (m[4] ?? m[5]).replace(/\\(.)/g, '$1')
      : Number(num) === 0 || UNITLESS.test(key) ? num : `${num}px`;
    decls.push(`${toKebab(key)}: ${value}`);
  }
  return decls.join('; ');
}

/** Índice de la llave que cierra la abierta en `open`, o -1. */
function closingBrace(src: string, open: number): number {
  let depth = 0;
  let quote = '';
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

export function jsxStylesToHtml(markup: string): string {
  const re = /(?<=\s)style=\{/g;
  let out = '';
  let last = 0;
  for (let m = re.exec(markup); m; m = re.exec(markup)) {
    const open = m.index + m[0].length - 1;
    const close = closingBrace(markup, open);
    if (close < 0) break;
    const expr = markup.slice(open + 1, close).trim();
    const css = expr.startsWith('{') && expr.endsWith('}') ? literalToCss(expr.slice(1, -1)) : null;
    out += markup.slice(last, m.index) + (css === null
      ? `${STYLE_EXPR_ATTR}="${escapeAttr(expr)}"`
      : `style="${escapeAttr(css)}"`);
    last = re.lastIndex = close + 1;
  }
  return out + markup.slice(last);
}

export function styleToJsxAttr(style: Record<string, string>, expr?: string): string | null {
  const entries = Object.entries(style)
    .filter(([, v]) => v !== '' && v !== undefined)
    .map(([k, v]) => {
      const key = toCamel(k);
      const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
      const value = /^-?\d*\.?\d+$/.test(v) && !key.startsWith('--') ? v : JSON.stringify(v);
      return `${name}: ${value}`;
    });
  if (!entries.length) return expr ? `style={${expr}}` : null;
  // Si había un style dinámico, lo editado en el lienzo se aplica encima.
  if (expr) entries.unshift(`...(${expr})`);
  return `style={{ ${entries.join(', ')} }}`;
}
