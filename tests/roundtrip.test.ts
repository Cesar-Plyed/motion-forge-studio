import { describe, expect, it } from 'vitest';
import { scaffold } from '../src/services/scaffold';
import { parseCodeToNodes, serializeNodesToCode } from '../src/engine/domParser';

describe('editar un layout', () => {
  it('mantiene {children} en su sitio', () => {
    const doc = parseCodeToNodes(scaffold('react', 'd')['src/layouts/Layout.jsx'], 'react');
    const out = serializeNodesToCode(doc.nodes, 'react', doc);
    expect(out).toContain('function Layout({ children })');
    expect(out.indexOf('</header>')).toBeLessThan(out.lastIndexOf('{children}'));
    expect(out).not.toContain('mf-children');
  });
});
