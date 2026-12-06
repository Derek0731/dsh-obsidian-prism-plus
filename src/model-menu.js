// DSH model-directory binding for Obsidian Prism's model glyphs, starfield and cut crystal.
// Modified 2026-12-06: distinguish multi-platform providers & third-party model brands (GLM, MiniMax, Hunyuan, Kimi, Qwen, Doubao, Router).
function usePrismDirectory(directory) {
  const read = React.useCallback(() => directory.store.getSnapshot(), [directory]);
  const subscribe = React.useCallback(fn => directory.store.subscribe(fn), [directory]);
  return React.useSyncExternalStore(subscribe, read);
}

function modelLevels(model) {
  const reasoning = model?.reasoning;
  if (!reasoning) return [];
  const levels = reasoning.efforts.map(({id, name}) => ({effort:id, label:name, routeValue:id}));
  if (reasoning.defaultEffort === undefined) levels.unshift({effort:'', label:'Default', routeValue:undefined});
  return levels;
}

function prismEffortKey(provider, modelId) {
  return 'dsh-obsidian-prism/effort/'+JSON.stringify([provider,modelId]);
}
function supportsPrismEffort(model, effort) {
  return typeof effort==='string' && model?.reasoning?.efforts.some(level=>level.id===effort);
}
function prismSavedEffort(provider, model) {
  if (!prefs.effortMemory || !model?.reasoning) return undefined;
  try {
    const value=localStorage.getItem(prismEffortKey(provider,model.id));
    return supportsPrismEffort(model,value) ? value : undefined;
  } catch { return undefined; }
}
function prismMenuEffort(current, provider, model) {
  const active=current?.provider===provider && current.model===model.id;
  return (active ? current.reasoningEffort : prismSavedEffort(provider,model)) ?? model.reasoning?.defaultEffort;
}
function prismRouteModel(groups, route) {
  return route && groups.find(group=>group.id===route.provider)?.models.find(model=>model.id===route.model);
}
function writePrismEffort(route, model) {
  if (!model?.reasoning) return;
  const key=prismEffortKey(route.provider,model.id);
  try {
    if (route.reasoningEffort===undefined) localStorage.removeItem(key);
    else if (supportsPrismEffort(model,route.reasoningEffort)) localStorage.setItem(key,route.reasoningEffort);
  } catch {}
}

// All DSH model pickers use the directory for this composer, including the native /model command.
const prismEffortBindings=new WeakMap();
function bindPrismEffortMemory(directory, readCommandPopup) {
  let binding=prismEffortBindings.get(directory);
  if (!binding) {
    const original=directory.select;
    const own=Object.hasOwn(directory,'select');
    async function select(selection) {
      if (!prefs.effortMemory) return original.call(this,selection);
      const {current,groups,pending}=directory.store.getSnapshot();
      const changed=current?.provider!==selection.provider || current?.model!==selection.model;
      const model=prismRouteModel(groups,selection);
      // /model offers only model names, but DSH supplies the catalogue default in its onSelect.
      const command=changed && !pending && selection.reasoningEffort===model?.reasoning?.defaultEffort && readCommandPopup?.();
      const modelOnly=!Object.hasOwn(selection,'reasoningEffort') || (command?.command==='model' && command.submitting);
      const saved=changed && modelOnly ? prismSavedEffort(selection.provider,model) : undefined;
      const next=saved===undefined ? selection : {...selection,reasoningEffort:saved};
      const result=await original.call(this,next);
      if (result?.ok && prefs.effortMemory) {
        const updated=directory.store.getSnapshot().groups;
        const previousModel=prismRouteModel(updated,current);
        // Adopt an existing session's first explicit choice, without replacing a newer saved choice from another session.
        if (changed && current?.reasoningEffort!==undefined && !prismSavedEffort(current.provider,previousModel)) {
          writePrismEffort(current,previousModel);
        }
        if (!changed || Object.hasOwn(next,'reasoningEffort')) writePrismEffort(next,prismRouteModel(updated,next));
      }
      return result;
    }
    directory.select=select;
    binding={users:0,release(){
      if (directory.select===select) {
        if (own) directory.select=original;
        else delete directory.select;
      }
    }};
    prismEffortBindings.set(directory,binding);
  }
  binding.users++;
  return ()=>{
    if (--binding.users===0) {binding.release();prismEffortBindings.delete(directory);}
  };
}


