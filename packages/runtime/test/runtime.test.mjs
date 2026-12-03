import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVariant } from '../src/pixel-sprite.js';

const vs = [16, 32, 64].map((res) => ({ res, frameH: res }));
const pick = (size) => pickVariant(vs, size).res;

test('variant choice: integer scale >= 2, most detail when close enough', () => {
  assert.equal(pick(24), 16);   // 16 × 2 = 32
  assert.equal(pick(36), 16);   // 16 × 2 = 32
  assert.equal(pick(64), 32);   // 32 × 2
  assert.equal(pick(72), 32);   // 32 × 2 = 64 (11% off)
  assert.equal(pick(128), 64);  // 64 × 2
  assert.equal(pick(150), 64);  // 64 × 2 = 128 (15% off)
  assert.equal(pick(400), 64);  // 64 × 6
  assert.equal(pick(12), 16);   // too small for anything: closest
});

// ---------- shared clock ----------
import { clock, checkBundle, deviceScale } from '../src/pixel-sprite.js';

function fakeFrames() {
  const queue = [];
  globalThis.requestAnimationFrame = (fn) => { queue.push(fn); return queue.length; };
  return { step(t) { const fns = queue.splice(0); fns.forEach((fn) => fn(t)); return fns.length; } };
}

test('clock: a throwing subscriber cannot stop the loop or the other subscribers', () => {
  const frames = fakeFrames();
  const seen = [];
  const errors = [];
  const origErr = console.error; console.error = (e) => errors.push(e);
  const realReport = globalThis.reportError; globalThis.reportError = (e) => errors.push(e);
  const bad = () => { throw new Error('boom'); };
  const good = (dt) => seen.push(dt);
  clock.add(bad); const off = clock.add(good);
  frames.step(1000); frames.step(1016); frames.step(1032);
  assert.deepEqual(seen, [0, 16, 16]);
  assert.equal(errors.length, 3);
  clock.remove(bad); off();
  frames.step(1048);                                // empty: the loop stops itself
  assert.equal(frames.step(1064), 0);
  console.error = origErr; globalThis.reportError = realReport;
});

test('clock: dt is clamped and reset() starts from zero', () => {
  const frames = fakeFrames();
  const seen = [];
  const off = clock.add((dt) => seen.push(dt));
  frames.step(0); frames.step(5000); clock.reset(); frames.step(9000); frames.step(9010);
  off(); frames.step(9020);
  assert.deepEqual(seen, [0, clock.maxDt, 0, 10]);
});

test('checkBundle: clear errors for wrong or broken bundles', () => {
  const ok = { format: 'pixel-sprite/1', animations: { idle: { row: 0, frames: 4, fps: 8, loop: true } }, variants: [{ res: 16, frameW: 16, frameH: 16, image: 'data:,' }] };
  assert.equal(checkBundle(ok), ok);
  assert.throws(() => checkBundle({ ...ok, format: 'lottie' }), /format is "lottie"/);
  assert.throws(() => checkBundle({ ...ok, animations: {} }), /no animations/);
  assert.throws(() => checkBundle({ ...ok, animations: { idle: { row: 0, frames: 0, fps: 8 } } }), /animation "idle"/);
  assert.throws(() => checkBundle({ ...ok, variants: [] }), /no variants/);
  assert.throws(() => checkBundle(null, 'x.json'), /x\.json: not a JSON object/);
  // A skin stored as a change to the default sheet of the same size.
  const skin = { res: 16, frameW: 16, frameH: 16, skin: 'red', recolor: [['ff0000ff', '0000ffff']], overlay: 'data:,' };
  assert.ok(checkBundle({ ...ok, variants: [...ok.variants, skin] }));
  assert.throws(() => checkBundle({ ...ok, variants: [...ok.variants, { ...skin, res: 32 }] }), /variant 32 needs an image/);
  assert.throws(() => checkBundle({ ...ok, variants: [...ok.variants, { ...skin, recolor: [['red', 'blue']] }] }), /recolor must be/);
});

test('deviceScale: whole device pixels per sprite pixel at any DPR', () => {
  assert.equal(deviceScale(64, 64, 128, 1), 2);
  assert.equal(deviceScale(64, 64, 128, 2), 4);
  assert.equal(deviceScale(64, 64, 128, 2.625), 5);    // 5.25 → 5 device px, displayed at 121.9 CSS px
  assert.equal(deviceScale(64, 64, 128, 1.5), 3);
  assert.equal(deviceScale(64, 64, 6400, 3), 64);      // capped: 64 × 64 = 4096 px canvas
});

