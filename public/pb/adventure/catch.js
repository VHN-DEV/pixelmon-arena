// Catching a wild Pokémon in an adventure battle (docs/ADVENTURE.md "Catching"), as close to the main games as a real-time
// battle allows: the battle pauses, the ball flies, the Pokémon is drawn in, the ball drops and shakes up to three times, then
// "Gotcha!" or it breaks free and the battle goes on. The server rolls it (server/adventure.mjs advCatch, the games' formula
// in web/adventure/data.js). Draw-only over the battle: its own canvas on top of the battle's, the only touch on the battle is
// the wild Pokémon's alpha while it is in the ball (put back after; nothing it decides reads alpha).

import { catchSound, playSfx, areaJingle } from '../shared/audio.js';

const BALL_COLORS = {
  pokeball: ['#e8341c', '#f4f4f6'],
  greatball: ['#3a6ae8', '#f4f4f6', '#e8341c'],
  ultraball: ['#2a2a33', '#f4f4f6', '#f3c63a'],
  masterball: ['#8a3ad0', '#f4f4f6', '#f05aa0'],
  premierball: ['#f4f4f6', '#f4f4f6', '#e8341c'],
  netball: ['#2fb8c8', '#f4f4f6'],
  diveball: ['#3a8ae8', '#f4f4f6', '#9ad0ff'],
  duskball: ['#2a3a2a', '#f4f4f6', '#f08030'],
  quickball: ['#4a9ae8', '#f3c63a'],
  timerball: ['#f4f4f6', '#f4f4f6', '#e8341c'],
  repeatball: ['#f3c63a', '#e8341c'],
};

