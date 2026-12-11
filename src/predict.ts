import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;

export interface Stop {
  path: string;
  tag: string;
  label: string;
}

export function attribute(element: Element, name: string): string | undefined {
  return element.attrs.find(attr => attr.name === name)?.value;
}

function isElement(node: Node): node is Element {
  return 'tagName' in node;
}

function textContent(node: Node): string {
  if ('value' in node && node.nodeName === '#text') return node.value;
  if ('childNodes' in node) return node.childNodes.map(textContent).join('');
  return '';
}

function segment(element: Element, index: number): string {
  return index === 1 ? element.tagName : `${element.tagName}:nth-of-type(${index})`;
}

function isNaturallyFocusable(element: Element): boolean {
  switch (element.tagName) {
    case 'a':
      return attribute(element, 'href') !== undefined;
    case 'input':
      return attribute(element, 'type')?.toLowerCase() !== 'hidden';
    case 'button':
    case 'select':
    case 'textarea':
      return true;
    default:
      return false;
  }
}

export function predict(html: string, reverse = false): Stop[] {
  const stops: Stop[] = [];
  function visitChildren(parent: { childNodes: Node[] }, parentPath = ''): void {
    const siblingCounts = new Map<string, number>();
    for (const child of parent.childNodes) {
      if (!isElement(child)) continue;
      const index = (siblingCounts.get(child.tagName) ?? 0) + 1;
      siblingCounts.set(child.tagName, index);
      const path = parentPath + segment(child, index);
      if (isNaturallyFocusable(child)) {
        const label = (attribute(child, 'aria-label') ?? textContent(child)).replace(/\s+/g, ' ').trim();
        stops.push({ path, tag: child.tagName, label });
      }
      visitChildren(child, path + '>');
    }
  }
  visitChildren(parse(html));
  return reverse ? stops.reverse() : stops;
}
