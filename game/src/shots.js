// The screenshot scenes behind ?shot=title|combo|escalation|gameover. Each one plays the real
// rules forward from a fresh arena for a fixed number of steps, steered by a simple autopilot
// (aim at the nearest enemy and fire, hold a preferred distance from it, dodge the orbs it
// throws), so the frame is what a short game really looks like and the same seed always gives
// the same frame. The 'gameover' pilot stands still and never fires, so the starfall catches
// it, as a careless player is caught.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './main.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { resetGame, stepGame } from './main.js';

const COMBO_LIMIT_SECONDS = 60;
const ESCALATION_LIMIT_SECONDS = 180;
const GAMEOVER_LIMIT_SECONDS = 300;

/** The autopilot's preferred distance from its target: close for close kills, far to survive. */
const HOLD_CLOSE = 140;
const HOLD_SAFE = 280;

/** The nearest living enemy to the ship, or null when the arena is empty. */
function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return best === null ? null : { enemy: best, dist: bestDist };
}

/**
 * One step of input for the arena. `style` is 'safe' (hold range, stay alive), 'close' (hug
 * the enemy for double-pay kills), 'gather' (hold fire and let the wave build around the ship)
 * or 'idle' (stand still, never fire: the game-over scene).
 */
function autopilot(state, style) {
  const player = state.player;
  const input = { move: { x: 0, y: 0 }, aim: { x: player.x, y: player.y - 100 }, firing: false, dash: false };
  if (style === 'idle') return input;
  const found = nearestEnemy(state);
  let mx = 0;
  let my = 0;
  if (found !== null) {
    const { enemy, dist } = found;
    input.aim = { x: enemy.x, y: enemy.y };
    input.firing = style !== 'gather';
    const want = style === 'close' ? HOLD_CLOSE : HOLD_SAFE;
    const nx = (player.x - enemy.x) / (dist || 1);
    const ny = (player.y - enemy.y) / (dist || 1);
    if (dist < want - 40) {
      mx += nx;
      my += ny;
    } else if (dist > want + 60) {
      mx -= nx;
      my -= ny;
    }
    // Orbit slowly so the ship is never a still target.
    mx += -ny * 0.6;
    my += nx * 0.6;
    // Dash away when something is about to touch the ship.
    if (dist < 75 && player.dashCooldown <= 0) input.dash = true;
  } else {
    // Nothing to shoot at: drift to the middle and wait for the next wave.
    const cx = FIELD.width / 2 - player.x;
    const cy = FIELD.height / 2 - player.y;
    const d = Math.hypot(cx, cy);
    if (d > 60) {
      mx = cx / d;
      my = cy / d;
    }
  }
  // Dodge an orb that is close and closing in.
  for (const bullet of state.enemyBullets) {
    const dx = player.x - bullet.x;
    const dy = player.y - bullet.y;
    const d = Math.hypot(dx, dy);
    if (d < 140 && d > 0) {
      const closing = (dx * bullet.vx + dy * bullet.vy) / d;
      if (closing < 0) {
        mx += (dx / d) * 1.2;
        my += (dy / d) * 1.2;
      }
    }
  }
  // Keep off the walls.
  const margin = 90;
  if (player.x < margin) mx += 1;
  if (player.x > FIELD.width - margin) mx -= 1;
  if (player.y < margin) my += 1;
  if (player.y > FIELD.height - margin) my -= 1;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    input.move.x = mx / len;
    input.move.y = my / len;
  }
  return input;
}

function runSteps(game, style, limitSeconds, stopWhen) {
  const steps = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = stepGame(game, autopilot(game.state, style), STEP, null);
    if (events & EVENT_OVER) return 'over';
    if (stopWhen !== undefined && stopWhen(game.state)) return 'stop';
  }
  return 'limit';
}

/**
 * Set `game` to the named scene (title, combo, escalation or gameover; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, game) {
  resetGame(game);
  if (name === 'combo') {
    runSteps(game, 'close', COMBO_LIMIT_SECONDS, (state) => state.combo >= 10 && state.score > 800 && state.enemies.length >= 3);
    const over = game.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: game.state.score };
  }
  if (name === 'escalation') {
    // Fight through to a later wave first, so the frame reads as escalation (a higher wave
    // number with a bigger, faster mix), then let that wave build around the ship and open
    // fire into the crowd: the frame is busiest a moment after the shooting starts. If the
    // ship is caught on the way up, fall back to gathering a crowd in wave 1.
    resetGame(game);
    const climb = runSteps(game, 'safe', 240, (state) => state.wave >= 4);
    if (climb === 'over' || game.state.wave < 4) {
      for (const crowd of [10, 8, 6]) {
        resetGame(game);
        const outcome = runSteps(game, 'gather', ESCALATION_LIMIT_SECONDS, (state) => state.enemies.length >= crowd);
        if (outcome !== 'over') break;
      }
    } else {
      runSteps(game, 'gather', ESCALATION_LIMIT_SECONDS, (state) => state.enemies.length >= 10);
    }
    if (game.state.lives > 0) runSteps(game, 'safe', 1.5);
    const over = game.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: game.state.score };
  }
  if (name === 'gameover') {
    runSteps(game, 'idle', GAMEOVER_LIMIT_SECONDS);
    return { screen: SCREEN_OVER, best: game.state.score };
  }
  // Cover: let the first wave gather, then fight it for a couple of seconds — the frame shows
  // the ship, its bullets, several enemies and a live HUD.
  runSteps(game, 'gather', 4);
  if (game.state.lives > 0) runSteps(game, 'safe', 1.5);
  return { screen: SCREEN_PLAY, best: game.state.score };
}
