import type { FrameworkId } from '../types/studio';
import { FRAMEWORK_ADAPTERS } from '../adapters/frameworks';

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

function formatMarkupBlock(rawMarkup: string, baseIndent = 0): string {
  const normalized = rawMarkup
    .replace(/>\s+</g, '>\n<')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!normalized) return '';

  const lines = normalized.split('\n');
  const out: string[] = [];
  let depth = baseIndent;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Closing directives or closing HTML/JSX tags decrease indent first
    const isClosingTag = /^<\s*\/[a-zA-Z0-9-]+[^>]*>/.test(line);
    const isBlockEnd = /^@(?:endif|endforeach|endforelse|endsection|endauth|endguest|else|elseif)\b/.test(line);

    if (isClosingTag || isBlockEnd) {
      depth = Math.max(baseIndent, depth - 1);
    }

    out.push('  '.repeat(depth) + line);

    // Opening directives increase indent after printing
    const isBlockStart = /^@(?:if|foreach|forelse|section|auth|guest|else|elseif)\b/.test(line);
    if (isBlockStart) {
      depth += 1;
      continue;
    }

    // Check if line opens a non-void tag without closing it on the same line
    const openMatch = line.match(/^<([a-zA-Z0-9-]+)(?:\s[^>]*)?>$/);
    const selfClosing = /\/>\s*$/.test(line);
    const hasInlineClose = /^<([a-zA-Z0-9-]+)(?:\s[^>]*)?>.*<\/\1>\s*$/.test(line);

    if (openMatch && !selfClosing && !hasInlineClose) {
      const tagName = openMatch[1].toLowerCase();
      if (!VOID_ELEMENTS.has(tagName)) {
        depth += 1;
      }
    }
  }

  return out.join('\n');
}

export function formatStudioCode(code: string, framework: FrameworkId): string {
  const adapter = FRAMEWORK_ADAPTERS[framework];
  const { markup, wrapperBefore, wrapperAfter, bladeTokens } = adapter.extractMarkup(code);

  // Restore tokens temporarily so formatter sees indentation cleanly
  let workingMarkup = markup;
  for (const [token, orig] of Object.entries(bladeTokens)) {
    workingMarkup = workingMarkup.replace(token, orig.trim());
  }

  const formattedBody = formatMarkupBlock(workingMarkup, 0);

  if (framework === 'react' && wrapperBefore.includes('return (')) {
    const indented = formattedBody
      .split('\n')
      .map((l) => (l ? '    ' + l : l))
      .join('\n');
    const jsx = indented.replace(/\bclass=/g, 'className=');
    return `${wrapperBefore.trimEnd()}\n${jsx}\n${wrapperAfter.trimStart()}`;
  }

  if (framework === 'vue' && wrapperBefore.includes('<template')) {
    const indented = formattedBody
      .split('\n')
      .map((l) => (l ? '  ' + l : l))
      .join('\n');
    return `${wrapperBefore.trimEnd()}\n${indented}\n${wrapperAfter.trimStart()}`;
  }

  if (wrapperBefore || wrapperAfter) {
    return `${wrapperBefore}${formattedBody}${wrapperAfter}`;
  }

  return formattedBody;
}
