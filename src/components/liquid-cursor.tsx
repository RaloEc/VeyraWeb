"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { type ComponentProps, type FocusEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { cn } from "../lib/utils";

function useReduce() {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && !!reduce;
}

export const liquidTarget = { "data-liquid-target": "" } as const;

// Selector de elementos con los que el cursor hace "morph" (se adapta a su forma).
// Incluye los marcados manualmente y los interactivos comunes.
export const LIQUID_TARGET_SELECTOR = [
  "[data-liquid-target]",
  "button:not([data-liquid-ignore]):not(:disabled)",
  "a[href]:not([data-liquid-ignore])",
  "[role='button']:not([data-liquid-ignore]):not([aria-disabled='true'])",
  "[role='tab']:not([data-liquid-ignore])",
  "[role='menuitem']:not([data-liquid-ignore])",
  "[role='option']:not([data-liquid-ignore])",
  "summary:not([data-liquid-ignore])",
  "input[type='button']:not([data-liquid-ignore])",
  "input[type='submit']:not([data-liquid-ignore])",
  "input[type='checkbox']:not([data-liquid-ignore])",
  "input[type='radio']:not([data-liquid-ignore])",
].join(", ");

const isLiquidTarget = (el: HTMLElement | null) => {
  if (!el) return false;
  if (el.closest("[data-liquid-ignore]")) return false;
  if (el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") return false;
  return el.matches(LIQUID_TARGET_SELECTOR);
};

const resolveTarget = (node: EventTarget | null, within?: HTMLElement | null): HTMLElement | null => {
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>(LIQUID_TARGET_SELECTOR);
  if (!el) return null;
  if (within && !within.contains(el)) return null;
  if (!isLiquidTarget(el)) return null;
  return el;
};

// No hacer morph sobre elementos muy grandes (se siente raro); solo seguir como gota.
const shouldMorph = (el: HTMLElement) => {
  const b = el.getBoundingClientRect();
  const area = b.width * b.height;
  return b.width <= 420 && b.height <= 120 && area <= 18000;
};

const DEFAULT_HEAD = 22;
const DEFAULT_TAIL = [
  { size: 19, rate: 30, gap: 9 },
  { size: 16, rate: 26, gap: 8 },
  { size: 13, rate: 22, gap: 7 },
  { size: 10, rate: 18, gap: 6 },
];
// Resorte más ágil para reducir el retardo percibido al mover el mouse.
const headSpring = { stiffness: 1200, damping: 58, mass: 0.28 };

const buildTail = (head: number) => {
  const scale = head / DEFAULT_HEAD;
  return DEFAULT_TAIL.map((t) => ({
    size: Math.max(4, Math.round(t.size * scale)),
    rate: t.rate,
    gap: Math.max(3, Math.round(t.gap * scale)),
  }));
};

export interface LiquidCursorProps extends ComponentProps<"div"> {
  goo?: number;
  size?: number;
  opacity?: number;
  morph?: boolean;
}

export function LiquidCursor({ goo = 6, size = DEFAULT_HEAD, opacity = 0.5, morph = true, className, children, ...props }: LiquidCursorProps) {
  const filterId = `liquid-cursor-${useId().replace(/:/g, "")}`;
  const reduce = useReduce();
  const ref = useRef<HTMLDivElement>(null);
  const tailRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeEl = useRef<HTMLElement | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tailDef = buildTail(size);
  const tail = useRef(tailDef.map(() => ({ x: 0, y: 0 })));
  const raf = useRef(0);
  const [visible, setVisibleState] = useState(false);
  const [mouse, setMouseState] = useState(false);
  const [hasTarget, setHasTarget] = useState(false);
  const live = useRef({ visible: false, mouse: false });
  const setVisible = (v: boolean) => {
    live.current.visible = v;
    setVisibleState(v);
  };
  const setMouse = (v: boolean) => {
    live.current.mouse = v;
    setMouseState(v);
  };

  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const tw = useMotionValue(size);
  const th = useMotionValue(size);
  const tr = useMotionValue(size / 2);
  const press = useMotionValue(1);
  const cx = useSpring(tx, headSpring);
  const cy = useSpring(ty, headSpring);
  const w = useSpring(tw, headSpring);
  const h = useSpring(th, headSpring);
  const r = useSpring(tr, headSpring);
  const scale = useSpring(press, { stiffness: 700, damping: 30 });
  const left = useTransform(() => cx.get() - w.get() / 2);
  const top = useTransform(() => cy.get() - h.get() / 2);

  // Keep tail definition in sync when size changes.
  const tailDefRef = useRef(tailDef);
  tailDefRef.current = tailDef;

  const paint = () => {
    tail.current.forEach((p, i) => {
      const el = tailRefs.current[i];
      if (el) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    });
  };

  const run = () => {
    if (raf.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      let moving = false;
      let lead = { x: cx.get(), y: cy.get() };
      const def = tailDefRef.current;
      tail.current.forEach((p, i) => {
        const t = def[i] || def[def.length - 1];
        const k = 1 - Math.exp(-t.rate * dt);
        p.x += (lead.x - p.x) * k;
        p.y += (lead.y - p.y) * k;
        const dx = p.x - lead.x;
        const dy = p.y - lead.y;
        const d = Math.hypot(dx, dy);
        if (d > t.gap) {
          p.x = lead.x + (dx / d) * t.gap;
          p.y = lead.y + (dy / d) * t.gap;
        }
        if (d > 0.1) moving = true;
        lead = p;
      });
      paint();
      raf.current = moving ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const setActive = (el: HTMLElement | null) => {
    if (activeEl.current === el) return;
    activeEl.current?.removeAttribute("data-liquid-active");
    el?.setAttribute("data-liquid-active", "");
    activeEl.current = el;
    setHasTarget(Boolean(el));
  };

  useEffect(() => () => { setActive(null); setHasTarget(false); }, []);

  const local = (x: number, y: number) => {
    const a = ref.current?.getBoundingClientRect();
    return a ? { x: x - a.left, y: y - a.top } : { x: 0, y: 0 };
  };

  const shapeTo = (el: HTMLElement | null) => {
    const canMorph = Boolean(el && morph && shouldMorph(el));
    if (el && canMorph) {
      const b = el.getBoundingClientRect();
      const c = local(b.left + b.width / 2, b.top + b.height / 2);
      // Slight inset so the goo blur doesn't make the blob look larger/rounder than the target.
      const inset = 1;
      const wv = Math.max(8, b.width - inset * 2);
      const hv = Math.max(8, b.height - inset * 2);
      const cssR = Number.parseFloat(getComputedStyle(el).borderRadius) || Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      tx.set(c.x);
      ty.set(c.y);
      tw.set(wv);
      th.set(hv);
      // Keep the same corner curvature as the component.
      tr.set(Math.min(cssR, hv / 2, wv / 2));
    } else {
      tx.set(pointer.current.x);
      ty.set(pointer.current.y);
      tw.set(size);
      th.set(size);
      tr.set(size / 2);
    }
    // Mark active only when morphing so we can boost text contrast without affecting every hover.
    setActive(canMorph ? el : null);
  };

  const placeAll = (x: number, y: number) => {
    pointer.current = { x, y };
    for (const p of tail.current) Object.assign(p, { x, y });
    paint();
    tx.jump(x);
    ty.jump(y);
    cx.jump(x);
    cy.jump(y);
  };

  const enter = (event: PointerEvent<HTMLDivElement>) => {
    props.onPointerEnter?.(event);
    if (reduce || event.pointerType !== "mouse") return;
    const p = local(event.clientX, event.clientY);
    placeAll(p.x, p.y);
    setMouse(true);
    setVisible(true);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    props.onPointerMove?.(event);
    if (reduce || event.pointerType !== "mouse") return;
    pointer.current = local(event.clientX, event.clientY);
    shapeTo(resolveTarget(event.target, ref.current));
    run();
  };

  const leave = (event: PointerEvent<HTMLDivElement>) => {
    props.onPointerLeave?.(event);
    setMouse(false);
    setVisible(false);
    setActive(null);
    setHasTarget(false);
  };

  const focus = (event: FocusEvent<HTMLDivElement>) => {
    props.onFocus?.(event);
    const el = resolveTarget(event.target, ref.current);
    if (reduce || live.current.mouse || !el || !el.matches(":focus-visible")) return;
    const b = el.getBoundingClientRect();
    const c = local(b.left + b.width / 2, b.top + b.height / 2);
    if (live.current.visible) pointer.current = c;
    else placeAll(c.x, c.y);
    shapeTo(el);
    run();
    setVisible(true);
  };

  const blur = (event: FocusEvent<HTMLDivElement>) => {
    props.onBlur?.(event);
    if (live.current.mouse || ref.current?.contains(event.relatedTarget as Node | null)) return;
    setVisible(false);
    setActive(null);
  };

  return (
    <div
      {...props}
      className={cn("relative isolate", mouse && !reduce && "cursor-none [&_*]:cursor-none", className)}
      onBlur={blur}
      onFocus={focus}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        if (e.pointerType === "mouse") press.set(0.92);
      }}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onPointerMove={move}
      onPointerUp={(e) => {
        props.onPointerUp?.(e);
        press.set(1);
      }}
      ref={ref}
    >
      {!reduce && (
        <motion.div
          animate={{ opacity: visible ? (hasTarget ? Math.min(Math.max(opacity, 0.3), 0.4) : opacity) : 0 }}
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
          initial={false}
          transition={{ duration: visible ? 0.08 : 0.16, ease: "easeOut" }}
          style={{ mixBlendMode: hasTarget && morph ? "screen" : "normal" }}
        >
          <svg className="absolute size-0">
            <filter colorInterpolationFilters="sRGB" height="140%" id={filterId} width="140%" x="-20%" y="-20%">
              {/* When morphing, use near-zero blur so the shape matches the target curvature exactly. */}
              <feGaussianBlur in="SourceGraphic" result="blur" stdDeviation={hasTarget && morph ? 0.01 : goo} />
              <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
            </filter>
          </svg>
          <div className="absolute inset-0" style={{ filter: `url(#${filterId})` }}>
            {tailDef.map((t, i) => (
              <span
                className="absolute top-0 left-0 rounded-full bg-accent"
                key={i}
                ref={(el) => {
                  tailRefs.current[i] = el;
                }}
                style={{ width: t.size, height: t.size, marginLeft: -t.size / 2, marginTop: -t.size / 2, opacity: hasTarget && morph ? 0 : 1 }}
              />
            ))}
            <motion.span
              className="absolute top-0 left-0 bg-accent"
              style={{ x: left, y: top, width: w, height: h, borderRadius: r, scale }}
            />
          </div>
        </motion.div>
      )}
      {children}
    </div>
  );
}

/**
 * Cursor líquido global sobre toda la página (fixed inset-0, pointer-events-none).
 * Se activa solo con mouse real y respeta prefers-reduced-motion.
 */
export function GlobalLiquidCursor({
  goo = 6,
  size = DEFAULT_HEAD,
  opacity = 0.5,
  morph = true,
  enabled = true,
}: {
  goo?: number;
  size?: number;
  opacity?: number;
  morph?: boolean;
  enabled?: boolean;
}) {
  const filterId = `global-liquid-cursor-${useId().replace(/:/g, "")}`;
  const reduce = useReduce();
  const tailRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeEl = useRef<HTMLElement | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tailDef = buildTail(size);
  const tail = useRef(tailDef.map(() => ({ x: 0, y: 0 })));
  const tailDefRef = useRef(tailDef);
  tailDefRef.current = tailDef;
  const raf = useRef(0);
  const [visible, setVisibleState] = useState(false);
  const [hasTarget, setHasTarget] = useState(false);
  const live = useRef({ visible: false });

  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const tw = useMotionValue(size);
  const th = useMotionValue(size);
  const tr = useMotionValue(size / 2);
  const press = useMotionValue(1);
  const cx = useSpring(tx, headSpring);
  const cy = useSpring(ty, headSpring);
  const w = useSpring(tw, headSpring);
  const h = useSpring(th, headSpring);
  const r = useSpring(tr, headSpring);
  const scale = useSpring(press, { stiffness: 700, damping: 30 });
  const left = useTransform(() => cx.get() - w.get() / 2);
  const top = useTransform(() => cy.get() - h.get() / 2);

  useEffect(() => {
    // sync size when prop changes
    tw.set(size);
    th.set(size);
    tr.set(size / 2);
  }, [size, tw, th, tr]);

  useEffect(() => {
    if (!enabled || reduce || typeof window === "undefined") {
      live.current.visible = false;
      setVisibleState(false);
      document.documentElement.classList.remove("liquid-cursor-active");
      return;
    }

    // keep tail length in sync with tailDef
    if (tail.current.length !== tailDefRef.current.length) {
      tail.current = tailDefRef.current.map((_, i) => tail.current[i] || { x: pointer.current.x, y: pointer.current.y });
    }

    const paint = () => {
      tail.current.forEach((p, i) => {
        const el = tailRefs.current[i];
        if (el) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      });
    };

    const run = () => {
      if (raf.current) return;
      let last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min((now - last) / 1000, 1 / 30);
        last = now;
        let moving = false;
        let lead = { x: cx.get(), y: cy.get() };
        const def = tailDefRef.current;
        tail.current.forEach((p, i) => {
          const t = def[i] || def[def.length - 1];
          const k = 1 - Math.exp(-t.rate * dt);
          p.x += (lead.x - p.x) * k;
          p.y += (lead.y - p.y) * k;
          const dx = p.x - lead.x;
          const dy = p.y - lead.y;
          const d = Math.hypot(dx, dy);
          if (d > t.gap) {
            p.x = lead.x + (dx / d) * t.gap;
            p.y = lead.y + (dy / d) * t.gap;
          }
          if (d > 0.1) moving = true;
          lead = p;
        });
        paint();
        raf.current = moving ? requestAnimationFrame(tick) : 0;
      };
      raf.current = requestAnimationFrame(tick);
    };

    const setActive = (el: HTMLElement | null) => {
      if (activeEl.current === el) return;
      activeEl.current?.removeAttribute("data-liquid-active");
      el?.setAttribute("data-liquid-active", "");
      activeEl.current = el;
      setHasTarget(Boolean(el));
    };

    const shapeTo = (el: HTMLElement | null) => {
      const canMorph = Boolean(el && morph && shouldMorph(el));
      if (el && canMorph) {
        const b = el.getBoundingClientRect();
        // Slight inset so the goo blur doesn't make the blob look larger/rounder than the target.
        const inset = 1;
        const wv = Math.max(8, b.width - inset * 2);
        const hv = Math.max(8, b.height - inset * 2);
        const cssR = Number.parseFloat(getComputedStyle(el).borderRadius) || Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        tx.set(b.left + b.width / 2);
        ty.set(b.top + b.height / 2);
        tw.set(wv);
        th.set(hv);
        // Keep the same corner curvature as the component.
        tr.set(Math.min(cssR, hv / 2, wv / 2));
      } else {
        tx.set(pointer.current.x);
        ty.set(pointer.current.y);
        tw.set(size);
        th.set(size);
        tr.set(size / 2);
      }
      // Mark active only when morphing so we can boost text contrast without affecting every hover.
      setActive(el);
    };

    const placeAll = (x: number, y: number) => {
      pointer.current = { x, y };
      for (const p of tail.current) Object.assign(p, { x, y });
      paint();
      tx.jump(x);
      ty.jump(y);
      cx.jump(x);
      cy.jump(y);
    };

    const isTextEditable = (node: EventTarget | null) => {
      if (!(node instanceof Element)) return false;
      // Real form text-entry controls always hide the liquid cursor.
      const textInput = node.closest<HTMLElement>(
        "input:not([type='button']):not([type='submit']):not([type='checkbox']):not([type='radio']):not([type='range']):not([type='color']), textarea, select"
      );
      if (textInput) return true;

      // Inside contenteditable/ProseMirror: keep liquid cursor visible over tables/controls;
      // hide it only when hovering actual editable text content.
      const editable = node.closest<HTMLElement>(
        "[contenteditable='true'], [contenteditable=''], [contenteditable='plaintext-only'], .ProseMirror"
      );
      if (!editable) return false;
      if (
        node.closest(
          "button, a[href], [role='button'], [role='tab'], [role='menuitem'], [role='option'], [role='gridcell'], [role='columnheader'], [role='rowheader'], summary, [data-liquid-target], input[type='button'], input[type='submit'], input[type='checkbox'], input[type='radio'], input[type='range'], input[type='color'], table, thead, tbody, tfoot, tr, td, th, [role='grid'], [role='table'], [role='row']"
        )
      ) {
        return false;
      }
      // Tables are often wrapped in contenteditable editors; don't hide the cursor over them.
      if (editable.closest('table, [role="grid"], [role="table"]')) return false;
      // Also keep visible when over non-text structural blocks inside editors.
      const tag = (node as HTMLElement).tagName?.toLowerCase?.() || "";
      if (["table","thead","tbody","tfoot","tr","td","th","div","section","article","aside","nav","header","footer","main","figure","ul","ol","li"].includes(tag)) {
        return false;
      }
      return true;
    };

    const onPointerMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const target = resolveTarget(e.target);
      const overText = isTextEditable(e.target);
      // Hide only over real text-entry areas, but keep the cursor when hovering an actionable target.
      if (overText && !target) {
        if (live.current.visible) {
          live.current.visible = false;
          setVisibleState(false);
          setActive(null);
          setHasTarget(false);
          document.documentElement.classList.remove("liquid-cursor-active");
        }
        return;
      }
      if (!live.current.visible) {
        live.current.visible = true;
        setVisibleState(true);
        placeAll(e.clientX, e.clientY);
        document.documentElement.classList.add("liquid-cursor-active");
      } else {
        pointer.current = { x: e.clientX, y: e.clientY };
      }
      shapeTo(target);
      run();
    };

    const onPointerDown = (e: globalThis.PointerEvent) => {
      if (e.pointerType === "mouse") press.set(0.92);
    };

    const onPointerUp = () => {
      press.set(1);
    };

    const hide = () => {
      if (!live.current.visible) return;
      live.current.visible = false;
      setVisibleState(false);
      setActive(null);
      setHasTarget(false);
      document.documentElement.classList.remove("liquid-cursor-active");
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", hide);
    window.addEventListener("blur", hide);

    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      setActive(null);
      document.documentElement.classList.remove("liquid-cursor-active");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", hide);
      window.removeEventListener("blur", hide);
    };
  }, [enabled, reduce, morph, size, cx, cy, h, press, r, tr, tx, ty, tw, th]);

  if (!enabled || reduce) return null;

  // When hovering a target, keep it clearly visible but not so strong that it hides text.
  // "screen" blend makes the accent glow over the target while brightening text/icons underneath.
  const activeOpacity = hasTarget ? Math.min(Math.max(opacity, 0.3), 0.4) : opacity;
  return (
    <motion.div
      animate={{ opacity: visible ? activeOpacity : 0 }}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
      initial={false}
      transition={{ duration: visible ? 0.08 : 0.16, ease: "easeOut" }}
      style={{ mixBlendMode: hasTarget && morph ? "screen" : "normal" }}
    >
      <svg className="absolute size-0">
        <filter colorInterpolationFilters="sRGB" height="140%" id={filterId} width="140%" x="-20%" y="-20%">
          {/* When morphing, use near-zero blur so the shape matches the target curvature exactly. */}
          <feGaussianBlur in="SourceGraphic" result="blur" stdDeviation={hasTarget && morph ? 0.01 : goo} />
          <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
      </svg>
      <div className="absolute inset-0" style={{ filter: `url(#${filterId})` }}>
        {tailDef.map((t, i) => (
          <span
            className="absolute top-0 left-0 rounded-full bg-accent"
            key={i}
            ref={(el) => {
              tailRefs.current[i] = el;
            }}
            style={{ width: t.size, height: t.size, marginLeft: -t.size / 2, marginTop: -t.size / 2, opacity: hasTarget && morph ? 0 : 1 }}
          />
        ))}
        <motion.span
          className="absolute top-0 left-0 bg-accent"
          style={{ x: left, y: top, width: w, height: h, borderRadius: r, scale }}
        />
      </div>
    </motion.div>
  );
}
