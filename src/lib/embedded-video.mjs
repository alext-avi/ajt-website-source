import { parseFragment } from 'parse5';

const mediaPath = /^\/(?:media\/[a-f0-9]{64}|videos\/[a-z0-9-]+)\.mp4$/;
const escape = (text) =>
  text.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ],
  );
const textContent = (node) =>
  node.nodeName === '#text'
    ? node.value
    : (node.childNodes || []).map(textContent).join('');

// Run after body validation. Only a standalone, explicitly marked link to a
// local MP4 becomes a player; arbitrary HTML and remote embeds stay forbidden.
export function embedVideoLinks(html) {
  const replacements = [];
  function visit(node) {
    if (node.tagName === 'p') {
      const children = (node.childNodes || []).filter(
        (child) => child.nodeName !== '#text' || child.value.trim(),
      );
      const link = children.length === 1 && children[0];
      if (link?.tagName === 'a') {
        const attributes = Object.fromEntries(
          link.attrs.map(({ name, value }) => [name, value]),
        );
        if (attributes.title === 'Video' && mediaPath.test(attributes.href)) {
          const label = escape(textContent(link).trim() || 'Project video');
          const url = attributes.href;
          const location = node.sourceCodeLocation;
          replacements.push({
            start: location.startOffset,
            end: location.endOffset,
            html: `<figure class="embedded-video"><video controls playsinline preload="metadata" width="1024" height="576" aria-label="${label}"><source src="${url}" type="video/mp4"><a href="${url}">Watch the video</a></video><figcaption>${label}</figcaption></figure>`,
          });
          return;
        }
      }
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parseFragment(html, { sourceCodeLocationInfo: true }));
  for (const replacement of replacements.sort((a, b) => b.start - a.start))
    html =
      html.slice(0, replacement.start) +
      replacement.html +
      html.slice(replacement.end);
  return html;
}