// ---------- <pixel-stage> helpers ----------
import { jumpArc, cells } from '../src/pixel-stage.js';

test('jumpArc: lands exactly on the target after the animation\'s flight time and peaks at the apex', () => {
  for (const [x0, y0, x1, y1] of [[0, 300, 120, 200], [0, 200, 80, 320], [50, 100, 50, 100]]) {
    const lift = 30, T = 0.4;
    const a = jumpArc(x0, y0, x1, y1, lift, T);
    const at = (t) => [x0 + a.vx * t, y0 + a.vy * t + (a.g * t * t) / 2];
    const [ex, ey] = at(T);
    assert.ok(Math.abs(ex - x1) < 1e-9 && Math.abs(ey - y1) < 1e-9, `lands on (${x1}, ${y1})`);
    const tPeak = -a.vy / a.g;
    assert.ok(Math.abs(at(tPeak)[1] - (Math.min(y0, y1) - lift)) < 1e-9, 'peaks lift px above the higher end');
  }
});

test('cells: overlapping cut-outs become disjoint cells covering exactly their union', () => {
  const rs = [[0, 0, 10, 10], [5, 5, 20, 20], [30, 0, 40, 5]];
  const out = cells(rs, 64, 64);
  const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);
  assert.equal(out.reduce((s, r) => s + area(r), 0), 100 + 225 - 25 + 50);
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const [a, b] = [out[i], out[j]];
    assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], 'cells do not overlap');
  }
  assert.deepEqual(cells([[-5, -5, 100, 3]], 64, 64), [[0, 0, 64, 3]], 'clipped to the sprite box');
});

// ---------- state machine ----------
import { StateMachine, parseCondition } from '../src/pixel-sprite.js';

const ANIMS = { idle: { frames: 8, loop: true }, walk: { frames: 8, loop: true }, run: { frames: 6, loop: true }, honk: { frames: 10, loop: false }, preen: { frames: 6, loop: true } };
const DEF = {
  initial: 'idle',
  inputs: { speed: 0, honk: 'trigger', hovered: false },
  nodes: { idle: { anim: 'idle', random: [{ anim: 'preen', every: [1, 1] }] }, walk: { anim: 'walk' }, run: { anim: 'run' }, honk: { anim: 'honk', then: 'previous' } },
  transitions: [
    { from: '*', to: 'honk', when: 'honk' },
    { from: 'idle', to: 'walk', when: 'speed > 0 && speed <= 60' },
    { from: ['idle', 'walk'], to: 'run', when: 'speed > 60', at: 'sync' },
    { from: 'run', to: 'walk', when: 'speed > 0 && speed <= 60', at: 'sync' },
    { from: ['walk', 'run'], to: 'idle', when: 'speed == 0', at: 'footstep' },
  ],
};
const machine = () => {
  const played = [], changes = [];
  const sm = new StateMachine(DEF, ANIMS, { play: (anim, o) => played.push([anim, o]), phase: () => 0.5, onChange: (f, t) => changes.push(`${f}>${t}`) });
  sm.start();
  return { sm, played, changes };
};

test('conditions: comparisons, booleans, negation, triggers, "&&"', () => {
  const c = parseCondition('speed > 3 && !sleepy && mood == happy');
  assert.equal(c({ speed: 4, sleepy: false, mood: 'happy' }, new Set()), true);
  assert.equal(c({ speed: 4, sleepy: true, mood: 'happy' }, new Set()), false);
  assert.equal(parseCondition('honk')({ honk: false }, new Set(['honk'])), true);
  assert.equal(parseCondition("name == 'Bo'")({ name: 'Bo' }, new Set()), true);
  assert.throws(() => parseCondition('speed >'), /cannot read condition/);
});

test('state machine: inputs move between nodes; "sync" keeps the phase; "footstep" waits for the feet', () => {
  const { sm, played, changes } = machine();
  assert.equal(sm.node, 'idle');
  sm.set('speed', 30);
  assert.equal(sm.node, 'walk');
  sm.set('speed', 90);
  assert.equal(sm.node, 'run');
  assert.deepEqual(played.at(-1), ['run', { once: false, phase: 0.5 }]);
  sm.set('speed', 0);
  assert.equal(sm.node, 'run', 'waits for the next footstep');
  sm.loopEnd();
  assert.equal(sm.node, 'run');
  sm.event('footstep');
  assert.equal(sm.node, 'idle');
  sm.set('speed', 30); sm.set('speed', 0); sm.set('speed', 40);
  assert.equal(sm.node, 'walk', 'the waiting stop is dropped when the speed comes back');
  sm.event('footstep');
  assert.equal(sm.node, 'walk');
  assert.deepEqual(changes, ['idle>walk', 'walk>run', 'run>idle', 'idle>walk']);
});

