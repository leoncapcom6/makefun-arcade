// STARFALL ARENA — boot and the one loop. The arena state lives here: the ship, the bullets,
// the enemies, the wave clock, the score and the combo. stepGame() advances one fixed 1/60 s
// step from a plain input ({move, aim, firing, dash}) and returns what happened as bit flags,
// so the screenshot scenes can drive the real rules from a seed with no browser input at all.
//
// ?seed=N fixes the starfall pattern. ?shot=title|combo|escalation|gameover (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, COMBO, ENEMY, FIELD, LIVES, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createPlayer, resetPlayer, updateBullets, updatePlayer } from './player.js';
import { updateEnemies, updateEnemyBullets } from './enemies.js';
import { startWave, updateWaves } from './waves.js';
import { spawnBurst, spawnText, updateParticles } from './particles.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

export function createGame(seed) {
  const random = createRandom(seed);
  const state = {
    time: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    lives: LIVES,
    wave: 0,
    waveState: 'idle',
    spawnQueue: [],
    spawnTimer: 0,
    breatherTimer: 0,
    player: createPlayer(),
    bullets: [],
    enemyBullets: [],
    enemies: [],
    particles: [],
    texts: [],
    kills: 0,
    closeKills: 0,
    shotsFired: 0,
  };
  return { state, random };
}

export function resetGame(game) {
  const { state } = game;
  state.time = 0;
  state.score = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.multiplier = 1;
  state.lives = LIVES;
  state.wave = 0;
  state.waveState = 'idle';
  state.spawnQueue = [];
  state.spawnTimer = 0;
  state.breatherTimer = 0;
  resetPlayer(state.player);
  state.bullets = [];
  state.enemyBullets = [];
  state.enemies = [];
  state.particles = [];
  state.texts = [];
  state.kills = 0;
  state.closeKills = 0;
  state.shotsFired = 0;
  startWave(state, 1, game.random);
}

function killEnemy(game, enemy, sfx) {
  const { state, random } = game;
  const player = state.player;
  const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
  const close = dist <= COMBO.closeDistance;
  state.combo += 1;
  state.comboTimer = COMBO.window;
  state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.perMultiplier));
  let points = enemy.score * state.multiplier;
  if (close) {
    points *= 2;
    state.closeKills += 1;
  }
  state.score += points;
  state.kills += 1;
  spawnBurst(state, enemy.x, enemy.y, ENEMY[enemy.kind].color, 16, 260, random);
  spawnText(state, enemy.x, enemy.y - 10, close ? `+${points} CLOSE!` : `+${points}`, close ? '#ffd94a' : '#eaf6ff');
  if (sfx !== null) sfx.explosion();
}

function hitPlayer(game, sfx) {
  const { state, random } = game;
  const player = state.player;
  state.lives -= 1;
  state.combo = 0;
  state.comboTimer = 0;
  state.multiplier = 1;
  player.invulnerable = PLAYER.invulnerable;
  spawnBurst(state, player.x, player.y, '#35f2ff', 26, 340, random);
  spawnBurst(state, player.x, player.y, '#ff3b5c', 14, 220, random);
  if (sfx !== null) sfx.hit();
  if (state.lives <= 0) return EVENT_OVER;
  // A hit clears the space around the ship so the next second is survivable.
  state.enemyBullets = state.enemyBullets.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) > 180);
  return 0;
}

/**
 * One fixed step of the whole arena. `input` is {move: {x, y}, aim: {x, y}, firing, dash}.
 * `sfx` is the sound sink or null (the screenshot scenes are silent). Returns EVENT_* flags.
 */
export function stepGame(game, input, dt, sfx) {
  const { state, random } = game;
  const player = state.player;
  let events = 0;
  state.time += dt;

  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      state.multiplier = 1;
    }
  }

  const dashed = updatePlayer(player, input.move, input.aim, input.firing, input.dash, dt, state);
  if (dashed) {
    spawnBurst(state, player.x, player.y, '#35f2ff', 10, 160, random);
    if (sfx !== null) sfx.dash();
  }
  updateBullets(state, dt);
  updateEnemies(state, dt, random);
  updateEnemyBullets(state, dt);
  const waveEvent = updateWaves(state, dt, random);
  if (waveEvent === 'cleared') {
    events |= EVENT_WAVE_CLEAR;
    spawnText(state, FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${100 * state.wave}`, '#ffd94a');
    if (sfx !== null) sfx.waveClear();
  }

  // Player bolts vs enemies.
  for (const bullet of state.bullets) {
    if (bullet.dead) continue;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.x - bullet.x;
      const dy = enemy.y - bullet.y;
      const r = enemy.radius + bullet.radius;
      if (dx * dx + dy * dy <= r * r) {
        bullet.dead = true;
        enemy.hp -= 1;
        spawnBurst(state, bullet.x, bullet.y, '#ffe95e', 4, 140, random);
        if (enemy.hp <= 0) {
          enemy.dead = true;
          killEnemy(game, enemy, sfx);
          events |= EVENT_KILL;
        }
        break;
      }
    }
  }
  state.bullets = state.bullets.filter((b) => !b.dead);
  state.enemies = state.enemies.filter((e) => !e.dead);

  // Enemies and orbs vs the ship (not while it is invulnerable or dashing through).
  if (player.invulnerable <= 0) {
    for (const enemy of state.enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const r = enemy.radius + PLAYER.radius - 4;
      if (dx * dx + dy * dy <= r * r) {
        enemy.dead = true;
        killEnemy(game, enemy, null);
        events |= EVENT_KILL;
        events |= EVENT_HIT | hitPlayer(game, sfx);
        break;
      }
    }
    if (!(events & EVENT_OVER)) {
      for (const bullet of state.enemyBullets) {
        if (bullet.dead) continue;
        const dx = bullet.x - player.x;
        const dy = bullet.y - player.y;
        const r = bullet.radius + PLAYER.radius - 4;
        if (dx * dx + dy * dy <= r * r) {
          bullet.dead = true;
          events |= EVENT_HIT | hitPlayer(game, sfx);
          break;
        }
      }
    }
  }
  state.enemyBullets = state.enemyBullets.filter((b) => !b.dead);
  state.enemies = state.enemies.filter((e) => !e.dead);

  updateParticles(state, dt);
  return events;
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

async function runShot(name) {
  const { stageShot } = await import('./shots.js');
  const scene = stageShot(name, game);
  // For the screenshot driver to verify what it is about to capture.
  window.__shotState = {
    score: game.state.score,
    wave: game.state.wave,
    lives: game.state.lives,
    combo: game.state.combo,
    enemies: game.state.enemies.length,
    kills: game.state.kills,
    screen: scene.screen,
  };
  let painted = 0;
  function paint() {
    renderer.draw(game.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toField(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetGame(game);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce(`Playing. Wave 1. ${LIVES} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (game.state.score > best) {
      best = game.state.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Final score ${game.state.score}. Best ${best}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_PAUSED)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const events = stepGame(game, {
      move: input.move(),
      aim: input.aim,
      firing: input.isFiring(),
      dash: Boolean(actions & ACTION_DASH),
    }, STEP, audio);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(game.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${game.state.lives} lives left.`);
    else if (events & EVENT_WAVE_CLEAR) announce(`Wave ${game.state.wave} clear.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One take per frame: the dash flag belongs to the step, not to the screen switch.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(game.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the starfall continue unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starfall Arena. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) void runShot(shot);
else runGame();
