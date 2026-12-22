// Race simulation: kart physics with the slipstream/heat tradeoff, AI
// rivals that draft and overheat too, items, laps, positions, finish.
import { COIN, FROST_TIME, ITEMS, ITEM_BOX_RESPAWN, KART, LAPS, RACERS, ROSTER, SLIPSTREAM, SPIN_TIME } from './config.js';
import { buildTrack, distanceToSegment, makeRng, nearestIndex, pointAt } from './track.js';

export const PHASE_GRID = 'grid';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createRace(trackIndex = 0, seed = 1234) {
  const track = buildTrack(trackIndex, seed);
  const race = {
    track, trackIndex, seed, rng: makeRng(seed),
    phase: PHASE_GRID, time: 0, countdown: 3.2, message: '', messageTime: 0,
    karts: [], projectiles: [], puddles: [], particles: [], floaters: [],
    finishOrder: [], shake: 0,
  };
  for (let i = 0; i < RACERS; i++) {
    const row = Math.floor(i / 2), col = i % 2;
    // Player starts 8th on the grid: the comeback is the game.
    const slot = i === 0 ? 7 : i - 1;
    const sRow = Math.floor(slot / 2), sCol = slot % 2;
    const p = pointAt(track, -12 - sRow * 13, sCol === 0 ? -42 : 42);
    race.karts.push({
      id: i, roster: ROSTER[i], isPlayer: i === 0,
      x: p.x, y: p.y, vx: 0, vy: 0, angle: p.angle, steerVis: 0,
      index: nearestIndex(track, p.x, p.y, 0).index,
      progress: -12 - sRow * 13, lap: 1, position: slot + 1,
      charge: 0, heat: 0, boosting: false, slipTarget: -1,
      item: null, itemRoll: 0, shield: 0, magnet: 0, frost: 0, spin: 0,
      drift: 0, driftDir: 0, driftCharge: 0, coins: 0, offroad: false,
      finished: false, finishTime: 0, bestLap: 0, lapStart: 0, lastLap: 0,
      aiOffset: (sCol === 0 ? -36 : 36) + (race.rng() - 0.5) * 22, aiWobble: race.rng() * 6.28,
      aiItemTimer: 2 + race.rng() * 4, topBonus: 0, row, col,
    });
  }
  updatePositions(race);
  return race;
}

export function playerKart(race) { return race.karts[0]; }

function say(race, text) { race.message = text; race.messageTime = 2.2; }

// AI steering: chase a point ahead on the centerline, swing out to draft
// a rival when close, back off when tires cook. Same physics as you.
function aiInput(race, kart, dt) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const look = 20 + speed * 0.07;
  let lateral = Math.max(-46, Math.min(46, kart.aiOffset * 0.62 + Math.sin(race.time * 0.35 + kart.aiWobble) * 12));
  let throttle = 1;
  // Hunt the draft: line up behind the kart ahead.
  let ahead = null, aheadD = 1e9;
  for (const other of race.karts) {
    if (other === kart) continue;
    const d = other.progress - kart.progress;
    if (d > 0 && d < aheadD) { aheadD = d; ahead = other; }
  }
  if (ahead && aheadD < 46) {
    const rel = nearestIndex(race.track, ahead.x, ahead.y, ahead.index);
    const c = race.track.center[rel.index];
    const draftLane = ((ahead.x - c.x) * -c.ty + (ahead.y - c.y) * c.tx);
    // Blend toward the draft, but keep a lane of your own so the pack
    // races side by side instead of queueing in single file.
    lateral = lateral * 0.45 + draftLane * 0.55;
    if (aheadD < 9) lateral += (kart.id % 2 === 0 ? -34 : 34);
    lateral = Math.max(-58, Math.min(58, lateral));
  }
  const target = pointAt(race.track, kart.index + look, lateral);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  // Brake for sharp bends, lift when cooked.
  const bend = Math.abs(wrapAngle(
    race.track.center[(kart.index + 44) % race.track.samples].angle -
    race.track.center[kart.index].angle));
  if (bend > 0.62 && speed > 235) throttle = 0.15;
  if (kart.offroad) throttle = Math.min(throttle, 0.7);
  if (kart.heat > 0.88) throttle = Math.min(throttle, 0.55);
  const boost = kart.charge > 0.55 && Math.abs(diff) < 0.22 && kart.heat < 0.8;
  kart.aiItemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.aiItemTimer <= 0) { useItem = true; kart.aiItemTimer = 3 + race.rng() * 5; }
  return { steer, throttle, brake: 0, drift: Math.abs(diff) > 0.62 && speed > 210, boost, useItem };
}