test('state machine: triggers fire one-shots that return to the previous node; random fidgets', () => {
  const { sm, played } = machine();
  sm.set('speed', 30);
  sm.fire('honk');
  assert.equal(sm.node, 'honk');
  assert.deepEqual(played.at(-1), ['honk', { once: true, phase: undefined }]);
  sm.fire('honk');
  assert.equal(sm.node, 'honk', 'no re-entry while honking');
  sm.ended();
  assert.equal(sm.node, 'walk', 'then: previous');
  sm.set('speed', 0); sm.event('footstep');
  assert.equal(sm.node, 'idle');
  sm.update(16); sm.update(1200);
  assert.deepEqual(played.at(-1), ['preen', { once: true }], 'fidget after "every" seconds');
  sm.ended();
  assert.equal(sm.node, 'idle');
  assert.deepEqual(played.at(-1)[0], 'idle');
});

test('checkBundle bounds fps and durations (a hostile bundle cannot spin the frame loop)', () => {
  const ok = { format: 'pixel-sprite/1', animations: { a: { row: 0, frames: 2, fps: 8 } }, variants: [{ res: 16, frameW: 16, frameH: 16, image: 'data:,' }] };
  assert.throws(() => checkBundle({ ...ok, animations: { a: { row: 0, frames: 2, fps: 1e9 } } }), /at most 60/);
  assert.throws(() => checkBundle({ ...ok, animations: { a: { row: 0, frames: 2, fps: 8, durations: [1e-9, 100] } } }), /durations/);
});

// ---------- bursts and rates ----------
import { BurstDetector } from '../src/pixel-sprite.js';

test('BurstDetector: quick hits become a burst with a rising rate; a pause calms it', () => {
  const b = new BurstDetector({ min: 3, gap: 400 });
  const r = [0, 200, 350, 500, 700].map((t) => b.hit(t));
  assert.deepEqual(r.map((x) => x.burst), [false, false, true, true, true]);
  assert.deepEqual(r.map((x) => x.rate), [1, 1, 1.35, 1.7, 2.05]);
  assert.equal(b.calm(900), false, 'still within the gap');
  assert.equal(b.calm(1200), true, 'calm after the gap');
  assert.equal(b.hit(1300).count, 1, 'a new run starts from one');
  assert.equal(new BurstDetector().hit(0).count, 1);
  const slow = new BurstDetector({ gap: 400 });
  assert.ok([0, 500, 1000, 1500].map((t) => slow.hit(t)).every((x) => !x.burst), 'slow clicks never burst');
});

test('state machine: node rates follow inputs; burst and calm interactions pass $rate', () => {
  const rates = [];
  const def = {
    initial: 'idle', inputs: { fury: 1 },
    nodes: { idle: { anim: 'idle' }, panic: { anim: 'run', rate: 'fury' } },
    transitions: [{ from: 'idle', to: 'panic', when: 'fury >= 2' }, { from: 'panic', to: 'idle', when: 'fury < 2' }],
    interactions: [{ on: 'burst', set: { fury: '$rate' } }, { on: 'calm', set: { fury: 1 } }],
  };
  const sm = new StateMachine(def, { idle: { frames: 4, loop: true }, run: { frames: 6, loop: true } }, { play: () => {}, phase: () => 0, rate: (r) => rates.push(r) });
  sm.start();
  sm.interact('burst', { count: 4, rate: 1.7 });
  assert.equal(sm.node, 'idle');
  sm.interact('burst', { count: 6, rate: 2.4 });
  assert.equal(sm.node, 'panic');
  assert.equal(rates.at(-1), 2.4, 'panic plays at the fury rate');
  sm.interact('burst', { count: 9, rate: 9 });
  assert.equal(rates.at(-1), 4, 'clamped to 4');
  sm.interact('calm');
  assert.equal(sm.node, 'idle');
  assert.equal(rates.at(-1), 1);
});

// ---------- scenes ----------
import { checkScene, runScene } from '../src/pixel-stage.js';

test('checkScene: face accepts the views', () => {
  const scene = (face) => ({ cast: { g: '#g' }, steps: [{ actor: 'g', face }] });
  for (const f of ['viewer', 'away', 'side', 'left']) assert.deepEqual(checkScene(scene(f)), [], f);
  assert.equal(checkScene(scene(3)).length, 1);
});

