/**
 * Minimal DOM test stubs.
 *
 * Enough of document, Element and window for src/errors.js
 * (captureGlobalErrors) and src/ui/errorOverlay.js to be unit tested without
 * jsdom: element creation, class names, attributes, child handling and event
 * dispatching.
 */

function parseSelector(selector) {
  const text = String(selector).trim();
  if (text.startsWith('#')) return { type: 'id', value: text.slice(1) };
  if (text.startsWith('.')) return { type: 'class', value: text.slice(1) };
  return { type: 'tag', value: text.toLowerCase() };
}

function matchesSelector(element, selector) {
  const parsed = parseSelector(selector);
  if (parsed.type === 'id') return element.id === parsed.value;
  if (parsed.type === 'class') return element.classList.contains(parsed.value);
  return element.tagName.toLowerCase() === parsed.value;
}

