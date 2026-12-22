// SLIPHEAT KARTS entry point: menu, countdown, race loop, camera, audio
// hooks and the ?shot= screenshot scenes. Fixed-step simulation so the
// physics (and the screenshots) are identical on every machine.
import { STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, createRace, playerKart, stepRace } from './race.js';
import { drawMenu, drawRace } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

let selectedTrack = 0;
let screen = 'menu';
let race = createRace(0, 99);
let cam = { x: playerKart(race).x, y: playerKart(race).y };
let lastCount = 4;
let wasBoosting = false;
let prevItem = null;
let prevCoins = 0;

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW.width, innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  canvas.style.left = `${Math.floor((innerWidth - VIEW.width * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((innerHeight - VIEW.height * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
addEventListener('resize', fitCanvas);
fitCanvas();

function startRace(trackIndex) {
  selectedTrack = trackIndex;
  race = createRace(trackIndex, (Date.now() % 100000) + 17);
  race.phase = PHASE_COUNTDOWN;
  screen = 'race';
  lastCount = 4;
  const me = playerKart(race);
  cam = { x: me.x, y: me.y };
  status.textContent = `Race started on ${race.track.def.name}. Draft rivals to charge boost; hot tires lose grip.`;
}

function updateCamera(dt) {
  const me = playerKart(race);
  const lookX = me.x + me.vx * 0.42;
  const lookY = me.y + me.vy * 0.42;
  const k = 1 - Math.exp(-5.2 * dt);
  cam.x += (lookX - cam.x) * k;
  cam.y += (lookY - cam.y) * k;
  if (race.shake > 0) {
    cam.x += (Math.random() - 0.5) * race.shake;
    cam.y += (Math.random() - 0.5) * race.shake;
  }
}

function handleMenuInput() {
  for (const [code, idx] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2]]) {
    if (input.pressed.has(code) && idx !== selectedTrack) {
      selectedTrack = idx;
      race = createRace(idx, 99);
      const me = playerKart(race);
      cam = { x: me.x + 260, y: me.y - 120 };
    }
  }
  if (input.pressed.has('MouseClick')) {
    for (let i = 0; i < 3; i++) {
      const x = 268 + i * 258;
      if (input.mouseX > x && input.mouseX < x + 236 && input.mouseY > 248 && input.mouseY < 340) {
        if (i !== selectedTrack) {
          selectedTrack = i;
          race = createRace(i, 99);
          const me = playerKart(race);
          cam = { x: me.x + 260, y: me.y - 120 };
        }
        return;
      }
    }
    if (input.mouseX > 470 && input.mouseX < 810 && input.mouseY > 516 && input.mouseY < 588) {
      audio.unlock();
      startRace(selectedTrack);
    }
  }
  if (input.pressed.has('Enter')) { audio.unlock(); startRace(selectedTrack); }
}

function handleRaceKeys() {
  if (race.phase === PHASE_FINISHED) {
    for (const [code, idx] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2]]) {
      if (input.pressed.has(code)) { startRace(idx); return; }
    }
    if (input.pressed.has('Enter') || input.pressed.has('MouseClick')) startRace(selectedTrack);
  }
  if (input.pressed.has('KeyR')) startRace(selectedTrack);
  if (input.pressed.has('Escape')) {
    screen = 'menu';
    race = createRace(selectedTrack, 99);
    const me = playerKart(race);
    cam = { x: me.x + 260, y: me.y - 120 };
  }
}

function audioHooks() {
  const me = playerKart(race);
  if (race.phase === PHASE_COUNTDOWN) {
    const n = Math.ceil(race.countdown);
    if (n !== lastCount && n >= 0) { audio.count(n === 0); lastCount = n; }
  }
  const boosting = me.boosting || me.boostTimer > 0;
  if (boosting && !wasBoosting) audio.boost();
  wasBoosting = boosting;
  if (me.item && me.item !== prevItem) audio.pickup();
  prevItem = me.item;
  if (me.coins > prevCoins) audio.coin();
  prevCoins = me.coins;
  audio.setEngine(Math.min(1, Math.abs(me.fSpeed || 0) / 470), boosting, me.heat);
}

if (shotName) {
  // Screenshot mode: stage the deterministic scene and hold the frame.
  race = stageShot(shotName);
  screen = 'race';
  const me = playerKart(race);
  cam = { x: me.x + me.vx * 0.30, y: me.y + me.vy * 0.30 };
  if (shotName === 'cover') {
    // Frame the whole launching grid, not just the player kart.
    const xs = race.karts.map((k) => k.x), ys = race.karts.map((k) => k.y);
    cam = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2 + 30,
      y: (Math.min(...ys) + Math.max(...ys)) / 2 - 50,
      zoom: 0.9,
    };
  }
  drawRace(ctx, race, cam);
  document.title = `SLIPHEAT KARTS shot ${shotName} pos ${me.position} lap ${me.lap}`;
} else {
  const me0 = playerKart(race);
  cam = { x: me0.x + 260, y: me0.y - 120 };
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (input.anyKey) audio.unlock();
    if (screen === 'menu') {
      handleMenuInput();
      drawMenu(ctx, race, cam, selectedTrack);
    } else {
      handleRaceKeys();
      const me = playerKart(race);
      const drive = input.poll(me.angle);
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard++ < 8) {
        stepRace(race, drive, STEP);
        acc -= STEP;
        drive.useItem = false;
      }
      updateCamera(dt);
      audioHooks();
      drawRace(ctx, race, cam);
      if (race.phase === PHASE_RACING && race.messageTime > 0) status.textContent = race.message;
    }
    input.endFrame();
  };
  requestAnimationFrame(frame);
}
