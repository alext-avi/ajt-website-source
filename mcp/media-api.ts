import type { APIRoute } from 'astro';
import { pendingMedia, resolveAsset } from './media.mjs';
import { reviewStore } from './reviews.mjs';
import fs from 'node:fs/promises';
import { mediaType } from './media.mjs';
import { privateMediaResponse } from './media-bytes.mjs';
export const prerender = false;
export const GET: APIRoute = async ({ url, params, request }) => {
  if (url.hostname !== '127.0.0.1')
    return new Response('Not found', { status: 404 });
  try {
    let media;
    if (url.pathname.startsWith('/media/')) {
      const file = await resolveAsset(
        '/media/' + params.filename,
        await reviewStore(),
      );
      const bytes = await fs.readFile(file);
      media = { bytes, contentType: mediaType(bytes)[1] };
    } else media = await pendingMedia(params.filename!);
    return privateMediaResponse(media.bytes, media.contentType, request);
  } catch {
    return new Response('Not found', { status: 404 });
  }
};
export const HEAD = GET;
