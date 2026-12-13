// Streaming OpenUI Lang -> ElementNode tree, using OpenUI's own parser (no React DOM renderer:
// src/scene/PanelView.tsx draws the nodes as 3D panels).
import { createStreamingParser, type ElementNode } from '@openuidev/react-lang';
import { emberLibrary } from './library';

const schema = emberLibrary.toJSONSchema();

/** Models sometimes wrap the program in ``` fences or add `// comments` after a call; drop both. */
export const stripFences = (text: string) =>
  text
    .split('\n')
    .filter((l) => !l.trim().startsWith('```') && !l.trim().startsWith('//'))
    .map((l) => l.replace(/([)\]])\s*\/\/.*$/, '$1'))
    .join('\n');

export function createUiParser() {
  const parser = createStreamingParser(schema, emberLibrary.root);
  return (fullText: string, done: boolean): ElementNode | null => {
    try {
      return parser.set(stripFences(fullText), done).root;
    } catch (e) {
      console.warn('OpenUI parse error', e);
      return null;
    }
  };
}

export const isNode = (v: unknown): v is ElementNode => !!v && typeof v === 'object' && (v as ElementNode).type === 'element';

/** The Panel nodes of a Scene root, at most 4 (the arc has 4 slots). */
export const panelsOf = (root: ElementNode | null): ElementNode[] =>
  ((root?.props?.panels as unknown[]) ?? []).filter(isNode).filter((n) => n.typeName === 'Panel').slice(0, 4);
