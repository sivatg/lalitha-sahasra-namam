/* The record of days chanted, and the daily reminder. Everything stays on this device.
   A day is lit by three minutes of recitation, by reaching the end of a text, or by hand. A day without a lamp is only
   not recorded: nothing here says "missed", and nothing is counted in a row. */
window.Practice = (() => {
  'use strict';

  const KEY = 'devi-practice-1';
  const ENOUGH = 180, SHORTEST = 45; // seconds: for a day, and before reaching the end counts
  const plugin = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Reminder : null;
  const isTv = () => document.documentElement.classList.contains('tv');
  const $ = id => document.getElementById(id);

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
  const days = saved.days = isObject(saved.days) ? saved.days : {};
  // on: null until the reader has answered. The time is the device's own clock.
  const reminder = saved.reminder = { on: null, time: '18:00', ...(isObject(saved.reminder) ? saved.reminder : {}) };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)) reminder.time = '18:00';
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  const two = n => String(n).padStart(2, '0');
  const iso = (date = new Date()) => date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate());
  const dateOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
  const clock = time => { const [h, m] = time.split(':').map(Number); return new Date(2026, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const chanted = day => Boolean(days[day]?.at);
  const nameOf = key => key === 'lalita' ? 'Lalitā' : key === 'durga/0' ? 'Saptaślokī' : 'Chapter ' + key.slice(6);
  const LAMP = '<svg class="day-lamp" viewBox="-30 -46 60 62" aria-hidden="true"><path class="day-flame" d="M-4 -2Q-10 -14 0 -30Q10 -14 4 -2Z"/><path class="day-cup" d="M-20 -4Q0 3 20 -4Q14 12 0 12Q-14 12 -20 -4Z"/></svg>';

  /* ---------- the log ---------- */
  function light(day) {
    if (chanted(day)) return false;
    (days[day] ||= {}).at = new Date().toISOString();
    changed();
    return true;
  }
  /** Seconds spent reciting, from the recitation screen. */
  function note(key, seconds) {
    const day = iso(), entry = days[day] ||= {};
    entry.s = Math.round((entry.s || 0) + seconds);
    const works = entry.works ||= [];
    if (!works.includes(key)) works.push(key);
    // Taken off by hand today: leave it off.
    if (entry.s >= ENOUGH && !entry.off) light(day);
    store();
  }
  /** The recitation reached the end of a text. True when that lit today's lamp. */
  function done() {
    const entry = days[iso()];
    return Boolean(entry && !entry.off && (entry.s || 0) >= SHORTEST && light(iso()));
  }
  /** Closed with Finish: a whole text (key), or part of one (null). Gives what the last screen says; times counts days, not days in a row. */
  function finished(key) {
    const day = iso(), entry = days[day] ||= {};
    const lit = light(day);
    delete entry.off;
    if (key && !(entry.full ||= []).includes(key)) entry.full.push(key);
    changed();
    return { lit, minutes: Math.round((entry.s || 0) / 60), times: Object.values(days).filter(d => d.full?.includes(key)).length };
  }
  function toggle(day) {
    if (day > iso()) return;
    if (chanted(day)) { delete days[day].at; days[day].off = true; changed(); }
    else { delete days[day]?.off; light(day); Bell.ring(); }
  }
  function changed() {
    store();
    tellNative();
    render();
  }

  const spoken = day => dateOf(day).toLocaleDateString([], { day: 'numeric', month: 'long' });
  function detail(day) {
    const entry = days[day];
    const what = (entry?.works || []).map(nameOf).join(', '), minutes = Math.round((entry?.s || 0) / 60);
    return (day === iso() ? 'Today' : spoken(day)) + ': ' + (chanted(day) ? 'chanted' : 'not recorded') +
      (what ? '. ' + what + (minutes ? ', ' + minutes + ' min' : '') : '');
  }

  /* ---------- the reminder ---------- */
  /* The web app: worker.js sends a push at the time, also while the app is closed. */
  const canPush = !window.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let sent = '';
  async function tellPush(on = true) {
    reminder.id ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    let wanted = { id: reminder.id, off: true };
    if (on) {
      const registration = await Promise.race([navigator.serviceWorker.ready, new Promise((_, fail) => setTimeout(fail, 10000, Error('no service worker')))]);
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const response = await fetch('./push/key');
        if (!response.ok) throw Error('no key');
        const key = Uint8Array.from(atob((await response.text()).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      wanted = { id: reminder.id, endpoint: subscription.endpoint, time: reminder.time, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, chanted: chanted(iso()) ? iso() : '' };
    }
    const body = JSON.stringify(wanted);
    if (body === sent) return;
    const response = await fetch('./push/reminder', { method: 'POST', body });
    if (!response.ok) throw Error('push ' + response.status);
    sent = body;
  }

  function tellNative() {
    // Offline or refused: the next start or change tries again.
    if (reminder.push) return Notification.permission === 'granted' ? tellPush().catch(() => {}) : Promise.resolve();
    if (!plugin || isTv()) return Promise.resolve();
    const [hour, minute] = reminder.time.split(':').map(Number);
    return plugin.set({ on: reminder.on === true, hour, minute, chanted: chanted(iso()) ? iso() : '' }).catch(() => {});
  }
  /** Phone app: asks for permission and sets it. Resolves to a problem in words, or nothing. */
  async function remind(on) {
    if (plugin && !isTv() && on) {
      const { granted } = await plugin.allow().catch(() => ({ granted: false }));
      if (!granted) {
        reminder.on = false;
        changed();
        return 'Notifications are off for this app. Allow them in the phone’s settings, then turn this on.';
      }
    }
    if (kind() === 'push') {
      const before = reminder.push;
      try {
        // Asked first, straight from the tap: iPhone allows it only there.
        if (on && await Notification.requestPermission() !== 'granted') {
          reminder.on = reminder.push = false;
          changed();
          return 'Notifications are off for this app. Allow them in the browser’s or phone’s settings, then turn this on.';
        }
        await tellPush(on);
        if (!on) await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();
      } catch {
        reminder.push = before;
        store();
        return on ? 'The reminder could not be set. Check the connection and try again, or add it to your calendar.' : 'The reminder could not be turned off. Check the connection and try again.';
      }
      reminder.push = on;
    }
    reminder.on = on;
    changed();
  }
  function setTime(time) {
    reminder.time = time;
    changed();
  }
  const calendarLink = () => './reminder/' + iso().replaceAll('-', '') + '-' + reminder.time.replace(':', '') + '.ics';
  const kind = () => isTv() ? 'tv' : plugin ? 'app' : canPush ? 'push' : 'web';
  // iPhone and iPad allow it only once the app is on the Home Screen.
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const times = () => {
    const all = Array.from({ length: 96 }, (_, i) => two(i >> 2) + ':' + two(i % 4 * 15));
    if (!all.includes(reminder.time)) all.push(reminder.time);
    return all.sort().map(t => '<option value="' + t + '"' + (t === reminder.time ? ' selected' : '') + '>' + clock(t) + '</option>').join('');
  };

  /* While the app is open, a bell and a card at the chosen time. The phone app has its own notification. */
  function watch() {
    if (document.hidden || kind() === 'app' || reminder.push || reminder.on === false || chanted(iso()) || saved.told === iso() ||
        document.body.classList.contains('stage-open') || window.Tour?.isOpen() || document.querySelector('dialog[open]') || (reminder.on === null && !Object.keys(days).length)) return;
    const now = new Date(), [h, m] = reminder.time.split(':').map(Number);
    const late = now.getHours() * 60 + now.getMinutes() - h * 60 - m;
    if (late < 0 || late > 30) return;
    saved.told = iso();
    store();
    $('dueText').textContent = T('It is time for today’s chanting.');
    before = document.activeElement;
    $('dueBanner').hidden = false;
    Bell.toll();
    if (isTv()) $('dueBegin').focus();
  }

  /* ---------- on screen ---------- */
  let before = null; // where the remote was when the reminder came
  let month = null, picked = null, problem = '';

  // Two letters, since S and T each stand for two days.
  const weekday = date => Words.tamil() ? date.toLocaleDateString('ta-IN', { weekday: 'narrow' }) : date.toLocaleDateString([], { weekday: 'short' }).slice(0, 2);
  /** This week, from Sunday to Saturday. */
  const lamps = () => Array.from({ length: 7 }, (_, i) => {
    const date = new Date(), today = date.getDay();
    date.setDate(date.getDate() - today + i);
    const day = iso(date);
    return '<i class="day' + (chanted(day) ? ' lit' : '') + (i === today ? ' now' : i > today ? ' ahead' : '') + '">' + LAMP + '<small>' + weekday(date) + '</small></i>';
  }).join('');

  function render() {
    const lit = chanted(iso());
    $('todayLamps').innerHTML = lamps();
    $('todayTitle').textContent = T(lit ? 'Chanted today' : 'Today');
    $('todayNote').textContent = reminder.on ? T('Reminder at {n}', { n: clock(reminder.time) }) : T(reminder.on === null && kind() !== 'tv' ? 'Set a daily reminder' : 'See your days');
    $('todayMark').hidden = lit;
    if (lit) $('dueBanner').hidden = true;
    if ($('practiceDialog').open) renderDialog();
  }

  function renderDialog() {
    const today = iso(), [y, m] = month;
    const first = new Date(y, m, 1), length = new Date(y, m + 1, 0).getDate();
    const count = Array.from({ length }, (_, i) => iso(new Date(y, m, i + 1))).filter(chanted).length;
    const held = document.activeElement?.dataset?.day;
    $('monthName').textContent = first.toLocaleDateString(Words.tamil() ? 'ta-IN' : [], { month: 'long', year: 'numeric' });
    $('monthNext').disabled = iso(new Date(y, m + 1, 1)) > today;
    $('monthDays').innerHTML = Array.from({ length: 7 }, (_, i) => '<small aria-hidden="true">' + weekday(new Date(2026, 1, 1 + i)) + '</small>').join('') +
      Array.from({ length }, (_, i) => {
        const day = iso(new Date(y, m, i + 1));
        return '<button type="button" class="day' + (chanted(day) ? ' lit' : '') + (day === today ? ' now' : '') + '" data-day="' + day + '" aria-pressed="' + chanted(day) + '" aria-label="' + spoken(day) + ', chanted"' +
          (day > today ? ' disabled' : '') + (i ? '' : ' style="grid-column-start:' + (first.getDay() + 1) + '"') + '>' + LAMP + '<b>' + (i + 1) + '</b></button>';
      }).join('');
    if (held) $('monthDays').querySelector('[data-day="' + held + '"]')?.focus({ preventScroll: true });
    $('monthNote').textContent = (picked ? detail(picked) + '. ' : '') + (!count ? 'No days recorded this month.' : (count === 1 ? '1 day' : count + ' days') + ' this month.');
    $('reminderArea').innerHTML = reminderHtml();
  }

  /** The reminder controls, shared by the days screen and the welcome. */
  function reminderHtml() {
    const time = '<label>Time <select data-reminder="time" aria-label="Reminder time">' + times() + '</select></label>';
    const bad = problem ? '<p class="reminder-note" role="alert">' + problem + '</p>' : '';
    if (kind() === 'tv') return '<label>Ring at this time <input type="checkbox" role="switch" data-reminder="on"' + (reminder.on === false ? '' : ' checked') + '></label>' + time + '<p class="reminder-note">On the TV, a bell rings at this time only while the app is open. Set a reminder on your phone as well.</p>';
    if (kind() === 'app') return time + '<label>Remind me each day <input type="checkbox" role="switch" data-reminder="on"' + (reminder.on ? ' checked' : '') + '></label>' +
      '<p class="reminder-note">It rings within a few minutes of this time, and stays quiet on a day you have already chanted.</p>' + bad;
    if (kind() === 'push') return time + '<label>Remind me each day <input type="checkbox" role="switch" data-reminder="on"' + (reminder.push ? ' checked' : '') + '></label>' +
      '<p class="reminder-note">It comes even while the app is closed, and stays quiet on a day you have already chanted. For this, our server keeps your browser’s notification address, the time, your time zone and the last day you chanted. Turning it off deletes them.</p>' + bad +
      '<p class="reminder-note">Or <a class="text-link" data-reminder="calendar" target="_blank" rel="noopener" href="' + calendarLink() + '">add it to your calendar</a> instead.</p>';
    return time + '<a class="button button-outline" data-reminder="calendar" target="_blank" rel="noopener" href="' + calendarLink() + '">Add to my calendar</a>' +
      '<p class="reminder-note">' + (reminder.on ? 'If you change the time, add it again and delete the old event. ' : '') +
      (apple ? 'To get a notification instead, add this app to your Home Screen (Share, then Add to Home Screen) and open it from there. ' : '') +
      'Your calendar gives the daily reminder. While this app is open, it also rings a bell at this time.</p>';
  }

  document.addEventListener('change', async event => {
    const what = event.target.dataset?.reminder;
    if (what === 'time') { setTime(event.target.value); if ($('practiceDialog').open) $('reminderArea').querySelector('select')?.focus(); }
    if (what === 'on') { problem = await remind(event.target.checked) || ''; render(); $('reminderArea').querySelector('input')?.focus(); }
  });
  document.addEventListener('click', event => {
    const target = event.target.closest?.('button, a');
    if (!target) return;
    if (target.dataset.day) { picked = target.dataset.day; toggle(picked); }
    if (target.dataset.month) { const [y, m] = month, to = new Date(y, m + Number(target.dataset.month), 1); month = [to.getFullYear(), to.getMonth()]; picked = null; renderDialog(); }
    if (target.dataset.reminder === 'calendar') { reminder.on = true; setTimeout(changed); }
    if (target.id === 'todayMark') { toggle(iso()); if (isTv()) $('todayOpen').focus(); }
    if (target.dataset.dialog === 'practiceDialog') { const now = new Date(); month = [now.getFullYear(), now.getMonth()]; picked = null; problem = ''; setTimeout(renderDialog); }
    if (['dueBegin', 'dueLater'].includes(target.id)) { $('dueBanner').hidden = true; if (target.id === 'dueBegin') $('continue').click(); else if (isTv()) { if (before?.isConnected) before.focus(); window.focusTv?.(); } }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); tellNative(); watch(); } });
  setInterval(watch, 20000);

  return {
    note, done, finished, render, remind, setTime, reminderHtml, calendarLink, kind, clock, lamps,
    time: () => reminder.time,
    start() { if (isTv()) $('dayHelp').textContent = $('dayHelp').textContent.replace('Tap any day', 'Press OK on any day'); render(); tellNative(); setTimeout(watch, 1500); },
    /** Has chanted here for a while, once, or marked a day. */
    begun: () => Object.values(days).some(day => day.at || day.s >= SHORTEST),
    welcomed: () => Boolean(saved.welcomed),
    welcome() { saved.welcomed = true; store(); },
  };
})();
