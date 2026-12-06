// Modified for Obsidian-Prism4DSH v0.3.5, 2026-12-04. See NOTICE.
function PrismWaterColumn({pressure,running,reduced,theme,accent}) {
  const ratio = progress(pressure);
  const canvas = React.useRef(null), api = React.useRef(null), state = React.useRef({});
  function readState() {
    const color = palette();
    return {fill:ratio ?? 0, maxTokens:pressure?.contextWindow, critical:ratio >= .85, isDark:prismIsDark(),
      lightPreset:color === 'alabaster' ? 'alabaster' : 'crystal', palette:color, accentTone:accent,
      streaming:running && !reduced, camp:'gemini', hoveredSlice:-1};
  }
  state.current = readState();
  React.useLayoutEffect(() => {
    if (!canvas.current) return;
    let frame = 0, last = 0;
    const frameDue=createPrismFrameGate();
    const wake = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    };
    function draw(now) {
      frame = 0;
      if (!api.current || document.hidden) return;
      if (!frameDue(now)) {wake();return;}
      api.current.step(last ? (now-last)/1000 : 1/60);
      last = now;
      if (!api.current.isSettled()) wake();
    }
    api.current = water.mountPhysicalWaterVial(canvas.current,{
      ...state.current, getState:() => state.current, reduceMotion:reduced, onWake:wake
    });
    wake();
    document.addEventListener('visibilitychange',wake);
    const stop = watchMedia('(prefers-color-scheme: dark)',() => {
      state.current.isDark = prismIsDark(); api.current?.wake();
    });
    return () => {
      stop(); document.removeEventListener('visibilitychange',wake); cancelAnimationFrame(frame);
      api.current?.dispose(); api.current = null;
    };
  },[ratio === null,reduced]);
  React.useEffect(() => { api.current?.wake(); },[ratio,running,theme,accent,pressure?.contextWindow]);
  const capacity = pressure?.contextWindow;
  const capacityText = Number.isFinite(capacity) && capacity > 0 ?
    new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(capacity) : '—';
  return h(React.Fragment,null,
    h('div',{className:'prism-column-head'},h('span',null,capacityText),h('strong',null,ratio === null ? '—' : (ratio*100).toFixed(1)+'%')),
    ratio === null ? h('div',{className:'prism-column-empty','aria-label':'暂无上下文读数'},h('i')) :
      h('canvas',{ref:canvas,width:96,height:220,'aria-label':'可触摸的上下文试管'}),
    h('div',{className:'prism-column-foot'},ratio === null ? '暂无读数' : running ? 'STREAMING' : 'IDLE'));
}

function formatPrismTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(Math.round(n));
}

