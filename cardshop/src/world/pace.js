// Automatic picture quality: watches how long frames really take and moves one step at a time.
// It waits, compares and remembers what was too slow, so it settles instead of flickering between two looks.
const STEPS = [['low', 0.6], ['low', 0.8], ['low', 1], ['medium', 0.85], ['medium', 1], ['high', 1]], START = 4;
const WINDOW = 45, SETTLE = 12, SLOW = 24, SMOOTH = 17.8, PATIENCE = 6;      // frames, frames, ms, ms, good windows in a row before trying more

export function createPace(apply) {
  let step = START, times = [], skip = 0, last = 0, good = 0, ceiling = STEPS.length - 1, climbed = false;
  const go = (n) => { const to = Math.max(0, Math.min(ceiling, n)); if (to === step) return false; step = to; apply(...STEPS[step]); times = []; skip = SETTLE; good = 0; return true; };
  return {
    auto: false, steps: STEPS, get step() { return step; },
    start() { step = Math.min(step, ceiling); times = []; skip = SETTLE; good = 0; last = 0; apply(...STEPS[step]); },
    tick(now) {
      const ms = now - last; last = now;
      if (ms > 1500 || ms <= 0) { times = []; return; }                        // another tab, a dialog, the first frame
      if (skip > 0) { skip--; return; }
      times.push(ms);
      if (times.length < WINDOW && !(times.length >= 8 && times.every((v) => v > 90))) return;
      const mid = [...times].sort((a, b) => a - b)[times.length >> 1]; times = [];
      if (mid > SLOW) {
        if (climbed) ceiling = step - 1;                                       // that step was tried and is too much for this machine
        climbed = false; go(step - (mid > 90 ? 3 : mid > 45 ? 2 : 1));
      } else if (mid < SMOOTH) { if (++good >= PATIENCE && step < ceiling) climbed = go(step + 1); else if (good >= PATIENCE) climbed = false; }
      else good = 0;
    },
  };
}
