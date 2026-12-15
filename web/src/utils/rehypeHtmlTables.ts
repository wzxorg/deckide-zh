import type { ElementContent, Properties, Root, RootContent } from 'hast';

interface RawNode {
  type: 'raw';
  value: string;
}

type HastChild = RootContent | RawNode;

const TABLE_RAW_PATTERN = /<table[\s>]/i;

const DROPPED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'template',
  'noscript',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'option',
  'link',
  'meta',
  'base',
  'title',
  'audio',
  'video',
  'source',
  'canvas'
]);

const TABLE_STRUCTURE_TAGS = new Set([
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'colgroup',
  'col'
]);

const STRUCTURE_CONTAINER_TAGS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'colgroup']);

const ALLOWED_TAGS = new Set([
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'sub',
  'sup',
  'code',
  'a',
  'img',
  'p',
  'div',
  'span',
  'ul',
  'ol',
  'li'
]);

const TAG_ALIASES: Record<string, string> = {
  b: 'strong',
  i: 'em',
  s: 'del'
};

const VOID_TAGS = new Set(['br', 'col', 'img']);

const VALID_ALIGN_VALUES = new Set(['left', 'center', 'right', 'justify']);

function getIntAttribute(element: Element, name: string): number | undefined {
  const raw = element.getAttribute(name);
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  return Math.min(value, 1000);
}

function getAlignStyle(element: Element): string | undefined {
  const align = element.getAttribute('align')?.trim().toLowerCase();
  if (!align || !VALID_ALIGN_VALUES.has(align)) return undefined;
  return `text-align: ${align}`;
}

function extractProperties(element: Element, tag: string): Properties {
  const props: Properties = {};

  if (tag === 'td' || tag === 'th') {
    const colSpan = getIntAttribute(element, 'colspan');
    if (colSpan) props.colSpan = colSpan;
    const rowSpan = getIntAttribute(element, 'rowspan');
    if (rowSpan) props.rowSpan = rowSpan;
    const alignStyle = getAlignStyle(element);
    if (alignStyle) props.style = alignStyle;
  } else if (tag === 'caption' || tag === 'tr') {
    const alignStyle = getAlignStyle(element);
    if (alignStyle) props.style = alignStyle;
  } else if (tag === 'col' || tag === 'colgroup') {
    const span = getIntAttribute(element, 'span');
    if (span) props.span = span;
  } else if (tag === 'a') {
    const href = element.getAttribute('href');
    if (href) props.href = href;
    const title = element.getAttribute('title');
    if (title) props.title = title;
  } else if (tag === 'img') {
    const src = element.getAttribute('src');
    if (src) props.src = src;
    props.alt = element.getAttribute('alt') ?? '';
    const title = element.getAttribute('title');
    if (title) props.title = title;
  } else if (tag === 'ol') {
    const start = getIntAttribute(element, 'start');
    if (start) props.start = start;
  }

  return props;
}

function convertDomNode(node: Node, inTableStructure: boolean): RootContent[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const value = node.nodeValue ?? '';
    if (!value) return [];
    if (inTableStructure && value.trim() === '') return [];
    return [{ type: 'text', value }];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];

  const element = node as Element;
  const tag = element.tagName.toLowerCase();

  if (DROPPED_TAGS.has(tag)) return [];

  if (TABLE_STRUCTURE_TAGS.has(tag) || ALLOWED_TAGS.has(tag)) {
    const tagName = TAG_ALIASES[tag] ?? tag;
    const properties = extractProperties(element, tag);

    if (VOID_TAGS.has(tagName)) {
      return [{ type: 'element', tagName, properties, children: [] }];
    }

    const children: ElementContent[] = [];
    const childInStructure = STRUCTURE_CONTAINER_TAGS.has(tag);
    for (const child of Array.from(element.childNodes)) {
      for (const converted of convertDomNode(child, childInStructure)) {
        if (converted.type === 'element' || converted.type === 'text') {
          children.push(converted);
        }
      }
    }

    return [{ type: 'element', tagName, properties, children }];
  }

  const unwrapped: RootContent[] = [];
  for (const child of Array.from(element.childNodes)) {
    unwrapped.push(...convertDomNode(child, inTableStructure));
  }
  return unwrapped;
}

function parseHtmlTableBlock(html: string): RootContent[] | null {
  if (typeof DOMParser === 'undefined') return null;

  const doc = new DOMParser().parseFromString(html.trim(), 'text/html');
  if (!doc.body.querySelector('table')) return null;

  const nodes: RootContent[] = [];
  for (const child of Array.from(doc.body.childNodes)) {
    nodes.push(...convertDomNode(child, false));
  }
  return nodes.length > 0 ? nodes : null;
}

function transformChildren(children: HastChild[]): HastChild[] {
  const result: HastChild[] = [];

  for (const child of children) {
    if (
      child.type === 'raw' &&
      typeof child.value === 'string' &&
      TABLE_RAW_PATTERN.test(child.value)
    ) {
      const converted = parseHtmlTableBlock(child.value);
      if (converted) {
        result.push(...converted);
        continue;
      }
    }

    if (child.type === 'element') {
      child.children = transformChildren(child.children as HastChild[]) as ElementContent[];
    }

    result.push(child);
  }

  return result;
}

export function rehypeHtmlTables() {
  return (tree: Root): void => {
    tree.children = transformChildren(tree.children as HastChild[]) as RootContent[];
  };
}
