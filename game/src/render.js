// Drawing only: the arena's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop colour.
// Neon shapes with a glow, canvas text for the HUD and the panels. The nearest enemy wears a
// pulsing red ring, so the eye always knows what to fear first.

import { ENEMY, FIELD, FONT, LIVES, PALETTE, PLAYER } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

const STARS = (() => {
  const random = createRandom(20261202);
  const stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.6 + random() * 1.6, tw: random() * Math.PI * 2 });
  }
  return stars;
})();

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackground(state) {
    context.fillStyle = PALETTE.space;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.star;
    for (const star of STARS) {
      const alpha = 0.35 + 0.3 * Math.sin(state.time * 1.5 + star.tw);
      context.globalAlpha = Math.max(0.1, alpha);
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) {
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
    }
    for (let y = 80; y < FIELD.height; y += 80) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(2, 2, FIELD.width - 4, FIELD.height - 4);
  }

  function drawShip(x, y, angle, radius, color, glow) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.shadowColor = color;
    context.shadowBlur = glow ? 18 : 0;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(radius + 6, 0);
    context.lineTo(-radius * 0.8, radius * 0.75);
    context.lineTo(-radius * 0.4, 0);
    context.lineTo(-radius * 0.8, -radius * 0.75);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(radius * 0.25, 0, radius * 0.32, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawEnemies(state) {
    const player = state.player;
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of state.enemies) {
      const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }
    for (const enemy of state.enemies) {
      const def = ENEMY[enemy.kind];
      context.save();
      context.translate(enemy.x, enemy.y);
      context.shadowColor = def.color;
      context.shadowBlur = 14;
      context.fillStyle = def.color;
      if (enemy.kind === 'mote') {
        // Spiked orb: eight points around a bright core.
        context.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + enemy.wobble;
          const r = i % 2 === 0 ? enemy.radius + 6 : enemy.radius - 3;
          if (i === 0) context.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        context.closePath();
        context.fill();
      } else if (enemy.kind === 'dart') {
        context.rotate(Math.atan2(player.y - enemy.y, player.x - enemy.x));
        context.beginPath();
        context.moveTo(enemy.radius + 8, 0);
        context.lineTo(-enemy.radius, enemy.radius * 0.8);
        context.lineTo(-enemy.radius * 0.4, 0);
        context.lineTo(-enemy.radius, -enemy.radius * 0.8);
        context.closePath();
        context.fill();
      } else {
        // Weaver: a hex ring with a pulsing core.
        context.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + enemy.wobble * 0.5;
          if (i === 0) context.moveTo(Math.cos(a) * enemy.radius, Math.sin(a) * enemy.radius);
          else context.lineTo(Math.cos(a) * enemy.radius, Math.sin(a) * enemy.radius);
        }
        context.closePath();
        context.fill();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(0, 0, enemy.radius * 0.3, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
      // Health pips for the tough ones.
      if (enemy.hp > 1) {
        context.fillStyle = '#ffffff';
        for (let i = 0; i < enemy.hp; i++) {
          context.fillRect(enemy.x - enemy.hp * 4 + i * 8, enemy.y - enemy.radius - 12, 6, 3);
        }
      }
      if (enemy === nearest) {
        // The nearest threat wears a pulsing red ring: the eye goes there first.
        const pulse = 3 + Math.sin(state.time * 8) * 1.5;
        context.strokeStyle = PALETTE.danger;
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(enemy.x, enemy.y, enemy.radius + 10 + pulse, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawBullets(state) {
    context.save();
    context.shadowColor = PALETTE.bullet;
    context.shadowBlur = 10;
    context.fillStyle = PALETTE.bullet;
    for (const bullet of state.bullets) {
      context.beginPath();
      context.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.shadowColor = PALETTE.enemyBullet;
    context.fillStyle = PALETTE.enemyBullet;
    for (const bullet of state.enemyBullets) {
      context.beginPath();
      context.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    context.textAlign = 'center';
    for (const t of state.texts) {
      context.globalAlpha = Math.max(0, Math.min(1, t.life));
      text(t.value, t.x, t.y, 22, t.color, 'center', 'bold');
    }
    context.globalAlpha = 1;
  }

  function drawPlayer(state) {
    const player = state.player;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    // Thrust flame behind the ship while it steers.
    if (player.thrust > 0) {
      context.save();
      context.translate(player.x, player.y);
      context.rotate(player.angle);
      context.fillStyle = '#ff9a3d';
      context.beginPath();
      context.moveTo(-PLAYER.radius * 0.8, 0);
      context.lineTo(-PLAYER.radius * 1.7, 6);
      context.lineTo(-PLAYER.radius * 1.7, -6);
      context.closePath();
      context.fill();
      context.restore();
    }
    drawShip(player.x, player.y, player.angle, PLAYER.radius, PALETTE.player, true);
    // Dash cooldown: a thin ring under the ship, full when the dash is ready.
    if (player.dashCooldown > 0) {
      const frac = 1 - player.dashCooldown / PLAYER.dashCooldown;
      context.strokeStyle = PALETTE.muted;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius + 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), FIELD.width / 2, 18, 34, PALETTE.text, 'center', 'bold');
    text(waveLabel(state.wave), 24, 20, 26, PALETTE.text, 'left', 'bold');
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 14, 22, 24, PALETTE.text, 'right', 'bold');
    for (let life = 0; life < LIVES; life += 1) {
      if (life < state.lives) {
        drawShip(firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2, 34, -Math.PI / 2, 9, PALETTE.player, false);
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2, 34, 8, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Combo: the multiplier and its draining window, under the score.
    if (state.combo > 1) {
      const mult = state.multiplier;
      const color = mult >= 4 ? PALETTE.gold : PALETTE.player;
      text(`COMBO x${mult}  (${state.combo} KILLS)`, FIELD.width / 2, 58, 24, color, 'center', 'bold');
      const barWidth = 180;
      context.fillStyle = PALETTE.panelEdge;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 88, barWidth, 6);
      context.fillStyle = color;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 88, barWidth * Math.max(0, state.comboTimer / 3), 6);
    }
    // Wave breather: the next wave, counted down in the middle of the arena.
    if (state.waveState === 'breather' && state.lives > 0) {
      text(`WAVE ${state.wave + 1} INCOMING`, FIELD.width / 2, FIELD.height / 2 - 90, 30, PALETTE.gold, 'center', 'bold');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 52, accent ?? PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.gold, 'center', 'bold');
  }

  const TITLE_LINES = [
    'WASD to fly. Mouse to aim. Hold click to fire.',
    'Shift or Space to dash through danger. R restarts instantly.',
    'Kills chain a combo — and a kill up close pays DOUBLE.',
    'Motes drift, darts lunge, weavers shoot back. Survive the waves.',
    '',
  ];
  const PAUSED_LINES = ['The starfall waits for you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, the ships and bullets, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(state);
    drawParticles(state);
    drawBullets(state);
    drawEnemies(state);
    if (screen !== SCREEN_TITLE) drawPlayer(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('STARFALL ARENA', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `Waves cleared: ${Math.max(0, state.wave - 1)}  ·  Kills: ${state.kills}  ·  Close kills: ${state.closeKills}`;
      drawPanel('GAME OVER', OVER_LINES, 'Press R to fly again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * scaleX;
    const py = (clientY - rect.top) * scaleY;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  } };
}