/** A ball at (x, y) with its shadow, radius and rotation in canvas units; open (0 to 1) lifts and tilts the top half. */
function drawBall(ctx, x, y, radius, rotation, ballId, open = 0) {
  const [top, bottom, band] = BALL_COLORS[ballId] || BALL_COLORS.pokeball;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.arc(radius * 0.12, radius * 0.12, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bottom;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -open * radius * 0.8);
  ctx.rotate(-open * 0.6);
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(0, 0, radius, Math.PI, 0);
  ctx.fill();
  if (band) {
    ctx.fillStyle = band;
    ctx.fillRect(-radius * 0.75, -radius * 0.62, radius * 0.4, radius * 0.3);
    ctx.fillRect(radius * 0.35, -radius * 0.62, radius * 0.4, radius * 0.3);
  }
  ctx.restore();
  ctx.lineWidth = radius * 0.14;
  ctx.strokeStyle = '#15151b';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.lineTo(radius, 0);
  ctx.stroke();
  ctx.fillStyle = '#15151b';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f4f6';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// throwBall({ canvas: the battle canvas, b: the battle, foe: the wild fighter, W: the drawn picture's width (1920), ball: item id,
//   name: the Pokémon's name, ask: () => Promise<{ shakes, caught }> }) -> Promise<{ shakes, caught }>
export function throwBall({ canvas, b, foe, W = 1920, ball = 'pokeball', name = 'It', ask, redraw = () => {}, side = 0 }) {
  const rect = canvas.getBoundingClientRect(),
    scale = rect.width / W;
  // an overlay canvas over the battle's, at up to 2 device pixels per CSS pixel; scale: CSS pixels per battle pixel
  const overlay = document.createElement('canvas'),
    dpr = Math.min(2, devicePixelRatio || 1);
  overlay.className = 'hl-throw'; // (web/app.js: the battle's end takes it away)
  overlay.width = Math.round(rect.width * dpr);
  overlay.height = Math.round(rect.height * dpr);
  Object.assign(overlay.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    zIndex: 2000,
    pointerEvents: 'none',
  });
  document.body.append(overlay);
  const ctx = overlay.getContext('2d');
  ctx.scale(dpr, dpr);
  // where the ball goes: the foe's middle (tx, ty) and the ground under it (groundY), in CSS pixels
  const zoom = b.viewCam?.().z || b.cam.z || 4,
    foeAt = b.toScreen(foe.x, foe.y - (foe.z || 0)),
    tx = foeAt.x * scale,
    ty = (foeAt.y - (foe.bodyH || 30) * 0.5 * zoom) * scale,
    groundY = foeAt.y * scale;
  // thrown by the player's own trainer standing in the arena (Sondre 2026-11-30: "should be thrown by the actual trainer"), from
  // the hand at about chest height; the corner of the screen if the trainer can't be found
  const myTeam = (b.teams || []).find((team) => (team.side ?? 0) === side && team.tr),
    handAt = myTeam ? b.toScreen(myTeam.tr.x, myTeam.tr.y - 22) : null;
  const sx = handAt ? handAt.x * scale : rect.width * 0.12,
    sy = handAt ? handAt.y * scale : rect.height * 0.92,
    ballRadius = Math.max(10, 13 * zoom * scale),
    foeAlpha = foe.alpha ?? 1;
  const arcHeight = Math.min(rect.height * 0.35, Math.max(rect.height * 0.12, Math.hypot(tx - sx, ty - sy) * 0.45));
  // the phases in order: fly, draw (it is pulled in), drop, wait (for the server's roll), shake, then caught or free;
  // tick counts the frames of the current phase
  let tick = 0,
    phase = 'fly',
    result = null,
    asked = false,
    shake = 0,
    done = null,
    sparks = [];
  // big outlined white text, centred across the battle at height y
  const drawCaption = (message, y) => {
    ctx.font = `900 ${Math.round(46 * scale * 1.6)}px Nunito, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#0b0a15';
    ctx.strokeText(message, rect.width / 2, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(message, rect.width / 2, y);
  };
  return new Promise((resolve) => {
    done = resolve;
    const step = () => {
      tick++;
      ctx.clearRect(0, 0, rect.width, rect.height);
      if (phase === 'fly') {
        // an arc to the Pokémon, spinning
        if (tick === 1)
          try {
            playSfx('e18_whoosh', 0.5);
          } catch {}
        const progress = Math.min(1, tick / 34),
          x = sx + (tx - sx) * progress,
          y = sy + (ty - sy) * progress - Math.sin(progress * Math.PI) * arcHeight;
        drawBall(ctx, x, y, ballRadius, tick * 0.5, ball);
        if (progress >= 1) {
          phase = 'draw';
          tick = 0;
        }
      } else if (phase === 'draw') {
        // it opens, a flash pulls the Pokémon in
        const progress = Math.min(1, tick / 22);
        drawBall(ctx, tx, ty, ballRadius, 0, ball, Math.sin(progress * Math.PI) * 0.9);
        ctx.fillStyle = `rgba(255,255,255,${0.8 * Math.sin(progress * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(tx, ty, ballRadius * 4 * progress, 0, Math.PI * 2);
        ctx.fill();
        if (tick === 11) {
          foe.alpha = 0;
          redraw();
        }
        if (progress >= 1) {
          phase = 'drop';
          tick = 0;
        }
      } else if (phase === 'drop') {
        // it falls to the ground and bounces
        const progress = Math.min(1, tick / 20),
          y =
            ty +
            (groundY - ballRadius - ty) * (progress * progress) -
            (progress > 0.8 ? Math.sin(((progress - 0.8) / 0.2) * Math.PI) * ballRadius * 0.6 : 0);
        drawBall(ctx, tx, y, ballRadius, 0, ball);
        if (progress >= 1) {
          phase = 'wait';
          tick = 0;
        }
      } else if (phase === 'wait') {
        // the server's roll
        drawBall(ctx, tx, groundY - ballRadius, ballRadius, 0, ball);
        if (!asked) {
          asked = true;
          Promise.resolve(ask())
            .then((roll) => {
              result = roll || { shakes: 0, caught: false };
            })
            .catch(() => {
              result = { shakes: 0, caught: false };
            });
        }
        if (result && tick > 20) {
          phase = 'shake';
          tick = 0;
        }
      } else if (phase === 'shake') {
        // up to three wobbles, a pause between
        const shakes = result.shakes,
          progress = (tick % 46) / 46,
          rotation = progress < 0.6 ? Math.sin((progress / 0.6) * Math.PI * 2) * 0.45 : 0;
        drawBall(ctx, tx + rotation * ballRadius * 0.4, groundY - ballRadius, ballRadius, rotation, ball);
        if (tick % 46 === 1 && shakes > 0)
          try {
            catchSound('wobble');
          } catch {}
        if (tick % 46 === 45) {
          shake++;
          if (shake >= shakes) {
            phase = result.caught ? 'caught' : 'free';
            tick = 0;
          }
        }
        if (shakes === 0) {
          phase = 'free';
          tick = 0;
        }
      } else if (phase === 'caught') {
        // the click, stars, "Gotcha!"
        drawBall(ctx, tx, groundY - ballRadius, ballRadius, 0, ball);
        if (tick === 1) {
          try {
            catchSound('lock');
          } catch {}
          setTimeout(() => {
            try {
              areaJingle('catch');
            } catch {}
          }, 450);
        } // (the click as it seals, then the catch tune: it never played, the map's call was commented out)
        if (tick === 1) for (let i = 0; i < 9; i++) sparks.push({ a: -Math.PI / 2 + (i - 4) * 0.32, v: 3 + (i % 3) });
        for (const spark of sparks) {
          const distance = spark.v * Math.min(tick, 30);
          ctx.fillStyle = '#ffe680';
          ctx.save();
          ctx.translate(tx + Math.cos(spark.a) * distance, groundY - ballRadius + Math.sin(spark.a) * distance);
          ctx.rotate(tick * 0.2);
          ctx.fillRect(-4, -4, 8, 8);
          ctx.restore();
        }
        drawCaption('Gotcha!', rect.height * 0.3);
        ctx.font = `800 ${Math.round(26 * scale * 1.6)}px Nunito, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(`${name} was caught!`, rect.width / 2, rect.height * 0.3 + 46 * scale * 1.4);
        if (tick > 110) finish();
      } else if (phase === 'free') {
        // it bursts out
        const progress = Math.min(1, tick / 18);
        if (tick === 2) {
          foe.alpha = foeAlpha;
          redraw();
        }
        drawBall(ctx, tx, groundY - ballRadius - progress * ballRadius, ballRadius, 0, ball, progress);
        ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - progress)})`;
        ctx.beginPath();
        ctx.arc(tx, ty, ballRadius * 3, 0, Math.PI * 2);
        ctx.fill();
        drawCaption(
          ['Oh no! It broke free!', 'Aww! It appeared to be caught!', 'Aargh! Almost had it!', 'Gah! It was so close, too!'][
            Math.min(3, result.shakes)
          ],
          rect.height * 0.3,
        );
        if (tick > 70) finish();
      }
      if (phase) requestAnimationFrame(guarded);
    };
    const guarded = () => {
      if (!overlay.isConnected) {
        phase = null;
        done(result || { shakes: 0, caught: false });
        return;
      }
      try {
        step();
      } catch (e) {
        console.warn('[throw]', e?.message);
        phase = null;
        overlay.remove();
        foe.alpha = foeAlpha;
        done(result || { shakes: 0, caught: false });
      }
    };
    const finish = () => {
      phase = null;
      if (!result.caught) {
        foe.alpha = foeAlpha;
        redraw();
      }
      overlay.remove();
      done(result);
    };
    requestAnimationFrame(guarded);
  });
}

