// @vitest-environment jsdom
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { parseCodeToNodes, serializeNodesToCode } from '../src/engine/domParser';
import { readScrollEffects, writeScrollEffects, type ScrollEffect } from '../src/engine/scrollApply';

const code = `export default function Home() {\n  return (\n    <section data-mf-id="s"><button data-mf-id="b">Ir</button></section>\n  );\n}\n`;
const effect: ScrollEffect = { nodeId: 'b', area: 'parent', hitsX: 2, hitsY: 1, startX: 0, startY: 0, speed: 1, colors: null };

describe('efecto scroll aplicado al componente', () => {
  const next = writeScrollEffects(code, [effect], false)!;

  it('genera JavaScript válido y guarda la configuración', () => {
    const out = ts.transpileModule(next, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.React } });
    expect(out.diagnostics).toEqual([]);
    expect(readScrollEffects(next)).toEqual([effect]);
  });
  it('sobrevive a una edición visual y se actualiza sin duplicarse', () => {
    const doc = parseCodeToNodes(next, 'react');
    const saved = serializeNodesToCode(doc.nodes, 'react', doc);
    const faster = writeScrollEffects(saved, [{ ...effect, speed: 2 }], false)!;
    expect(readScrollEffects(faster)[0].speed).toBe(2);
    expect(faster.match(/useMfScroll\(\); \/\//g)).toHaveLength(1);
  });
  it('se quita sin dejar restos', () => {
    expect(writeScrollEffects(next, [], false)!.trim()).toBe(code.trim());
  });
});