function stepKart(race, kart, input, dt) {
  const track = race.track;
  const near = nearestIndex(track, kart.x, kart.y, kart.index);
  const prevIndex = kart.index;
  kart.index = near.index;
  let dIdx = near.index - prevIndex;
  if (dIdx > track.samples / 2) dIdx -= track.samples;
  if (dIdx < -track.samples / 2) dIdx += track.samples;
  kart.progress += dIdx;

  const sc = distanceToSegment(kart.x, kart.y, track.shortcut.ax, track.shortcut.ay, track.shortcut.bx, track.shortcut.by);
  kart.offroad = near.dist > track.width / 2 && sc.dist > 52;
  kart.onShortcut = !kart.offroad && near.dist > track.width / 2;

  // --- slipstream: charge fast, cook fast ---
  kart.slipTarget = -1;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  for (const other of race.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const along = dx * fx + dy * fy;
    const side = Math.abs(-dx * fy + dy * fx);
    if (along > 26 && along < SLIPSTREAM.range && side < SLIPSTREAM.width) {
      kart.slipTarget = other.id;
      break;
    }
  }
  if (kart.slipTarget >= 0 && race.phase === PHASE_RACING) {
    kart.charge = Math.min(1, kart.charge + SLIPSTREAM.chargeRate * dt);
    kart.heat = Math.min(1, kart.heat + SLIPSTREAM.heatRate * dt);
    if (kart.isPlayer && race.rng() < 0.5) spawnParticle(race, kart, 'wind');
  }

  // Cooling: clean air slowly, blue strips fast.
  let cooling = SLIPSTREAM.coolRate;
  for (const strip of track.strips) {
    if (Math.hypot(strip.x - kart.x, strip.y - kart.y) < 74) { cooling = SLIPSTREAM.stripCoolRate; kart.onStrip = true; break; }
    kart.onStrip = false;
  }
  kart.heat = Math.max(0, kart.heat - cooling * dt);

  kart.boosting = Boolean(input.boost && kart.charge > 0.02 && race.phase === PHASE_RACING);
  if (kart.boosting) {
    kart.charge = Math.max(0, kart.charge - SLIPSTREAM.spendRate * dt);
    kart.heat = Math.min(1, kart.heat + SLIPSTREAM.boostHeatRate * dt);
    spawnParticle(race, kart, 'flame');
  }
  if (kart.heat > 0.75 && race.rng() < 0.4) spawnParticle(race, kart, 'smoke');
  kart.heat = Math.max(0, Math.min(1, kart.heat));
}

