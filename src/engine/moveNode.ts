import type { CanvasNode } from '../types/studio';

export type DropPosition = 'before' | 'after' | 'inside';
export interface DropTarget { id: string; position: DropPosition }

const NO_CHILDREN = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'textarea', 'select', 'table', 'tbody', 'thead', 'tr', 'title', 'script', 'style', 'mf-children', 'model-viewer']);
const BLOCK = /^(address|article|aside|blockquote|div|dl|fieldset|figure|footer|form|h[1-6]|header|hr|main|nav|ol|p|pre|section|table|ul|li)$/;

function pathTo(nodes: CanvasNode[], id: string): CanvasNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return [n];
    const rest = pathTo(n.children, id);
    if (rest) return [n, ...rest];
  }
  return null;
}

/** Evita combinaciones que el parser HTML reordenaría al volver a leer el archivo. */
function accepts(ancestors: CanvasNode[], child: CanvasNode): boolean {
  const parent = ancestors[ancestors.length - 1];
  if (!parent) return true;
  if (parent.directive || NO_CHILDREN.has(parent.tag)) return false;
  const inside = (test: (tag: string) => boolean) => ancestors.some((a) => test(a.tag));
  if (BLOCK.test(child.tag) && inside((t) => /^(p|h[1-6])$/.test(t))) return false;
  if (child.tag === 'li' && parent.tag === 'li') return false;
  if ((child.tag === 'a' || child.tag === 'button') && inside((t) => t === child.tag)) return false;
  return true;
}

export function canDrop(nodes: CanvasNode[], dragId: string, { id, position }: DropTarget): boolean {
  const drag = pathTo(nodes, dragId)?.pop();
  const path = pathTo(nodes, id);
  if (!drag || !path || path.some((n) => n.id === dragId)) return false;
  return accepts(position === 'inside' ? path : path.slice(0, -1), drag);
}

/** Mueve un nodo antes, después o dentro de otro. Si no se puede, devuelve la misma lista. */
export function moveNode(nodes: CanvasNode[], dragId: string, target: DropTarget): CanvasNode[] {
  if (!canDrop(nodes, dragId, target)) return nodes;
  const drag = pathTo(nodes, dragId)!.pop()!;
  const walk = (list: CanvasNode[]): CanvasNode[] =>
    list.flatMap((n) => {
      if (n.id === dragId) return [];
      const next = { ...n, children: walk(n.children) };
      if (n.id !== target.id) return [next];
      if (target.position === 'inside') return [{ ...next, children: [...next.children, drag] }];
      return target.position === 'before' ? [drag, next] : [next, drag];
    });
  return walk(nodes);
}

/** `ratio`: posición del puntero sobre el elemento (0 = inicio, 1 = final). */
export function dropPosition(ratio: number, canNest: boolean): DropPosition {
  if (canNest && ratio > 0.25 && ratio < 0.75) return 'inside';
  return ratio < 0.5 ? 'before' : 'after';
}

export function describeDrop(nodes: CanvasNode[], { id, position }: DropTarget): string {
  const path = pathTo(nodes, id) ?? [];
  const name = (n?: CanvasNode) => (n ? `<${n.tag}>` : 'la raíz');
  const target = path[path.length - 1];
  if (position === 'inside') return `Meter dentro de ${name(target)}`;
  return `${position === 'before' ? 'Antes' : 'Después'} de ${name(target)} · en ${name(path[path.length - 2])}`;
}
