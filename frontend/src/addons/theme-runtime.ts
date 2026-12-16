// Theme runtime & Neumorphism shell enhancer (strict TypeScript)

(function initTnacNeumorphismTheme() {
  if (typeof document === 'undefined') return;
  const KEY = 'tnac-theme';
  function apply(theme: string): void {
    const mode = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem(KEY, mode); } catch {}
    const btn = document.getElementById('tnac-theme-toggle-btn');
    if (btn) {
      btn.textContent = mode === 'dark' ? '☀ Light' : '☾ Dark';
      btn.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
    }
  }
  let saved = 'light';
  try { saved = localStorage.getItem(KEY) || 'light'; } catch {}
  apply(saved);

  function mountToggle() {
    if (document.getElementById('tnac-theme-toggle-btn')) return;
    const header = document.querySelector('header.app-header, header');
    if (!header) return;
    const target = header.querySelector('.account-menu')?.parentElement || header;
    const btn = document.createElement('button');
    btn.id = 'tnac-theme-toggle-btn';
    btn.type = 'button';
    btn.className = 'tnac-theme-toggle';
    btn.title = 'Toggle Light / Dark Neumorphism theme';
    btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
    });
    const anchor = target.querySelector('.account-menu');
    if (anchor) target.insertBefore(btn, anchor);
    else target.appendChild(btn);
    apply(document.documentElement.dataset.theme || saved);
  }

  let cleanupNeural: (() => void) | null = null;
  function mountLoginTopology() {
    const page = document.querySelector('main.login-page');
    if (!page) {
      if (cleanupNeural) { cleanupNeural(); cleanupNeural = null; }
      document.querySelectorAll('canvas.tnac-login-canvas').forEach(c => c.remove());
      return;
    }
    if (document.querySelector('canvas.tnac-login-canvas')) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'tnac-login-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    // Mount outside React #root on document.body so React login->dashboard unmount never collides
    document.body.insertBefore(canvas, document.body.firstChild);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const drawCtx: CanvasRenderingContext2D = ctx;

    const reducedMotion = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const COLORS = ['79, 107, 237', '56, 200, 245']; // #4F6BED & #38C8F5
    interface NeuralNode {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      rgb: string;
      phase: number;
      speed: number;
    }
    interface NeuralPulse {
      a: NeuralNode;
      b: NeuralNode;
      t: number;
      speed: number;
      rgb: string;
    }
    let w = 0, h = 0, dpr = 1, rafId = 0, stopped = false;
    let nodes: NeuralNode[] = [], pulses: NeuralPulse[] = [];
    const mouse = {x: -9999, y: -9999, active: false};
    const LINK_DIST = 148;
    const MOUSE_DIST = 185;

    function buildNodes() {
      const count = Math.max(42, Math.min(68, Math.round((w * h) / 25000)));
      nodes = Array.from({length: count}, (_, idx) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: 1.8 + Math.random() * 1.5,
        rgb: COLORS[idx % 2],
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.012,
      }));
      pulses = [];
    }

    function resize() {
      dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      w = globalThis.innerWidth || 1280;
      h = globalThis.innerHeight || 800;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!nodes.length) buildNodes();
      if (reducedMotion) drawFrame(0, false);
    }

    function drawFrame(now: number, step: boolean): void {
      drawCtx.clearRect(0, 0, w, h);
      const isDark = document.documentElement.dataset.theme === 'dark';
      const linkAlphaScale = isDark ? 0.22 : 0.17;
      const nodeAlphaScale = isDark ? 0.55 : 0.42;

      if (step) {
        for (const n of nodes) {
          if (mouse.active) {
            const dx = mouse.x - n.x;
            const dy = mouse.y - n.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > 16 && d2 < MOUSE_DIST * MOUSE_DIST) {
              const pull = (1 - Math.sqrt(d2) / MOUSE_DIST) * 0.012;
              n.vx += (dx / Math.sqrt(d2)) * pull;
              n.vy += (dy / Math.sqrt(d2)) * pull;
            }
          }
          n.vx *= 0.992;
          n.vy *= 0.992;
          const spd = Math.hypot(n.vx, n.vy);
          if (spd < 0.08) {
            n.vx += (Math.random() - 0.5) * 0.03;
            n.vy += (Math.random() - 0.5) * 0.03;
          } else if (spd > 0.55) {
            n.vx = (n.vx / spd) * 0.55;
            n.vy = (n.vy / spd) * 0.55;
          }
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -12) n.x = w + 12;
          else if (n.x > w + 12) n.x = -12;
          if (n.y < -12) n.y = h + 12;
          else if (n.y > h + 12) n.y = -12;
        }
      }

      const activeLinks: [NeuralNode, NeuralNode][] = [];
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < LINK_DIST) {
            const alpha = (1 - dist / LINK_DIST) * linkAlphaScale;
            drawCtx.strokeStyle = `rgba(${a.rgb}, ${alpha.toFixed(3)})`;
            drawCtx.lineWidth = 1;
            drawCtx.beginPath();
            drawCtx.moveTo(a.x, a.y);
            drawCtx.lineTo(b.x, b.y);
            drawCtx.stroke();
            if (activeLinks.length < 48) activeLinks.push([a, b]);
          }
        }
      }

      // Travelling signal pulses along nearby links
      if (step && activeLinks.length && pulses.length < 5 && Math.random() < 0.04) {
        const [a, b] = activeLinks[Math.floor(Math.random() * activeLinks.length)];
        pulses.push({a, b, t: 0, speed: 0.008 + Math.random() * 0.009, rgb: a.rgb});
      }
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        if (step) p.t += p.speed;
        if (p.t >= 1) { pulses.splice(i, 1); continue; }
        const px = p.a.x + (p.b.x - p.a.x) * p.t;
        const py = p.a.y + (p.b.y - p.a.y) * p.t;
        const grad = drawCtx.createRadialGradient(px, py, 0, px, py, 8);
        grad.addColorStop(0, `rgba(${p.rgb}, 0.65)`);
        grad.addColorStop(1, `rgba(${p.rgb}, 0)`);
        drawCtx.fillStyle = grad;
        drawCtx.beginPath();
        drawCtx.arc(px, py, 8, 0, Math.PI * 2);
        drawCtx.fill();
        drawCtx.fillStyle = `rgba(${p.rgb}, 0.85)`;
        drawCtx.beginPath();
        drawCtx.arc(px, py, 2.1, 0, Math.PI * 2);
        drawCtx.fill();
      }

      // Breathing glow nodes
      for (const n of nodes) {
        const breath = 0.72 + 0.28 * Math.sin(now * n.speed + n.phase);
        const glowR = n.r * 3.4;
        const grad = drawCtx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glowR);
        grad.addColorStop(0, `rgba(${n.rgb}, ${(nodeAlphaScale * 0.55 * breath).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${n.rgb}, 0)`);
        drawCtx.fillStyle = grad;
        drawCtx.beginPath();
        drawCtx.arc(n.x, n.y, glowR, 0, Math.PI * 2);
        drawCtx.fill();
        drawCtx.fillStyle = `rgba(${n.rgb}, ${(nodeAlphaScale * breath).toFixed(3)})`;
        drawCtx.beginPath();
        drawCtx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        drawCtx.fill();
      }
    }

    function loop(now: number): void {
      if (stopped || document.hidden) return;
      drawFrame(now * 0.1, true);
      rafId = globalThis.requestAnimationFrame(loop);
    }

    function onMove(e: PointerEvent): void { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; }
    function onLeave() { mouse.active = false; }
    function onVis() {
      if (stopped || reducedMotion) return;
      if (document.hidden) {
        if (rafId) { globalThis.cancelAnimationFrame(rafId); rafId = 0; }
      } else if (!rafId) {
        rafId = globalThis.requestAnimationFrame(loop);
      }
    }

    resize();
    globalThis.addEventListener('resize', resize);
    globalThis.addEventListener('pointermove', onMove, {passive: true});
    globalThis.addEventListener('pointerleave', onLeave, {passive: true});
    document.addEventListener('visibilitychange', onVis);

    if (reducedMotion) {
      drawFrame(0, false);
    } else {
      rafId = globalThis.requestAnimationFrame(loop);
    }

    cleanupNeural = () => {
      stopped = true;
      if (rafId) globalThis.cancelAnimationFrame(rafId);
      globalThis.removeEventListener('resize', resize);
      globalThis.removeEventListener('pointermove', onMove);
      globalThis.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
      canvas.remove();
    };
  }

  function mountLoginHero() {
    const art = document.querySelector('main.login-page .login-art');
    if (!art || art.querySelector('.tnac-hero-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'tnac-hero-wrap';
    const heroMarkup =
      '<div class="tnac-hero-emblem">' +
        '<svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true">' +
          '<path d="M108 24 H64 L48 12 H14 M108 52 H70 L54 64 H24" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" />' +
          '<circle cx="14" cy="12" r="3" fill="#4F6BED" fill-opacity="0.32" />' +
          '<circle cx="24" cy="64" r="3" fill="#38C8F5" fill-opacity="0.36" />' +
        '</svg>' +
        '<div class="tnac-hero-ring">' +
          '<div class="tnac-hero-disc">' +
            '<svg class="tnac-hero-shield" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
              '<defs>' +
                '<linearGradient id="tnacShieldGrad" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">' +
                  '<stop offset="0%" stop-color="#3B4FD8" />' +
                  '<stop offset="100%" stop-color="#0B8FD0" />' +
                '</linearGradient>' +
              '</defs>' +
              '<path d="M32 6 L52 14 V30 C52 44.5 43.4 53.6 32 58 C20.6 53.6 12 44.5 12 30 V14 L32 6 Z" stroke="url(#tnacShieldGrad)" stroke-width="2.6" stroke-linejoin="round" fill="none" />' +
              '<path d="M24 27 C24 22.6 27.6 19 32 19 C36.4 19 40 22.6 40 27" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<path d="M27.5 28 C27.5 25.5 29.5 23.5 32 23.5 C34.5 23.5 36.5 25.5 36.5 28" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<rect x="25" y="34" width="14" height="11" rx="2.5" stroke="url(#tnacShieldGrad)" stroke-width="2.1" fill="none" />' +
              '<path d="M28.5 34 V31.5 C28.5 29.6 30.1 28 32 28 C33.9 28 35.5 29.6 35.5 31.5 V34" stroke="url(#tnacShieldGrad)" stroke-width="2" stroke-linecap="round" />' +
              '<circle cx="32" cy="39.5" r="1.4" fill="#0B8FD0" />' +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<svg class="tnac-hero-circuit" viewBox="0 0 110 76" fill="none" aria-hidden="true">' +
          '<path d="M2 24 H46 L62 12 H96 M2 52 H40 L56 64 H86" stroke="#4F6BED" stroke-opacity="0.26" stroke-width="1.3" stroke-linecap="round" />' +
          '<circle cx="96" cy="12" r="3" fill="#38C8F5" fill-opacity="0.36" />' +
          '<circle cx="86" cy="64" r="3" fill="#4F6BED" fill-opacity="0.32" />' +
        '</svg>' +
      '</div>' +
      '<h1 class="tnac-hero-wordmark">TNAC+</h1>' +
      '<div class="tnac-hero-divider" aria-hidden="true"></div>' +
      '<p class="tnac-hero-tagline">TACACS+ ADMINISTRATION</p>' +
      '<div class="tnac-hero-chips">' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authentication</span>' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Authorization</span>' +
        '<span class="tnac-hero-chip"><span class="tnac-hero-chip-dot"></span>Accounting</span>' +
      '</div>';
    const parsedHero = new DOMParser().parseFromString(heroMarkup, 'text/html');
    Array.from(parsedHero.body.childNodes).forEach(node => {
      wrap.appendChild(document.importNode(node, true));
    });
    art.appendChild(wrap);
  }

  const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

  function enhanceEnterpriseTables() {
    const isOverview = Boolean(document.querySelector('.aaa-dashboard'));

    document.querySelectorAll('.workspace table').forEach(table => {
      const thead = table.querySelector('thead');
      const tbody = table.querySelector('tbody');
      if (!thead || !tbody) return;
      const ths = Array.from(thead.querySelectorAll('th'));
      const rows = Array.from(tbody.querySelectorAll('tr')).filter(r => !r.querySelector('td[colspan]'));
      const card = table.closest<HTMLElement>('section.card, .card');
      const scrollWrap = table.closest<HTMLElement>('.table-scroll, .device-syslog-table');
      if (card && !isOverview) card.classList.add('tnac-list-card');

      // 1. Sortable column headers (skip Actions column)
      ths.forEach((th, idx) => {
        const label = (th.textContent || '').trim().toLowerCase();
        if (label === 'actions' || label === 'action' || label === 'details' || th.dataset.tnacSortBound) return;
        th.dataset.tnacSortBound = '1';
        th.classList.add('tnac-sortable');
        const icon = document.createElement('span');
        icon.className = 'tnac-sort-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '↕';
        th.appendChild(icon);
        th.addEventListener('click', () => {
          const nextDir = th.dataset.sortDir === 'asc' ? 'desc' : 'asc';
          ths.forEach(h => {
            delete h.dataset.sortDir;
            const ic = h.querySelector('.tnac-sort-icon');
            if (ic) ic.textContent = '↕';
          });
          th.dataset.sortDir = nextDir;
          icon.textContent = nextDir === 'asc' ? '↑' : '↓';
          const curRows = Array.from(tbody.querySelectorAll('tr'));
          curRows.sort((ra, rb) => {
            const ta = (ra.children[idx]?.textContent || '').trim();
            const tb = (rb.children[idx]?.textContent || '').trim();
            const cmp = ta.localeCompare(tb, undefined, {numeric: true, sensitivity: 'base'});
            return nextDir === 'asc' ? cmp : -cmp;
          });
          curRows.forEach(r => tbody.appendChild(r));
        });
      });

      // 2. Hover-reveal Copy icon on IPv4 cells
      rows.forEach(row => {
        Array.from(row.children).forEach(cell => {
          const td = cell as HTMLElement;
          if (td.dataset.tnacIpBound) return;
          const codeEl = td.querySelector('code');
          const raw = (codeEl ? codeEl.textContent : td.textContent || '').trim();
          if (!IPV4_RE.test(raw)) return;
          td.dataset.tnacIpBound = '1';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tnac-ip-copy';
          btn.title = 'Copy IP';
          btn.setAttribute('aria-label', 'Copy ' + raw);
          btn.textContent = '⧉';
          btn.addEventListener('click', e => {
            e.stopPropagation();
            if (navigator.clipboard) navigator.clipboard.writeText(raw).catch(() => {});
            btn.textContent = '✓';
            btn.classList.add('copied');
            setTimeout(() => { btn.textContent = '⧉'; btn.classList.remove('copied'); }, 1400);
          });
          td.appendChild(btn);
        });
      });

      // Helper to apply client-side KPI + quick search filter on this table
      const applyRowFilters = () => {
        if (!card) return;
        const activeKpi = card.dataset.tnacKpiFilter || 'all';
        const q = (card.dataset.tnacQuickSearch || '').trim().toLowerCase();
        let shown = 0;
        Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
          if (tr.querySelector('td[colspan]')) return;
          const txt = (tr.textContent || '').toLowerCase();
          let ok = true;
          if (activeKpi === 'enabled') ok = /\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt) && !/\bdisabled\b|\blocked\b/.test(txt);
          else if (activeKpi === 'disabled') ok = /\bdisabled\b|\binactive\b/.test(txt);
          else if (activeKpi === 'nokey') ok = /\bno key\b|\bchallenge\b|\bpending\b/.test(txt);
          else if (activeKpi === 'locked') ok = /\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt);
          if (ok && q) ok = txt.includes(q);
          tr.hidden = !ok;
          if (ok) shown++;
        });
        const footerSpan = card.querySelector('.tnac-table-footer > span');
        if (footerSpan) footerSpan.textContent = `Showing ${shown ? 1 : 0}–${shown} of ${rows.length}`;
      };

      // 3. Unified Clickable KPI Summary Strip + Density Switch (on non-overview list cards)
      if (card && !isOverview && scrollWrap && rows.length > 0) {
        // Compute live status counts from rows
        let cEnabled = 0, cDisabled = 0, cNoKey = 0, cLocked = 0;
        rows.forEach(tr => {
          const txt = (tr.textContent || '').toLowerCase();
          if (/\blocked\b|\bfail\b|\bdeny\b|\berror\b/.test(txt)) cLocked++;
          else if (/\bno key\b|\bchallenge\b/.test(txt)) cNoKey++;
          else if (/\bdisabled\b|\binactive\b/.test(txt)) cDisabled++;
          else if (/\benabled\b|\bactive\b|\bpass\b|\ballow\b|\bcommitted\b/.test(txt)) cEnabled++;
        });
        const sig = `${rows.length}:${cEnabled}:${cDisabled}:${cNoKey}:${cLocked}`;
        let bar = card.querySelector<HTMLElement>(':scope > .tnac-unified-bar');
        if (!bar) {
          bar = document.createElement('div');
          bar.className = 'tnac-unified-bar';
          const anchor = card.querySelector('.list-toolbar, .log-filters, .device-syslog-filters') || scrollWrap;
          card.insertBefore(bar, anchor);
        }
        if (bar.dataset.tnacSig !== sig) {
          bar.dataset.tnacSig = sig;
          bar.replaceChildren();

          // Left: Clickable KPI chips
          const kpiWrap = document.createElement('div');
          kpiWrap.className = 'tnac-kpi-strip';
          const chips = [
            {key: 'all', label: 'Total', count: rows.length, dot: 'muted'},
            ...(cEnabled > 0 ? [{key: 'enabled', label: 'Active', count: cEnabled, dot: 'good'}] : []),
            ...(cDisabled > 0 ? [{key: 'disabled', label: 'Disabled', count: cDisabled, dot: 'muted'}] : []),
            ...(cNoKey > 0 ? [{key: 'nokey', label: 'Attention', count: cNoKey, dot: 'warn'}] : []),
            ...(cLocked > 0 ? [{key: 'locked', label: 'Locked / Fail', count: cLocked, dot: 'bad'}] : []),
          ];
          const curKpi = card.dataset.tnacKpiFilter || 'all';
          chips.forEach(ch => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'secondary tnac-kpi-chip' + (curKpi === ch.key ? ' is-active' : '');
            btn.setAttribute('aria-pressed', curKpi === ch.key ? 'true' : 'false');
            const dot = document.createElement('span');
            dot.className = `tnac-kpi-dot dot-${ch.dot}`;
            const lbl = document.createElement('span');
            lbl.className = 'tnac-kpi-lbl';
            lbl.textContent = ch.label;
            const num = document.createElement('strong');
            num.className = 'tnac-kpi-num';
            num.textContent = String(ch.count);
            btn.append(dot, lbl, num);
            btn.addEventListener('click', () => {
              card.dataset.tnacKpiFilter = ch.key;
              kpiWrap.querySelectorAll('.tnac-kpi-chip').forEach(b => {
                b.classList.remove('is-active');
                b.setAttribute('aria-pressed', 'false');
              });
              btn.classList.add('is-active');
              btn.setAttribute('aria-pressed', 'true');
              applyRowFilters();
            });
            kpiWrap.appendChild(btn);
          });
          bar.appendChild(kpiWrap);

          // Right: Quick search (only if card doesn't already have its own search/filter form)
          const hasNativeSearch = Boolean(card.querySelector('form input, input[type="search"], .list-toolbar input, .log-filters input, .device-syslog-filters input'));
          if (!hasNativeSearch && rows.length >= 2) {
            const rightWrap = document.createElement('div');
            rightWrap.className = 'tnac-unified-right';
            const qInput = document.createElement('input');
            qInput.type = 'search';
            qInput.className = 'tnac-quick-search';
            qInput.placeholder = 'Quick filter…';
            qInput.value = card.dataset.tnacQuickSearch || '';
            qInput.setAttribute('aria-label', 'Quick filter rows');
            qInput.addEventListener('input', () => {
              card.dataset.tnacQuickSearch = qInput.value;
              applyRowFilters();
            });
            rightWrap.appendChild(qInput);
            bar.appendChild(rightWrap);
          }
        }
      }

      // 4. Clean table footer (only when the card does not already have built-in pagination)
      const hasBuiltInPager = Boolean(
        card && (card.querySelector('.table-pagination, .pagination, .log-pagination, [aria-label*="Pagination" i], select[aria-label*="page" i]') || /per page|mỗi trang/i.test(card.textContent || ''))
      );
      if (scrollWrap && rows.length > 0 && !hasBuiltInPager) {
        let footer = scrollWrap.nextElementSibling as HTMLElement | null;
        if (!footer || !footer.classList.contains('tnac-table-footer')) {
          footer = document.createElement('div');
          footer.className = 'tnac-table-footer';
          scrollWrap.parentNode?.insertBefore(footer, scrollWrap.nextSibling);
        }
        const countText = `Showing 1–${rows.length} of ${rows.length}`;
        if (footer.dataset.tnacCount !== String(rows.length)) {
          footer.dataset.tnacCount = String(rows.length);
          const span = document.createElement('span');
          span.textContent = countText;
          footer.replaceChildren(span);
        }
      } else if (scrollWrap && scrollWrap.nextElementSibling?.classList.contains('tnac-table-footer')) {
        scrollWrap.nextElementSibling.remove();
      }
    });
  }

  function mountSidebarFooter(sysMeta?: string): void {
    const sidebar = document.querySelector('aside.sidebar');
    if (!sidebar) return;
    let foot = sidebar.querySelector<HTMLElement>('.tnac-sidebar-footer');
    if (!foot) {
      foot = document.createElement('div');
      foot.className = 'tnac-sidebar-footer';
      sidebar.appendChild(foot);
    }
    const verText = sysMeta || foot.dataset.ver || 'TNAC+ · Healthy';
    if (sysMeta) foot.dataset.ver = sysMeta;
    if (foot.dataset.rendered !== verText) {
      foot.dataset.rendered = verText;
      const st = document.createElement('span');
      st.className = 'tnac-sidebar-status';
      st.textContent = 'System Online';
      const vr = document.createElement('span');
      vr.style.fontFamily = 'ui-monospace,monospace';
      vr.style.fontSize = '11px';
      vr.textContent = verText;
      foot.replaceChildren(st, vr);
    }
  }

  let mountScheduled = false;
  let domObs: MutationObserver | null = null;

  function runMountAll() {
    mountScheduled = false;
    if (domObs) domObs.disconnect();
    try {
      try { mountToggle(); } catch {}
      try { document.getElementById('tnac-global-search-wrap')?.remove(); } catch {}
      try { mountLoginTopology(); } catch {}
      try { mountLoginHero(); } catch {}
      try { mountSidebarFooter(); } catch {}
      try { enhanceEnterpriseTables(); } catch {}
    } finally {
      if (domObs && document.body) {
        domObs.observe(document.body, {childList: true, subtree: true});
      }
    }
  }

  function scheduleMountAll() {
    if (mountScheduled) return;
    mountScheduled = true;
    globalThis.requestAnimationFrame(runMountAll);
  }

  domObs = new MutationObserver(scheduleMountAll);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runMountAll);
  } else {
    runMountAll();
  }
})();


/* ==========================================================================
   TNAC+ Redesigned Alerts Panel (Neumorphism Soft UI)
   ========================================================================== */