function PrismComposerTelemetry({useProjection}) {
  const usage = useProjection?.('tokenUsage');
  const hostRef = React.useRef(null);
  const [dockStats, setDockStats] = React.useState({ speed: '', cache: '', turns: '', total: '' });

  React.useLayoutEffect(() => {
    const seat = hostRef.current?.closest('[data-composer-seat]');
    if (!seat) return;
    const read = () => {
      const dock = seat.querySelector('[data-composer-dock],[data-slot="conversation.composer.dock"]');
      if (!dock) return;
      const text = (dock.textContent || '').replace(/\s+/g, ' ').trim();
      const speedM = text.match(/(\d+(?:\.\d+)?)\s*tok\/s/i);
      const cacheM = text.match(/(?:缓存命中|cache\s*hit)\s*(\d+(?:\.\d+)?%)/i);
      const turnsM = text.match(/(\d+\s*轮(?:\s*\d+\s*步)?)/);
      const totalM = text.match(/(\d+(?:\.\d+)?[KMB]?)\s*tok(?!\/s)/i);
      setDockStats(prev => {
        const next = {
          speed: speedM ? speedM[1] : '',
          cache: cacheM ? cacheM[1] : '',
          turns: turnsM ? turnsM[1] : '',
          total: totalM ? totalM[1] : '',
        };
        return (prev.speed === next.speed && prev.cache === next.cache && prev.turns === next.turns && prev.total === next.total) ? prev : next;
      });
    };
    const obs = new MutationObserver(read);
    obs.observe(seat, { childList: true, subtree: true, characterData: true });
    read();
    return () => obs.disconnect();
  }, []);

  // Compute exact cache hit % and total tokens directly from DSH's tokenUsage projection
  let cachePct = dockStats.cache;
  let totalTok = dockStats.total;
  if (usage && typeof usage === 'object') {
    const uncached = Number(usage.uncachedInputTokens ?? usage.inputTokens ?? 0);
    const cacheRead = Number(usage.cacheReadTokens ?? usage.cachedInputTokens ?? 0);
    const cacheWrite = Number(usage.cacheWriteTokens ?? usage.cacheCreationInputTokens ?? 0);
    const output = Number(usage.outputTokens ?? 0);
    const billedInput = uncached + cacheRead + cacheWrite;
    if (!cachePct && billedInput > 0) {
      const pct = (cacheRead / billedInput) * 100;
      cachePct = (pct >= 10 || pct === 0 ? Math.round(pct) : Math.round(pct * 10) / 10) + '%';
    }
    if (!totalTok && (billedInput + output) > 0) {
      totalTok = formatPrismTokens(billedInput + output);
    }
  }

  const speed = dockStats.speed;
  const hasAny = Boolean(speed || cachePct || totalTok || dockStats.turns);

  const openDetails = (kind) => {
    const seat = hostRef.current?.closest('[data-composer-seat]');
    const dock = seat?.querySelector('[data-composer-dock],[data-slot="conversation.composer.dock"]');
    if (!dock) return;
    const buttons = [...dock.querySelectorAll('button')];
    const target = kind === 'usage' ? (buttons[1] || buttons[0]) : buttons[0];
    target?.click();
  };

  const tooltip = [
    dockStats.turns,
    speed && `${speed} tok/s`,
    totalTok && `${totalTok} tok`,
    cachePct && `缓存命中 ${cachePct}`,
    '点击查看会话统计',
  ].filter(Boolean).join(' · ');

  return h('span', { ref: hostRef, className: 'prism-composer-telemetry', hidden: !hasAny },
    speed && h('button', {
      type: 'button', className: 'prism-tel-item prism-tel-speed', title: tooltip,
      onClick: () => openDetails('activity'),
    }, h('strong', null, speed), h('span', { className: 'prism-tel-unit' }, 'tok/s')),
    speed && cachePct && h('span', { className: 'prism-tel-dot', 'aria-hidden': 'true' }, '·'),
    cachePct && h('button', {
      type: 'button', className: 'prism-tel-item prism-tel-cache', title: tooltip,
      onClick: () => openDetails('usage'),
    }, h('span', { className: 'prism-tel-unit' }, '缓存命中'), h('strong', null, cachePct)),
    (speed || cachePct) && totalTok && h('span', { className: 'prism-tel-dot prism-tel-extra', 'aria-hidden': 'true' }, '·'),
    totalTok && h('button', {
      type: 'button', className: 'prism-tel-item prism-tel-extra', title: tooltip,
      onClick: () => openDetails('usage'),
    }, h('strong', null, totalTok), h('span', { className: 'prism-tel-unit' }, 'tok')),
    !speed && !cachePct && !totalTok && dockStats.turns && h('button', {
      type: 'button', className: 'prism-tel-item', title: tooltip,
      onClick: () => openDetails('activity'),
    }, h('span', { className: 'prism-tel-unit' }, dockStats.turns))
  );
}

function Vial({pressure,running,reduced,theme}) {
  const {accent} = usePrefs();
  const button = React.useRef(null), panel = React.useRef(null);
  const [open,setOpen] = React.useState(false);
  const id = React.useId();
  const ratio = progress(pressure), percent = ratio === null ? '—' : Math.round(ratio*100)+'%';
  React.useLayoutEffect(() => {
    const popup = panel.current;
    const onToggle = event => setOpen(event.newState === 'open');
    popup.addEventListener('toggle',onToggle);
    return () => popup.removeEventListener('toggle',onToggle);
  },[]);
  React.useLayoutEffect(() => {
    if (!open) return;
    const popup = panel.current, trigger = button.current;
    const position = () => {
      const anchor = trigger.getBoundingClientRect(), bounds = popup.getBoundingClientRect();
      const left = Math.min(window.innerWidth - bounds.width - 6,Math.max(6,anchor.right - bounds.width));
      const top = anchor.top - bounds.height - 9;
      popup.style.left = Math.max(6,left)+'px';
      popup.style.top = (top >= 6 ? top : Math.max(6,Math.min(anchor.bottom+8,window.innerHeight-bounds.height-6)))+'px';
    };
    position();
    window.addEventListener('resize',position);
    document.addEventListener('scroll',position,true);
    return () => {
      window.removeEventListener('resize',position); document.removeEventListener('scroll',position,true);
    };
  },[open]);
  React.useEffect(() => {
    if (ratio >= .85) button.current?.closest('[data-composer-card]')?.dispatchEvent(new Event('prism-vial-high'));
  },[ratio >= .85]);
  return h(React.Fragment,null,
    h('button',{ref:button,className:'prism-context-chip',type:'button',title:'上下文窗口',
      'aria-label':ratio === null ? '上下文窗口，暂无读数' : '上下文占用 '+percent,'aria-controls':id,
      'aria-expanded':open,popoverTarget:id},
      h('i',{'aria-hidden':'true',style:{'--prism-used-angle':(360*(ratio ?? 0))+'deg'}}),h('strong',null,percent)),
    createPortal(h('section',{popover:'auto',role:'region','aria-label':'上下文窗口',id,ref:panel,
      className:'prism-context-popover'},open && h(PrismWaterColumn,{pressure,running,reduced,theme,accent})),document.body));
}