const PRISM_EXTRA_BRANDS = {
  zhipu: {
    label: '智谱',
    keywords: 'zhipu 智谱 glm chatglm',
    path: 'M5.2 5.4h13.6v2.7l-9.2 8.4h9.2v2.7H5.2v-2.7l9.2-8.4H5.2V5.4Z',
  },
  minimax: {
    label: 'MiniMax',
    keywords: 'minimax abab 海螺',
    path: 'M3 17.8V6.2h3l3.4 5.4 3.4-5.4h3v11.6h-2.7v-6.7L9.4 16.8l-3.7-5.7v6.7H3Zm15.4-5.8a2.1 2.1 0 1 1 4.2 0 2.1 2.1 0 0 1-4.2 0Z',
  },
  hunyuan: {
    label: '混元',
    keywords: 'hunyuan 混元 腾讯 tencent hy4',
    path: 'M12 2.6c5.19 0 9.4 4.21 9.4 9.4s-4.21 9.4-9.4 9.4S2.6 17.19 2.6 12 6.81 2.6 12 2.6Zm0 2.5a6.9 6.9 0 0 0-4.96 2.1c2.18-.56 4.78.26 6.22 2.22 1.38 1.88 1.18 4.48-.32 6.24A6.9 6.9 0 0 0 18.9 12c0-3.81-3.09-6.9-6.9-6.9Zm-1.2 4.3a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z',
  },
  kimi: {
    label: 'Kimi',
    keywords: 'kimi moonshot 月之暗面',
    path: 'M15.2 3.4a8.6 8.6 0 1 0 5.4 14.9A7.3 7.3 0 0 1 15.2 3.4Zm2.4 1.6.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9.9-2Z',
  },
  qwen: {
    label: '通义',
    keywords: 'qwen qwq 通义 千问 alibaba',
    path: 'M12 3.2 19.6 7.6v8.8L12 20.8 4.4 16.4V7.6L12 3.2Zm0 3.1L7.1 9.15v5.7L12 17.7l4.9-2.85v-5.7L12 6.3Zm0 2.6a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2Z',
  },
  doubao: {
    label: '豆包',
    keywords: 'doubao 豆包 火山 volc',
    path: 'M12 3.2a8.8 8.8 0 1 1 0 17.6 8.8 8.8 0 0 1 0-17.6Zm-3.1 6.1a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1Zm6.2 0a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1Zm-5.7 5.2c1.45 1.35 3.75 1.35 5.2 0l-1.05-1.15c-.85.75-2.25.75-3.1 0L9.4 14.5Z',
  },
  router: {
    label: '路由',
    keywords: 'router 路由 fast balanced deep 通用',
    path: 'M12 3 19.8 7.5v9L12 21l-7.8-4.5v-9L12 3Zm0 2.6L6.6 8.7v6.6L12 18.4l5.4-3.1V8.7L12 5.6Zm0 3.5a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8Z',
  },
};

function shortPrismProviderName(name, id) {
  const raw = String(name || id || '').trim();
  const short = raw.split(/\s*[·•—|｜]\s*/)[0].trim();
  return short || raw;
}

function resolvePrismProviderTone(group) {
  const text = `${group?.id || ''} ${group?.name || ''}`.toLowerCase();
  if (/deepseek|深度求索/.test(text)) return 'deepseek';
  if (/chatgpt|openai/.test(text)) return 'openai';
  if (/claude|anthropic/.test(text)) return 'claude';
  if (/antigravity|gemini|google/.test(text)) return 'gemini';
  if (/workbuddy|codebuddy|tencent|腾讯|hunyuan/.test(text)) return 'hunyuan';
  return 'router';
}

