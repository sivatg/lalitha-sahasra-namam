/* Cloudflare's static hosting ignores Range requests. Without them a streamed recording cannot jump
   to a later passage, and Safari will not play it. wrangler.jsonc sends only /audio/* here. */
export default {
  async fetch(request, env) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
    const plain = new Request(request);
    plain.headers.delete('range');
    const response = await env.ASSETS.fetch(plain);
    if (response.status !== 200) return response;

    const headers = new Headers(response.headers);
    headers.set('Accept-Ranges', 'bytes');
    if (request.method !== 'GET' || !range || (!range[1] && !range[2])) return new Response(response.body, { headers });

    const bytes = await response.arrayBuffer();
    const size = bytes.byteLength;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  },
};
