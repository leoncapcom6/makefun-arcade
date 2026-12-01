// Waves: what each wave fields, when it trickles in, and when the arena is clear enough to
// call the wave done. A wave's roster is fixed at its start (so the same seed stages the same
// wave), its kinds dealt from a mix that tilts toward darts and weavers as the waves climb.

import { WAVE } from './config.js';
import { KIND_DART, KIND_MOTE, KIND_WEAVER, spawnEnemy } from './enemies.js';

/** The roster for a wave: 5 + 3n enemies, dealt mote-first early and dart/weaver-heavy later. */
export function waveRoster(wave, random) {
  const count = WAVE.baseCount + WAVE.perWave * wave;
  const dartShare = Math.min(0.35, 0.08 + wave * 0.03);
  const weaverShare = Math.min(0.25, wave * 0.025);
  const roster = [];
  for (let i = 0; i < count; i++) {
    const roll = random();
    if (roll < weaverShare) roster.push(KIND_WEAVER);
    else if (roll < weaverShare + dartShare) roster.push(KIND_DART);
    else roster.push(KIND_MOTE);
  }
  return roster;
}

export function startWave(state, wave, random) {
  state.wave = wave;
  state.spawnQueue = waveRoster(wave, random);
  state.spawnTimer = 0.4;
  state.waveState = 'spawning';
}

/** One fixed step of the wave clock. Returns 'cleared' the step the arena empties. */
export function updateWaves(state, dt, random) {
  if (state.waveState === 'breather') {
    state.breatherTimer -= dt;
    if (state.breatherTimer <= 0) startWave(state, state.wave + 1, random);
    return null;
  }
  if (state.waveState === 'spawning') {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.spawnQueue.length > 0) {
      spawnEnemy(state, state.spawnQueue.shift(), random);
      const interval = Math.max(WAVE.minInterval, WAVE.spawnInterval * WAVE.intervalScale ** (state.wave - 1));
      state.spawnTimer = interval * (0.7 + random() * 0.6);
    }
    if (state.spawnQueue.length === 0) state.waveState = 'fighting';
  }
  if (state.waveState === 'fighting' && state.enemies.length === 0) {
    state.score += WAVE.clearBonus * state.wave;
    state.waveState = 'breather';
    state.breatherTimer = WAVE.breather;
    return 'cleared';
  }
  return null;
}
