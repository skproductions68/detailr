// interactions.jsx — small tactile controls shared by the site and admin.
// Styles are in index.css under "Interactions". Every one of them has a
// reduced-motion version and works from the keyboard.

import { useEffect, useId, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── Toggle squash ──────────────────────────────────────────
// The look of a switch. It sits inside a button that carries aria-pressed,
// so it is hidden from screen readers itself. The knob stretches as it travels.
export function SwitchMark({ on }) {
  const knob = useRef(null);
  const was = useRef(on);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (reducedMotion()) return;
    knob.current?.animate(
      [{ transform: "scale(1, 1)" }, { transform: "scale(1.35, 0.82)", offset: 0.4 }, { transform: "scale(1, 1)" }],
      { duration: 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
  }, [on]);
  return (
    <span className="switch" data-on={on || undefined} aria-hidden="true">
      <span className="switch-travel"><span ref={knob} className="switch-knob" /></span>
    </span>
  );
}

// ── Hold to confirm ────────────────────────────────────────
// For things that can't be undone. Hold the pointer, Enter or Space until the
// fill completes. Assistive tech that can only "click" gets a normal dialog.
export function HoldButton({ onConfirm, children, holding = "Keep holding…", question = "Are you sure?", ms = 1100, className = "", disabled }) {
  const [held, setHeld] = useState(false);
  const timer = useRef(null);
  const hintId = useId();

  const stop = () => {
    clearTimeout(timer.current);
    timer.current = null;
    setHeld(false);
  };
  const start = () => {
    if (disabled || timer.current) return;
    setHeld(true);
    timer.current = setTimeout(() => { stop(); onConfirm(); }, ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const isKey = (e) => e.key === "Enter" || e.key === " ";
  return (
    <button
      type="button"
      disabled={disabled}
      className={`hold ${className}`}
      data-held={held || undefined}
      style={{ "--hold-ms": `${ms}ms` }}
      aria-describedby={hintId}
      onPointerDown={(e) => { if (e.button === 0) start(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (isKey(e)) { e.preventDefault(); stop(); } }}
      onBlur={stop}
      onClick={(e) => { if (e.detail === 0 && window.confirm(question)) onConfirm(); }}
    >
      <span className="hold-fill" aria-hidden="true" />
      <span className="relative inline-flex items-center gap-1.5">{held ? holding : children}</span>
      <span id={hintId} className="sr-only">Press and hold to confirm</span>
    </button>
  );
}

// ── Button to progress ─────────────────────────────────────
// state: "idle" | "busy" | "done". The button keeps its size, so nothing
// around it moves while it fills and turns into a tick.
export function ProgressButton({ state = "idle", busyLabel, doneLabel, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      onClick={state === "idle" ? onClick : undefined}
      aria-disabled={state !== "idle" || undefined}
      data-state={state}
      className={`btn btn-primary progress-btn ${className}`}
    >
      <span className="progress-fill" aria-hidden="true" />
      <span className="progress-face" data-show={state === "idle" || undefined} aria-hidden={state !== "idle"}>{children}</span>
      <span className="progress-face" data-show={state === "busy" || undefined} aria-hidden={state !== "busy"}>{busyLabel}</span>
      <span className="progress-face" data-show={state === "done" || undefined} aria-hidden={state !== "done"}>
        <Check size={18} strokeWidth={3} aria-hidden="true" /> {doneLabel}
      </span>
    </button>
  );
}

// ── Origin-aware menu ──────────────────────────────────────
// A short list of links that grows out of the button that opened it.
export function OriginMenu({ label, icon: Icon, items }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (!items.length) return null;
  return (
    <div ref={root} className="relative" onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="btn btn-ghost !min-h-[44px] !px-0 w-11"
      >
        <Icon size={18} aria-hidden="true" />
      </button>
      <ul id={panelId} className="origin-menu" data-open={open || undefined} inert={!open}>
        {items.map((it) => (
          <li key={it.label}>
            <a
              href={it.href}
              {...(it.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 min-h-[48px] px-3 rounded-[10px] text-left hover:bg-white/[0.07]"
            >
              <it.icon size={17} className="shrink-0 text-[color:var(--accent-text)]" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[15px] text-white">{it.label}</span>
                {it.detail && <span className="block text-[13px] text-[color:var(--ink-3)] truncate">{it.detail}</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Search expand ──────────────────────────────────────────
// A round search button that opens into a text field in the same place.
export function SearchExpand({ value, onChange, label, placeholder }) {
  const [open, setOpen] = useState(!!value);
  const input = useRef(null);
  const opener = useRef(null);
  const show = () => { setOpen(true); input.current?.focus(); };
  const close = () => { onChange(""); setOpen(false); opener.current?.focus(); };
  return (
    <div className="search-expand" data-open={open || undefined} role="search">
      <button ref={opener} type="button" onClick={show} aria-label={label} aria-expanded={open} className="search-expand-icon">
        <Search size={18} aria-hidden="true" />
      </button>
      <input
        ref={input}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        aria-label={label}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => { if (!e.target.value && e.relatedTarget !== opener.current) setOpen(false); }}
        onKeyDown={(e) => { if (e.key === "Escape") close(); if (e.key === "Enter") e.currentTarget.blur(); }}
      />
      {value && (
        <button type="button" onClick={close} aria-label="Clear search" className="search-expand-clear"><X size={16} aria-hidden="true" /></button>
      )}
    </div>
  );
}

// ── Skeleton handoff ───────────────────────────────────────
// Shows a skeleton with the shape of the page, then cross-fades to the page
// in place once it is ready.
export function SkeletonHandoff({ ready, skeleton, children }) {
  const [gone, setGone] = useState(ready);
  useEffect(() => {
    if (!ready || gone) return;
    const t = setTimeout(() => setGone(true), 320);
    return () => clearTimeout(t);
  }, [ready, gone]);
  return (
    <div className="relative">
      {ready && <div className={gone ? undefined : "handoff-in"}>{children}</div>}
      {!gone && (
        <div className={ready ? "handoff-out" : undefined} role={ready ? undefined : "status"} aria-hidden={ready || undefined}>
          {!ready && <span className="sr-only">Loading</span>}
          {skeleton}
        </div>
      )}
    </div>
  );
}

export const Bone = ({ className = "" }) => <span className={`bone block ${className}`} aria-hidden="true" />;
