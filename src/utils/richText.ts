const ALLOWED_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'UL',
  'OL',
  'LI',
  'BR',
  'P',
  'DIV',
  'SPAN',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TH',
  'TD',
  'CAPTION',
]);

const TABLE_CELL_TAGS = new Set(['TD', 'TH']);
const NUMERIC_ATTRS = new Set(['colspan', 'rowspan']);

const FALLBACK_ALLOWED =
  'b|strong|i|em|u|ul|ol|li|br|p|div|span|table|thead|tbody|tfoot|tr|th|td|caption';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const looksLikeHtml = (value: string): boolean => /<\/?[a-z][\s\S]*>/i.test(value);

export const stripRichText = (value: string): string =>
  value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const isRichTextEmpty = (value?: string | null): boolean => {
  if (!value) return true;
  return stripRichText(value) === '';
};

const mapTagName = (tag: string): string => {
  if (tag === 'STRONG') return 'b';
  if (tag === 'EM') return 'i';
  return tag.toLowerCase();
};

const copySafeAttributes = (source: HTMLElement, target: HTMLElement): void => {
  const tag = source.tagName.toUpperCase();
  if (!TABLE_CELL_TAGS.has(tag)) return;
  NUMERIC_ATTRS.forEach((attr) => {
    const raw = source.getAttribute(attr);
    if (!raw) return;
    const value = Number.parseInt(raw, 10);
    if (Number.isFinite(value) && value > 0 && value <= 50) {
      target.setAttribute(attr, String(value));
    }
  });
};

const hasVisibleText = (element: Element): boolean =>
  (element.textContent || '').replace(/\u00a0/g, ' ').trim().length > 0;

const cleanupEmptyListItems = (root: HTMLElement): void => {
  Array.from(root.querySelectorAll('li')).forEach((li) => {
    if (!hasVisibleText(li)) {
      li.remove();
    }
  });
  Array.from(root.querySelectorAll('ul, ol')).forEach((list) => {
    if (!list.querySelector('li')) {
      list.remove();
    }
  });
};

const sanitizeNode = (node: Node, targetDoc: Document): Node | null => {
  if (node.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const element = node as HTMLElement;
  const tag = element.tagName.toUpperCase();

  // Drop Word/Excel chrome that never carries user content.
  if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'META' || tag === 'LINK' || tag === 'XML') {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = targetDoc.createDocumentFragment();
    Array.from(element.childNodes).forEach((child) => {
      const sanitized = sanitizeNode(child, targetDoc);
      if (sanitized) fragment.appendChild(sanitized);
    });
    return fragment.childNodes.length > 0 ? fragment : null;
  }

  const clean = targetDoc.createElement(mapTagName(tag));
  copySafeAttributes(element, clean);
  Array.from(element.childNodes).forEach((child) => {
    const sanitized = sanitizeNode(child, targetDoc);
    if (sanitized) clean.appendChild(sanitized);
  });
  return clean;
};

const sanitizeWithDom = (html: string): string => {
  const parser = new DOMParser();
  // Parse as a document so Word/Excel full clipboard HTML keeps body content.
  const doc = parser.parseFromString(html, 'text/html');
  const output = document.implementation.createHTMLDocument('').createElement('div');

  Array.from(doc.body.childNodes).forEach((child) => {
    const sanitized = sanitizeNode(child, output.ownerDocument);
    if (sanitized) output.appendChild(sanitized);
  });

  cleanupEmptyListItems(output);
  return output.innerHTML;
};

const sanitizeWithRegex = (html: string): string =>
  html
    .replace(new RegExp(`<(?!\\/?(?:${FALLBACK_ALLOWED})\\b)[^>]*>`, 'gi'), '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|src|style|class|id)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<\/?script\b[^>]*>/gi, '');

export const sanitizeRichText = (html: string): string => {
  if (!html) return '';
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined') {
    return sanitizeWithRegex(html);
  }
  return sanitizeWithDom(html);
};

export const normalizeRichText = (html: string): string => {
  const sanitized = sanitizeRichText(html || '');
  return isRichTextEmpty(sanitized) ? '' : sanitized;
};

export const plainTextToRichHtml = (text: string): string =>
  escapeHtml(text)
    .replace(/\r\n/g, '\n')
    .replace(/\n/g, '<br>');

/** Safe HTML for PDF / preview. Plain text keeps line breaks. */
export const formatStoredText = (value?: string | null): string => {
  if (!value) return '';
  if (looksLikeHtml(value)) {
    return sanitizeRichText(value);
  }
  return escapeHtml(value)
    .replace(/\n/g, '<br>')
    .replace(/\s{2,}/g, (match) => '&nbsp;'.repeat(match.length));
};
