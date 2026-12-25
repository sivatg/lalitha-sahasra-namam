/* Cloudflare's static hosting ignores Range requests. Without them a streamed recording cannot jump
   to a later passage, and Safari will not play it. wrangler.jsonc sends only /audio/* and /reminder/* here. */

/* A daily calendar event for the web app, which cannot ring while it is closed: /reminder/20261225-1800.ics.
   The time has no zone, so it follows the device's clock. Nothing is stored. */
function calendar(pathname) {
  const match = /^\/reminder\/(20\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))-((?:[01]\d|2[0-3])[0-5]\d)\.ics$/.exec(pathname);
  if (!match) return new Response('Not found', { status: 404 });
  const [, day, time] = match;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Devi Parayana//Reminder//EN', 'BEGIN:VEVENT', 'UID:daily-chanting@devi-parayana',
    'DTSTAMP:' + day + 'T000000Z', 'DTSTART:' + day + 'T' + time + '00', 'DURATION:PT30M', 'RRULE:FREQ=DAILY', 'TRANSP:TRANSPARENT', 'SUMMARY:Devī Pārāyaṇa: today’s chanting',
    'URL:https://devi-parayana.sivakumar-tg.workers.dev/', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time for today’s chanting', 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return new Response(lines.join('\r\n') + '\r\n', { headers: {
    'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="devi-parayana.ics"', 'X-Content-Type-Options': 'nosniff',
  } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/reminder/')) return calendar(pathname);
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