const prismMascotRigs=new WeakMap();

function disposePrismMascots(perch) {
  if (perch.host) prismMascotRigs.delete(perch.host);
  perch.rig?.dispose();
  perch.host?.remove();
  perch.rig=null;
  perch.host=null;
  perch.sleeping=false;
}

// Measure the visual top of the composer stack including all docks in
// [data-slot="conversation.input.dock"] (todo, worktree, goal, queue), unwrapping display:contents.
function measurePrismComposerTop(card) {
  if (!card) return null;
  const cardRect = card.getBoundingClientRect();
  if (!cardRect.width || !cardRect.height) return null;
  let minTop = cardRect.top;
  const seat = card.closest('[data-composer-seat]');
  if (!seat) return { cardTop: cardRect.top, stackTop: minTop, lift: 0 };

  const consider = (el) => {
    if (!el || el === card || el.contains(card) || card.contains(el)) return;
    if (el.matches('.prism-home-seat, .prism-companions, .prism-composer-snowcap, [class*="_heroWorkspaceRow"]')) return;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    if (style.display === 'contents') {
      for (const child of el.children) consider(child);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.height >= 12 && r.width >= 60 && r.top < cardRect.top - 2 && r.top >= cardRect.top - 480) {
      if (r.top < minTop) minTop = r.top;
    }
  };

  for (const dock of seat.querySelectorAll('[data-slot="conversation.input.dock"]')) consider(dock);
  for (const qd of seat.querySelectorAll('[data-queue-dock]')) consider(qd);
  for (let node = card; node && node !== seat; node = node.parentElement) {
    const parent = node.parentElement;
    if (!parent) break;
    for (const el of parent.children) {
      if (el !== node) consider(el);
    }
  }
  return { cardTop: cardRect.top, stackTop: minTop, lift: Math.max(0, Math.round(cardRect.top - minTop)) };
}