function resolvePrismModelBrand(model, group) {
  const text = `${model?.name || ''} ${model?.id || ''}`.toLowerCase();
  if (/deepseek|深度求索/.test(text)) return { brand: 'deepseek', label: 'DeepSeek', keywords: 'deepseek 深度求索' };
  if (/\b(claude|anthropic|sonnet|opus|haiku)\b/.test(text)) return { brand: 'claude', label: 'Claude', keywords: 'claude anthropic' };
  if (/\b(gpt|openai|chatgpt|o[134]|codex)\b/.test(text)) return { brand: 'openai', label: 'OpenAI', keywords: 'openai chatgpt gpt' };
  if (/\b(gemini|orchestrator)\b|tab_.*flash/.test(text)) return { brand: 'gemini', label: 'Gemini', keywords: 'gemini google' };
  if (/\bglm\b|glm[-_.]|chatglm|zhipu|智谱/.test(text)) return { brand: 'zhipu', ...PRISM_EXTRA_BRANDS.zhipu };
  if (/minimax|abab/.test(text)) return { brand: 'minimax', ...PRISM_EXTRA_BRANDS.minimax };
  if (/(^|[/\-_\s])hy\d|hunyuan|混元/.test(text)) return { brand: 'hunyuan', ...PRISM_EXTRA_BRANDS.hunyuan };
  if (/\bkimi\b|kimi[-_.]|moonshot|月之暗面/.test(text)) return { brand: 'kimi', ...PRISM_EXTRA_BRANDS.kimi };
  if (/qwen|qwq|通义/.test(text)) return { brand: 'qwen', ...PRISM_EXTRA_BRANDS.qwen };
  if (/doubao|豆包/.test(text)) return { brand: 'doubao', ...PRISM_EXTRA_BRANDS.doubao };
  if (/(^|[/\-_\s])(fast|balanced|deep)-model\b/.test(text)) return { brand: 'router', ...PRISM_EXTRA_BRANDS.router };
  return { brand: 'router', path: PRISM_EXTRA_BRANDS.router.path, label: shortPrismProviderName(group?.name, group?.id) || '通用', keywords: 'other 通用 第三方' };
}

function PrismModelGlyph({model, group, effort, active, trigger}) {
  const size = trigger ? 16 : 15;
  const resolved = resolvePrismModelBrand(model, group);
  if (resolved.brand === 'deepseek') {
    return h('span',{className:'ag-cs-model-glyph','data-brand':'deepseek','data-selected':String(active),'aria-hidden':true},
      h(DeepSeekMark,{size}));
  }
  const label = (model.name || model.id) + ' ' + (effort || '');
  const parsed = prismGlyphs.parseModelLabelInfo(label);
  const brand = resolved.brand;
  const tier = parsed.tier;
  const path = PRISM_EXTRA_BRANDS[brand]?.path || prismGlyphs.BRAND_PATHS[brand] || PRISM_EXTRA_BRANDS.router.path;
  return h('span',{className:'ag-cs-model-glyph' + (trigger ? '' : ' ag-cs-panel-row-glyph'),
    'data-brand':brand,'data-tier':tier,'data-selected':String(active),'aria-hidden':'true'},
    h('svg',{className:'ag-cs-model-glyph-svg',width:size,height:size,viewBox:trigger ? '-4 -4 32 32' : '0 0 24 24',fill:'none'},
      trigger && h('g',{className:'ag-cs-glyph-orbit-group'},
        h('ellipse',{className:'ag-cs-glyph-orbit',cx:12,cy:12,rx:14.5,ry:6.2,transform:'rotate(-24 12 12)'}),
        h('circle',{className:'ag-cs-glyph-sat is-a',cx:25.2,cy:6.1,r:1.65}),
        h('circle',{className:'ag-cs-glyph-sat is-b',cx:-1.2,cy:17.9,r:1.25})),
      h('path',{className:trigger ? 'ag-cs-glyph-body' : undefined,d:path,fill:trigger ? undefined : active ? 'var(--glyph-color-hi)' : 'currentColor',
        fillOpacity:trigger || active ? undefined : .74,fillRule:'evenodd'}),
      trigger && h('circle',{className:'ag-cs-glyph-core',cx:12,cy:12,r:brand==='gemini' ? 2.7 : 2.1})));
}

function PrismModelLabel({provider, model, placement, selected, directory}) {
  const data = usePrismDirectory(directory);
  usePrefs();
  const effort = prismMenuEffort(data.current,provider.id,model);
  const badge = typeof model.badge?.text === 'string' ? model.badge.text : null;
  return h('span',{className:'prism-model-label','data-placement':placement},
    h(PrismModelGlyph,{model,group:provider,effort,active:selected,trigger:placement==='trigger'}),
    h('span',{className:'prism-model-name'},model.name), badge && h('small',null,badge));
}

