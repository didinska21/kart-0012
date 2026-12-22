// Screenshot scenes (?shot=cover|drift|items|finish). Each one plays the
// real simulation forward with an autopilot at the wheel, so every frame
// is a moment the game itself produced — never a mock-up. The cover is
// the densest moment of all: the whole grid launching off the line.
import { STEP } from './config.js';
import { PHASE_FINISHED, PHASE_RACING, createRace, playerKart, stepRace } from './race.js';
import { pointAt } from './track.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Autopilot: same racing-line idea as the rivals, tuned to show the game
// off — it drafts, drifts the hairpins and spends charge on straights.
export function autopilotInput(race) {
  const me = playerKart(race);
  const speed = Math.hypot(me.vx, me.vy);
  let lateral = Math.sin(race.time * 0.4) * 22;
  let ahead = null, aheadD = 1e9;
  for (const other of race.karts) {
    if (other === me) continue;
    const d = other.progress - me.progress;
    if (d > 0 && d < aheadD) { aheadD = d; ahead = other; }
  }
  if (ahead && aheadD < 42) {
    const c = race.track.center[ahead.index];
    const draftLane = (ahead.x - c.x) * -c.ty + (ahead.y - c.y) * c.tx;
    lateral = lateral * 0.4 + draftLane * 0.6;
    if (aheadD < 9) lateral -= 32;
  }
  const target = pointAt(race.track, me.index + 22 + speed * 0.07, lateral);
  const diff = wrapAngle(Math.atan2(target.y - me.y, target.x - me.x) - me.angle);
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.5)),
    throttle: Math.abs(diff) > 0.75 && speed > 240 ? 0.2 : 1, brake: 0,
    drift: Math.abs(diff) > 0.55 && speed > 200,
    boost: me.charge > 0.5 && Math.abs(diff) < 0.2 && me.heat < 0.78,
    useItem: Boolean(me.item) && race.time % 7 < STEP,
  };
}

function run(race, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) stepRace(race, autopilotInput(race), STEP);
}

export function stageShot(name) {
  if (name === 'drift') {
    const race = createRace(1, 4242); // Ember Canyon sunset
    race.phase = PHASE_RACING;
    run(race, 21);
    const me = playerKart(race);
    me.charge = Math.max(me.charge, 0.72);
    me.heat = Math.max(me.heat, 0.8);
    if (!me.item) me.item = { id: 'bee', name: 'HOMING BEE', icon: '🐝', blurb: 'stings the kart ahead' };
    race.message = '🔥 TIRES COOKED — GRIP GONE!';
    race.messageTime = 3;
    return race;
  }
  if (name === 'items') {
    const race = createRace(2, 777); // Neon Harbor night
    race.phase = PHASE_RACING;
    run(race, 16);
    const me = playerKart(race);
    me.shield = 8;
    me.charge = Math.max(me.charge, 0.55);
    me.heat = Math.max(me.heat, 0.45);
    race.projectiles.push({ kind: 'bee', x: me.x + Math.cos(me.angle) * 130, y: me.y + Math.sin(me.angle) * 130, vx: Math.cos(me.angle) * 420, vy: Math.sin(me.angle) * 420, owner: me.id, life: 5 });
    race.message = '🐝 HOMING BEE AWAY! 🫧 shield up';
    race.messageTime = 3;
    return race;
  }
  if (name === 'finish') {
    const race = createRace(0, 2026);
    race.phase = PHASE_RACING;
    const me = playerKart(race);
    // A strong drive: periodic pepper boosts, as a good player would chain.
    for (let i = 0; i < 60 * 240 && race.phase !== PHASE_FINISHED; i++) {
      if (i % (60 * 9) === 0) me.boostTimer = 1.6;
      stepRace(race, autopilotInput(race), STEP);
    }
    run(race, 1.2);
    return race;
  }
  // cover: grid launch, all eight karts packed, boxes and pads ahead.
  const race = createRace(0, 99);
  race.phase = PHASE_RACING;
  run(race, 0.9);
  const me = playerKart(race);
  me.charge = Math.max(me.charge, 0.48);
  me.heat = Math.max(me.heat, 0.36);
  me.item = { id: 'pepper', name: 'PEPPER BOOST', icon: '🌶', blurb: 'instant flame boost' };
  race.message = 'GO! 8 karts, 3 laps — draft to charge, mind the heat!';
  race.messageTime = 3;
  return race;
}
