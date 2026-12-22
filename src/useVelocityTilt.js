// useVelocityTilt.js
// Cards in a horizontal strip lean with the speed of the swipe and settle
// upright when it stops. Attach the returned ref to the scrolling element.

import { useEffect, useState } from "react";

export function useVelocityTilt(max = 9) {
  const [el, ref] = useState(null);
  useEffect(() => {
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = el.scrollLeft, t = performance.now(), tilt = 0, frame = 0;
    const paint = (deg) => {
      for (const child of el.children) child.style.transform = deg ? `perspective(500px) rotateY(${deg.toFixed(2)}deg)` : "";
    };
    const tick = (now) => {
      const dt = Math.max(1, now - t);
      const target = Math.max(-max, Math.min(max, ((el.scrollLeft - x) / dt) * 7));
      x = el.scrollLeft;
      t = now;
      tilt += (target - tilt) * (1 - Math.exp(-dt / 70));
      if (Math.abs(tilt) < 0.05 && target === 0) { tilt = 0; frame = 0; paint(0); return; }
      paint(tilt);
      frame = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      if (frame) return;
      t = performance.now() - 16;
      frame = requestAnimationFrame(tick);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { el.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); paint(0); };
  }, [el, max]);
  return ref;
}
