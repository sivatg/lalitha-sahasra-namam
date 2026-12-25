/* Movement between screens and under the finger. Scenery is drawn in scene.js and moved in design.css. */
window.Ambience = (() => {
  'use strict';

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sparks from the lamps, rising while a recitation or the tanpura sounds.
  const motes = '<div class="motes" aria-hidden="true">' + Array.from({ length: 9 }, (_, i) =>
    '<i style="left:' + ((i * 37 + 9) % 100) + '%;animation-duration:' + (9 + i * 7 % 6) + 's;animation-delay:-' + (i * 3.1).toFixed(1) + 's"></i>').join('') + '</div>';

  /** The small picture that stands for a recitation on the page you came from or return to. */
  function thumbnail(route) {
    if (route.page !== 'listen') return null;
    const paths = route.work === 'lalita' ? ['#listen/lalita'] : ['#listen/durga/' + route.chapter, '#durga'];
    for (const path of paths) {
      const image = [...document.querySelectorAll('main a[href="' + path + '"] img')].find(item => {
        const box = item.getBoundingClientRect();
        return box.width && box.bottom > 0 && box.top < innerHeight;
      });
      if (image) return image;
    }
    return null;
  }

  /* The thumbnail grows into the painting, and goes back into its place. Other pages cross-fade. */
  function transition(from, to, change) {
    const root = document.documentElement;
    if (!document.startViewTransition || calm() || document.hidden || root.classList.contains('tv') ||
        (from.page === 'listen' && to.page === 'listen')) { change(); return; }
    const name = element => element?.style.setProperty('view-transition-name', 'painting');
    const clear = element => element?.style.removeProperty('view-transition-name');
    const before = to.page === 'listen' ? thumbnail(to) : document.querySelector('.stage-frame');
    let after = null;
    name(before);
    root.classList.add('changing');
    const view = document.startViewTransition(async () => {
      // Never hold the page for a slow load.
      await Promise.race([change(), new Promise(done => setTimeout(done, 280))]);
      clear(before);
      after = to.page === 'listen' ? document.querySelector('.stage-frame') : thumbnail(from);
      if (before) name(after);
    });
    view.ready.catch(() => {});
    view.finished.catch(() => {}).finally(() => { clear(before); clear(after); root.classList.remove('changing'); });
  }

  // Material touch: the surface answers from the point that was touched.
  const SURFACES = '.button, .continue, .work, .doors-card, .sitting, .keep, .index-row, .icon-button, .primary-nav a, .filter-group button, .stage-buttons button, .stage-toggles button, .stage-top button';
  document.addEventListener('pointerdown', event => {
    const surface = event.target.closest?.(SURFACES);
    if (!surface || event.button || surface.disabled || calm()) return;
    const box = surface.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.cssText = 'left:' + (x - reach) + 'px;top:' + (y - reach) + 'px;width:' + 2 * reach + 'px;height:' + 2 * reach + 'px';
    surface.classList.add('has-ripple');
    surface.append(ripple);
    const drop = () => ripple.remove();
    ripple.addEventListener('animationend', drop);
    setTimeout(drop, 900);
  }, { passive: true });

  return { motes, transition };
})();
