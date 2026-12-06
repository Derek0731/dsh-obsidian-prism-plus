// Sidebar session view & organization popover (group, sort, archived, advanced filters, subtitles, decorations, auto-pin, mark-all-read)
// Added 2026-12-07 for DSH Obsidian Prism Plus. GPL-3.0-only. See NOTICE.

const PRISM_SB_VIEW_KEY = 'dsh-obsidian-prism/sidebar-view-v1';
const PRISM_SB_READ_KEY = 'dsh-obsidian-prism/sidebar-read-v1';

const PRISM_SB_DEFAULTS = {
  groupBy: 'workspace',     // 'workspace' | 'workspace-tree' | 'flat'
  orderBy: 'manual',        // 'manual' | 'updated'
  onlyArchived: false,
  advancedOpen: true,
  filterMode: 'all',        // 'all' | 'active' | 'pinned' | 'with-archived'
  subtitleMode: 'time',     // 'time' | 'hidden'
  decorationMode: 'standard', // 'standard' | 'minimal' | 'glow'
  autoPin: false,
};

const PRISM_SB_GROUP_LABELS = {
  workspace: '项目',
  'workspace-tree': '目录树',
  flat: '无分组',
};

const PRISM_SB_ORDER_LABELS = {
  manual: '手动排序',
  updated: '最近更新',
};

const PRISM_SB_FILTER_LABELS = {
  all: '全部',
  active: '进行中',
  pinned: '已置顶',
  'with-archived': '含已归档',
};

const PRISM_SB_SUBTITLE_LABELS = {
  time: '时间',
  hidden: '隐藏',
};

const PRISM_SB_DECO_LABELS = {
  standard: '标准',
  minimal: '极简',
  glow: '极光高亮',
};

function loadPrismSidebarView() {
  try {
    const raw = JSON.parse(localStorage.getItem(PRISM_SB_VIEW_KEY) || '{}');
    const out = { ...PRISM_SB_DEFAULTS };
    for (const k of Object.keys(PRISM_SB_DEFAULTS)) {
      if (typeof raw[k] === typeof PRISM_SB_DEFAULTS[k]) out[k] = raw[k];
    }
    if (!Object.hasOwn(PRISM_SB_GROUP_LABELS, out.groupBy)) out.groupBy = PRISM_SB_DEFAULTS.groupBy;
    if (!Object.hasOwn(PRISM_SB_ORDER_LABELS, out.orderBy)) out.orderBy = PRISM_SB_DEFAULTS.orderBy;
    if (!Object.hasOwn(PRISM_SB_FILTER_LABELS, out.filterMode)) out.filterMode = PRISM_SB_DEFAULTS.filterMode;
    if (!Object.hasOwn(PRISM_SB_SUBTITLE_LABELS, out.subtitleMode)) out.subtitleMode = PRISM_SB_DEFAULTS.subtitleMode;
    if (!Object.hasOwn(PRISM_SB_DECO_LABELS, out.decorationMode)) out.decorationMode = PRISM_SB_DEFAULTS.decorationMode;
    return out;
  } catch {
    return { ...PRISM_SB_DEFAULTS };
  }
}

function savePrismSidebarView(state) {
  try {
    localStorage.setItem(PRISM_SB_VIEW_KEY, JSON.stringify(state));
  } catch {}
}