function bindPrismCrystal(track, canvas, read, fixed) {
  const crystal = prismCrystalEngine.mountCrystalPrismBar(canvas, {
    reduceMotion:read().reduceMotion,
    getState:() => ({...read(),hideLock:!fixed,prismStrength:1})
  });
  let frame = 0, previous = 0;
  const frameDue=createPrismFrameGate();
  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    if (!frameDue(now)) {wake();return;}
    crystal.step(previous ? Math.min(.05,(now-previous)/1000) : .016);
    previous = now;
    if (!read().reduceMotion && !crystal.isIdle()) frame = requestAnimationFrame(draw);
  }
  function wake() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function pointer(event) {
    crystal.setPointerClient(event.clientX,event.clientY);
    wake();
  }
  function leave() { crystal.setPointerClient(-9999,-9999); wake(); }
  track.addEventListener('pointermove',pointer);
  track.addEventListener('pointerleave',leave);
  document.addEventListener('visibilitychange',wake);
  const observer = new ResizeObserver(wake);
  observer.observe(track);
  crystal.wake();
  wake();
  return {refresh() { crystal.setReduceMotion(read().reduceMotion); crystal.invalidate(); wake(); },
    dispose() { cancelAnimationFrame(frame); observer.disconnect();
      track.removeEventListener('pointermove',pointer); track.removeEventListener('pointerleave',leave);
      document.removeEventListener('visibilitychange',wake); crystal.dispose(); }};
}

function PrismReasoningRow({model, route, locked, pending, onSelect, preview}) {
  const prefs = usePrefs(), reduced = useReduced() || !prefs.motion;
  const host = React.useRef(null), value = React.useRef(null), row = React.useRef(null), settings = React.useRef(null);
  const slider = React.useRef(null), crystal = React.useRef(null), latest = React.useRef(null), fill = React.useRef(0);
  const levels = modelLevels(model);
  const isOrchestrator = prismGlyphs.parseModelLabelInfo(model.name+' '+model.id).isOrchestrator;
  const fixed = isOrchestrator && levels.length < 2;
  latest.current = {baseName:model.name,effortLevels:levels,currentEffort:route.reasoningEffort ?? model.reasoning?.defaultEffort ?? '',
    locked:locked || levels.length < 2, pending, onSelect, reduced};
  function crystalState() {
    const html = document.documentElement;
    return {reduceMotion:latest.current.reduced,fillRatio:fixed ? -1 : fill.current,
      isDark:prismEffortEngine.surfaceIsDark(window,document),ambientIntensity:1,
      accentTone:html.dataset.agCsAccent==='follow' && ['warm','alabaster'].includes(palette()) ? 'warm' : html.dataset.agCsAccent};
  }
  React.useLayoutEffect(() => {
    const container = host.current;
    if (!fixed) {
      slider.current = prismEffortEngine.mountCodexEffortSlider({
        container,row:row.current,valueElement:value.current,document,window,
        seat:{_read:() => latest.current, selectEffort:level => latest.current.onSelect(level.routeValue)},
        onVisualRatio:p => { fill.current=p; crystal.current?.refresh(); }
      });
      container.querySelector('[role=slider]').setAttribute('aria-label','推理强度');
    }
    if (isOrchestrator) {
      const track = fixed ? container.firstElementChild : container.querySelector('.ces-track');
      track.classList.add('ag-cs-orch-track');
      const canvas = document.createElement('canvas');
      canvas.className = 'ag-cs-orch-canvas';
      canvas.setAttribute('aria-hidden','true');
      track.prepend(canvas);
      crystal.current = bindPrismCrystal(track,canvas,crystalState,fixed);
    }
    return () => {
      settings.current?.(); settings.current = null;
      crystal.current?.dispose(); crystal.current = null;
      slider.current?.unmount(); slider.current = null;
    };
  },[model.id,route.provider,isOrchestrator,fixed]);
  React.useLayoutEffect(() => { slider.current?.refresh(); crystal.current?.refresh(); },
    [locked,pending,route.reasoningEffort,model.reasoning,reduced,prefs.theme]);
  function openSliderSettings(x,y) {
    settings.current?.();
    settings.current = prismEffortEngine.openSettingsPanel({document,window,x,y,parent:row.current});
    const popup = row.current.querySelector('.ces-set');
    if (popup) {
      popup.setAttribute('popover','manual');
      popup.showPopover?.();
    }
  }
  return h('div',{className:'ces-ag-section','data-effort-slot':'true','aria-busy':pending},
    h('div',{className:'prism-model-divider',role:'separator'}),
    h('div',{className:'ces-ag-effort-row',ref:row,'data-ag-orch-p':isOrchestrator && !fixed ? '1' : undefined,
      'data-testid':fixed ? 'orchestrator-effort-bar' : undefined,
      onContextMenu:e => {e.preventDefault();e.stopPropagation();openSliderSettings(e.clientX,e.clientY);},
      onKeyDown:e => {if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) {
        e.preventDefault();e.stopPropagation();const rect=row.current.getBoundingClientRect();openSliderSettings(rect.left,rect.bottom+4);
      }}},
      h('div',{className:'ces-ag-effort-head'+(fixed ? ' ag-cs-orch-head' : '')},
        h('span',{className:'ces-ag-effort-title'},preview ? '推理等级 · '+model.name : '推理等级'),
        h('span',{ref:value,className:'ces-ag-effort-value'+(fixed ? ' ag-cs-orch-value' : '')},fixed ? levels[0]?.label || 'Auto' : undefined)),
      h('div',{className:'ces-inline',ref:host},fixed && h('div',{className:'ag-cs-orch-track',role:'status','aria-label':'Orchestrator '+(levels[0]?.label || 'Auto')}))));
}

