/**
 * Smooth grid-template-rows animation, collapsed flyout menu,
 * and keyboard Arrow/Escape navigation for the TNAC+ sidebar.
 */
export function initSidebarSubmenuEnhancer(): void {
  const win = window as Window & { __tnacSidebarInit?: boolean };
  if (typeof window === "undefined" || win.__tnacSidebarInit) return;
  win.__tnacSidebarInit = true;

  const animTimers = new WeakMap<Element, number>();

  function markAnimating(el: Element): void {
    el.classList.add("is-animating");
    const prev = animTimers.get(el);
    if (prev) window.clearTimeout(prev);
    const cleanup = () => {
      el.classList.remove("is-animating");
      el.removeEventListener("transitionend", onEnd);
      animTimers.delete(el);
    };
    const onEnd = (e: Event) => {
      const te = e as TransitionEvent;
      if (te.target === el && te.propertyName === "grid-template-rows") cleanup();
    };
    el.addEventListener("transitionend", onEnd);
    animTimers.set(el, window.setTimeout(cleanup, 300));
  }

  function closeAllFlyouts(returnFocusBtn?: HTMLElement | null): void {
    document.querySelectorAll('.nav-children[data-flyout="true"]').forEach((el) => {
      el.removeAttribute("data-flyout");
      el.querySelectorAll(".nav-child").forEach((a) => a.setAttribute("tabindex", "-1"));
      const btn = el.closest(".nav-group")?.querySelector(".nav-item");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
    if (returnFocusBtn && typeof returnFocusBtn.focus === "function") {
      returnFocusBtn.focus();
    }
  }

  function openFlyout(group: Element | null): void {
    const children = group?.querySelector(".nav-children");
    const btn = group?.querySelector(".nav-item");
    if (!children || !btn) return;
    const wasOpen = children.getAttribute("data-flyout") === "true";
    closeAllFlyouts();
    if (wasOpen) return;
    children.setAttribute("data-flyout", "true");
    btn.setAttribute("aria-expanded", "true");
    children.querySelectorAll(".nav-child").forEach((a) => a.setAttribute("tabindex", "0"));
  }

  function bindNav(nav: HTMLElement): void {
    if (nav.dataset.tnacEnhanced === "1") return;
    nav.dataset.tnacEnhanced = "1";

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        nav.classList.add("tnac-nav-ready");
      });
    });

    const attrObs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (
          m.type === "attributes" &&
          m.attributeName === "data-open" &&
          m.target instanceof Element &&
          m.target.classList.contains("nav-children")
        ) {
          if (nav.classList.contains("tnac-nav-ready")) {
            markAnimating(m.target);
          }
        }
      }
    });
    attrObs.observe(nav, { attributes: true, subtree: true, attributeFilter: ["data-open"] });

    nav.addEventListener("click", (e) => {
      const target = e.target as Element | null;
      if (!target) return;
      const workspace = nav.closest(".workspace");
      const isCollapsed =
        workspace?.classList.contains("menu-collapsed") ||
        document.querySelector(".menu-collapsed")?.contains(nav);
      const itemBtn = target.closest(".nav-item");
      if (isCollapsed && itemBtn) {
        const group = itemBtn.closest(".nav-group");
        if (group?.querySelector(".nav-children")) {
          e.preventDefault();
          openFlyout(group);
        }
        return;
      }
      if (target.closest(".nav-child")) {
        closeAllFlyouts();
      }
    });

    nav.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const openFly = nav.querySelector('.nav-children[data-flyout="true"]');
        if (openFly) {
          e.preventDefault();
          const btn = openFly.closest(".nav-group")?.querySelector<HTMLElement>(".nav-item");
          closeAllFlyouts(btn);
        }
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const focusables = Array.from(nav.querySelectorAll<HTMLElement>(".nav-item, .nav-child")).filter((el) => {
        if (el.classList.contains("nav-item")) return true;
        const wrap = el.closest(".nav-children");
        return Boolean(
          wrap && (wrap.getAttribute("data-open") === "true" || wrap.getAttribute("data-flyout") === "true"),
        );
      });
      if (!focusables.length) return;
      const curIdx =
        document.activeElement instanceof HTMLElement ? focusables.indexOf(document.activeElement) : -1;
      if (curIdx === -1) return;
      e.preventDefault();
      const nextIdx =
        e.key === "ArrowDown"
          ? (curIdx + 1) % focusables.length
          : (curIdx - 1 + focusables.length) % focusables.length;
      focusables[nextIdx].focus();
    });
  }

  document.addEventListener("pointerdown", (e) => {
    const nav = document.getElementById("workspace-navigation");
    if (nav && e.target instanceof Node && !nav.contains(e.target)) closeAllFlyouts();
  });

  let navCheckScheduled = false;
  const rootObs = new MutationObserver(() => {
    if (navCheckScheduled) return;
    navCheckScheduled = true;
    window.requestAnimationFrame(() => {
      navCheckScheduled = false;
      const nav = document.getElementById("workspace-navigation");
      if (nav && nav.dataset.tnacEnhanced !== "1") bindNav(nav);
    });
  });

  function start(): void {
    const nav = document.getElementById("workspace-navigation");
    if (nav) bindNav(nav);
    rootObs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
