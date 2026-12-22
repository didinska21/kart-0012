// SLIPHEAT KARTS tuning: every number the race feel hangs on lives here.
// The causal hook: sitting in a rival's slipstream charges your boost
// meter fast, but the same dirty air cooks your tires. Hot tires grip
// less, so the kart slides wide exactly when you are fastest. Clean air
// and the blue cooling strips bring the temperature back down.
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const LAPS = 3;
export const RACERS = 8;

export const KART = {
  radius: 21,
  topSpeed: 335,          // px/s on clean air, cool tires
  boostSpeed: 470,        // px/s while spending slipstream charge
  accel: 300,
  brake: 420,
  reverseSpeed: 110,
  steerRate: 2.55,        // rad/s at full lock, cool tires
  gripCool: 9.5,          // lateral velocity kill rate, cool
  gripHot: 3.6,           // lateral velocity kill rate, cooked
  offroadTop: 175,
  driftBoostTime: 0.85,
};

export const SLIPSTREAM = {
  range: 190,             // px behind a rival where the draft lives
  width: 62,              // lateral half-width of the draft cone
  chargeRate: 0.50,       // meter per second in the draft
  heatRate: 0.23,         // tire heat per second in the draft (net of cooling)
  spendRate: 0.62,        // meter per second while boosting
  boostHeatRate: 0.21,    // boosting cooks tires too, slower
  coolRate: 0.15,         // heat shed per second in clean air
  stripCoolRate: 0.85,    // heat shed on a blue cooling strip
  warnHeat: 0.62,         // HUD turns amber here
  dangerHeat: 0.85,       // grip falls off a cliff past here
};

// Eight original racers, distinct by colour, helmet and driving temperament.
export const ROSTER = [
  { name: 'YOU',    body: '#ffcf3f', trim: '#e33f2e', helmet: '#ffffff', skill: 1.00, aggression: 0.5 },
  { name: 'PIPPA',  body: '#ff5d8f', trim: '#7a1f4d', helmet: '#ffe3ef', skill: 0.985, aggression: 0.8 },
  { name: 'BORIS',  body: '#3f7dff', trim: '#10275e', helmet: '#cfe0ff', skill: 0.995, aggression: 0.4 },
  { name: 'ZELDA',  body: '#37c978', trim: '#0d5c31', helmet: '#eafff1', skill: 0.975, aggression: 0.6 },
  { name: 'MANGO',  body: '#ff8a2a', trim: '#8a3c00', helmet: '#fff1dd', skill: 0.965, aggression: 0.9 },
  { name: 'VIOLET', body: '#9b5dff', trim: '#3c1478', helmet: '#efe6ff', skill: 0.98, aggression: 0.5 },
  { name: 'TURBO',  body: '#21c8d7', trim: '#065a63', helmet: '#e2fbff', skill: 0.955, aggression: 0.7 },
  { name: 'COCOA',  body: '#b06a3b', trim: '#4a2712', helmet: '#ffe9d6', skill: 0.945, aggression: 0.3 },
];

// Six pickup items. Position-weighted: leaders draw defence, tail draws comebacks.
export const ITEMS = [
  { id: 'pepper', name: 'PEPPER BOOST', icon: '🌶', blurb: 'instant flame boost', weightLead: 3, weightTail: 4 },
  { id: 'bubble', name: 'BUBBLE SHIELD', icon: '🫧', blurb: 'blocks one hit', weightLead: 5, weightTail: 1 },
  { id: 'bee',    name: 'HOMING BEE', icon: '🐝', blurb: 'stings the kart ahead', weightLead: 1, weightTail: 5 },
  { id: 'grease', name: 'GREASE PUDDLE', icon: '🛢', blurb: 'dropped behind you', weightLead: 4, weightTail: 2 },
  { id: 'frost',  name: 'FROST HORN', icon: '❄', blurb: 'chills nearby rivals', weightLead: 1, weightTail: 4 },
  { id: 'magnet', name: 'COIN MAGNET', icon: '🧲', blurb: 'coins fly to you', weightLead: 2, weightTail: 3 },
];

export const COIN = { topSpeedEach: 2.2, max: 10 };
export const ITEM_BOX_RESPAWN = 6;   // seconds
export const SPIN_TIME = 1.15;       // one hit, exactly one spin
export const FROST_TIME = 2.4;
