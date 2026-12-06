// Seasonal snowfall, composer snow-cap, and quick dismiss control for Obsidian-Prism4DSH, added 2026-12-05. GPL-3.0-only. See NOTICE.

function createPrismSnowFlake(width, height, initial = false) {
  const roll = Math.random();
  // Three depth tiers: far (45%), mid (38%), near (17%)
  const tier = roll < 0.45 ? 0 : roll < 0.83 ? 1 : 2;
  const radius = tier === 0
    ? 0.95 + Math.random() * 0.45
    : tier === 1
      ? 1.45 + Math.random() * 0.62
      : 2.15 + Math.random() * 0.72;
  const speedY = tier === 0
    ? 17 + Math.random() * 10
    : tier === 1
      ? 28 + Math.random() * 13
      : 42 + Math.random() * 16;
  const swayAmp = tier === 0
    ? 6 + Math.random() * 6
    : tier === 1
      ? 11 + Math.random() * 8
      : 15 + Math.random() * 10;
  const swayFreq = 0.45 + Math.random() * 0.65;
  const alpha = tier === 0
    ? 0.22 + Math.random() * 0.18
    : tier === 1
      ? 0.40 + Math.random() * 0.20
      : 0.60 + Math.random() * 0.22;
  return {
    tier,
    x: Math.random() * Math.max(1, width),
    y: initial ? Math.random() * Math.max(1, height) : -8 - Math.random() * 36,
    radius,
    speedY,
    driftX: (Math.random() - 0.5) * 9,
    swayAmp,
    swayFreq,
    phase: Math.random() * Math.PI * 2,
    alpha,
  };
}

function buildPrismSnowcapSvg() {
  return (
    '<svg viewBox="0 0 800 8" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs>' +
    '<linearGradient id="prism-snowcap-rim" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>' +
    '<stop offset="4%" stop-color="#eef5ff" stop-opacity="0.52"/>' +
    '<stop offset="50%" stop-color="#ffffff" stop-opacity="0.76"/>' +
    '<stop offset="96%" stop-color="#eef5ff" stop-opacity="0.52"/>' +
    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
    '</linearGradient>' +
    '<linearGradient id="prism-snowcap-mound" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.78"/>' +
    '<stop offset="100%" stop-color="#dceaff" stop-opacity="0.18"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect x="12" y="5.6" width="776" height="1.15" rx="0.58" fill="url(#prism-snowcap-rim)"/>' +
    '<path fill="url(#prism-snowcap-mound)" d="' +
    'M44 6.4 C48 4.4, 58 4.4, 63 6.4 Z ' +
    'M176 6.4 C182 4.1, 196 4.2, 203 6.4 Z ' +
    'M338 6.4 C343 4.6, 353 4.6, 359 6.4 Z ' +
    'M482 6.4 C489 4.0, 504 4.1, 512 6.4 Z ' +
    'M636 6.4 C641 4.6, 651 4.6, 656 6.4 Z"/>' +
    '</svg>'
  );
}

