// sample() watts with a fake clock and fake energy counters, plus missing SMC access.
const assert = require('node:assert');

let ns = 0n;
process.hrtime.bigint = () => ns;
require('node:timers/promises').setTimeout = async (ms) => {
  ns += BigInt(Math.round(ms * 1e6));
};

// 1 W until t = 30 s, 40 W afterwards; counter published every `step` seconds
const joules = (t, step) => {
  const p = Math.floor(t / step + 1e-9) * step;
  return p < 30 ? p : 30 + (p - 30) * 40;
};
let cpuStep = 0;
const energy = (channel, a, b, step) => ({
  group: 'Energy Model',
  channel,
  unit: 'mJ',
  value: (joules(b.t, step) - joules(a.t, step)) * 1000,
});
const fake = {
  pmgr: () => ({}),
  irSample: () => ({ t: Number(ns) / 1e9 }),
  irDelta: (a, b, suffix = '') =>
    [
      energy('CPU Energy', a, b, cpuStep),
      energy('GPU Energy', a, b, 0.05),
    ].filter((c) => c.channel.endsWith(suffix)),
  sysctlString: () => null,
  sysctlNumber: () => null,
  gpuCores: () => null,
  smcRead: () => {
    throw new Error('Failed to open AppleSMC');
  },
};
const id = require.resolve('../build/Release/macos_smc_native.node');
require.cache[id] = { id, filename: id, loaded: true, exports: fake };
const lib = require.resolve('../lib/index.js');

// polling only sees counter updates to within 250 ms
const near = (v, want) =>
  assert.ok(v !== null && Math.abs(v - want) <= want * 0.15, `${v} W, ${want}`);

(async () => {
  // counters: continuous (up to macOS 26) and every 2.1 s (macOS 27)
  for (const step of [0.05, 2.1]) {
    cpuStep = step;
    ns = 0n;
    delete require.cache[lib];
    const smc = require('../lib/index.js');

    near((await smc.sample(1000)).cpu.watts, 1);
    // load starts after a pause: must not average over the pause
    ns = 32_000_000_000n;
    const s = await smc.sample(1000);
    near(s.cpu.watts, 40);
    near(s.gpu.watts, 40);
    // anchor expires while waiting for the next update: still a value
    ns += 4_500_000_000n;
    near((await smc.sample(100)).cpu.watts, 40);

    assert.strictEqual(s.system.watts, null);
    assert.deepStrictEqual(smc.fans(), []);
    const t = smc.temperatures();
    assert.deepStrictEqual(t.cpu, { max: null, avg: null, sensors: [] });
    assert.strictEqual(t.battery, null);
  }
  console.log('Watts fixture ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
