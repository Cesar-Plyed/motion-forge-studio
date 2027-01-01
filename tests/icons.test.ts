// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { iconNode, svgFromText } from '../src/engine/icons';
import { parseCodeToNodes, serializeNodesToCode } from '../src/engine/domParser';

describe('iconos', () => {
  it('conserva trazos al escribir JSX y releerlo', () => {
    const doc = parseCodeToNodes('export default function A() {\n  return (\n    <div></div>\n  );\n}\n', 'react');
    const once = serializeNodesToCode([iconNode('heart')], 'react', doc);
    expect(once).toContain('strokeWidth="2"');
    const back = parseCodeToNodes(once, 'react');
    expect(serializeNodesToCode(back.nodes, 'react', back)).toBe(once);
    expect(back.nodes[0].children).toHaveLength(1);
  });
  it('descarta scripts y eventos al pegar un SVG', () => {
    const icon = svgFromText('<svg viewBox="0 0 2 2" onload="x()"><script>x()</script><path d="M0 0h2"/></svg>')!;
    expect(icon.attrs.onload).toBeUndefined();
    expect(icon.children.map((c) => c.tag)).toEqual(['path']);
  });
});
