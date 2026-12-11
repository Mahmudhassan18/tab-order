import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;

export interface Stop {
  path: string;
  tag: string;
  label: string;
}

function attribute(element: Element, name: string): string | undefined {
  return element.attrs.find(attr => attr.name === name)?.value;
}

function isElement(node: Node): node is Element {
  return 'tagName' in node;
}

function textContent(node: Node, excluded?: Element): string {
  if (node === excluded) return '';
  if ('value' in node && node.nodeName === '#text') return node.value;
  if ('childNodes' in node) return node.childNodes.map(child => textContent(child, excluded)).join('');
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

function tabIndex(element: Element): number | undefined {
  if (attribute(element, 'disabled') !== undefined) return;
  if (element.tagName === 'input' && attribute(element, 'type')?.toLowerCase() === 'hidden') return;

  const explicit = attribute(element, 'tabindex')?.match(/^[\t\n\f\r ]*([+-]?\d+)/);
  if (explicit) {
    const index = Number(explicit[1]);
    if (index >= -2147483648 && index <= 2147483647) return index;
  }
  return isNaturallyFocusable(element) ? 0 : undefined;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function predict(html: string, reverse = false): Stop[] {
  const candidates: { element: Element; path: string; index: number }[] = [];
  const labels = new Map<string, string>();

  function visitChildren(parent: { childNodes: Node[] }, parentPath = '', hidden = false): void {
    const siblingCounts = new Map<string, number>();
    for (const child of parent.childNodes) {
      if (!isElement(child)) continue;
      const type = child.namespaceURI + ':' + child.tagName;
      const occurrence = (siblingCounts.get(type) ?? 0) + 1;
      siblingCounts.set(type, occurrence);
      const path = parentPath + segment(child, occurrence);
      const isHidden = hidden || attribute(child, 'hidden') !== undefined;
      const index = isHidden ? undefined : tabIndex(child);
      if (index !== undefined && index >= 0) candidates.push({ element: child, path, index });

      if (child.tagName === 'label') {
        const target = attribute(child, 'for');
        if (target !== undefined) {
          const text = normalize(textContent(child));
          const preceding = labels.get(target);
          labels.set(target, preceding ? preceding + ' ' + text : text);
        }
      }
      visitChildren(child, path + '>', isHidden);
    }
  }

  visitChildren(parse(html));
  function priority(index: number): number {
    return index === 0 ? Infinity : index;
  }
  candidates.sort((a, b) => {
    if (a.index === b.index) return 0;
    return priority(a.index) - priority(b.index);
  });
  if (reverse) candidates.reverse();

  return candidates.map(({ element, path }) => {
    const id = attribute(element, 'id');
    let label = normalize(attribute(element, 'aria-label') ?? '');
    if (!label && id !== undefined) label = labels.get(id) ?? '';
    if (!label) {
      for (let parent = element.parentNode; parent && isElement(parent); parent = parent.parentNode) {
        if (parent.tagName === 'label' && attribute(parent, 'for') === undefined) {
          label = normalize(textContent(parent, element));
          break;
        }
      }
    }
    if (!label && element.tagName === 'input') {
      const type = attribute(element, 'type')?.toLowerCase();
      if (type === 'button' || type === 'submit' || type === 'reset') {
        label = normalize(attribute(element, 'value') ?? '');
      }
    }
    return { path, tag: element.tagName, label: label || normalize(textContent(element)) };
  });
}
