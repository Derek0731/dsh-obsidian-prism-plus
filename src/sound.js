// Agent completion & attention chime for Obsidian-Prism4DSH, added 2026-12-06. GPL-3.0-only. See NOTICE.

let prismAudioCtx = null;
let prismAudioUnlockBound = false;
let prismLastChimeAt = 0;

function getPrismAudioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!prismAudioCtx || prismAudioCtx.state === 'closed') {
    prismAudioCtx = new Ctor();
  }
  return prismAudioCtx;
}

function bindPrismAudioUnlock() {
  if (prismAudioUnlockBound) return;
  prismAudioUnlockBound = true;
  const unlock = () => {
    try {
      const ctx = getPrismAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {}
  };
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

function playPrismChime(kind = 'done', { force = false } = {}) {
  if (!force && !prefs.soundEnabled) return false;
  const vol = Math.max(0, Math.min(100, Number(prefs.soundVolume ?? 100))) / 100;
  if (vol <= 0.001) return false;
  const nowMs = performance.now();
  if (!force && nowMs - prismLastChimeAt < 1200) return false;
  prismLastChimeAt = nowMs;

  const ctx = getPrismAudioContext();
  if (!ctx) return false;

  const trigger = () => {
    try {
      const t0 = ctx.currentTime + 0.01;
      const master = ctx.createGain();
      master.gain.setValueAtTime(vol * 0.28, t0);
      master.connect(ctx.destination);

      // Crystalline warm two-note chime (done: rising fifth E5 -> B5; attention: gentle G5 -> D5)
      const notes = kind === 'attention'
        ? [
            { freq: 659.25, overtone: 1318.5, start: 0, dur: 0.24, gain: 0.85 },
            { freq: 523.25, overtone: 1046.5, start: 0.13, dur: 0.34, gain: 0.72 },
          ]
        : [
            { freq: 659.25, overtone: 1318.5, start: 0, dur: 0.28, gain: 0.85 },
            { freq: 987.77, overtone: 1975.5, start: 0.11, dur: 0.48, gain: 0.95 },
          ];

      for (const n of notes) {
        const start = t0 + n.start;
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const env = ctx.createGain();
        const hEnv = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, start);
        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(n.overtone, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(n.gain, start + 0.014);
        env.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

        hEnv.gain.setValueAtTime(0.0001, start);
        hEnv.gain.exponentialRampToValueAtTime(n.gain * 0.16, start + 0.01);
        hEnv.gain.exponentialRampToValueAtTime(0.0001, start + n.dur * 0.65);

        osc.connect(env);
        harmonic.connect(hEnv);
        env.connect(master);
        hEnv.connect(master);

        osc.start(start);
        harmonic.start(start);
        osc.stop(start + n.dur + 0.03);
        harmonic.stop(start + n.dur + 0.03);
      }
      window.dispatchEvent(new CustomEvent('dsh-obsidian-prism:chime', { detail: { kind, volume: vol } }));
    } catch {}
  };

  if (ctx.state === 'suspended') {
    ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
  return true;
}

function PrismSoundMonitor({ sessionId, running, hasError, root }) {
  const prevRef = React.useRef({ sessionId, running, hasError, hadPrompt: false });

  React.useEffect(() => {
    bindPrismAudioUnlock();
  }, []);

  React.useEffect(() => {
    const prev = prevRef.current;
    const sameSession = prev.sessionId === sessionId;
    if (sameSession) {
      if (prev.running && !running) {
        playPrismChime(hasError ? 'attention' : 'done');
      } else if (!prev.hasError && hasError && !running) {
        playPrismChime('attention');
      }
    }
    prevRef.current = { ...prev, sessionId, running, hasError };
  }, [sessionId, running, hasError]);

  // Also chime softly when a permission / user-action prompt card appears while a task is waiting on the user
  React.useEffect(() => {
    if (!root) return;
    const checkPrompt = () => {
      const hasActionCard = Boolean(root.querySelector('[data-slot="conversation.input.confirm"] button, [data-action-card] button'));
      if (hasActionCard && !prevRef.current.hadPrompt && running) {
        playPrismChime('attention');
      }
      prevRef.current.hadPrompt = hasActionCard;
    };
    const observer = new MutationObserver(checkPrompt);
    observer.observe(root, { childList: true, subtree: true });
    checkPrompt();
    return () => observer.disconnect();
  }, [root, running]);

  return null;
}