test('checkScene: accepts a valid scene and reports problems with JSON paths', () => {
  const ok = { cast: { goose: '#goose', moss: '#moss' }, loop: 2, steps: [
    { actor: 'goose', goTo: '#bench', then: 'sit' },
    { together: [{ actor: 'goose', say: 'honk?', ms: 900 }, { actor: 'moss', perform: 'think', ms: 1200, async: true }] },
    { wait: 300 }, { waitFor: 'tap', on: 'moss', timeout: 5000 }, { emit: 'done' }, { actor: 'moss', face: 'goose' },
  ] };
  assert.deepEqual(checkScene(ok), []);
  const paths = (s, names) => checkScene(s, names).map((e) => e.path);
  assert.deepEqual(paths({ steps: [] }), ['$.steps']);
  assert.deepEqual(paths({ steps: [{ actor: 'goose', goTo: '#a', say: 'hi' }] }), ['$.steps[0]']);           // two actions
  assert.deepEqual(paths({ steps: [{ actor: 'fox', goTo: '#a' }] }, ['goose']), ['$.steps[0].actor']);          // not in the cast
  assert.deepEqual(paths({ steps: [{ goTo: '#a' }] }), ['$.steps[0].actor']);                                   // no actor
  assert.deepEqual(paths({ steps: [{ actor: 'g', goTo: '#a', then: 'dance' }] }), ['$.steps[0].then']);
  assert.deepEqual(paths({ steps: [{ wait: -1 }, { actor: 'g', perform: 'x', speed: 2 }] }), ['$.steps[0].wait', '$.steps[1].speed']);
  assert.deepEqual(paths({ steps: [{ together: [{ jump: 1 }] }] }), ['$.steps[0].together[0]']);
  assert.deepEqual(paths({ steps: [{ waitFor: 'tap' }], loop: 'yes' }), ['$.loop', '$.steps[0].on']);
});

/** Fake actors: each order takes `ms` and resolves true, or false when told to fail. */
function fakeEnv({ fail = [], log = [] } = {}) {
  let stop;
  const stopped = new Promise((r) => (stop = r));
  const actor = (name) => ({
    name,
    run: (action, ...args) => new Promise((r) => { log.push(`${name}.${action}:start`); setTimeout(() => { log.push(`${name}.${action}:end`); r(!fail.includes(action)); }, 20); }),
    say: (text) => { log.push(`${name}.say ${text}`); return Promise.resolve(true); },
    face: (dir) => { log.push(`${name}.face ${typeof dir === 'string' ? dir : dir.name}`); return true; },
    hurry: (rate) => log.push(`${name}.hurry ${rate}`),
  });
  const cast = { goose: actor('goose'), moss: actor('moss') };
  return { log, stop, env: {
    actor: (n) => cast[n] ?? null, element: (sel) => ({ sel }), stopped,
    wait: (ms) => new Promise((r) => setTimeout(() => r(true), ms)),
    listen: () => new Promise((r) => setTimeout(() => r(true), 10)),
    emit: (name) => log.push(`emit ${name}`),
  } };
}

test('runScene: steps run in order, "together" in parallel, async does not wait, failures are skipped', async () => {
  const { env, log } = fakeEnv({ fail: ['hideBehind'] });
  const done = await runScene({ steps: [
    { actor: 'goose', goTo: '#bench' },
    { together: [{ actor: 'goose', perform: 'honk' }, { actor: 'moss', goTo: '#hill' }] },
    { actor: 'moss', hideBehind: '#crate' },          // fails: the scene carries on
    { actor: 'goose', perform: 'idle', async: true },  // started, not awaited
    { actor: 'moss', face: 'goose' },
    { emit: 'end' },
  ] }, env);
  assert.equal(done, true);
  const ends = () => log.filter((l) => l === 'goose.perform:end').length;
  assert.equal(ends(), 1);   // the scene finished before its async step did
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(log.slice(0, 6), ['goose.goTo:start', 'goose.goTo:end', 'goose.perform:start', 'moss.goTo:start', 'goose.perform:end', 'moss.goTo:end']);
  assert.ok(log.indexOf('goose.perform:start', 3) < log.indexOf('moss.face goose'));   // async step started before the next one
  assert.equal(ends(), 2);   // …which still completes afterwards
  assert.ok(log.includes('emit end'));
});