function movePetsBesidePrismMenu(stage,rig,box) {
  const rim=stage.getBoundingClientRect();
  const occupied=[],crossing=[];
  const lands=[];
  for (const el of stage.querySelectorAll('[data-mascot-id],[data-mini-crab]')) {
    const rect=el.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    if (rect.left<box.right && rect.right>box.left && rect.top<box.bottom && rect.bottom>box.top &&
        !el.matches('[data-dragging="1"],[data-prism-in-flight]')) {
      crossing.push({el,rect});
    } else occupied.push([rect.left,rect.right]);
  }
  // Reserve the nearest clear stretch on the input rim, including room for pets already standing there.
  const lanes=[[rim.left+8,Math.min(rim.right-8,box.left-12)],[Math.max(rim.left+8,box.right+12),rim.right-8]];
  for (const {el,rect} of crossing.sort((a,b)=>a.rect.left-b.rect.left)) {
    let best,score=Infinity;
    for (const [start,end] of lanes) {
      const last=end-rect.width;
      if (last<start) continue;
      for (const x of [start,last,...occupied.flatMap(([l,r])=>[l-rect.width-3,r+3])]) {
        if (x<start || x>last) continue;
        const overlap=occupied.reduce((sum,[l,r])=>sum+Math.max(0,Math.min(r,x+rect.width+3)-Math.max(l,x-3)),0);
        const cost=overlap*1000+Math.abs(x-rect.left);
        if (cost<score) {best=x;score=cost;}
      }
    }
    if (best===undefined) continue;
    occupied.push([best,best+rect.width]);
    lands.push({el,rect,id:el.dataset.mascotId || el.dataset.miniCrab,center:best+rect.width/2-rim.left});
  }
  if (!lands.length) return;
  for (const {el} of lands) el.setAttribute('data-prism-menu-landing','');
  rig.landBesideModelMenu(lands);
  // Read the rig's updated positions in one layout pass, before changing any pet's styles.
  const flights=lands.map(({el,rect,id})=>({
    el,id,from:rect,to:el.getBoundingClientRect(),pixelWidth:el.offsetWidth,pixelHeight:el.offsetHeight
  })).filter(({from,to})=>Math.abs(from.left-to.left)>=1);
  for (const {el} of lands) el.removeAttribute('data-prism-menu-landing');
  if (flights.length && prefs.motion && !prefersReducedMotion()) animatePrismPetHops(stage,flights);
}

function springPrismModelMenu(menu) {
  if (!prefs.motion || prefersReducedMotion()) return;
  return menu.animate([
    {offset:0,   translate:'0 5px',    opacity:.72,easing:'cubic-bezier(.20,.65,.37,1)'},
    {offset:.51, translate:'0 -1.4px', opacity:1,easing:'ease-in-out'},
    {offset:.79, translate:'0 .25px',  opacity:1,easing:'ease-out'},
    {offset:1,   translate:'0 0',      opacity:1}
  ],{id:'prism-model-entrance',duration:240});
}

