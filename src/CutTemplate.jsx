// CutTemplate.jsx
// Top-down PPF cut template of a car. Panel outlines come from panels.svg_path
// (a built-in template is used when a studio has none). On first view the
// outlines "cut" themselves like a plotter; tapping a panel selects it.

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

// Generic template, same coordinate space as panels.svg_path (front at top).
// eslint-disable-next-line react-refresh/only-export-components -- shared with the welcome screen
export const DEFAULT_TEMPLATE = [
  { id: "hood", label: "Hood", d: "M 370 100 L 530 100 L 515 210 L 385 210 Z" },
  { id: "front_bumper", label: "Front bumper", d: "M 312 48 L 588 48 L 588 66 L 312 66 Z" },
  { id: "front_fenders", label: "Front fenders", d: "M 310 100 L 370 100 L 385 210 L 310 210 Z M 530 100 L 590 100 L 590 210 L 515 210 Z" },
  { id: "headlights", label: "Headlights", d: "M 312 68 L 370 68 L 370 100 L 312 100 Z M 530 68 L 588 68 L 588 100 L 530 100 Z" },
  { id: "side_mirrors", label: "Mirrors", d: "M 278 210 L 310 210 L 310 238 L 278 238 Z M 590 210 L 622 210 L 622 238 L 590 238 Z" },
  { id: "roof", label: "Roof", d: "M 385 215 L 515 215 L 515 370 L 385 370 Z" },
  { id: "doors", label: "Doors", d: "M 310 215 L 378 215 L 378 370 L 310 370 Z M 522 215 L 590 215 L 590 370 L 522 370 Z" },
  { id: "rear_quarters", label: "Rear quarters", d: "M 310 375 L 378 375 L 370 455 L 310 455 Z M 522 375 L 590 375 L 590 455 L 530 455 Z" },
  { id: "boot", label: "Boot", d: "M 380 375 L 520 375 L 528 455 L 372 455 Z" },
  { id: "rear_bumper", label: "Rear bumper", d: "M 312 480 L 588 480 L 588 496 L 312 496 Z" },
];

// Body contour and wheels: drawn, not pickable
const BODY = "M 330 44 C 380 36 520 36 570 44 C 592 48 600 60 600 80 L 600 470 C 600 492 590 500 570 502 C 520 508 380 508 330 502 C 310 500 300 492 300 470 L 300 80 C 300 60 308 48 330 44 Z";
const WHEELS = ["M 288 120 h 12 v 56 h -12 Z", "M 600 120 h 12 v 56 h -12 Z", "M 288 395 h 12 v 56 h -12 Z", "M 600 395 h 12 v 56 h -12 Z"];

export default function CutTemplate({ panels, selected = [], onToggle, className = "", play = true }) {
  const ref = useRef(null);

  useGSAP(() => {
    const paths = ref.current.querySelectorAll(".cut-path");
    paths.forEach((p) => {
      const len = Math.ceil(p.getTotalLength?.() || 1200);
      p.style.setProperty("--len", len);
    });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!play || reduce) {
      gsap.set(paths, { strokeDashoffset: 0 });
      gsap.set(ref.current.querySelectorAll(".cut-fill"), { opacity: 1 });
      return;
    }
    // One pass of the plotter: body first, then panel by panel
    const tl = gsap.timeline({ delay: 0.25 });
    tl.to(paths, { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut", stagger: 0.07 })
      .fromTo(ref.current.querySelectorAll(".cut-fill"), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power1.out" }, "-=0.4");
  }, { scope: ref, dependencies: [panels.length] });

  return (
    <svg
      ref={ref}
      viewBox="262 26 376 494"
      className={className}
      role="group"
      aria-label="Car template. Select the panels you want protected."
    >
      <defs>
        <pattern id="film-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="rgb(var(--accent-rgb) / 0.35)" strokeWidth="1.2" />
        </pattern>
      </defs>
      <path className="cut-path" d={BODY} fill="none" stroke="rgb(255 255 255 / 0.32)" strokeWidth="1.2" />
      {WHEELS.map((d) => (
        <path key={d} className="cut-path" d={d} fill="rgb(255 255 255 / 0.04)" stroke="rgb(255 255 255 / 0.25)" strokeWidth="1" />
      ))}
      {panels.map((p) => {
        const on = selected.includes(p.id);
        return (
          <g key={p.id}>
            <path
              className="cut-fill"
              d={p.d}
              fill={on ? "url(#film-hatch)" : "transparent"}
              style={{ transition: "fill .25s" }}
            />
            <path
              className="cut-path"
              d={p.d}
              fill={on ? "rgb(var(--accent-rgb) / 0.16)" : "rgb(255 255 255 / 0.015)"}
              stroke={on ? "var(--accent)" : "rgb(255 255 255 / 0.55)"}
              strokeWidth={on ? 1.6 : 1}
              strokeLinejoin="round"
              style={{ transition: "fill .25s, stroke .25s", cursor: onToggle ? "pointer" : "default" }}
              onClick={onToggle ? () => onToggle(p.id) : undefined}
            >
              <title>{p.label}</title>
            </path>
          </g>
        );
      })}
    </svg>
  );
}
