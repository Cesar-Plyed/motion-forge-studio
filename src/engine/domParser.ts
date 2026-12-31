import type { CanvasNode, FrameworkId } from '../types/studio';
import { FRAMEWORK_ADAPTERS } from '../adapters/frameworks';

let idCounter = 1;

function nextNodeId(tag: string): string {
  return `mf-${tag.toLowerCase()}-${idCounter++}`;
}

function parseStyleString(styleStr: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!styleStr) return result;
  for (const part of styleStr.split(';')) {
    const [k, ...rest] = part.split(':');
    if (k && rest.length > 0) {
      result[k.trim()] = rest.join(':').trim();
    }
  }
  return result;
}

function serializeStyleObject(style: Record<string, string>): string {
  return Object.entries(style)
    .filter(([, v]) => v !== '' && v !== undefined)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
}

function directiveFromComment(text: string, tokens: Record<string, string>): string | null {
  return tokens[`<!--${text}-->`] ?? null;
}

function normalizeDirective(raw: string): string {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const indents = lines
    .filter((l) => l.trim())
    .map((l) => (l.match(/^[ \t]*/) || [''])[0].length);
  const base = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(base).replace(/[ \t]+$/, '')).join('\n');
}

function directiveToCanvasNode(raw: string): CanvasNode {
  const directive = normalizeDirective(raw);
  return {
    id: `mf-directive-${idCounter++}`,
    tag: 'mf-directive',
    name: directive.split('\n')[0].slice(0, 60),
    classes: '',
    text: '',
    attrs: {},
    inlineStyle: {},
    children: [],
    directive,
  };
}

function elementToCanvasNode(el: Element, tokens: Record<string, string> = {}): CanvasNode {
  const tag = el.tagName.toLowerCase();
  const existingId = el.getAttribute('data-mf-id');
  const id = existingId || nextNodeId(tag);
  const classes = el.getAttribute('class') || '';
  const inlineStyle = parseStyleString(el.getAttribute('style') || '');

  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    if (attr.name !== 'class' && attr.name !== 'style' && attr.name !== 'data-mf-id') {
      attrs[attr.name] = attr.value;
    }
  }

  const children: CanvasNode[] = [];
  const textParts: string[] = [];

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      children.push(elementToCanvasNode(child as Element, tokens));
    } else if (child.nodeType === Node.COMMENT_NODE) {
      const raw = directiveFromComment(child.textContent || '', tokens);
      if (raw) children.push(directiveToCanvasNode(raw));
    } else if (child.nodeType === Node.TEXT_NODE) {
      const trimmed = (child.textContent || '').trim();
      if (trimmed) textParts.push(trimmed);
    }
  }

  const text = textParts.join(' ');
  const labelHint = text ? text.slice(0, 18) : id;

  return {
    id,
    tag,
    name: `<${tag}> ${labelHint}`,
    classes,
    text,
    attrs,
    inlineStyle,
    children,
  };
}

export interface ParsedDocument {
  nodes: CanvasNode[];
  wrapperBefore: string;
  wrapperAfter: string;
  bladeTokens: Record<string, string>;
  preservedComments: string[];
}

