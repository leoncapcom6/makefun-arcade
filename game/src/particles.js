// Particles and floating score text: sparks when something pops, a thrust trail behind the
// ship, and the points a kill paid, floating up where it happened. Pure state in, no drawing:
// the renderer reads state.particles and state.texts. Everything here is driven by the game's
// seeded random, so a staged shot paints the same sparks every time.

export function spawnBurst(state, x, y, color, count, speed, random) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const v = speed * (0.3 + random() * 0.7);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: 0.4 + random() * 0.4,
      maxLife: 0.8,
      size: 2 + random() * 3,
      color,
      dead: false,
    });
  }
}

export function spawnText(state, x, y, value, color) {
  // Keep the text inside the arena: a kill near an edge would push it off-screen.
  state.texts.push({ x: Math.min(Math.max(90, x), 1190), y: Math.max(110, y), value, color, life: 1.0, dead: false });
}

/** One fixed step: sparks fly and fade, score text rises and fades. */
export function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - 3 * dt);
    p.vy *= Math.max(0, 1 - 3 * dt);
    p.life -= dt;
    if (p.life <= 0) p.dead = true;
  }
  state.particles = state.particles.filter((p) => !p.dead);
  for (const t of state.texts) {
    t.y -= 42 * dt;
    t.life -= dt;
    if (t.life <= 0) t.dead = true;
  }
  state.texts = state.texts.filter((t) => !t.dead);
}