function moveKart(race, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fSpeed = kart.vx * fx + kart.vy * fy;
  let lSpeed = -kart.vx * fy + kart.vy * fx;
  const skill = kart.isPlayer ? 1 : kart.roster.skill;
  // Gentle rubber-banding keeps the pack — and the draft — alive.
  const leader = Math.max(...race.karts.map((k) => k.progress));
  const gap = leader - kart.progress;
  const rubber = kart.isPlayer ? 1 : Math.max(0.94, Math.min(1.07, 1 + gap * 0.00035));
  let top = (KART.topSpeed + kart.coins * COIN.topSpeedEach) * skill * rubber;
  if (kart.boosting || kart.boostTimer > 0) top = KART.boostSpeed * skill;
  if (kart.offroad && !(kart.boosting || kart.boostTimer > 0)) top = Math.min(top, KART.offroadTop);
  if (kart.frost > 0) top *= 0.55;
  kart.boostTimer = Math.max(0, (kart.boostTimer || 0) - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.magnet = Math.max(0, kart.magnet - dt);
  kart.frost = Math.max(0, kart.frost - dt);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11;
    fSpeed *= Math.pow(0.12, dt);
    lSpeed *= Math.pow(0.12, dt);
  } else if (race.phase === PHASE_RACING || kart.finished) {
    const grip = KART.gripCool + (KART.gripHot - KART.gripCool) * Math.pow(kart.heat, 1.6);
    const steerAuthority = 0.45 + 0.55 * Math.min(1, Math.abs(fSpeed) / 160);
    kart.steerVis = input.steer;
    // Hot tires: steering answers late and the tail keeps sliding.
    const heatSlop = 1 - kart.heat * 0.38;
    kart.angle += input.steer * KART.steerRate * steerAuthority * heatSlop * dt * (fSpeed < 0 ? -1 : 1);
    if (input.throttle > 0) fSpeed += KART.accel * input.throttle * dt * (fSpeed < top ? 1 : 0.15);
    if (input.brake > 0) fSpeed -= (fSpeed > 8 ? KART.brake : KART.accel * 0.7) * input.brake * dt;
    fSpeed -= fSpeed * 0.32 * dt;
    if (fSpeed > top) fSpeed = Math.max(top, fSpeed - 260 * dt);
    fSpeed = Math.max(-KART.reverseSpeed, fSpeed);
    const drifting = input.drift && Math.abs(input.steer) > 0.25 && fSpeed > 170;
    if (drifting) {
      if (!kart.drift) kart.driftDir = Math.sign(input.steer);
      kart.drift = Math.min(1.6, kart.drift + dt);
      kart.driftCharge = Math.min(1, kart.drift / KART.driftBoostTime);
      if (race.rng() < 0.8) spawnParticle(race, kart, kart.driftCharge > 0.65 ? 'sparkBlue' : 'spark');
    } else {
      if (kart.driftCharge > 0.55 && kart.drift > 0) {
        kart.boostTimer = Math.max(kart.boostTimer, 0.55 + kart.driftCharge * 0.5);
        if (kart.isPlayer) say(race, 'DRIFT BOOST!');
      }
      kart.drift = 0; kart.driftCharge = 0;
    }
    lSpeed *= Math.exp(-(drifting ? grip * 0.32 : grip) * dt);
  }
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fSpeed - nfy * lSpeed;
  kart.vy = nfy * fSpeed + nfx * lSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);
  kart.fSpeed = fSpeed;
}

function rollItem(race, kart) {
  const tailness = (kart.position - 1) / (RACERS - 1);
  let total = 0;
  const weights = ITEMS.map((it) => {
    const w = it.weightLead + (it.weightTail - it.weightLead) * tailness;
    total += w; return w;
  });
  let r = race.rng() * total;
  for (let i = 0; i < ITEMS.length; i++) { r -= weights[i]; if (r <= 0) return ITEMS[i]; }
  return ITEMS[0];
}