test('runScene: loops a number of times, and stop() ends it mid-step', async () => {
  const a = fakeEnv();
  assert.equal(await runScene({ loop: 3, steps: [{ emit: 'tick' }] }, a.env), true);
  assert.equal(a.log.filter((l) => l === 'emit tick').length, 3);
  const b = fakeEnv();
  const p = runScene({ loop: true, steps: [{ wait: 15 }, { emit: 'tick' }] }, b.env);
  await new Promise((r) => setTimeout(r, 60));
  b.stop();
  assert.equal(await p, false);
  const n = b.log.length;
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(b.log.length, n);   // nothing runs after stop
});

test('checkScene: triggers and the carry / exit / enter steps', () => {
  const ok = { cast: { goose: '#goose' }, trigger: { event: 'submit', on: '#signup', once: true, preventDefault: true }, steps: [
    { actor: 'goose', pickUp: '$trigger .letter' }, { actor: 'goose', exit: 'right' }, { wait: 1000 },
    { actor: 'goose', enter: 'left' }, { actor: 'goose', enter: '#footer' }, { actor: 'goose', drop: 'back' }, { actor: 'goose', drop: true },
  ] };
  assert.deepEqual(checkScene(ok), []);
  const paths = (s) => checkScene(s).map((e) => e.path);
  assert.deepEqual(paths({ trigger: { event: 'submit' }, steps: [{ wait: 1 }] }), ['$.trigger.on']);
  assert.deepEqual(paths({ trigger: { event: 'x', on: '#a', when: 1, once: 'yes' }, steps: [{ wait: 1 }] }), ['$.trigger.when', '$.trigger.once']);
  assert.deepEqual(paths({ trigger: 'submit', steps: [{ wait: 1 }] }), ['$.trigger']);
  assert.deepEqual(paths({ steps: [{ actor: 'g', exit: 'up' }, { actor: 'g', drop: 'away' }, { actor: 'g', pickUp: 3 }] }),
    ['$.steps[0].exit', '$.steps[1].drop', '$.steps[2].pickUp']);
  assert.deepEqual(checkScene({ steps: [{ actor: 'g', exit: 'right', speed: 1.9 }, { actor: 'g', pickUp: '#l', speed: 1.5 }] }), []);
  assert.deepEqual(paths({ steps: [{ actor: 'g', exit: 'right', speed: 9 }, { actor: 'g', say: 'hi', speed: 2 }] }), ['$.steps[0].speed', '$.steps[1].speed']);
});

test('runScene: carry, exit and enter become actor orders', async () => {
  const { env, log } = fakeEnv();
  await runScene({ steps: [{ actor: 'goose', pickUp: '#letter', speed: 1.8 }, { actor: 'goose', exit: 'right' }, { actor: 'goose', enter: 'left' }, { actor: 'goose', drop: true }] }, env);
  assert.deepEqual(log.slice(0, 4), ['goose.hurry 1.8', 'goose.pickUp:start', 'goose.pickUp:end', 'goose.hurry 1']);   // hurried for that step only
  assert.deepEqual(log.filter((l) => l.endsWith(':start')), ['goose.pickUp:start', 'goose.exit:start', 'goose.enter:start', 'goose.drop:start']);
});

test('runScene: a looping scene whose steps finish at once does not starve the page', async () => {
  const { env, log, stop } = fakeEnv({ fail: ['goTo'] });
  const p = runScene({ loop: true, steps: [{ actor: 'nobody', goTo: '#x' }, { emit: 'tick' }] }, env);
  const timerRan = await new Promise((r) => setTimeout(() => r(true), 20));   // never fires if the loop spins
  assert.equal(timerRan, true);
  stop();
  assert.equal(await p, false);
  assert.ok(log.filter((l) => l === 'emit tick').length <= 2, 'instant passes are spaced out');
});

test('checkScene: a looping scene needs a step that takes time', () => {
  assert.equal(checkScene({ loop: true, steps: [{ emit: 'a' }, { emit: 'b' }] })[0]?.path, '$.loop');
  assert.deepEqual(checkScene({ loop: true, steps: [{ emit: 'a' }, { wait: 100 }] }), []);
  assert.deepEqual(checkScene({ loop: 3, steps: [{ emit: 'a' }] }), []);
});

