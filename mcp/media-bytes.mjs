export function mediaType(bytes) {
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return ['png', 'image/png', 'image'];
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return ['jpg', 'image/jpeg', 'image'];
  if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString()))
    return ['gif', 'image/gif', 'image'];
  if (
    bytes.subarray(0, 4).toString() === 'RIFF' &&
    bytes.subarray(8, 12).toString() === 'WEBP'
  )
    return ['webp', 'image/webp', 'image'];
  if (
    bytes.length >= 16 &&
    bytes.subarray(4, 8).toString() === 'ftyp' &&
    /^(isom|iso[2-9]|mp41|mp42|avc1|M4V |dash)$/.test(
      bytes.subarray(8, 12).toString('latin1'),
    )
  )
    return ['mp4', 'video/mp4', 'video'];
  if (bytes.subarray(0, 5).toString() === '%PDF-')
    return ['pdf', 'application/pdf', 'document'];
  throw new Error(
    'Upload a PNG, JPEG, GIF, WebP, MP4, or PDF file. SVG and executable files are not accepted.',
  );
}

// Safari requests byte ranges even while loading metadata for a private MP4.
// Keep the local review's no-cache/security headers on every response.
export function privateMediaResponse(bytes, contentType, request) {
  const size = bytes.length;
  const headers = new Headers({
    'Content-Type': contentType,
    'Content-Length': String(size),
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  if (request.method === 'HEAD') return new Response(null, { headers });
  const requested = request.headers.get('range');
  if (!requested) return new Response(bytes, { headers });
  const match = /^bytes=(\d*)-(\d*)$/.exec(requested);
  const start = match?.[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match?.[2]));
  const end =
    match?.[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (
    !match ||
    (!match[1] && !match[2]) ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start > end ||
    start >= size
  ) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.subarray(start, end + 1), { status: 206, headers });
}
