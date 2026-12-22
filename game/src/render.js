// Canvas renderer: chase camera over a rich top-down world. Everything is
// drawn with paths — grass checks, curbs, grandstand, orchard, containers —
// so screenshots read as a complete kart racer at a glance.
import { LAPS, SLIPSTREAM, VIEW } from './config.js';
import { ordinal, playerKart } from './race.js';
import { pointAt } from './track.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(10,18,28,0.72)') {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
export function fmtTime(sec) {
  if (!sec || sec < 0) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawGround(ctx, race, cam) {
  const def = race.track.def;
  ctx.fillStyle = def.ground;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mow-checker pattern in world space.
  const cell = 150;
  const x0 = Math.floor((cam.x - VIEW.width / 2) / cell), x1 = x0 + VIEW.width / cell + 2;
  const y0 = Math.floor((cam.y - VIEW.height / 2) / cell), y1 = y0 + VIEW.height / cell + 2;
  ctx.fillStyle = def.groundAlt;
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      if (((gx + gy) & 1) === 0) continue;
      ctx.fillRect(gx * cell - cam.x + VIEW.width / 2, gy * cell - cam.y + VIEW.height / 2, cell, cell);
    }
  }
  // A pond / gorge / harbor water blob in the infield.
  ctx.save();
  ctx.translate(1440 - cam.x + VIEW.width / 2, 980 - cam.y + VIEW.height / 2);
  ctx.fillStyle = def.water;
  ctx.beginPath(); ctx.ellipse(0, 0, 330, 190, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(-200 + i * 62, Math.sin(i * 2.1 + race.time) * 46, 34, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function traceCenterline(ctx, race, cam, width, style, dash = null) {
  const c = race.track.center;
  ctx.beginPath();
  for (let i = 0; i <= c.length; i++) {
    const p = c[i % c.length];
    const x = p.x - cam.x + VIEW.width / 2, y = p.y - cam.y + VIEW.height / 2;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTrackSurface(ctx, race, cam) {
  const track = race.track, def = track.def;
  // Dirt shortcut first, under the asphalt edges.
  const s = track.shortcut;
  ctx.beginPath();
  ctx.moveTo(s.ax - cam.x + VIEW.width / 2, s.ay - cam.y + VIEW.height / 2);
  ctx.lineTo(s.bx - cam.x + VIEW.width / 2, s.by - cam.y + VIEW.height / 2);
  ctx.strokeStyle = '#a97c50'; ctx.lineWidth = 104; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,60,30,0.55)'; ctx.lineWidth = 104;
  ctx.setLineDash([6, 26]); ctx.stroke(); ctx.setLineDash([]);
  const midX = (s.ax + s.bx) / 2 - cam.x + VIEW.width / 2;
  const midY = (s.ay + s.by) / 2 - cam.y + VIEW.height / 2;
  text(ctx, 'SHORTCUT →', midX, midY - 58, 19, '#fff7d6', 'center');

  traceCenterline(ctx, race, cam, track.width + 34, def.curbA);
  traceCenterline(ctx, race, cam, track.width + 34, def.curbB, [42, 42]);
  traceCenterline(ctx, race, cam, track.width, def.road);
  traceCenterline(ctx, race, cam, track.width - 14, 'rgba(255,255,255,0.06)');
  traceCenterline(ctx, race, cam, 4, 'rgba(255,255,255,0.75)', [30, 34]);

  // Start/finish checker band across the road at sample 0.
  const p0 = pointAt(track, 0, -track.width / 2);
  const p1 = pointAt(track, 0, track.width / 2);
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < 2; j++) {
      const lat0 = -track.width / 2 + (i * track.width) / steps;
      const lat1 = -track.width / 2 + ((i + 1) * track.width) / steps;
      const corners = [
        pointAt(track, j * 2.4, lat0), pointAt(track, j * 2.4, lat1),
        pointAt(track, j * 2.4 + 2.4, lat1), pointAt(track, j * 2.4 + 2.4, lat0),
      ];
      ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      ctx.beginPath();
      corners.forEach((c, k) => {
        const px = c.x - cam.x + VIEW.width / 2, py = c.y - cam.y + VIEW.height / 2;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath(); ctx.fill();
    }
  }
  void p0; void p1;
  const label = pointAt(track, 6, 0);
  text(ctx, '🏁 START / FINISH', label.x - cam.x + VIEW.width / 2, label.y - cam.y + VIEW.height / 2, 21, '#ffffff', 'center');
}

function onScreen(cam, x, y, pad = 90) {
  return Math.abs(x - cam.x) < VIEW.width / 2 + pad && Math.abs(y - cam.y) < VIEW.height / 2 + pad;
}
function sx(cam, x) { return x - cam.x + VIEW.width / 2; }
function sy(cam, y) { return y - cam.y + VIEW.height / 2; }

function drawDecor(ctx, race, cam) {
  const def = race.track.def;
  for (const d of race.track.decor) {
    if (!onScreen(cam, d.x, d.y)) continue;
    const x = sx(cam, d.x), y = sy(cam, d.y), s = d.size;
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(x + 8, y + 12, 26 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 4 * s, y, 8 * s, 18 * s);
      ctx.fillStyle = def.tree;
      ctx.beginPath(); ctx.arc(x, y - 12 * s, 27 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.treeTop;
      ctx.beginPath(); ctx.arc(x - 9 * s, y - 22 * s, 18 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 12 * s, y - 18 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
      if (d.hue > 0.72) { // orchard fruit
        ctx.fillStyle = '#ff5d5d';
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i * 2.4 + d.phase) * 16 * s, y - 14 * s + Math.sin(i * 2.4) * 12 * s, 3.4, 0, Math.PI * 2); ctx.fill(); }
      }
    } else if (d.kind === 'flower') {
      const colors = ['#ff5d8f', '#ffd23f', '#ffffff', '#ff8a2a'];
      ctx.fillStyle = colors[Math.floor(d.hue * 4) % 4];
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + (i % 2) * 12 - 6, y + Math.floor(i / 2) * 11 - 5, 4.2, 0, Math.PI * 2); ctx.fill(); }
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#8d929c';
      ctx.beginPath(); ctx.ellipse(x, y, 17 * s, 12 * s, d.phase, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aab0ba';
      ctx.beginPath(); ctx.ellipse(x - 5 * s, y - 4 * s, 10 * s, 7 * s, d.phase, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'bush') {
      ctx.fillStyle = def.tree;
      ctx.beginPath(); ctx.arc(x, y, 15 * s, 0, Math.PI * 2); ctx.arc(x + 13 * s, y + 3, 11 * s, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'tent') {
      ctx.fillStyle = ['#e33f2e', '#3f7dff', '#ffcf3f', '#37c978'][Math.floor(d.hue * 4) % 4];
      ctx.beginPath(); ctx.moveTo(x - 26 * s, y + 16 * s); ctx.lineTo(x, y - 24 * s); ctx.lineTo(x + 26 * s, y + 16 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(x - 8 * s, y + 16 * s); ctx.lineTo(x, y - 8 * s); ctx.lineTo(x + 8 * s, y + 16 * s); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'fan') {
      const bob = Math.sin(race.time * 6 + d.phase) * 2.4;
      ctx.fillStyle = ['#ff5d8f', '#ffd23f', '#3f7dff', '#37c978', '#ffffff'][Math.floor(d.hue * 5) % 5];
      ctx.beginPath(); ctx.arc(x, y + bob, 7 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2c79b';
      ctx.beginPath(); ctx.arc(x, y - 8 * s + bob, 4.6 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawPickups(ctx, race, cam) {
  for (const strip of race.track.strips) {
    if (!onScreen(cam, strip.x, strip.y, 140)) continue;
    ctx.save();
    ctx.translate(sx(cam, strip.x), sy(cam, strip.y));
    ctx.rotate(strip.angle);
    const grad = ctx.createLinearGradient(-70, 0, 70, 0);
    grad.addColorStop(0, 'rgba(60,180,255,0.15)');
    grad.addColorStop(0.5, 'rgba(90,210,255,0.85)');
    grad.addColorStop(1, 'rgba(60,180,255,0.15)');
    ctx.fillStyle = grad;
    rr(ctx, -72, -race.track.width / 2 + 8, 144, race.track.width - 16, 16); ctx.fill();
    ctx.fillStyle = '#eaf8ff';
    if (Math.cos(strip.angle) < 0) ctx.rotate(Math.PI);
    text(ctx, '❄ COOLING', 0, 0, 19, '#eaf8ff', 'center');
    ctx.restore();
  }
  for (const pad of race.track.pads) {
    if (!onScreen(cam, pad.x, pad.y)) continue;
    ctx.save();
    ctx.translate(sx(cam, pad.x), sy(cam, pad.y));
    ctx.rotate(pad.angle);
    ctx.fillStyle = '#ff8a2a';
    rr(ctx, -34, -30, 68, 60, 10); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    for (const ox of [-18, 2]) {
      ctx.beginPath();
      ctx.moveTo(ox, -18); ctx.lineTo(ox + 20, 0); ctx.lineTo(ox, 18); ctx.lineTo(ox + 9, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  for (const coin of race.track.coins) {
    if (coin.taken || !onScreen(cam, coin.x, coin.y, 40)) continue;
    const w = Math.abs(Math.cos(race.time * 4 + coin.phase)) * 9 + 2;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.ellipse(sx(cam, coin.x), sy(cam, coin.y), w, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9930a'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '$', sx(cam, coin.x), sy(cam, coin.y), 12, '#8a6200', 'center');
  }
  for (const box of race.track.boxes) {
    if (box.taken > 0 || !onScreen(cam, box.x, box.y, 60)) continue;
    const bob = Math.sin(race.time * 3.4 + box.spin) * 4;
    ctx.save();
    ctx.translate(sx(cam, box.x), sy(cam, box.y) + bob);
    ctx.rotate(Math.sin(race.time * 2 + box.spin) * 0.22);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-17, -17, 17, 17);
    grad.addColorStop(0, '#7df0ff'); grad.addColorStop(0.5, '#3f9dff'); grad.addColorStop(1, '#9b5dff');
    ctx.fillStyle = grad;
    rr(ctx, -17, -17, 34, 34, 8); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, '?', 0, 1, 26, '#ffffff', 'center');
    ctx.restore();
  }
}

function drawKart(ctx, race, kart, cam) {
  const x = sx(cam, kart.x), y = sy(cam, kart.y);
  if (x < -90 || x > VIEW.width + 90 || y < -90 || y > VIEW.height + 90) return;
  // Slipstream ribbon to the kart being drafted (player + rivals alike).
  if (kart.slipTarget >= 0) {
    const t = race.karts[kart.slipTarget];
    ctx.save();
    ctx.strokeStyle = kart.isPlayer ? 'rgba(125,240,255,0.85)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = kart.isPlayer ? 5 : 3;
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = -race.time * 130;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(sx(cam, t.x), sy(cam, t.y)); ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(kart.angle);
  ctx.scale(1.32, 1.32);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 7, 27, 17, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels (front pair steers).
  ctx.fillStyle = '#15181f';
  for (const [wx, wy, front] of [[15, -17, 1], [15, 17, 1], [-16, -18, 0], [-16, 18, 0]]) {
    ctx.save(); ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    rr(ctx, -8, -5, 16, 10, 4); ctx.fill();
    ctx.fillStyle = '#cfd6e4'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15181f';
    ctx.restore();
  }
  // Body, nose, side pods, spoiler.
  ctx.fillStyle = kart.roster.body;
  rr(ctx, -24, -15, 50, 30, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = kart.roster.trim;
  ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(8, -11); ctx.lineTo(8, 11); ctx.closePath(); ctx.fill();
  rr(ctx, -27, -19, 9, 38, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-2, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(kart.id + 1), -2, 0, 14, '#16202e', 'center');
  // Driver: suit + helmet with visor.
  ctx.fillStyle = kart.roster.trim;
  ctx.beginPath(); ctx.arc(-13, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.roster.helmet;
  ctx.beginPath(); ctx.arc(-12, 0, 7.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16202e';
  ctx.beginPath(); ctx.ellipse(-7.5, 0, 3.4, 5.2, 0, 0, Math.PI * 2); ctx.fill();
  // Exhaust flames while boosting.
  if (kart.boosting || kart.boostTimer > 0) {
    const fl = 26 + Math.sin(race.time * 42 + kart.id) * 9;
    const grad = ctx.createLinearGradient(-26, 0, -26 - fl, 0);
    grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff8a2a'); grad.addColorStop(1, 'rgba(227,63,46,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(-25, -7); ctx.lineTo(-25 - fl, 0); ctx.lineTo(-25, 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(140,225,255,0.9)'; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(140,225,255,0.16)';
    ctx.beginPath(); ctx.arc(x, y, 36 + Math.sin(race.time * 5) * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (kart.frost > 0) text(ctx, '❄', x, y - 34, 24, '#bfe9ff', 'center');
  // Name + position tag.
  panel(ctx, x - 38, y - 66, 76, 21, kart.isPlayer ? 'rgba(227,63,46,0.88)' : 'rgba(10,18,28,0.66)');
  text(ctx, `${ordinal(kart.position)} ${kart.roster.name}`, x, y - 55, 13.5, '#fff', 'center');
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.moveTo(x - 9, y - 74); ctx.lineTo(x + 9, y - 74); ctx.lineTo(x, y - 64); ctx.closePath(); ctx.fill();
  }
}

function drawHazardsAndParticles(ctx, race, cam) {
  for (const puddle of race.puddles) {
    ctx.fillStyle = 'rgba(38,30,52,0.88)';
    ctx.beginPath(); ctx.ellipse(sx(cam, puddle.x), sy(cam, puddle.y), 30, 19, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(160,120,255,0.5)';
    ctx.beginPath(); ctx.ellipse(sx(cam, puddle.x) - 8, sy(cam, puddle.y) - 5, 11, 5, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const bee of race.projectiles) {
    const x = sx(cam, bee.x), y = sy(cam, bee.y);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(bee.vy, bee.vx));
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#16202e';
    ctx.fillRect(-7, -10, 5, 20); ctx.fillRect(3, -10, 5, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-2, -13, 10, 5, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(ctx, '🐝', x + 20, y - 16, 17, '#fff', 'center');
  }
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    const x = sx(cam, p.x), y = sy(cam, p.y);
    if (p.kind === 'flame') ctx.fillStyle = `rgba(255,${120 + Math.floor(a * 110)},40,${a})`;
    else if (p.kind === 'smoke') ctx.fillStyle = `rgba(70,70,80,${a * 0.5})`;
    else if (p.kind === 'sparkBlue') ctx.fillStyle = `rgba(90,200,255,${a})`;
    else if (p.kind === 'spark') ctx.fillStyle = `rgba(255,210,63,${a})`;
    else ctx.fillStyle = `rgba(190,245,255,${a * 0.8})`;
    ctx.beginPath(); ctx.arc(x, y, p.size * (p.kind === 'smoke' ? 2 - a : a), 0, Math.PI * 2); ctx.fill();
  }
  for (const f of race.floaters) {
    text(ctx, f.text, sx(cam, f.x), sy(cam, f.y), 21, f.color, 'center');
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const b = race.track.bounds;
  const mx = (wx) => x + 12 + ((wx - b.minX) / (b.maxX - b.minX)) * (w - 24);
  const my = (wy) => y + 12 + ((wy - b.minY) / (b.maxY - b.minY)) * (h - 24);
  ctx.beginPath();
  race.track.center.forEach((c, i) => { if (i === 0) ctx.moveTo(mx(c.x), my(c.y)); else ctx.lineTo(mx(c.x), my(c.y)); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = race.track.def.road; ctx.lineWidth = 4; ctx.stroke();
  const s = race.track.shortcut;
  ctx.strokeStyle = '#e8b06a'; ctx.lineWidth = 3; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(mx(s.ax), my(s.ay)); ctx.lineTo(mx(s.bx), my(s.by)); ctx.stroke(); ctx.setLineDash([]);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.roster.body;
    ctx.beginPath(); ctx.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  }
  text(ctx, race.track.def.name, x + w / 2, y + h - 13, 13, '#cfe8ff', 'center');
}

function gauge(ctx, x, y, w, label, value, color, warn) {
  text(ctx, label, x, y + 9, 14, '#eaf4ff', 'left');
  rr(ctx, x + 92, y, w, 18, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  if (value > 0.01) {
    rr(ctx, x + 92, y, Math.max(16, w * Math.min(1, value)), 18, 9);
    ctx.fillStyle = warn && value > SLIPSTREAM.warnHeat ? (value > SLIPSTREAM.dangerHeat ? '#ff4444' : '#ffb02a') : color;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; rr(ctx, x + 92, y, w, 18, 9); ctx.stroke();
}

function drawHud(ctx, race) {
  const me = playerKart(race);
  // Top-left: lap / time / coins.
  panel(ctx, 16, 14, 300, 92);
  text(ctx, `LAP ${me.lap} / ${LAPS}`, 32, 40, 34, me.lap === LAPS ? '#ffd23f' : '#ffffff');
  text(ctx, `⏱ ${fmtTime(race.time)}   best ${fmtTime(me.bestLap)}`, 32, 74, 18, '#cfe8ff');
  text(ctx, `🪙 ${me.coins}/${10}`, 32, 96, 17, '#ffd23f');
  // Top-centre: position + message.
  panel(ctx, 490, 14, 300, 76);
  text(ctx, `${ordinal(me.position)} / 8`, 640, 42, 40, me.position === 1 ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, me.position === 1 ? 'LEADING — clean air, cool tires' : 'draft the kart ahead to charge boost', 640, 74, 14.5, '#cfe8ff', 'center');
  if (race.messageTime > 0 && race.message && race.phase !== 'finished') {
    panel(ctx, 340, 104, 600, 42, 'rgba(227,63,46,0.85)');
    text(ctx, race.message, 640, 126, 21, '#ffffff', 'center');
  }
  // Left tower: live standings.
  panel(ctx, 16, 122, 196, 8 * 27 + 34);
  text(ctx, '🏁 STANDINGS', 114, 140, 16, '#ffd23f', 'center');
  race.standings.forEach((kart, i) => {
    const y = 166 + i * 27;
    if (kart.isPlayer) { rr(ctx, 24, y - 12, 180, 24, 7); ctx.fillStyle = 'rgba(255,207,63,0.28)'; ctx.fill(); }
    ctx.fillStyle = kart.roster.body;
    ctx.beginPath(); ctx.arc(42, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `${i + 1}. ${kart.roster.name}`, 58, y, 16, kart.isPlayer ? '#ffd23f' : '#ffffff');
    text(ctx, kart.finished ? '🏁' : `L${kart.lap}`, 196, y, 14, '#cfe8ff', 'right');
  });
  drawMinimap(ctx, race, 1032, 14, 232, 196);
  // Bottom-left: the slipstream/heat tradeoff, always visible.
  panel(ctx, 16, 566, 430, 138);
  text(ctx, 'SLIPHEAT SYSTEM', 32, 588, 17, '#7df0ff');
  gauge(ctx, 32, 606, 282, '⚡ CHARGE', me.charge, '#35d0ff', false);
  gauge(ctx, 32, 634, 282, '🌡 HEAT', me.heat, '#ff8a2a', true);
  const heatNote = me.heat > SLIPSTREAM.dangerHeat ? '🔥 TIRES COOKED — GRIP GONE! find clean air / ❄ strip'
    : me.heat > SLIPSTREAM.warnHeat ? '⚠ tires hot — steering sloppy, tail sliding'
    : me.slipTarget >= 0 ? '💨 IN THE DRAFT — charge rising, tires cooking…'
    : 'cool tires, full grip — hunt a slipstream';
  text(ctx, heatNote, 32, 672, 15.5, me.heat > SLIPSTREAM.warnHeat ? '#ffb02a' : '#cfe8ff');
  text(ctx, 'SHIFT spend charge · SPACE drift · E item', 32, 694, 13.5, '#9db8d2');
  // Bottom-right: item slot + speed.
  panel(ctx, 980, 540, 284, 164);
  rr(ctx, 1000, 558, 84, 84, 14);
  ctx.fillStyle = me.item ? 'rgba(63,157,255,0.35)' : 'rgba(255,255,255,0.08)'; ctx.fill();
  ctx.strokeStyle = me.item ? '#7df0ff' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2.5; ctx.stroke();
  if (me.itemRoll > 0) text(ctx, '?', 1042, 600, 46, '#7df0ff', 'center');
  else if (me.item) text(ctx, me.item.icon, 1042, 602, 46, '#fff', 'center');
  else text(ctx, '—', 1042, 600, 34, '#9db8d2', 'center');
  text(ctx, me.item ? me.item.name : 'ITEM SLOT', 1100, 584, 17, '#ffffff');
  text(ctx, me.item ? me.item.blurb : 'grab a ? box', 1100, 608, 14.5, '#cfe8ff');
  text(ctx, 'E / click to fire', 1100, 630, 13.5, '#9db8d2');
  const kmh = Math.round(Math.abs(me.fSpeed || 0) * 0.42);
  text(ctx, `${kmh}`, 1196, 676, 40, (me.boosting || me.boostTimer > 0) ? '#ffd23f' : '#ffffff', 'right');
  text(ctx, 'km/h', 1246, 684, 16, '#cfe8ff', 'right');
  if (me.driftCharge > 0.05) {
    text(ctx, 'DRIFT', 1000, 660, 13, '#eaf4ff');
    rr(ctx, 1000, 672, 150, 14, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
    rr(ctx, 1000, 672, Math.max(14, 150 * me.driftCharge), 14, 7);
    ctx.fillStyle = me.driftCharge > 0.55 ? '#35d0ff' : '#ffd23f'; ctx.fill();
  }
}

export function drawRace(ctx, race, cam) {
  ctx.save();
  if (cam.zoom && cam.zoom !== 1) {
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-VIEW.width / 2, -VIEW.height / 2);
  }
  drawGround(ctx, race, cam);
  drawTrackSurface(ctx, race, cam);
  drawDecor(ctx, race, cam);
  drawPickups(ctx, race, cam);
  drawHazardsAndParticles(ctx, race, cam);
  const ordered = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of ordered) drawKart(ctx, race, kart, cam);
  ctx.restore();
  drawHud(ctx, race);
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    panel(ctx, 440, 250, 400, 190, 'rgba(10,18,28,0.78)');
    text(ctx, race.track.def.name, 640, 292, 30, '#ffd23f', 'center');
    text(ctx, `${LAPS} laps · 8 karts · you start 8th`, 640, 326, 18, '#cfe8ff', 'center');
    text(ctx, n > 0 ? String(n) : 'GO!', 640, 392, 84, '#ffffff', 'center');
  }
  if (race.phase === 'finished') drawFinish(ctx, race);
}

function drawFinish(ctx, race) {
  const me = playerKart(race);
  // Confetti rain over the still-running race behind the panel.
  for (let i = 0; i < 90; i++) {
    const x = (i * 137 + race.time * 60) % VIEW.width;
    const y = (i * 89 + race.time * 190) % VIEW.height;
    ctx.fillStyle = ['#ff5d8f', '#ffd23f', '#35d0ff', '#37c978'][i % 4];
    ctx.save(); ctx.translate(x, y); ctx.rotate(race.time * 3 + i);
    ctx.fillRect(-6, -3, 12, 6); ctx.restore();
  }
  panel(ctx, 330, 96, 620, 520, 'rgba(10,18,28,0.88)');
  text(ctx, me.position === 1 ? '🏆 YOU WIN!' : `🏁 FINISHED ${ordinal(me.position).toUpperCase()}`, 640, 152, 52, me.position === 1 ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, `${race.track.def.name} · time ${fmtTime(me.finishTime)} · best lap ${fmtTime(me.bestLap)}`, 640, 196, 19, '#cfe8ff', 'center');
  race.standings.forEach((kart, i) => {
    const y = 244 + i * 40;
    if (kart.isPlayer) { rr(ctx, 372, y - 17, 536, 35, 9); ctx.fillStyle = 'rgba(255,207,63,0.25)'; ctx.fill(); }
    ctx.fillStyle = kart.roster.body;
    ctx.beginPath(); ctx.arc(408, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `${i + 1}. ${kart.roster.name}`, 434, y, 23, kart.isPlayer ? '#ffd23f' : '#ffffff');
    text(ctx, kart.finished ? fmtTime(kart.finishTime) : `lap ${kart.lap} — still racing`, 880, y, 19, '#cfe8ff', 'right');
  });
  text(ctx, 'ENTER / click — race again · 1/2/3 — change track', 640, 588, 18, '#9db8d2', 'center');
}

export function drawMenu(ctx, race, cam, selectedTrack) {
  drawGround(ctx, race, cam);
  drawTrackSurface(ctx, race, cam);
  drawDecor(ctx, race, cam);
  drawPickups(ctx, race, cam);
  for (const kart of race.karts) drawKart(ctx, race, kart, cam);
  panel(ctx, 190, 60, 900, 600, 'rgba(10,18,28,0.82)');
  text(ctx, '🏎 SLIPHEAT KARTS', 640, 128, 64, '#ffd23f', 'center');
  text(ctx, 'Draft a rival and your boost charges — but dirty air cooks your tires,', 640, 176, 21, '#ffffff', 'center');
  text(ctx, 'and cooked tires steal your grip exactly when you are fastest.', 640, 204, 21, '#ffffff', 'center');
  const names = ['1 · SUNNYVALE LOOP', '2 · EMBER CANYON', '3 · NEON HARBOR GP'];
  names.forEach((name, i) => {
    const x = 268 + i * 258;
    rr(ctx, x, 248, 236, 92, 14);
    ctx.fillStyle = i === selectedTrack ? 'rgba(255,207,63,0.32)' : 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.strokeStyle = i === selectedTrack ? '#ffd23f' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, name, x + 118, 282, 19, '#ffffff', 'center');
    text(ctx, ['meadow + shortcut', 'sunset hairpins', 'night dockyard'][i], x + 118, 312, 15, '#cfe8ff', 'center');
  });
  const lines = [
    '8 karts · 3 laps · 6 items · 60 item boxes · 80 coins · boost pads · ❄ cooling strips',
    'WASD / arrows drive · SPACE drift (release = boost) · SHIFT spend slip charge',
    'E / click fire item · hold mouse to steer · you start 8th — draft your way to 1st',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 392 + i * 34, 19, '#eaf4ff', 'center'));
  rr(ctx, 470, 516, 340, 72, 16);
  ctx.fillStyle = '#e33f2e'; ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, '▶ START RACE', 640, 552, 34, '#ffffff', 'center');
  text(ctx, 'press ENTER or click · 1/2/3 pick track', 640, 622, 16, '#9db8d2', 'center');
}