export function parseCodeToNodes(fullCode: string, framework: FrameworkId): ParsedDocument {
  const adapter = FRAMEWORK_ADAPTERS[framework];
  const { markup, wrapperBefore, wrapperAfter, bladeTokens } = adapter.extractMarkup(fullCode);

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="__mf_root__">${markup}</div>`, 'text/html');
  const root = doc.getElementById('__mf_root__');

  const nodes: CanvasNode[] = [];

  if (root) {
    for (const child of Array.from(root.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        nodes.push(elementToCanvasNode(child as Element, bladeTokens));
      } else if (child.nodeType === Node.COMMENT_NODE) {
        const raw = directiveFromComment(child.textContent || '', bladeTokens);
        if (raw) nodes.push(directiveToCanvasNode(raw));
      }
    }
  }

  return { nodes, wrapperBefore, wrapperAfter, bladeTokens, preservedComments: [] };
}

const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);

function serializeNode(node: CanvasNode, indent = 0): string {
  const pad = '  '.repeat(indent);

  if (node.directive) {
    return node.directive
      .split('\n')
      .map((line) => `${pad}${line}`)
      .join('\n');
  }

  const attrParts: string[] = [];

  if (node.classes.trim()) {
    attrParts.push(`class="${node.classes.trim()}"`);
  }

  const styleStr = serializeStyleObject(node.inlineStyle);
  if (styleStr) {
    attrParts.push(`style="${styleStr}"`);
  }

  for (const [k, v] of Object.entries(node.attrs)) {
    attrParts.push(v === '' ? k : `${k}="${v}"`);
  }

  attrParts.push(`data-mf-id="${node.id}"`);

  const attrString = attrParts.length ? ' ' + attrParts.join(' ') : '';

  if (VOID_TAGS.has(node.tag)) {
    return `${pad}<${node.tag}${attrString} />`;
  }

  if (node.children.length === 0) {
    return `${pad}<${node.tag}${attrString}>${node.text}</${node.tag}>`;
  }

  const innerLines: string[] = [];
  if (node.text.trim()) {
    innerLines.push(`${'  '.repeat(indent + 1)}${node.text.trim()}`);
  }
  for (const child of node.children) {
    innerLines.push(serializeNode(child, indent + 1));
  }

  return `${pad}<${node.tag}${attrString}>\n${innerLines.join('\n')}\n${pad}</${node.tag}>`;
}

export function serializeNodesToCode(
  nodes: CanvasNode[],
  framework: FrameworkId,
  docMeta: Pick<ParsedDocument, 'wrapperBefore' | 'wrapperAfter' | 'bladeTokens' | 'preservedComments'>
): string {
  const adapter = FRAMEWORK_ADAPTERS[framework];
  const body = nodes.map((n) => serializeNode(n, 0)).join('\n');

  return adapter.injectMarkup(body, docMeta.wrapperBefore, docMeta.wrapperAfter, docMeta.bladeTokens);
}

export function findNodeById(nodes: CanvasNode[], id: string | null): CanvasNode | null {
  if (!id) return null;
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNodeById(n.children, id);
    if (found) return found;
  }
  return null;
}

export function updateNodeById(
  nodes: CanvasNode[],
  id: string,
  updater: (node: CanvasNode) => CanvasNode
): CanvasNode[] {
  return nodes.map((n) => {
    if (n.id === id) {
      return updater(n);
    }
    if (n.children.length > 0) {
      return { ...n, children: updateNodeById(n.children, id, updater) };
    }
    return n;
  });
}

export function deleteNodeById(nodes: CanvasNode[], id: string): CanvasNode[] {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) => ({
      ...n,
      children: deleteNodeById(n.children, id),
    }));
}

export function cloneNodeWithFreshIds(node: CanvasNode): CanvasNode {
  const suffix = Math.random().toString(36).slice(2, 6);
  return {
    ...node,
    id: `${node.id}-copy-${suffix}`,
    name: `${node.name} (copia)`,
    attrs: { ...node.attrs },
    inlineStyle: { ...node.inlineStyle },
    children: node.children.map(cloneNodeWithFreshIds),
  };
}

export function duplicateNodeById(
  nodes: CanvasNode[],
  id: string
): { nodes: CanvasNode[]; clonedId: string | null } {
  let clonedId: string | null = null;
  const walk = (list: CanvasNode[]): CanvasNode[] => {
    const out: CanvasNode[] = [];
    for (const item of list) {
      if (item.id === id) {
        const copy = cloneNodeWithFreshIds(item);
        clonedId = copy.id;
        out.push(item, copy);
      } else if (item.children.length > 0) {
        out.push({ ...item, children: walk(item.children) });
      } else {
        out.push(item);
      }
    }
    return out;
  };
  return { nodes: walk(nodes), clonedId };
}

export function appendChildNode(nodes: CanvasNode[], parentId: string | null, newNode: CanvasNode): CanvasNode[] {
  if (!parentId) {
    return [...nodes, newNode];
  }
  let added = false;
  const next = nodes.map((n) => {
    if (n.id === parentId) {
      added = true;
      return { ...n, children: [...n.children, newNode] };
    }
    if (n.children.length > 0) {
      const updatedChildren = appendChildNode(n.children, parentId, newNode);
      if (updatedChildren !== n.children) added = true;
      return { ...n, children: updatedChildren };
    }
    return n;
  });
  return added ? next : [...nodes, newNode];
}

export function reorderSiblingNodes(nodes: CanvasNode[], dragId: string, targetId: string): CanvasNode[] {
  const dragIdx = nodes.findIndex((n) => n.id === dragId);
  const targetIdx = nodes.findIndex((n) => n.id === targetId);
  if (dragIdx !== -1 && targetIdx !== -1 && dragIdx !== targetIdx) {
    const copy = [...nodes];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(targetIdx, 0, moved);
    return copy;
  }
  return nodes.map((n) => ({
    ...n,
    children: reorderSiblingNodes(n.children, dragId, targetId),
  }));
}

export function moveSiblingOffset(nodes: CanvasNode[], id: string, offset: -1 | 1): CanvasNode[] {
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx !== -1) {
    const nextIdx = idx + offset;
    if (nextIdx >= 0 && nextIdx < nodes.length) {
      const copy = [...nodes];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    }
    return nodes;
  }
  return nodes.map((n) => ({
    ...n,
    children: moveSiblingOffset(n.children, id, offset),
  }));
}
