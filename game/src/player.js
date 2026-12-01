// The player's ship: acceleration steering, the dash with its i-frames, and the bolt gun.
// Bullets live in the arena state (state.bullets) so the step function and the renderer share
// them; this module only moves the ship and fires. No drawing and no browser in here.

import { FIELD, PLAYER } from './config.js';

export function createPlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fireTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    invulnerable: 0,
    thrust: 0,
  };
}

export function resetPlayer(player) {
  const fresh = createPlayer();
  Object.assign(player, fresh);
}

/**
 * One fixed step of the ship. `move` is a normalised {x, y} steering vector, `aim` the mouse in
 * playfield coordinates, `firing` whether the trigger is held, `dash` a fresh dash press.
 * Returns true when a dash started this step (for the sound and the particles).
 */
export function updatePlayer(player, move, aim, firing, dash, dt, state) {
  const dx = aim.x - player.x;
  const dy = aim.y - player.y;
  if (dx !== 0 || dy !== 0) player.angle = Math.atan2(dy, dx);

  if (player.dashCooldown > 0) player.dashCooldown -= dt;
  if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

  let dashed = false;
  if (dash && player.dashCooldown <= 0 && player.dashTimer <= 0) {
    const mx = move.x !== 0 || move.y !== 0 ? move : { x: Math.cos(player.angle), y: Math.sin(player.angle) };
    player.dashX = mx.x;
    player.dashY = mx.y;
    player.dashTimer = PLAYER.dashTime;
    player.dashCooldown = PLAYER.dashCooldown;
    player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.2);
    dashed = true;
  }

  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    player.vx = player.dashX * PLAYER.dashSpeed;
    player.vy = player.dashY * PLAYER.dashSpeed;
  } else {
    player.vx += move.x * PLAYER.accel * dt;
    player.vy += move.y * PLAYER.accel * dt;
    const drag = Math.max(0, 1 - PLAYER.drag * dt);
    player.vx *= drag;
    player.vy *= drag;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.maxSpeed) {
      player.vx = (player.vx / speed) * PLAYER.maxSpeed;
      player.vy = (player.vy / speed) * PLAYER.maxSpeed;
    }
  }

  player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + player.vx * dt));
  player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + player.vy * dt));
  player.thrust = Math.hypot(move.x, move.y) > 0 ? 1 : 0;

  player.fireTimer -= dt;
  if (firing && player.fireTimer <= 0) {
    fireBolt(state, player);
    player.fireTimer = PLAYER.fireInterval;
  }
  return dashed;
}

/** One bolt from the ship's nose toward where it aims. */
export function fireBolt(state, player) {
  const nose = PLAYER.radius + 6;
  state.bullets.push({
    x: player.x + Math.cos(player.angle) * nose,
    y: player.y + Math.sin(player.angle) * nose,
    vx: Math.cos(player.angle) * PLAYER.bulletSpeed,
    vy: Math.sin(player.angle) * PLAYER.bulletSpeed,
    radius: PLAYER.bulletRadius,
    life: 1.2,
    dead: false,
  });
  state.shotsFired += 1;
}

/** Advance the player's bolts; a bolt past the arena edge or out of life is dropped. */
export function updateBullets(state, dt) {
  for (const bullet of state.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
      bullet.dead = true;
    }
  }
  state.bullets = state.bullets.filter((b) => !b.dead);
}