function Mascots({root,mainPerch,options}) {
  const privatePerch=React.useMemo(()=>({}),[]);
  const main=root.parentElement?.parentElement?.matches('[data-slot="main.conversation"]');
  const perch=main ? mainPerch : privatePerch;
  const refresh=React.useRef(null);
  const reduced=useReduced() || !options.motion;
  const enabled=options.roster!=='off';
  React.useLayoutEffect(()=>{
    if (!enabled) {disposePrismMascots(perch);return;}
    let card,previousRunning,previousSession;
    const readCamp=()=>{
      const model=card?.querySelector('[data-model-id]');
      if(!model)return undefined;
      const id=(model.getAttribute('data-provider-id')+' '+model.getAttribute('data-model-id')).toLowerCase();
      if (/anthropic|claude/.test(id)) return 'claude';
      if (/gemini|google/.test(id)) return 'gemini';
      if (/openai|gpt/.test(id)) return 'gpt';
      return 'deepseek';
    };
    function sync() {
      const rig=perch.rig;
      if(!rig || !card)return;
      const covered=root.dataset.prismFieldState==='chat';
      if (covered!==Boolean(perch.sleeping)) {
        perch.sleeping=covered;
        rig.notify('host-sleep',{sleep:covered});
      }
      const running=root.dataset.prismRunning==='true',hasError=root.dataset.prismError==='true';
      const session=root.dataset.conversationSession;
      const expanded=card.querySelector('button[aria-expanded="true"]');
      const overlayPopup=card.querySelector('[data-slot="conversation.input.overlay"] :is([role="listbox"],[role="menu"],[role="dialog"])');
      const shown=(!!expanded && !expanded.closest('[data-slot="conversation.input.model"]')) || !!overlayPopup;
      perch.host.toggleAttribute('data-prism-peeking',shown);
      rig.setState({mascot:prefs.roster,streaming:running,hasError,camp:readCamp(),yieldMode:shown?'peek':'none',
        reducedMotion:!prefs.motion || prefersReducedMotion()});
      if(previousSession===session && previousRunning!==undefined && previousRunning!==running)
        rig.notify(running?'send':'streamDone',{error:hasError});
      previousSession=session;
      previousRunning=running;
    }
    function syncLift() {
      if (!perch.host || !card) return;
      if (root.dataset.contentPhase !== 'active') {
        perch.host.style.setProperty('--prism-pet-lift', '0px');
        return;
      }
      const m = measurePrismComposerTop(card);
      perch.host.style.setProperty('--prism-pet-lift', (m ? m.lift : 0) + 'px');
      sync();
    }
    const modelObserver=new MutationObserver(()=>{sync();syncLift();});
    const overlayObserver=new MutationObserver(syncLift);
    const seatResize=new ResizeObserver(syncLift);
    const type=e=>{if(e.target.matches('[data-composer-input]'))perch.rig.onUserType(e.target.textContent||'');};
    const rim=e=>perch.rig.setRimLight(e.detail);
    const critical=()=>perch.rig.notify('vial-high');
    function detach(){
      if(!card)return;
      modelObserver.disconnect();
      overlayObserver.disconnect();
      seatResize.disconnect();
      card.removeEventListener('input',type);
      card.removeEventListener('prism-rim-light',rim);
      card.removeEventListener('prism-vial-high',critical);
      if(perch.host?.parentNode===card)perch.host.remove();
      card=null;
    }
    function findCard(){
      if(card && root.contains(card)){syncLift();return;}
      detach();
      card=root.querySelector('[data-composer-seat] [data-composer-card]');
      if(!card)return;
      if(!perch.host){
        const host=document.createElement('div');
        host.className='ag-cs-crab ag-cs-dual-stage prism-companions';
        host.setAttribute('aria-label','像素伙伴');
        perch.host=host;
      }
      card.append(perch.host);
      if(!perch.rig){
        perch.host.setAttribute('data-prism-placing','');
        perch.rig=actors.mountDualMascotStage(perch.host,{mascot:prefs.roster,camp:readCamp()||'deepseek',
          reducedMotion:!prefs.motion || prefersReducedMotion(),streaming:root.dataset.prismRunning==='true',hasError:root.dataset.prismError==='true'});
        prismMascotRigs.set(perch.host,perch.rig);
        // Commit the rig's initial coordinates before enabling its walking transition.
        perch.host.getBoundingClientRect();
        perch.host.removeAttribute('data-prism-placing');
      }else perch.rig.syncPowerState();
      modelObserver.observe(card,{subtree:true,attributes:true,attributeFilter:['aria-expanded','data-model-id','data-provider-id']});
      const seat=card.closest('[data-composer-seat]');
      overlayObserver.observe(seat || card,{subtree:true,childList:true});
      if(seat) seatResize.observe(seat);
      seatResize.observe(card);
      for (const ov of card.querySelectorAll(':scope > [data-composer-overlay]:not(.prism-composer-snowcap)')) seatResize.observe(ov);
      card.addEventListener('input',type);
      card.addEventListener('prism-rim-light',rim);
      card.addEventListener('prism-vial-high',critical);
      sync();
      syncLift();
    }
    // The host replaces the composer between sessions and when a confirmation replaces the input.
    const layout=new MutationObserver(findCard);
    layout.observe(root,{childList:true,subtree:true});
    const activity=new MutationObserver(sync);
    activity.observe(root,{attributes:true,attributeFilter:['data-prism-running','data-prism-error','data-conversation-session','data-prism-field-state']});
    findCard();
    refresh.current=sync;
    return ()=>{
      refresh.current=null;
      layout.disconnect();activity.disconnect();detach();
      if(!main)disposePrismMascots(perch);
    };
  },[root,enabled,perch,main]);
  React.useLayoutEffect(()=>{refresh.current?.();},[reduced,options.roster]);
  return null;
}