function placePrismModelMenu(menu,trigger) {
  const card=trigger.closest('[data-composer-card]');
  let watch,entrance,area='';
  menu.setAttribute('data-prism-model-popup','');
  function position(top) {
    const bottom=top-8;
    menu.style.setProperty('--prism-menu-room',bottom+'px');
    const rect=menu.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Mascots avoid the resting card, independent of its short vertical spring.
    const box=new DOMRect(rect.left,bottom-rect.height,rect.width,rect.height);
    const margins=[-box.top,box.right-window.innerWidth,box.bottom-window.innerHeight,-box.left].map(v=>v+'px').join(' ');
    if (area===margins) return;
    const opening=!area;
    area=margins;
    watch?.disconnect();
    const stage=card?.querySelector('.prism-companions'),rig=prismMascotRigs.get(stage);
    if (opening) entrance=springPrismModelMenu(menu);
    if (!rig) return;
    movePetsBesidePrismMenu(stage,rig,box);
    // Only react when a wandering pet actually enters the open card.
    watch=new IntersectionObserver(entries=>{
      if (entries.some(e=>e.isIntersecting)) movePetsBesidePrismMenu(stage,rig,box);
    },{rootMargin:margins});
    for (const el of stage.querySelectorAll('[data-mascot-id],[data-mini-crab]')) watch.observe(el);
  }
  const measure=()=>position(trigger.getBoundingClientRect().top);
  const resize=new ResizeObserver(measure);
  resize.observe(trigger);
  resize.observe(menu);
  if (card) resize.observe(card);
  window.addEventListener('resize',measure);
  measure();
  return ()=>{
    resize.disconnect();watch?.disconnect();entrance?.cancel();
    window.removeEventListener('resize',measure);
    menu.removeAttribute('data-prism-model-popup');
    menu.style.removeProperty('--prism-menu-room');
  };
}

// DSH opens the native model-list pane directly before a first route has been selected.
// That pane has no model.options slot; use the popup owned by this composer's trigger.
function PrismNativeModelPane({root,directory,locked,readCommandPopup}) {
  const [pane,setPane]=React.useState(null);
  React.useLayoutEffect(()=>bindPrismEffortMemory(directory,readCommandPopup),[directory,readCommandPopup]);
  React.useLayoutEffect(()=>{
    const slot=root.querySelector('[data-slot="conversation.input.model"]');
    if (!slot) return;
    let positioned,unplace;
    function sync() {
      const trigger=slot.querySelector('button[aria-controls]');
      const popup=trigger && document.getElementById(trigger.getAttribute('aria-controls'));
      if (positioned!==popup) {
        unplace?.();
        positioned=popup;
        unplace=popup ? placePrismModelMenu(popup,trigger) : null;
      }
      setPane(previous=>popup?.getAttribute('role')==='group'
        ? previous?.popup===popup ? previous : {popup,trigger}
        : null);
    }
    const observer=new MutationObserver(sync);
    observer.observe(slot,{subtree:true,attributes:true,attributeFilter:['aria-controls','aria-expanded'],childList:true});
    sync();
    return ()=>{observer.disconnect();unplace?.();};
  },[root]);
  if (!pane) return null;
  const dismiss=()=>{if (pane.trigger.getAttribute('aria-expanded')==='true') pane.trigger.click();pane.trigger.focus();};
  return createPortal(h(PrismEffort,{directory,available:true,locked,dismiss,nativePane:pane}),pane.popup);
}

