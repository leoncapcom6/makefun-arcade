// The enemies: three kinds with one job each. A mote drifts at the ship and pays little, a
// dart lunges in fast and pays more, a weaver keeps its distance and fires slow orbs. They
// spawn at the arena's edges, steer toward the ship, and keep a little room from each other so
// the pack reads as a pack, not a stack. No drawing and no scoring in here: this module moves
// things and reports what they did.

import { BULLET, ENEMY, FIELD } from './config.js';

export const KIND_MOTE = 'mote';
export const KIND_DART = 'dart';
export const KIND_WEAVER = 'weaver';

export function spawnEnemy(state, kind, random) {
  const def = ENEMY[kind];
  const side = Math.floor(random() * 4);
  let x;
  let y;
  if (side === 0) {
    x = 30 + random() * (FIELD.width - 60);
    y = 30;
  } else if (side === 1) {
    x = 30 + random() * (FIELD.width - 60);
    y = FIELD.height - 30;
  } else if (side === 2) {
    x = 30;
    y = 30 + random() * (FIELD.height - 60);
  } else {
    x = FIELD.width - 30;
    y = 30 + random() * (FIELD.height - 60);
  }
  const enemy = {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: def.hp,
    radius: def.radius,
    score: def.score,
    speed: def.speed * (0.9 + random() * 0.2),
    shootTimer: def.shootInterval === undefined ? 0 : def.shootInterval * (0.5 + random()),
    lungeTimer: 1 + random() * 2,
    lunging: false,
    wobble: random() * Math.PI * 2,
    dead: false,
  };
  state.enemies.push(enemy);
  return enemy;
}

/** One fixed step of every enemy: steer, separate, and let weavers shoot. */
export function updateEnemies(state, dt, random) {
  const player = state.player;
  for (const enemy of state.enemies) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    enemy.wobble += dt * 2;

    if (enemy.kind === KIND_DART) {
      // A dart cruises, then telegraphs and lunges straight at the ship.
      enemy.lungeTimer -= dt;
      if (enemy.lungeTimer <= 0 && !enemy.lunging) {
        enemy.lunging = true;
        enemy.lungeTimer = 0.55;
      }
      if (enemy.lunging) {
        enemy.vx = nx * enemy.speed * 2.1;
        enemy.vy = ny * enemy.speed * 2.1;
        if (enemy.lungeTimer <= 0) {
          enemy.lunging = false;
          enemy.lungeTimer = 1.4 + random() * 1.6;
        }
      } else {
        enemy.vx += (nx * enemy.speed * 0.6 - enemy.vx) * Math.min(1, 3 * dt);
        enemy.vy += (ny * enemy.speed * 0.6 - enemy.vy) * Math.min(1, 3 * dt);
      }
    } else if (enemy.kind === KIND_WEAVER) {
      // A weaver holds a ring around the ship and fires orbs when it has a line on it.
      const want = 260;
      const toward = dist > want + 40 ? 1 : dist < want - 40 ? -0.7 : 0;
      const strafe = Math.sin(enemy.wobble) * 0.7;
      enemy.vx += (nx * toward * enemy.speed + -ny * strafe * enemy.speed - enemy.vx) * Math.min(1, 2.5 * dt);
      enemy.vy += (ny * toward * enemy.speed + nx * strafe * enemy.speed - enemy.vy) * Math.min(1, 2.5 * dt);
      enemy.shootTimer -= dt;
      if (enemy.shootTimer <= 0 && dist < 560) {
        state.enemyBullets.push({
          x: enemy.x,
          y: enemy.y,
          vx: nx * ENEMY.weaver.bulletSpeed,
          vy: ny * ENEMY.weaver.bulletSpeed,
          radius: BULLET.enemyRadius,
          life: BULLET.life,
          dead: false,
        });
        enemy.shootTimer = ENEMY.weaver.shootInterval * (0.9 + random() * 0.3);
      }
    } else {
      // A mote just drifts at the ship, wobbling so its path is readable.
      const wob = Math.sin(enemy.wobble) * 0.35;
      enemy.vx += (nx * enemy.speed + -ny * wob * enemy.speed - enemy.vx) * Math.min(1, 2 * dt);
      enemy.vy += (ny * enemy.speed + nx * wob * enemy.speed - enemy.vy) * Math.min(1, 2 * dt);
    }

    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    enemy.x = Math.min(FIELD.width - enemy.radius, Math.max(enemy.radius, enemy.x));
    enemy.y = Math.min(FIELD.height - enemy.radius, Math.max(enemy.radius, enemy.y));
  }

  // Keep the pack readable: push overlapping enemies apart.
  for (let i = 0; i < state.enemies.length; i++) {
    for (let j = i + 1; j < state.enemies.length; j++) {
      const a = state.enemies[i];
      const b = state.enemies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = a.radius + b.radius;
      if (dist > 0 && dist < min) {
        const push = ((min - dist) / 2 / dist) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
  state.enemies = state.enemies.filter((e) => !e.dead);
}

/** Advance the weavers' orbs; one past the arena edge or out of life is dropped. */
export function updateEnemyBullets(state, dt) {
  for (const bullet of state.enemyBullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
      bullet.dead = true;
    }
  }
  state.enemyBullets = state.enemyBullets.filter((b) => !b.dead);
}