function loadPrismReadSet() {
  try {
    const arr = JSON.parse(localStorage.getItem(PRISM_SB_READ_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function savePrismReadSet(set) {
  try {
    localStorage.setItem(PRISM_SB_READ_KEY, JSON.stringify([...set].slice(-300)));
  } catch {}
}

// Drive DSH's native ViewOptionsMenu item cleanly behind the scenes without flashing the host menu.
function triggerNativeSidebarViewOption(nativeButton, matchTexts) {
  if (!nativeButton || !nativeButton.isConnected) return false;
  const targets = (Array.isArray(matchTexts) ? matchTexts : [matchTexts]).map(s => s.toLowerCase());
  document.documentElement.dataset.prismSbProxy = '1';
  nativeButton.dataset.prismBypass = '1';
  try {
    nativeButton.click();
  } finally {
    delete nativeButton.dataset.prismBypass;
  }
  let attempts = 0;
  const step = () => {
    attempts++;
    const menu = document.querySelector('[role="menu"]:not(.prism-context):not(.prism-sb-popover)');
    if (menu) {
      const items = [...menu.querySelectorAll('[role="menuitem"],[role="menuitemradio"],button')];
      const hit = items.find(el => {
        const txt = (el.textContent || '').trim().toLowerCase();
        return targets.some(t => txt === t || txt.includes(t));
      });
      if (hit) {
        hit.click();
        requestAnimationFrame(() => delete document.documentElement.dataset.prismSbProxy);
        return;
      }
    }
    if (attempts < 8) {
      requestAnimationFrame(step);
    } else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      delete document.documentElement.dataset.prismSbProxy;
    }
  };
  requestAnimationFrame(step);
  return true;
}

function installPrismSidebarManager() {
  let view = loadPrismSidebarView();
  let readSet = loadPrismReadSet();
  let popover = null;
  let activeSub = null; // 'group' | 'order' | 'filter' | 'subtitle' | 'deco' | null
  let activeTrigger = null;
  let noticeTimer = 0;

  function showMiniNotice(text) {
    for (const old of document.querySelectorAll('.prism-sb-toast')) old.remove();
    const el = document.createElement('div');
    el.className = 'prism-sb-toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    document.body.append(el);
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
      el.classList.add('is-out');
      window.setTimeout(() => el.remove(), 200);
    }, 2200);
  }

  function applyDomState() {
    const html = document.documentElement;
    html.dataset.prismSbSubtitle = view.subtitleMode;
    html.dataset.prismSbDeco = view.decorationMode;
    html.dataset.prismSbAutopin = view.autoPin ? '1' : '0';
    html.dataset.prismSbFilter = view.filterMode;

    const scrollport = document.querySelector('[data-sidebar-scrollport]');
    if (!scrollport) return;
    const rows = scrollport.querySelectorAll('[data-row-key^="session:"]');
    for (const row of rows) {
      const sid = (row.dataset.rowKey || '').replace(/^session:/, '');
      const hasStatusDot = Boolean(
        row.querySelector('[class*="dot" i], [class*="status" i], [class*="spinner" i], [class*="running" i], [data-status]')
      );
      const isPinned = Boolean(
        row.querySelector('[class*="pin" i], svg[data-icon*="pin" i], [aria-label*="置顶"], [aria-label*="Pin"]')
      );
      const isUnread = hasStatusDot && !readSet.has(sid);

      row.toggleAttribute('data-prism-sb-read', readSet.has(sid));
      row.toggleAttribute('data-prism-sb-active', hasStatusDot);
      row.toggleAttribute('data-prism-sb-unread', isUnread);

      let hide = false;
      if (view.filterMode === 'active' && !hasStatusDot) hide = true;
      if (view.filterMode === 'pinned' && !isPinned) hide = true;
      row.toggleAttribute('data-prism-sb-hidden', hide);

      // Auto-pin active/running/unread sessions to top of their visual group when enabled
      const promote = view.autoPin && (hasStatusDot || isUnread);
      row.toggleAttribute('data-prism-sb-promoted', promote);
    }
  }

  function closePopover() {
    if (!popover) return;
    popover.remove();
    popover = null;
    activeSub = null;
    activeTrigger?.setAttribute('aria-expanded', 'false');
    activeTrigger = null;
    document.removeEventListener('pointerdown', onOutsidePointer, true);
    document.removeEventListener('keydown', onEscape, true);
    window.removeEventListener('resize', positionPopover);
  }

  function onOutsidePointer(event) {
    if (!popover) return;
    if (popover.contains(event.target) || activeTrigger?.contains(event.target)) return;
    closePopover();
  }

  function onEscape(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePopover();
    }
  }

  function positionPopover() {
    if (!popover || !activeTrigger) return;
    const rect = activeTrigger.getBoundingClientRect();
    const pw = popover.offsetWidth || 268;
    const ph = popover.offsetHeight || 360;
    const left = Math.max(8, Math.min(rect.left - 8, window.innerWidth - pw - 10));
    const top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - ph - 10));
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
  }

  function renderPopover() {
    if (!popover) return;
    const chevRight = '<svg class="prism-sb-chev" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg>';
    const chevUp = '<svg class="prism-sb-chev" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg>';
    const chevDown = '<svg class="prism-sb-chev" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';
    const infoIcon = '<span class="prism-sb-info" title="开启后，运行中或有新动态的会话会自动排在当前列表最上方">i</span>';

    const renderSubList = (subKey, options, currentVal) => {
      if (activeSub !== subKey) return '';
      return '<div class="prism-sb-sublist">' +
        Object.entries(options).map(([val, label]) =>
          `<button type="button" class="prism-sb-subitem${currentVal === val ? ' is-selected' : ''}" data-sb-pick="${subKey}:${val}">` +
          `<span>${label}</span>${currentVal === val ? '<span class="prism-sb-check">✓</span>' : ''}</button>`
        ).join('') +
        '</div>';
    };

    popover.innerHTML = [
      '<div class="prism-sb-section">',
      `  <button type="button" class="prism-sb-row" data-sb-sub="group" aria-expanded="${activeSub === 'group'}">`,
      '    <span class="prism-sb-label">分组依据</span>',
      `    <span class="prism-sb-value">${PRISM_SB_GROUP_LABELS[view.groupBy]}${chevRight}</span>`,
      '  </button>',
      renderSubList('group', PRISM_SB_GROUP_LABELS, view.groupBy),
      `  <button type="button" class="prism-sb-row" data-sb-sub="order" aria-expanded="${activeSub === 'order'}">`,
      '    <span class="prism-sb-label">排序方式</span>',
      `    <span class="prism-sb-value">${PRISM_SB_ORDER_LABELS[view.orderBy]}${chevRight}</span>`,
      '  </button>',
      renderSubList('order', PRISM_SB_ORDER_LABELS, view.orderBy),
      '  <div class="prism-sb-row prism-sb-row-toggle">',
      '    <span class="prism-sb-label">仅已归档</span>',
      `    <button type="button" role="switch" class="prism-sb-switch" data-sb-toggle="onlyArchived" aria-checked="${view.onlyArchived}" aria-label="仅已归档"><span class="prism-sb-thumb"></span></button>`,
      '  </div>',
      '</div>',
      '<div class="prism-sb-sep"></div>',
      '<div class="prism-sb-section">',
      `  <button type="button" class="prism-sb-row prism-sb-adv-head" data-sb-action="toggle-advanced" aria-expanded="${view.advancedOpen}">`,
      '    <span class="prism-sb-label">高级</span>',
      `    <span class="prism-sb-value">${view.advancedOpen ? chevUp : chevDown}</span>`,
      '  </button>',
      view.advancedOpen ? [
        '<div class="prism-sb-adv-body">',
        `  <button type="button" class="prism-sb-row" data-sb-sub="filter" aria-expanded="${activeSub === 'filter'}">`,
        '    <span class="prism-sb-label">筛选条件</span>',
        `    <span class="prism-sb-value">${view.filterMode === 'all' ? '' : PRISM_SB_FILTER_LABELS[view.filterMode]}${chevRight}</span>`,
        '  </button>',
        renderSubList('filter', PRISM_SB_FILTER_LABELS, view.filterMode),
        `  <button type="button" class="prism-sb-row" data-sb-sub="subtitle" aria-expanded="${activeSub === 'subtitle'}">`,
        '    <span class="prism-sb-label">副标题</span>',
        `    <span class="prism-sb-value">${view.subtitleMode === 'time' ? '' : PRISM_SB_SUBTITLE_LABELS[view.subtitleMode]}${chevRight}</span>`,
        '  </button>',
        renderSubList('subtitle', PRISM_SB_SUBTITLE_LABELS, view.subtitleMode),
        `  <button type="button" class="prism-sb-row" data-sb-sub="deco" aria-expanded="${activeSub === 'deco'}">`,
        '    <span class="prism-sb-label">装饰</span>',
        `    <span class="prism-sb-value">${view.decorationMode === 'standard' ? '' : PRISM_SB_DECO_LABELS[view.decorationMode]}${chevRight}</span>`,
        '  </button>',
        renderSubList('deco', PRISM_SB_DECO_LABELS, view.decorationMode),
        '  <div class="prism-sb-row prism-sb-row-toggle">',
        `    <span class="prism-sb-label">自动置顶 ${infoIcon}</span>`,
        `    <button type="button" role="switch" class="prism-sb-switch" data-sb-toggle="autoPin" aria-checked="${view.autoPin}" aria-label="自动置顶"><span class="prism-sb-thumb"></span></button>`,
        '  </div>',
        '  <button type="button" class="prism-sb-row prism-sb-mark-read" data-sb-action="mark-all-read">',
        '    <span class="prism-sb-label">全部标记为已读</span>',
        '  </button>',
        '</div>',
      ].join('') : '',
      '</div>',
    ].join('');

    positionPopover();
  }

  function handlePopoverClick(event) {
    const btn = event.target.closest('button');
    if (!btn) return;
    const sub = btn.dataset.sbSub;
    if (sub) {
      activeSub = activeSub === sub ? null : sub;
      renderPopover();
      return;
    }
    const pick = btn.dataset.sbPick;
    if (pick) {
      const [group, val] = pick.split(':');
      if (group === 'group') {
        view.groupBy = val;
        savePrismSidebarView(view);
        const nativeMap = { workspace: ['按工作区', 'workspace'], 'workspace-tree': ['按工作区树', 'tree'], flat: ['单列表', 'flat'] };
        triggerNativeSidebarViewOption(activeTrigger, nativeMap[val]);
      } else if (group === 'order') {
        view.orderBy = val;
        savePrismSidebarView(view);
        const nativeMap = { manual: ['手动排序', 'manual'], updated: ['最近更新', 'updated'] };
        triggerNativeSidebarViewOption(activeTrigger, nativeMap[val]);
      } else if (group === 'filter') {
        view.filterMode = val;
        if (val === 'with-archived') {
          view.onlyArchived = false;
          triggerNativeSidebarViewOption(activeTrigger, ['全部对话', 'show archived']);
        } else if (!view.onlyArchived) {
          triggerNativeSidebarViewOption(activeTrigger, ['隐藏已归档', 'hide archived']);
        }
        savePrismSidebarView(view);
      } else if (group === 'subtitle') {
        view.subtitleMode = val;
        savePrismSidebarView(view);
      } else if (group === 'deco') {
        view.decorationMode = val;
        savePrismSidebarView(view);
      }
      activeSub = null;
      applyDomState();
      renderPopover();
      return;
    }
    const toggleKey = btn.dataset.sbToggle;
    if (toggleKey === 'onlyArchived') {
      view.onlyArchived = !view.onlyArchived;
      if (view.onlyArchived && view.filterMode === 'with-archived') view.filterMode = 'all';
      savePrismSidebarView(view);
      triggerNativeSidebarViewOption(
        activeTrigger,
        view.onlyArchived ? ['仅显示已归档', 'only archived'] : ['隐藏已归档', 'hide archived']
      );
      applyDomState();
      renderPopover();
      return;
    }
    if (toggleKey === 'autoPin') {
      view.autoPin = !view.autoPin;
      savePrismSidebarView(view);
      applyDomState();
      renderPopover();
      return;
    }
    const action = btn.dataset.sbAction;
    if (action === 'toggle-advanced') {
      view.advancedOpen = !view.advancedOpen;
      if (!view.advancedOpen && ['filter', 'subtitle', 'deco'].includes(activeSub)) activeSub = null;
      savePrismSidebarView(view);
      renderPopover();
      return;
    }
    if (action === 'mark-all-read') {
      const scrollport = document.querySelector('[data-sidebar-scrollport]');
      const rows = scrollport ? scrollport.querySelectorAll('[data-row-key^="session:"]') : [];
      for (const row of rows) {
        const sid = (row.dataset.rowKey || '').replace(/^session:/, '');
        if (sid) readSet.add(sid);
      }
      savePrismReadSet(readSet);
      applyDomState();
      showMiniNotice('已将全部会话标记为已读');
      closePopover();
    }
  }

  function openPopover(trigger) {
    if (popover && activeTrigger === trigger) {
      closePopover();
      return;
    }
    closePopover();
    activeTrigger = trigger;
    activeTrigger.setAttribute('aria-expanded', 'true');
    popover = document.createElement('div');
    popover.className = 'prism-sb-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', '会话列表视图管理');
    popover.addEventListener('click', handlePopoverClick);
    document.body.append(popover);
    renderPopover();
    document.addEventListener('pointerdown', onOutsidePointer, true);
    document.addEventListener('keydown', onEscape, true);
    window.addEventListener('resize', positionPopover);
  }

  function onCaptureClick(event) {
    const btn = event.target?.closest?.('[data-sidebar-workspace-header] button[aria-label]');
    if (!btn || btn.dataset.prismBypass === '1') return;
    const label = (btn.getAttribute('aria-label') || '').trim();
    if (!/视图选项|View options|排序|筛选/i.test(label)) return;
    event.preventDefault();
    event.stopPropagation();
    openPopover(btn);
  }

  // Clear read flag when user explicitly opens a session later if it updates again, and observe sidebar updates
  const domObserver = new MutationObserver(() => applyDomState());
  domObserver.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', onCaptureClick, true);
  applyDomState();

  return () => {
    closePopover();
    clearTimeout(noticeTimer);
    domObserver.disconnect();
    document.removeEventListener('click', onCaptureClick, true);
    delete document.documentElement.dataset.prismSbSubtitle;
    delete document.documentElement.dataset.prismSbDeco;
    delete document.documentElement.dataset.prismSbAutopin;
    delete document.documentElement.dataset.prismSbFilter;
    delete document.documentElement.dataset.prismSbProxy;
  };
}
