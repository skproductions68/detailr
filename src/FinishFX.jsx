// FinishFX.jsx
// Previews a film finish on the whole page. When the finish changes, a sheet
// of that film is pulled across the screen behind a bright squeegee edge, and
// the page underneath takes the new finish as the edge passes (html[data-finish]).
// Tint comes down from the top, like a sun strip; every other film goes
// left to right. Reduced motion switches instantly.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";

export default function FinishFX({ finish, filmColor }) {
  const wipeRef = useRef(null);
  const filmRef = useRef(null);
  const edgeRef = useRef(null);
  const shown = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (f) => {
      if (f) root.dataset.finish = f;
      else delete root.dataset.finish;
      shown.current = f;
    };
    if (finish === shown.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const film = filmRef.current, edge = edgeRef.current, wipe = wipeRef.current;
    if (reduce || !film || !edge || !wipe || !finish) { apply(finish); return; }

    const down = finish === "tint";
    film.dataset.look = finish;
    const tl = gsap.timeline({ defaults: { ease: "power2.inOut" } });
    tl.set(wipe, { autoAlpha: 1 })
      .set(film, { clipPath: down ? "inset(0 0 100% 0)" : "inset(0 100% 0 0)", opacity: 1 })
      .set(edge, down
        ? { top: 0, left: 0, width: "100%", height: 3, xPercent: 0, yPercent: -50, x: 0, y: 0 }
        : { top: 0, left: 0, width: 3, height: "100%", xPercent: -50, yPercent: 0, x: 0, y: 0 })
      .to(film, { clipPath: "inset(0 0% 0% 0)", duration: 0.75 }, 0)
      .to(edge, down ? { y: () => window.innerHeight, duration: 0.75 } : { x: () => window.innerWidth, duration: 0.75 }, 0)
      .call(() => apply(finish), null, 0.38)
      .to(edge, { opacity: 0, duration: 0.2 }, 0.7)
      .to(film, { opacity: 0, duration: 0.45, ease: "power1.out" }, 0.78)
      .set(wipe, { autoAlpha: 0 })
      .set(edge, { opacity: 1 });
    return () => { tl.kill(); apply(finish); gsap.set(wipe, { autoAlpha: 0 }); };
  }, [finish]);

  // Leave the page in its normal finish when the booking flow closes
  useEffect(() => () => { delete document.documentElement.dataset.finish; }, []);

  useEffect(() => {
    if (filmColor) document.documentElement.style.setProperty("--film-colour", filmColor);
  }, [filmColor]);

  return createPortal(
    <>
      <div className="fx-ambient print:hidden" aria-hidden="true">
        <div className="fx-ambient-gloss" />
        <div className="fx-ambient-matte" />
        <div className="fx-ambient-frost" />
        <div className="fx-ambient-colour"><div className="fx-stripes" /><div className="fx-frame" /></div>
        <div className="fx-ambient-tint" />
      </div>
      <div ref={wipeRef} className="fx-wipe print:hidden" aria-hidden="true" style={{ visibility: "hidden" }}>
        <div ref={filmRef} className="fx-wipe-film" />
        <div ref={edgeRef} className="fx-wipe-edge" />
      </div>
    </>,
    document.body
  );
}