test('checkBundle: types are checked, minor format versions play, built-in names are just names', () => {
  const ok = () => ({ format: 'pixel-sprite/1', animations: { idle: { row: 0, frames: 4, fps: 8, loop: true } }, variants: [{ res: 16, frameW: 16, frameH: 16, image: 'data:,' }] });
  assert.ok(checkBundle({ ...ok(), format: 'pixel-sprite/1.2' }));
  assert.throws(() => checkBundle({ ...ok(), format: 'pixel-sprite/2' }), /format is/);
  assert.throws(() => checkBundle({ ...ok(), animations: [] }), /animations must be an object/);
  assert.throws(() => checkBundle({ ...ok(), animations: { idle: { row: 0, frames: 4, fps: 8, loop: 'no' } } }), /loop must be/);
  assert.throws(() => checkBundle({ ...ok(), variants: [{ res: 16, frameW: '16', frameH: 16, image: 'data:,' }] }), /frameW/);
  assert.throws(() => checkBundle({ ...ok(), points: { beak: 5 } }), /point "beak"/);
  assert.throws(() => checkBundle({ ...ok(), states: { nodes: { a: { anim: 'idle' } }, transitions: {} } }), /transitions must be an array/);
  assert.throws(() => checkBundle({ ...ok(), states: { nodes: { a: { anim: 'toString' } } } }), /unknown animation "toString"/);
  assert.equal(checkBundle(ok()).animations.constructor, undefined);
});

test('StateMachine: an input named like a built-in key is not there until set', () => {
  const m = new StateMachine({ initial: 'a', nodes: { a: { anim: 'idle' }, b: { anim: 'walk' } }, transitions: [{ from: 'a', to: 'b', when: 'constructor' }] },
    ANIMS, { play: () => {}, phase: () => 0 });
  m.start();
  assert.equal(m.node, 'a');
});

import { sceneEventName } from '../src/pixel-stage.js';
import { SPRITE_EVENTS } from '../src/pixel-sprite.js';

test('scenes keep short event names: actor and stage events map to their pixel- DOM names, others stay', () => {
  for (const n of ['tap', 'burst', 'calm', 'arrive', 'land', 'enter', 'exit', 'pickup', 'drop', 'deliver', 'catchup', 'activity', 'sceneevent', 'fastscroll', 'scrollsettle', 'grab', 'throw'])
    assert.equal(sceneEventName(n, true), `pixel-${n}`, n);
  assert.equal(sceneEventName('actorstate', true), 'pixel-activity');   // the old name still works
  for (const n of ['click', 'submit', 'visible', 'pointerdown', 'pixel-tap']) assert.equal(sceneEventName(n, true), n, n);
  // on ordinary elements nothing changes ("drop" is the native drag-and-drop event there)
  for (const n of ['drop', 'tap', 'click']) assert.equal(sceneEventName(n, false), n, n);
  assert.deepEqual([...SPRITE_EVENTS].sort(), ['burst', 'calm', 'end', 'error', 'event', 'ready', 'statechange']);
});

// ---------- routes ----------
import { PixelActor, World } from '../src/pixel-stage.js';

/** An actor 96 px tall standing at x on platform `on`, in a world of `platforms` (plus the floor). */
function standing(platforms, on, x) {
  const w = Object.assign(Object.create(World.prototype), { platforms, items: [] });
  const a = Object.assign(Object.create(PixelActor.prototype), { W: 96, H: 96, x, y: on.y, platform: on, anims: { jump: 1 } });
  a.can = (what) => what === 'jump';
  return { a, w };
}

test('route: hops down onto a platform below that the one it stands on covers (a rule over a row of cards)', () => {
  const rule = { x1: 100, x2: 1160, y: 900 };
  const cards = [[100, 440], [470, 800], [830, 1160]].map(([x1, x2]) => ({ x1, x2, y: 1110 }));
  const floor = { x1: 0, x2: 1280, y: 3000, floor: true };
  const { a, w } = standing([rule, ...cards, floor], rule, 200);
  const path = a._route(cards[2], 1000, w);
  assert.ok(path, 'there is a way down');
  const jumps = path.filter((s) => s.type === 'jump');
  assert.equal(jumps.length, 1, 'one hop, straight onto the card, not across the others');
  assert.equal(jumps[0].p, cards[2]);
  assert.ok(jumps[0].x >= cards[2].x1 && jumps[0].x <= cards[2].x2, 'lands on the card');
  assert.ok(jumps[0].x < 1000, 'from the nearer end of the overlap');

  // Something in between (a heading's surface over the card): no hop through it.
  const between = { x1: 100, x2: 1160, y: 1000 };
  const blocked = standing([rule, between, cards[2], floor], rule, 200);
  assert.ok(!blocked.a._links(rule, blocked.w).some((l) => l.to === cards[2]), 'no hop through another platform');
});

