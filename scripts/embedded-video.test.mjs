import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedVideoLinks } from '../src/lib/embedded-video.mjs';
import { renderMarkdown, postMedia } from '../mcp/content-render.mjs';
import { renderPost, postMedia as reviewMedia } from '../mcp/reviews.mjs';

const asset = `/media/${'a'.repeat(64)}.mp4`;
const label = 'LAREDO-X (2015) — silent archival footage';
const markdown = `[${label}](${asset} "Video")`;

test('runtime and human review render the same accessible local video player', async () => {
  const runtime = renderMarkdown(markdown).html.trim();
  const review = (await renderPost(markdown)).trim();
  assert.equal(runtime, review);
  assert.match(runtime, /<video controls playsinline preload="metadata"/);
  assert(runtime.includes(`aria-label="${label}"`));
  assert(runtime.includes(`<source src="${asset}" type="video/mp4">`));
  assert(runtime.includes(`<figcaption>${label}</figcaption>`));
  assert(!/autoplay|muted|iframe|<script/.test(runtime));
  assert.equal(
    embedVideoLinks(runtime),
    runtime,
    'project layout is idempotent',
  );
  const item = { metadata: {}, body: markdown };
  assert((await postMedia(item)).includes(asset));
  assert((await reviewMedia(item)).includes(asset));
});

test('normal links, inline references, code samples, and remote media remain links', async () => {
  for (const body of [
    `[Watch](${asset})`,
    `See [Watch](${asset} "Video") for more.`,
    '[Watch](https://www.dvidshub.net/video/embed/404066 "Video")',
    '[Watch](https://outside.test/video.mp4 "Video")',
    '[Watch](/media/../private.mp4 "Video")',
    `[Watch](${asset}?autoplay=1 "Video")`,
    '[Watch](/images/not-a-video.jpg "Video")',
    '```md\n' + markdown + '\n```',
  ]) {
    assert(!renderMarkdown(body).html.includes('<video'));
    assert(!(await renderPost(body)).includes('<video'));
  }
});

test('video labels cannot create executable markup and validation still runs first', async () => {
  const body = `[A &amp; B &lt;script&gt;](${asset} "Video")`;
  for (const html of [renderMarkdown(body).html, await renderPost(body)]) {
    assert(html.includes('A &amp; B &lt;script&gt;'));
    assert(!html.includes('<script>'));
  }
  for (const unsafe of [
    '<iframe src="https://outside.test"></iframe>',
    '<img src="/x" onerror="alert(1)">',
    '[Watch](javascript:alert%281%29 "Video")',
  ]) {
    assert.throws(
      () => renderMarkdown(unsafe),
      /active HTML|Executable|Unsafe/,
    );
    await assert.rejects(renderPost(unsafe), /active HTML|Executable|Unsafe/);
  }
});