// A shiny wild Pokémon's sparkle as it comes in (the main games' star burst), drawn over the battle on its own canvas.
export function shinySparkle({ canvas, b, foe, W = 1920 }) {
  const rect = canvas.getBoundingClientRect(),
    scale = rect.width / W,
    dpr = Math.min(2, devicePixelRatio || 1);
  const overlay = document.createElement('canvas');
  overlay.width = Math.round(rect.width * dpr);
  overlay.height = Math.round(rect.height * dpr);
  Object.assign(overlay.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    zIndex: 1990,
    pointerEvents: 'none',
  });
  document.body.append(overlay);
  const ctx = overlay.getContext('2d');
  ctx.scale(dpr, dpr);
  const zoom = b.viewCam?.().z || b.cam?.z || 4;
  const star = (x, y, radius, alpha, color) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = '#ffe680';
    ctx.shadowBlur = radius * 0.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const pointRadius = i % 2 ? radius * 0.28 : radius,
        angle = (i * Math.PI) / 4;
      ctx.lineTo(Math.cos(angle) * pointRadius, Math.sin(angle) * pointRadius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  let tick = 0;
  return new Promise((resolve) => {
    const step = () => {
      tick++;
      ctx.clearRect(0, 0, rect.width, rect.height);
      const foeAt = b.toScreen(foe.x, foe.y - (foe.z || 0)),
        cx = foeAt.x * scale,
        cy = (foeAt.y - (foe.bodyH || 30) * 0.55 * zoom) * scale,
        burstRadius = Math.max((foe.bodyH || 30) * zoom * scale, 150 * scale);
      for (const wave of [0, 22]) {
        const progress = (tick - wave) / 50;
        if (progress <= 0 || progress >= 1) continue;
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4 + wave + progress * 1.2,
            distance = burstRadius * (0.25 + progress * 0.9);
          star(
            cx + Math.cos(angle) * distance,
            cy + Math.sin(angle) * distance * 0.8,
            burstRadius * 0.24 * (1 - progress * 0.5),
            1 - progress,
            i % 2 ? '#fff6b0' : '#ffffff',
          );
        }
      }
      if (tick < 30) star(cx, cy, burstRadius * 0.5 * Math.sin((tick / 30) * Math.PI), 0.85, '#ffffff');
      if (tick < 80) requestAnimationFrame(step);
      else {
        overlay.remove();
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}