/** An actor that can fly and keeps in view, standing on `on`, with the viewport at `vp` (stage coordinates). */
function catching(platforms, on, x, vp, attrs = {}) {
  const { a, w } = standing(platforms, on, x);
  globalThis.innerHeight = vp.b - vp.t;
  const events = [], portals = [];
  w.viewport = () => vp;
  Object.assign(a, {
    anims: { jump: 1, fly: 'fly', fall: 'fall', idle: 'idle' },
    sprite: { groundOffset: 96 },
    _ready: true,
    dispatchEvent: (e) => events.push(e),
    getAttribute: (n) => attrs[n] ?? null,
    _setActivity(s) { this.activity = s; },
    _play() {},
    _boost() {},
  });
  a.can = (what) => what === 'jump' || what === 'fly';
  Object.defineProperty(a, 'stage', { value: { world: w, _openPortal: (px, py, width) => { portals.push({ px, py, width }); return { close() {} }; } } });
  const how = () => events.filter((e) => e.type === 'pixel-catchup').map((e) => e.detail.how);
  return { a, w, how, portals };
}

test('catchUp: flies back after a slow scroll, drops in after a fast one (out of a portal with drop-in="portal")', () => {
  // Scrolled up: the goose is on a rule far below the screen; a card is on screen above it.
  const card = { x1: 100, x2: 440, y: 400 }, low = { x1: 100, x2: 1160, y: 2400 }, floor = { x1: 0, x2: 1280, y: 3000, floor: true };
  const vp = { t: 0, b: 900, l: 0, r: 1280 };

  const slow = catching([card, low, floor], low, 300, vp);
  assert.equal(slow.a.catchUp(), 'fly');
  assert.deepEqual(slow.how(), ['fly']);
  assert.equal(slow.a.plan[0].type, 'fly');
  assert.equal(slow.a.plan[0].p, card);

  const fast = catching([card, low, floor], low, 300, vp);
  assert.equal(fast.a.catchUp({ fast: true }), 'drop');
  assert.equal(fast.a.activity, 'falling');
  assert.ok(fast.a.y < vp.t, 'falls in from above the screen');
  assert.equal(fast.portals.length, 0);

  const portal = catching([card, low, floor], low, 300, vp, { 'drop-in': 'portal' });
  assert.equal(portal.a.catchUp({ fast: true }), 'drop');
  assert.equal(portal.portals.length, 1, 'a portal opens');
  const { py } = portal.portals[0];
  assert.ok(py > vp.t && py < card.y, 'on screen, above where it lands');
  assert.ok(portal.a.y <= py, 'starting hidden above the portal line');
});

test('fly: lands exactly on the target spot, with a rise on the way', () => {
  const card = { x1: 100, x2: 440, y: 400 }, low = { x1: 100, x2: 1160, y: 2400 };
  const { a } = catching([card, low], low, 300, { t: 0, b: 900, l: 0, r: 1280 });
  const st = { type: 'fly', p: card, x: 250, t: 0 };
  let done = false, minY = Infinity, steps = 0;
  while (!done && steps++ < 1000) { done = a._do_fly(st, 1 / 60); minY = Math.min(minY, a.y); }
  assert.ok(done, 'arrives');
  assert.equal(a.x, 250);
  assert.equal(a.y, card.y);
  assert.equal(a.platform, card);
  assert.ok(steps / 60 <= 2.5, 'in at most about 2.4 s');
  assert.ok(minY >= card.y - 96 * 1.5 - 1, 'the rise is at most one and a half heights above the line');
});

test('follow: gets under the target, leaps at it overhead, routes or flies to another surface', () => {
  const rule = { x1: 100, x2: 1160, y: 900 }, card = { x1: 100, x2: 440, y: 1110 }, high = { x1: 600, x2: 900, y: 300 };
  const floor = { x1: 0, x2: 1280, y: 3000, floor: true };
  const { a, w } = catching([rule, card, high, floor], rule, 300, { t: 0, b: 1200, l: 0, r: 1280 });
  a._jumpTimes = () => ({ flightMs: 400, totalMs: 600 });

  // Over the same surface, to the side: run under it.
  let plan = a._chasePlan({ x: 700, y: 850 }, w);
  assert.equal(plan[0].type, 'walk');
  assert.equal(plan[0].p, rule);
  assert.ok(Math.abs(plan[0].x - 700) < 1);

  // Just overhead: leap high enough to reach it.
  plan = a._chasePlan({ x: 310, y: 900 - 96 * 1.8 }, w);
  assert.equal(plan[0].type, 'jump');
  assert.equal(plan[0].p, rule, 'comes back down where it took off');
  assert.ok(plan[0].lift >= 96 * 1.2, 'a big leap');

  // Over a card below: hop down there.
  plan = a._chasePlan({ x: 250, y: 1080 }, w);
  assert.ok(plan.some((st) => st.type === 'jump' && st.p === card));

  // Over a surface far above, out of reach: fly there.
  plan = a._chasePlan({ x: 750, y: 250 }, w);
  assert.equal(plan[0].type, 'fly');
  assert.equal(plan[0].p, high);
});

