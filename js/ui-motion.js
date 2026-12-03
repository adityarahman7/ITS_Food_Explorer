(function (root) {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pending = new Map();
  function finish(element, entry) {
    if (pending.get(element) !== entry) return;
    pending.delete(element);
    element.inert = false;
    entry.apply();
    entry.animation.cancel();
  }
  function setPanel(element, open, apply) {
    const previous = pending.get(element);
    if (previous) {
      if (!open) return;
      pending.delete(element);
      previous.animation.cancel();
    }
    element.inert = false;
    if (open || reduced.matches || !element.animate || element.hidden || !element.getClientRects().length || getComputedStyle(element).display === 'none') {
      apply(); return;
    }
    element.inert = true;
    const animation = element.animate([
      { opacity: 1, transform: 'translateY(0) scale(1)' },
      { opacity: 0, transform: 'translateY(8px) scale(.98)' }
    ], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    const entry = { animation, apply };
    pending.set(element, entry);
    animation.finished.then(() => finish(element, entry)).catch(() => {});
  }
  reduced.addEventListener('change', () => {
    if (reduced.matches) for (const [element, entry] of pending) finish(element, entry);
  });
  root.FoodMotion = { setPanel };
})(globalThis);
