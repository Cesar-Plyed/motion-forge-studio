// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseCodeToNodes, serializeNodesToCode } from '../src/engine/domParser';
import { canDrop, dropPosition, moveNode } from '../src/engine/moveNode';

const doc = parseCodeToNodes(
  '<section data-mf-id="s"></section><h3 data-mf-id="h">Hola</h3><img data-mf-id="i" />',
  'html'
);

describe('mover capas', () => {
  it('mete un elemento como hijo y sobrevive a guardar y reabrir', () => {
    const nodes = moveNode(doc.nodes, 'h', { id: 's', position: 'inside' });
    const reopened = parseCodeToNodes(serializeNodesToCode(nodes, 'html', doc), 'html').nodes;
    expect(reopened.map((n) => n.id)).toEqual(['s', 'i']);
    expect(reopened[0].children.map((n) => n.id)).toEqual(['h']);
  });
  it('acomoda antes y saca de un contenedor', () => {
    const nested = moveNode(doc.nodes, 'h', { id: 's', position: 'inside' });
    expect(moveNode(nested, 'h', { id: 's', position: 'before' }).map((n) => n.id)).toEqual(['h', 's', 'i']);
  });
  it('rechaza destinos inválidos', () => {
    expect(canDrop(doc.nodes, 'h', { id: 'i', position: 'inside' })).toBe(false);
    expect(canDrop(doc.nodes, 's', { id: 'h', position: 'inside' })).toBe(false);
    const nested = moveNode(doc.nodes, 'h', { id: 's', position: 'inside' });
    expect(canDrop(nested, 's', { id: 'h', position: 'after' })).toBe(false);
  });
  it('usa el centro para anidar y los bordes para acomodar', () => {
    expect([0.1, 0.5, 0.9].map((r) => dropPosition(r, true))).toEqual(['before', 'inside', 'after']);
    expect(dropPosition(0.4, false)).toBe('before');
  });
});