test('follow: a catch within reach of the head ends the chase and resolves true', () => {
  const rule = { x1: 100, x2: 1160, y: 900 };
  const { a, w } = catching([rule], rule, 300, { t: 0, b: 1200, l: 0, r: 1280 });
  let resolved = null;
  a.facing = 1;
  a.plan = [];
  a._follow = { el: {}, within: 40, at: 0, resolve: (v) => (resolved = v) };
  a._followPoint = () => ({ x: 600, y: 850 });
  assert.equal(a._caught(w), false);
  assert.ok(a._follow, 'still chasing when far');
  a._followPoint = () => ({ x: 300 + 24, y: 900 - 58 });   // at the head
  a._caught(w);
  assert.equal(a._follow, null);
  assert.equal(resolved, true);
});

test('goTo: flies when there is no way to walk there', () => {
  const low = { x1: 100, x2: 1160, y: 2400 }, high = { x1: 600, x2: 900, y: 300 };
  const { a, w } = catching([low, high], low, 300, { t: 0, b: 900, l: 0, r: 1280 });
  a._busy = () => false;
  globalThis.Element ??= class {};   // goTo tells elements from points
  w.below = (x, y) => (y <= 300 ? high : low);
  assert.equal(a.goTo({ x: 750, y: 299 }), true);
  assert.equal(a.plan[0].type, 'fly');
  assert.equal(a.plan[0].p, high);
  a.can = (what) => what === 'jump';
  assert.equal(a.goTo({ x: 750, y: 299 }), false, 'without flying it cannot get there');
});

test('follow: heads down towards the carrot, and carries on with the plan when a step ends', () => {
  // On the form's rule, the carrot over a rule below and to the right. When the first step (the walk to the edge)
  // ends there is no current step for a frame; re-planning then would start with that walk again, forever.
  const upper = { x1: 114, x2: 712, y: 2712 }, lower = { x1: 114, x2: 1166, y: 3067 };
  const { a, w } = catching([upper, lower], upper, 205, { t: 2400, b: 3300, l: 0, r: 1280 });
  a._jumpTimes = () => ({ flightMs: 400, totalMs: 600 });
  a._follow = { el: {}, within: 40, at: 0, resolve: null };
  a._followPoint = () => ({ x: 1000, y: 2990 });
  a._step = null;
  a.plan = [];
  a._chase(w);
  const [first, second] = a.plan;
  assert.equal(first.type, 'walk');
  assert.ok(first.x > 600, 'it goes down at the end nearer the carrot, not the end nearer itself');
  assert.ok(second.p === lower, 'and then down onto the lower rule');
  a.plan.shift();   // the first step, just finished
  a._chase(w);
  assert.equal(a.plan[0], second, 'the next step is still next, not a new walk to the edge');
});

test('follow: too high to leap, it flies up to the target, then falls back down', () => {
  const rule = { x1: 100, x2: 1160, y: 900 }, floor = { x1: 0, x2: 1280, y: 3000, floor: true };
  const { a, w } = catching([rule, floor], rule, 300, { t: 0, b: 1200, l: 0, r: 1280 });
  a._jumpTimes = () => ({ flightMs: 400, totalMs: 600 });
  const t = { x: 360, y: 900 - 96 * 3.5 };
  const [fly] = a._chasePlan(t, w);
  assert.equal(fly.type, 'fly');
  assert.equal(fly.p, undefined, 'to a point in the air, not a surface');
  // It flies there with its head at the target, and starts to fall once it arrives.
  let fell = false;
  a._fall = () => { fell = true; };
  const st = { ...fly, t: 0 };
  for (let i = 0; i < 1000 && !a._do_fly(st, 1 / 60); i++);
  assert.ok(Math.hypot(a.x + 96 * 0.25 - t.x, a.y - 96 * 0.6 - t.y) < 1, 'head at the target');
  assert.ok(fell, 'then it falls');
});