export function useItem(race, kart) {
  if (!kart.item || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (item.id === 'pepper') {
    kart.boostTimer = Math.max(kart.boostTimer || 0, 1.7);
    kart.heat = Math.min(1, kart.heat + 0.12);
    if (kart.isPlayer) say(race, 'PEPPER BOOST! 🌶');
  } else if (item.id === 'bubble') {
    kart.shield = 9;
    if (kart.isPlayer) say(race, 'BUBBLE SHIELD UP 🫧');
  } else if (item.id === 'bee') {
    race.projectiles.push({ kind: 'bee', x: kart.x + fx * 30, y: kart.y + fy * 30, vx: fx * 260, vy: fy * 260, owner: kart.id, life: 6 });
    if (kart.isPlayer) say(race, 'HOMING BEE AWAY! 🐝');
  } else if (item.id === 'grease') {
    race.puddles.push({ x: kart.x - fx * 34, y: kart.y - fy * 34, owner: kart.id, life: 14, born: race.time });
    if (kart.isPlayer) say(race, 'GREASE DROPPED 🛢');
  } else if (item.id === 'frost') {
    let chilled = 0;
    for (const other of race.karts) {
      if (other !== kart && Math.hypot(other.x - kart.x, other.y - kart.y) < 330) {
        if (other.shield > 0) other.shield = 0; else { other.frost = FROST_TIME; chilled++; }
      }
    }
    race.floaters.push({ x: kart.x, y: kart.y - 40, text: '❄ FROST HORN!', life: 1.4, color: '#bfe9ff' });
    if (kart.isPlayer) say(race, `FROST HORN — ${chilled} rival(s) chilled ❄`);
  } else if (item.id === 'magnet') {
    kart.magnet = 6;
    if (kart.isPlayer) say(race, 'COIN MAGNET ON 🧲');
  }
}

function hitKart(race, kart, source) {
  if (kart.finished || kart.spin > 0) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    race.floaters.push({ x: kart.x, y: kart.y - 38, text: '🫧 BLOCKED!', life: 1.2, color: '#bfe9ff' });
    return;
  }
  kart.spin = SPIN_TIME;
  kart.charge *= 0.4;
  kart.coins = Math.max(0, kart.coins - 2);
  race.floaters.push({ x: kart.x, y: kart.y - 38, text: source, life: 1.3, color: '#ffd23f' });
  if (kart.isPlayer) { say(race, 'SPUN OUT!'); race.shake = 9; }
}

function spawnParticle(race, kart, kind) {
  const back = kart.angle + Math.PI + (race.rng() - 0.5) * 0.7;
  race.particles.push({
    kind,
    x: kart.x + Math.cos(back) * 20, y: kart.y + Math.sin(back) * 20,
    vx: Math.cos(back) * (60 + race.rng() * 90) + kart.vx * 0.25,
    vy: Math.sin(back) * (60 + race.rng() * 90) + kart.vy * 0.25,
    life: kind === 'smoke' ? 0.9 : 0.45, maxLife: kind === 'smoke' ? 0.9 : 0.45,
    size: 3 + race.rng() * 6,
  });
  if (race.particles.length > 700) race.particles.splice(0, race.particles.length - 700);
}

function stepPickups(race, dt) {
  for (const box of race.track.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of race.karts) {
      if (!kart.item && Math.hypot(box.x - kart.x, box.y - kart.y) < 34) {
        box.taken = ITEM_BOX_RESPAWN;
        kart.item = rollItem(race, kart);
        kart.itemRoll = 0.7;
        if (kart.isPlayer) say(race, `${kart.item.icon} ${kart.item.name} — ${kart.item.blurb} (E / click)`);
        break;
      }
    }
  }
  for (const coin of race.track.coins) {
    if (coin.taken) continue;
    for (const kart of race.karts) {
      const d = Math.hypot(coin.x - kart.x, coin.y - kart.y);
      if (kart.magnet > 0 && d < 190 && d > 4) {
        coin.x += (kart.x - coin.x) * 6 * dt;
        coin.y += (kart.y - coin.y) * 6 * dt;
      }
      if (d < 30) {
        coin.taken = true;
        kart.coins = Math.min(COIN.max, kart.coins + 1);
        if (kart.isPlayer) race.floaters.push({ x: kart.x, y: kart.y - 34, text: `🪙 ${kart.coins}`, life: 0.8, color: '#ffd23f' });
        break;
      }
    }
  }
  for (const pad of race.track.pads) {
    for (const kart of race.karts) {
      if (Math.hypot(pad.x - kart.x, pad.y - kart.y) < 46) {
        kart.boostTimer = Math.max(kart.boostTimer || 0, 0.9);
      }
    }
  }
}