function PrismSnow({ root, options }) {
  const reduced = useReduced() || !options.motion;
  const [fieldState, setFieldState] = React.useState(() => root.dataset.prismFieldState || 'idle');
  const [phase, setPhase] = React.useState(() => root.dataset.contentPhase || 'hero');
  const [pillVisible, setPillVisible] = React.useState(false);
  const [undoBanner, setUndoBanner] = React.useState(false);
  const [pillAnchor, setPillAnchor] = React.useState({ right: 18, bottom: 18 });
  const pillAnchorRef = React.useRef({ right: 18, bottom: 18 });
  const canvasRef = React.useRef(null);
  const pillHoverRef = React.useRef(false);
  const hideTimerRef = React.useRef(0);
  const undoTimerRef = React.useRef(0);

  React.useLayoutEffect(() => {
    const syncAttrs = () => {
      setFieldState(root.dataset.prismFieldState || 'idle');
      setPhase(root.dataset.contentPhase || 'hero');
    };
    const observer = new MutationObserver(syncAttrs);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-prism-field-state', 'data-content-phase'],
    });
    syncAttrs();
    return () => observer.disconnect();
  }, [root]);

  const inSidebar = Boolean(root.closest('[data-slot="sidebar"],[data-slot^="sidebar.right"]'));
  const enabled = Boolean(
    options.snow &&
    options.theme !== 'host' &&
    fieldState !== 'chat' &&
    !inSidebar
  );

  // Clear undo banner automatically if snow is re-enabled externally (e.g. Settings or Context Menu)
  React.useEffect(() => {
    if (options.snow && undoBanner) {
      clearTimeout(undoTimerRef.current);
      setUndoBanner(false);
    }
  }, [options.snow, undoBanner]);

  React.useEffect(() => () => {
    clearTimeout(hideTimerRef.current);
    clearTimeout(undoTimerRef.current);
  }, []);

  // Manage composer snow-cap and dynamic pill positioning above composer & pixel companions
  React.useLayoutEffect(() => {
    if (!enabled && !undoBanner) return;
    let card = null;
    let snowcap = null;
    let cardResize = null;

    const updateAnchor = () => {
      const rootRect = root.getBoundingClientRect();
      if (!rootRect.width || !rootRect.height) return;
      const currentPhase = root.dataset.contentPhase || 'hero';
      const activeCard = root.querySelector('[data-composer-seat] [data-composer-card]');
      if (currentPhase === 'active' && activeCard) {
        const cardRect = activeCard.getBoundingClientRect();
        if (cardRect.width > 0 && cardRect.height > 0) {
          const stackInfo = typeof measurePrismComposerTop === 'function' ? measurePrismComposerTop(activeCard) : null;
          const topEdge = stackInfo ? stackInfo.stackTop : cardRect.top;
          const hasPets = options.roster !== 'off';
          const clearanceAboveCard = hasPets ? 58 : 14;
          const bottom = Math.max(16, Math.round(rootRect.bottom - topEdge + clearanceAboveCard));
          const right = Math.max(14, Math.round(rootRect.right - cardRect.right + 2));
          setPillAnchor(prev => (prev.right === right && prev.bottom === bottom ? prev : { right, bottom }));
          return;
        }
      }
      setPillAnchor(prev => (prev.right === 18 && prev.bottom === 18 ? prev : { right: 18, bottom: 18 }));
    };

    const detachSnowcap = () => {
      cardResize?.disconnect();
      cardResize = null;
      if (card) {
        card.removeAttribute('data-prism-snow');
      }
      snowcap?.remove();
      snowcap = null;
      card = null;
    };

    const syncCard = () => {
      const nextCard = root.querySelector('[data-composer-seat] [data-composer-card]');
      if (nextCard !== card) {
        detachSnowcap();
        if (nextCard && enabled) {
          card = nextCard;
          card.setAttribute('data-prism-snow', 'on');
          snowcap = document.createElement('div');
          snowcap.className = 'prism-composer-snowcap';
          snowcap.setAttribute('data-composer-overlay', '');
          snowcap.setAttribute('aria-hidden', 'true');
          snowcap.innerHTML = buildPrismSnowcapSvg();
          card.append(snowcap);
          cardResize = new ResizeObserver(updateAnchor);
          cardResize.observe(card);
        } else if (nextCard) {
          card = nextCard;
          cardResize = new ResizeObserver(updateAnchor);
          cardResize.observe(card);
        }
      }
      updateAnchor();
    };

    const rootResize = new ResizeObserver(updateAnchor);
    rootResize.observe(root);
    const domObserver = new MutationObserver(syncCard);
    domObserver.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-content-phase'],
    });
    syncCard();

    return () => {
      domObserver.disconnect();
      rootResize.disconnect();
      detachSnowcap();
    };
  }, [root, enabled, undoBanner, phase, options.roster]);

  React.useEffect(() => {
    pillAnchorRef.current = pillAnchor;
  }, [pillAnchor]);

  // Only reveal the dismiss pill when the pointer enters the small corner zone right above the pixel pets
  const scheduleIdleFade = React.useCallback((delay = 700) => {
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!pillHoverRef.current) setPillVisible(false);
    }, delay);
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    setPillVisible(false);
    let lastCheck = 0;
    const onPointerMove = (event) => {
      const now = performance.now();
      if (now - lastCheck < 60) return;
      lastCheck = now;
      if (pillHoverRef.current) return;
      const rect = root.getBoundingClientRect();
      const anchor = pillAnchorRef.current;
      const fromRight = rect.right - event.clientX;
      const fromBottom = rect.bottom - event.clientY;
      const inCornerHotzone =
        fromRight >= Math.max(0, anchor.right - 20) &&
        fromRight <= anchor.right + 135 &&
        fromBottom >= Math.max(0, anchor.bottom - 24) &&
        fromBottom <= anchor.bottom + 56;
      if (inCornerHotzone) {
        clearTimeout(hideTimerRef.current);
        setPillVisible(true);
      } else {
        scheduleIdleFade(520);
      }
    };
    const onPointerLeave = () => {
      if (!pillHoverRef.current) scheduleIdleFade(320);
    };
    root.addEventListener('pointermove', onPointerMove, { passive: true });
    root.addEventListener('pointerleave', onPointerLeave, { passive: true });
    return () => {
      clearTimeout(hideTimerRef.current);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [root, enabled, scheduleIdleFade]);

  // Canvas snowfall simulation & rendering
  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes = [];
    let frame = 0;
    let lastNow = 0;
    let elapsedSec = 0;
    let meltLineY = Infinity;
    const frameDue = createPrismFrameGate();

    const syncBounds = () => {
      const rect = root.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const card = root.querySelector('[data-composer-seat] [data-composer-card]');
      if (card) {
        const stackInfo = typeof measurePrismComposerTop === 'function' ? measurePrismComposerTop(card) : null;
        const topEdge = stackInfo ? stackInfo.stackTop : card.getBoundingClientRect().top;
        meltLineY = topEdge > rect.top + 80 ? Math.max(80, topEdge - rect.top + 2) : height;
      } else {
        meltLineY = height;
      }
      const desiredCount = Math.max(44, Math.min(82, Math.round((width * height) / 14500)));
      if (!flakes.length) {
        flakes = Array.from({ length: desiredCount }, () => createPrismSnowFlake(width, Math.min(height, meltLineY), true));
      } else if (flakes.length < desiredCount) {
        while (flakes.length < desiredCount) {
          flakes.push(createPrismSnowFlake(width, Math.min(height, meltLineY), true));
        }
      } else if (flakes.length > desiredCount + 10) {
        flakes.length = desiredCount;
      }
    };

    const paint = (dt) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const dark = prismIsDark();
      const limitY = Math.min(height, meltLineY);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (dt > 0) {
          f.y += f.speedY * dt;
          f.x += f.driftX * dt;
          if (f.y > limitY + 4) {
            Object.assign(f, createPrismSnowFlake(width, limitY, false));
          }
          if (f.x < -28) f.x += width + 56;
          else if (f.x > width + 28) f.x -= width + 56;
        }
        const drawX = f.x + Math.sin(elapsedSec * f.swayFreq + f.phase) * f.swayAmp;
        const drawY = f.y;
        if (drawY < -6 || drawY > limitY + 4) continue;

        // Smooth fade-in near top header and gentle melt fade into the composer snow-cap
        const topFade = drawY < 36 ? Math.max(0, (drawY + 6) / 42) : 1;
        const bottomDist = limitY - drawY;
        const meltFade = bottomDist < 22 ? Math.max(0, bottomDist / 22) : 1;
        const alpha = f.alpha * topFade * meltFade;
        if (alpha <= 0.015) continue;

        if (dark) {
          if (f.tier === 2) {
            ctx.beginPath();
            ctx.fillStyle = `rgba(210, 228, 255, ${(alpha * 0.22).toFixed(3)})`;
            ctx.arc(drawX, drawY, f.radius * 1.65, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.fillStyle = f.tier === 0
            ? `rgba(222, 234, 252, ${alpha.toFixed(3)})`
            : f.tier === 1
              ? `rgba(241, 246, 255, ${alpha.toFixed(3)})`
              : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.arc(drawX, drawY, f.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.fillStyle = `rgba(92, 124, 172, ${(alpha * 0.42).toFixed(3)})`;
          ctx.arc(drawX, drawY + 0.4, f.radius + 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.98, alpha * 1.18).toFixed(3)})`;
          ctx.arc(drawX, drawY, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const step = (now) => {
      frame = 0;
      if (document.hidden) return;
      if (!reduced && !frameDue(now)) {
        wake();
        return;
      }
      const dt = lastNow ? Math.min(0.064, Math.max(0, (now - lastNow) / 1000)) : 0;
      lastNow = now;
      if (!reduced) elapsedSec += dt;
      // Keep melt line synced with composer/dock top edge on both Home and Conversation
      const card = root.querySelector('[data-composer-seat] [data-composer-card]');
      if (card) {
        const rootTop = root.getBoundingClientRect().top;
        const stackInfo = typeof measurePrismComposerTop === 'function' ? measurePrismComposerTop(card) : null;
        const topEdge = stackInfo ? stackInfo.stackTop : card.getBoundingClientRect().top;
        meltLineY = topEdge > rootTop + 80 ? Math.max(80, topEdge - rootTop + 2) : height;
      } else {
        meltLineY = height;
      }
      paint(reduced ? 0 : dt);
      if (!reduced) wake();
    };

    const wake = () => {
      if (!frame && !document.hidden) {
        frame = requestAnimationFrame(step);
      }
    };

    const onVisibility = () => {
      lastNow = 0;
      if (!document.hidden) {
        syncBounds();
        if (reduced) paint(0);
        else wake();
      }
    };

    syncBounds();
    paint(0);
    if (!reduced) wake();

    const resizeObserver = new ResizeObserver(() => {
      syncBounds();
      paint(0);
    });
    resizeObserver.observe(root);
    document.addEventListener('visibilitychange', onVisibility);
    const stopThemeWatch = watchMedia('(prefers-color-scheme: dark)', () => paint(0));

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      stopThemeWatch();
    };
  }, [root, enabled, reduced, phase, options.theme]);

  const handleHideSnow = React.useCallback((event) => {
    event.stopPropagation();
    pillHoverRef.current = false;
    setPref('snow', false);
    clearTimeout(undoTimerRef.current);
    setUndoBanner(true);
    undoTimerRef.current = window.setTimeout(() => setUndoBanner(false), 4400);
  }, []);

  const handleRestoreSnow = React.useCallback((event) => {
    event.stopPropagation();
    clearTimeout(undoTimerRef.current);
    setUndoBanner(false);
    setPref('snow', true);
  }, []);

  if (!enabled && !undoBanner) return null;

  return createPortal(
    h(
      React.Fragment,
      null,
      enabled && h('canvas', {
        ref: canvasRef,
        className: 'prism-snow-canvas',
        'aria-hidden': 'true',
      }),
      enabled && h(
        'button',
        {
          type: 'button',
          className: 'prism-hide-snow-btn',
          'data-visible': pillVisible ? '1' : '0',
          'aria-label': '隐藏飘雪',
          title: '隐藏冬日飘雪装饰（可在右键菜单或棱镜设置中重新开启）',
          style: {
            right: pillAnchor.right + 'px',
            bottom: pillAnchor.bottom + 'px',
          },
          onPointerEnter: () => {
            pillHoverRef.current = true;
            clearTimeout(hideTimerRef.current);
            setPillVisible(true);
          },
          onPointerLeave: () => {
            pillHoverRef.current = false;
            scheduleIdleFade(2200);
          },
          onFocus: () => {
            pillHoverRef.current = true;
            clearTimeout(hideTimerRef.current);
            setPillVisible(true);
          },
          onBlur: () => {
            pillHoverRef.current = false;
            scheduleIdleFade(1800);
          },
          onClick: handleHideSnow,
        },
        h('span', { className: 'prism-hide-snow-label' }, '隐藏飘雪'),
        h(
          'svg',
          {
            className: 'prism-hide-snow-close',
            width: 12,
            height: 12,
            viewBox: '0 0 16 16',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.75,
            strokeLinecap: 'round',
            'aria-hidden': 'true',
          },
          h('path', { d: 'M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6' })
        )
      ),
      !enabled && undoBanner && h(
        'div',
        {
          className: 'prism-snow-undo-pill',
          role: 'status',
          'aria-live': 'polite',
          style: {
            right: pillAnchor.right + 'px',
            bottom: pillAnchor.bottom + 'px',
          },
          onPointerEnter: () => clearTimeout(undoTimerRef.current),
          onPointerLeave: () => {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = window.setTimeout(() => setUndoBanner(false), 2200);
          },
        },
        h('span', null, '已隐藏飘雪'),
        h(
          'button',
          {
            type: 'button',
            className: 'prism-snow-undo-action',
            onClick: handleRestoreSnow,
          },
          '恢复'
        )
      )
    ),
    root
  );
}