function PrismEffort({directory, available, locked, dismiss, reportFailure, nativePane}) {
  const data = usePrismDirectory(directory), prefs = usePrefs();
  const [filter,setFilter] = React.useState(''), [activeGroup,setActiveGroup] = React.useState('all'), [problem,setProblem]=React.useState('');
  const main = React.useRef(null), rowsHost = React.useRef(null);
  const route = data.current;
  const nonEmptyGroups = data.groups.filter(g => g.models?.length > 0);
  const multiProvider = nonEmptyGroups.length > 1;
  const effectiveGroup = activeGroup !== 'all' && nonEmptyGroups.some(g => g.id === activeGroup) ? activeGroup : 'all';
  const rows = nonEmptyGroups.flatMap(group => group.models.map(model => ({group,model,brandInfo:resolvePrismModelBrand(model,group)})));
  const selected = rows.find(({group,model})=>group.id===route?.provider && model.id===route?.model);
  const needle = filter.trim().toLowerCase();
  const visibleGroups = nonEmptyGroups
    .filter(group => effectiveGroup === 'all' || group.id === effectiveGroup)
    .map(group => {
      const models = group.models
        .map(model => ({group,model,brandInfo:resolvePrismModelBrand(model,group)}))
        .filter(({model,brandInfo}) => !needle || [model.name,model.id,group.name,group.id,brandInfo.label,brandInfo.keywords].some(s=>s?.toLowerCase().includes(needle)));
      const distinctBrands = new Set(models.map(item => item.brandInfo.brand)).size;
      return {group, models, mixedBrands: distinctBrands > 1, tone: resolvePrismProviderTone(group)};
    })
    .filter(section => section.models.length > 0);
  const visible = visibleGroups.flatMap(section => section.models);
  const target = selected || visible[0];
  const current = target?.model;
  const targetRoute = selected ? route : target && {provider:target.group.id,model:current.id,reasoningEffort:prismSavedEffort(target.group.id,current)};
  const pendingHere = !!targetRoute && data.pending?.provider===targetRoute.provider && data.pending.model===targetRoute.model;
  const flat = available && rows.length>0;
  const supportsSlider = model=>modelLevels(model).length>0 || prismGlyphs.parseModelLabelInfo(model.name).isOrchestrator;
  const showSlider = !!current && flat && prefs.slider && supportsSlider(current);
  const hasReasoning = rows.some(({model})=>supportsSlider(model));
  React.useLayoutEffect(() => {
    if (!flat) return;
    const selectedRow = rowsHost.current?.querySelector('.prism-model-row[aria-checked="true"]');
    selectedRow?.scrollIntoView({block:'nearest'});
  },[flat,effectiveGroup]);
  // Arrow/Tab from the native trigger should reach visible rows and the slider, including by keyboard alone.
  React.useLayoutEffect(() => {
    if (!flat) return;
    const menu = nativePane?.popup || main.current.closest('[role=menu]');
    if (!menu) return;
    const trigger = nativePane?.trigger || Array.from(document.querySelectorAll('[data-composer-card] button[aria-controls]')).find(b=>b.getAttribute('aria-controls')===menu.id);
    if(nativePane) (main.current.querySelector('input') || main.current.querySelector('button'))?.focus();
    function navigate(event) {
      if (event.target.closest('.ces-set')) return;
      if (nativePane && event.key==='Escape') {event.preventDefault();event.stopPropagation();dismiss();return;}
      if (event.target.closest('[role=slider]') && event.key!=='Tab') return;
      if (!['ArrowDown','ArrowUp','Tab'].includes(event.key)) return;
      const items = [...menu.querySelectorAll('button:not(:disabled),[role=slider]:not([aria-disabled=true]),input:not(:disabled)')].filter(el => el.checkVisibility());
      if (!items.length) return;
      const index = items.indexOf(document.activeElement);
      const direction = event.key==='ArrowUp' || (event.key==='Tab' && event.shiftKey) ? -1 : 1;
      event.preventDefault(); event.stopPropagation();
      items[index<0 ? (direction<0 ? items.length-1 : 0) : (index+direction+items.length)%items.length].focus();
    }
    menu.addEventListener('keydown',navigate,true);
    trigger?.addEventListener('keydown',navigate,true);
    return () => {menu.removeEventListener('keydown',navigate,true);trigger?.removeEventListener('keydown',navigate,true);};
  },[flat,nativePane]);
  if (!flat) return null;
  async function select(selection) {
    if (locked || data.pending) return;
    setProblem('');
    try {
      const result = await directory.select(selection);
      if (result && !result.ok) throw Error(result.error?.message || '模型选择失败');
    } catch(error) { if(reportFailure) reportFailure(error.message);else setProblem(error.message); }
  }
  const visualRows = visible.length + (multiProvider ? visibleGroups.length : 0);
  return h('section',{className:'prism-models','data-testid':'model-selector-panel','data-prism-has-slider':String(showSlider),ref:main},
    h('div',{className:'prism-model-heading',role:'status'},
      h('span',null,data.status==='loading'?'正在刷新模型列表…':'模型'),
      multiProvider && h('span',{className:'prism-model-heading-count'},visible.length+'/'+rows.length)),
    rows.length>4 && h('input',{className:'prism-model-search',type:'search','aria-label':'搜索模型或平台',placeholder:'搜索模型、平台或品牌…',value:filter,onChange:e=>setFilter(e.target.value)}),
    multiProvider && h('div',{className:'prism-provider-tabs',role:'tablist','aria-label':'按平台筛选模型'},
      h('button',{type:'button',role:'tab',className:'prism-provider-tab','aria-selected':effectiveGroup==='all','data-active':effectiveGroup==='all'?'1':'0',
        onClick:()=>setActiveGroup('all')},'全部',h('span',{className:'prism-provider-tab-count'},rows.length)),
      nonEmptyGroups.map(group => {
        const active = effectiveGroup === group.id;
        const hasCurrent = route?.provider === group.id;
        return h('button',{type:'button',role:'tab',key:group.id,className:'prism-provider-tab','aria-selected':active,'data-active':active?'1':'0',
          'data-has-current':hasCurrent?'1':'0',title:group.name,onClick:()=>setActiveGroup(group.id)},
          h('i',{className:'prism-provider-dot','data-tone':resolvePrismProviderTone(group),'aria-hidden':'true'}),
          h('span',null,shortPrismProviderName(group.name,group.id)),
          h('span',{className:'prism-provider-tab-count'},group.models.length));
      })),
    h('div',{className:'prism-model-body','data-effort-space':hasReasoning && prefs.slider ? 'slider' :
      hasReasoning && !nativePane && !selected?.model.reasoning ? 'native' : undefined,
      style:{'--prism-row-count':Math.max(1,visualRows)}},
      h('div',{className:'prism-model-rows',ref:rowsHost},visibleGroups.map(({group,models,mixedBrands,tone},sectionIdx) =>
        h('div',{className:'prism-model-group',key:group.id,'data-provider-id':group.id},
          multiProvider && h('div',{className:'prism-model-group-head','data-first':sectionIdx===0?'1':'0'},
            h('i',{className:'prism-provider-dot','data-tone':tone,'aria-hidden':'true'}),
            h('span',{className:'prism-model-group-name',title:group.name},group.name || group.id),
            h('span',{className:'prism-model-group-count'},models.length)),
          models.map(({model,brandInfo}) => {
            const active = group.id===route?.provider && model.id===route?.model;
            const effort = prismMenuEffort(route,group.id,model);
            const effortName = model.reasoning?.efforts.find(e=>e.id===effort)?.name;
            const customBadge = typeof model.badge?.text==='string' ? model.badge.text : null;
            const showBrandTag = mixedBrands && !customBadge && brandInfo.label;
            return h('button',{type:'button',className:'prism-model-row',role:'menuitemradio','aria-checked':active,'data-selected':String(active),
              'data-brand':brandInfo.brand,
              title:[model.name,brandInfo.label,group.name,typeof model.description==='string' && model.description].filter(Boolean).join(' · '),
              // DSH includes a pending write in "locked". Disabling the focused row would blur and dismiss the host menu.
              disabled:locked && !data.pending,'aria-disabled':locked || !!data.pending,key:JSON.stringify([group.id,model.id]),
              onClick:()=>{
                if(locked || data.pending)return;
                if(active)dismiss?.();
                else select({provider:group.id,model:model.id});
              }},
              h(PrismModelGlyph,{model,group,effort,active}),
              h('span',{className:'prism-model-row-text'},model.name),
              effortName && h('span',{className:'prism-model-tier','data-effort':effort},effortName),
              customBadge
                ? h('small',{className:'prism-model-badge'},customBadge)
                : showBrandTag && h('span',{className:'prism-model-brand-tag','data-brand':brandInfo.brand},brandInfo.label),
              active && h('span',{className:'prism-model-check','aria-hidden':'true'},'✓'));
          }))
      ),!visible.length && h('div',{className:'prism-model-empty',role:'status'},'没有匹配的模型')),
      showSlider && h(PrismReasoningRow,{key:targetRoute.provider+'/'+current.id,model:current,route:pendingHere?data.pending:targetRoute,
        locked:!pendingHere && (locked || !!data.pending),pending:pendingHere,
        preview:!selected,onSelect:effort=>select({provider:targetRoute.provider,model:current.id,reasoningEffort:effort})})),
    problem && !(nativePane && data.error) && h('div',{role:'alert',className:'prism-model-empty'},problem));
}
