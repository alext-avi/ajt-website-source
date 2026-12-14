import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import fs from 'node:fs/promises';
import { renderMarkdown } from '../../mcp/content-render.mjs';
import { renderPost } from '../../mcp/reviews.mjs';
import { privateMediaResponse } from '../../mcp/media-bytes.mjs';

let server: Server;
let origin: string;
const asset = `/media/${'a'.repeat(64)}.mp4`;
const label = 'LAREDO-X (2015) — silent archival footage';

test.beforeAll(async () => {
  const markdown = `[${label}](${asset} "Video")`;
  const runtime = renderMarkdown(markdown).html;
  const review = await renderPost(markdown);
  const video = await fs.readFile('public/videos/go-plant.mp4');
  const styles = await fs.readFile('src/styles/global.css', 'utf8');
  const document = (
    body: string,
  ) => `<!doctype html><html><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>${styles.replace(/@import[^;]+;/g, '')}body{margin:20px}.prose{max-width:760px}</style>
    <article class="prose">${body}</article></html>`;
  server = createServer((request, response) => {
    if (request.url === asset) {
      const result = privateMediaResponse(
        video,
        'video/mp4',
        new Request(origin + asset, {
          method: request.method,
          headers: request.headers.range
            ? { Range: request.headers.range }
            : {},
        }),
      );
      response.writeHead(result.status, Object.fromEntries(result.headers));
      result.arrayBuffer().then((bytes) => response.end(Buffer.from(bytes)));
      return;
    }
    response.writeHead(200, {
      'Content-Type': 'text/html',
      'Content-Security-Policy':
        "default-src 'none'; media-src 'self'; frame-src 'self'; style-src 'unsafe-inline'; script-src 'none'",
    });
    response.end(
      request.url === '/review'
        ? `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><iframe title="Saved draft preview" sandbox="allow-same-origin" src="/inert-preview" style="display:block;width:100%;height:600px;border:0"></iframe></body></html>`
        : document(request.url === '/inert-preview' ? review : runtime),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Missing local test port');
  origin = `http://127.0.0.1:${address.port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

for (const surface of ['page', 'review']) {
  test(`local MP4 plays inline in the ${surface} under the existing script-free sandbox`, async ({
    page,
  }) => {
    await page.goto(surface === 'review' ? `${origin}/review` : origin);
    const video =
      surface === 'review'
        ? page.frameLocator('iframe').locator('video')
        : page.locator('video');
    await expect(video).toHaveAttribute('aria-label', label);
    await expect(video).toHaveAttribute('controls', '');
    await expect(video).not.toHaveAttribute('autoplay');
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.readyState),
      )
      .toBeGreaterThanOrEqual(1);
    await video.evaluate((element: HTMLVideoElement) => element.play());
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.currentTime),
      )
      .toBeGreaterThan(0.2);
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    const bounds = await video.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(
      await video.evaluate((element: HTMLVideoElement) => element.error),
    ).toBeNull();
  });
}
