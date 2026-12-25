/* Cloudflare's static hosting ignores Range requests. Without them a streamed recording cannot jump
   to a later passage, and Safari will not play it. wrangler.jsonc sends only /audio/*, /reminder/* and /push/* here. */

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

/* ---------- The daily reminder for web apps that are closed ----------
   One Reminder object for each device that turned it on. It keeps the browser's push address, the time, the time zone and
   the last day already chanted, and nothing else. The push carries no words: sw.js knows what to show. */

// Only the browsers' own push services, so this cannot be made to call anywhere else.
const SERVICES = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const APP = 'https://devi-parayana.sivakumar-tg.workers.dev';

const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/** Day and minutes on the clock in a zone. */
function clockIn(zone, now) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(now)).map(({ type, value }) => [type, value]));
  return { day: part.year + '-' + part.month + '-' + part.day, minutes: Number(part.hour) * 60 + Number(part.minute) };
}

/** The next moment after now when the clock in this zone shows this time, also when the clocks change. */
export function nextRing(now, time, zone) {
  const wanted = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const start = Math.floor(now / 60000) * 60000 + 60000;
  let at = start + ((wanted - clockIn(zone, start).minutes + 1440) % 1440) * 60000;
  // A change of the clocks on the way moves the target by up to an hour or so.
  let off = wanted - clockIn(zone, at).minutes;
  if (off > 720) off -= 1440;
  if (off < -720) off += 1440;
  if (off && Math.abs(off) <= 120) at += off * 60000;
  return at > now ? at : at + 864e5;
}

async function sign(endpoint, env, now) {
  const jwk = JSON.parse(env.PUSH_KEY);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const text = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: APP }]
    .map(part => base64url(new TextEncoder().encode(JSON.stringify(part)))).join('.');
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(text));
  return 'vapid t=' + text + '.' + base64url(signature) + ', k=' + publicKey(env);
}

/** The public half, as browsers want it: the uncompressed point. */
function publicKey(env) {
  const { x, y } = JSON.parse(env.PUSH_KEY);
  return base64url([4, ...fromBase64url(x), ...fromBase64url(y)]);
}

export class Reminder {
  constructor(state, env) { this.storage = state.storage; this.env = env; }

  async fetch(request) {
    const wanted = await request.json();
    if (wanted.off) { await this.forget(); return Response.json({ off: true }); }
    await this.storage.put('reminder', wanted);
    const next = nextRing(Date.now(), wanted.time, wanted.zone);
    await this.storage.setAlarm(next);
    return Response.json({ next });
  }

  async forget() { await this.storage.deleteAlarm(); await this.storage.deleteAll(); }

  async alarm() {
    const { tries = 0, ...reminder } = await this.storage.get('reminder') || {};
    if (!reminder.endpoint) return;
    const now = Date.now();
    let failed = false;
    if (reminder.chanted !== clockIn(reminder.zone, now).day) {
      try {
        const response = await fetch(reminder.endpoint, { method: 'POST', headers: {
          Authorization: await sign(reminder.endpoint, this.env, now), TTL: '10800', Urgency: 'high', Topic: 'daily-chanting', 'Content-Length': '0',
        } });
        // The app was removed, or notifications were turned off.
        if (response.status === 404 || response.status === 410) { await this.forget(); return; }
        failed = !response.ok;
        if (failed) console.log('push refused', response.status);
      } catch (error) { failed = true; }
    }
    const again = failed && tries < 3;
    await this.storage.put('reminder', { ...reminder, tries: again ? tries + 1 : 0 });
    await this.storage.setAlarm(again ? now + 120000 : nextRing(now, reminder.time, reminder.zone));
  }
}

async function push(request, env, pathname) {
  if (!env.PUSH_KEY) return new Response('Not set up', { status: 503 });
  if (pathname === '/push/key' && request.method === 'GET') return new Response(publicKey(env));
  if (pathname !== '/push/reminder' || request.method !== 'POST') return new Response('Not found', { status: 404 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });
  const text = await request.text();
  let asked = null;
  try { if (text.length < 3000) asked = JSON.parse(text); } catch {}
  // The id is a long random number made on the device. Knowing it is what allows a change.
  if (!asked || !/^[0-9a-f]{32}$/.test(asked.id)) return new Response('Bad request', { status: 400 });
  let wanted = { off: true };
  if (!asked.off) {
    const { endpoint, time, zone, chanted } = asked;
    try { clockIn(zone, Date.now()); } catch { return new Response('Bad request', { status: 400 }); }
    if (typeof zone !== 'string' || typeof endpoint !== 'string' || endpoint.length > 1500 || !SERVICES.test(endpoint) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        !/^(\d{4}-\d\d-\d\d)?$/.test(chanted ?? '')) return new Response('Bad request', { status: 400 });
    wanted = { endpoint, time, zone, chanted: chanted || '' };
  }
  const object = env.REMINDERS.get(env.REMINDERS.idFromName(asked.id));
  return object.fetch('https://reminder/', { method: 'POST', body: JSON.stringify(wanted) });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/reminder/')) return calendar(pathname);
    if (pathname.startsWith('/push/')) return push(request, env, pathname);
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