function stepHazards(race, dt) {
  for (const bee of race.projectiles) {
    bee.life -= dt;
    let target = null, best = 1e9;
    for (const kart of race.karts) {
      if (kart.id === bee.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - bee.x, kart.y - bee.y);
      if (d < best) { best = d; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - bee.y, target.x - bee.x);
      const cur = Math.atan2(bee.vy, bee.vx);
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, wrapAngle(want - cur)));
      const sp = Math.min(520, Math.hypot(bee.vx, bee.vy) + 420 * dt);
      bee.vx = Math.cos(cur + turn) * sp;
      bee.vy = Math.sin(cur + turn) * sp;
      if (best < 30) { hitKart(race, target, '🐝 STUNG!'); bee.life = 0; }
    }
    bee.x += bee.vx * dt; bee.y += bee.vy * dt;
  }
  race.projectiles = race.projectiles.filter((b) => b.life > 0);
  for (const puddle of race.puddles) {
    puddle.life -= dt;
    if (race.time - puddle.born < 0.8) continue;
    for (const kart of race.karts) {
      if (kart.id !== puddle.owner && Math.hypot(puddle.x - kart.x, puddle.y - kart.y) < 32) {
        hitKart(race, kart, '🛢 GREASED!');
        puddle.life = 0;
      }
    }
  }
  race.puddles = race.puddles.filter((p) => p.life > 0);
}

function collideKarts(race) {
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i], b = race.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < KART.radius * 2) {
        const push = (KART.radius * 2 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
        }
      }
    }
  }
}

export function updatePositions(race) {
  const sorted = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  race.standings = sorted;
  return sorted;
}

function checkLaps(race) {
  const total = race.track.samples * LAPS;
  for (const kart of race.karts) {
    const lapNow = Math.max(1, Math.min(LAPS, Math.floor(kart.progress / race.track.samples) + 1));
    if (lapNow > kart.lap) {
      kart.lastLap = race.time - kart.lapStart;
      kart.bestLap = kart.bestLap === 0 ? kart.lastLap : Math.min(kart.bestLap, kart.lastLap);
      kart.lapStart = race.time;
      kart.lap = lapNow;
      if (kart.isPlayer) say(race, lapNow === LAPS ? '🏁 FINAL LAP!' : `LAP ${lapNow} / ${LAPS}`);
    }
    if (!kart.finished && kart.progress >= total) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.finishOrder.push(kart);
      if (kart.isPlayer) {
        race.phase = PHASE_FINISHED;
        say(race, kart.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(kart.position)}`);
      }
    }
  }
}

export function ordinal(n) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}

export function stepRace(race, playerInput, dt) {
  race.messageTime = Math.max(0, race.messageTime - dt);
  race.shake = Math.max(0, race.shake - dt * 26);
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) { race.phase = PHASE_RACING; say(race, 'GO! Draft rivals to charge boost — watch tire heat!'); }
  }
  if (race.phase === PHASE_RACING || race.phase === PHASE_FINISHED) race.time += dt;
  for (const kart of race.karts) {
    kart.itemRoll = Math.max(0, kart.itemRoll - dt);
    const input = kart.isPlayer && !kart.finished
      ? playerInput
      : aiInput(race, kart, dt);
    if (input.useItem) useItem(race, kart);
    stepKart(race, kart, input, dt);
    moveKart(race, kart, input, dt);
  }
  collideKarts(race);
  if (race.phase === PHASE_RACING) {
    stepPickups(race, dt);
    stepHazards(race, dt);
    checkLaps(race);
  }
  for (const p of race.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const f of race.floaters) { f.life -= dt; f.y -= 34 * dt; }
  race.floaters = race.floaters.filter((f) => f.life > 0);
  updatePositions(race);
}
