import type { InfoTipProps } from "./types";

/** Compact circular "i" tooltip control shared across TNAC+ addon panels. */
export function TnacInfoTip({ hooks, jsx, jsxs, text, label }: InfoTipProps): unknown {
  const [open, setOpen] = hooks.useState(false);
  const [pos, setPos] = hooks.useState({ left: 16, top: 16 });
  const timerRef = hooks.useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = hooks.useId ? hooks.useId() : "tnac-tip";
  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  const closeLater = () => {
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(false), 120);
  };
  const show = (el: HTMLElement | null) => {
    if (!el) return;
    clearTimer();
    const r = el.getBoundingClientRect();
    const w = Math.min(280, window.innerWidth - 32);
    setPos({
      left: Math.max(16, Math.min(r.left, window.innerWidth - w - 16)),
      top: Math.max(16, Math.min(r.bottom + 8, window.innerHeight - 140)),
    });
    setOpen(true);
  };
  return jsxs("span", {
    className: "info-anchor",
    onMouseLeave: closeLater,
    children: [
      jsx("button", {
        type: "button",
        className: "info-button",
        "aria-label": label || text,
        "aria-describedby": open ? id : undefined,
        onMouseEnter: (e: { currentTarget: HTMLElement }) => show(e.currentTarget),
        onFocus: (e: { currentTarget: HTMLElement }) => show(e.currentTarget),
        onClick: (e: { preventDefault: () => void; stopPropagation: () => void; currentTarget: HTMLElement }) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) setOpen(false);
          else show(e.currentTarget);
        },
        onBlur: () => setOpen(false),
        onKeyDown: (e: { key: string; stopPropagation: () => void }) => {
          if (e.key === "Escape") {
            setOpen(false);
            e.stopPropagation();
          }
        },
        children: "i",
      }),
      open &&
        jsx("span", {
          id,
          role: "tooltip",
          className: "info-tooltip",
          style: {
            position: "fixed",
            left: `${pos.left}px`,
            top: `${pos.top}px`,
            zIndex: 9999,
            maxWidth: "280px",
          },
          onMouseEnter: clearTimer,
          onMouseLeave: closeLater,
          children: text,
        }),
    ],
  });
}
