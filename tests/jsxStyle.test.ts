// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseCodeToNodes, serializeNodesToCode } from '../src/engine/domParser';

const wrap = (h1: string) => `export default function Home() {\n  return (\n    ${h1}\n  );\n}\n`;
const roundtrip = (h1: string) => {
  const doc = parseCodeToNodes(wrap(h1), 'react');
  return serializeNodesToCode(doc.nodes, 'react', doc);
};

describe('style en React', () => {
  it('convierte un style de texto a objeto', () => {
    expect(roundtrip('<h1 style="transform: translate(-8px, 16px)">Hola</h1>'))
      .toContain('style={{ transform: "translate(-8px, 16px)" }}');
  });
  it('conserva un style de objeto', () => {
    expect(roundtrip(`<h1 style={{ marginTop: 4, color: 'red' }}>Hola</h1>`))
      .toContain('style={{ marginTop: "4px", color: "red" }}');
  });
  it('no pierde un style dinámico', () => {
    expect(roundtrip(`<h1 style={{ marginRight: spacing + 'em' }}>Hola</h1>`))
      .toContain(`style={{ marginRight: spacing + 'em' }}`);
  });
});

describe('varias raíces en React', () => {
  it('las envuelve en un fragmento, también al guardar de nuevo', () => {
    const first = roundtrip('<section></section>\n    <h3>Título</h3>');
    expect(first).toMatch(/return \(\s*<>[\s\S]*<section[\s\S]*<h3[\s\S]*<\/>\s*\);/);
    const doc = parseCodeToNodes(first, 'react');
    expect(serializeNodesToCode(doc.nodes, 'react', doc)).toBe(first);
  });
  it('no añade fragmento con una sola raíz', () => {
    expect(roundtrip('<section></section>')).not.toContain('<>');
  });
});
