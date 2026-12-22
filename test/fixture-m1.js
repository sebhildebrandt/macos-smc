// M1 path (fixed tables 1/5 by channel name, Hz tables) with a fake native module.
// Runs on any build; the smoke test only covers the chip it runs on.
const assert = require('node:assert');

const hz = (...mhz) => mhz.flatMap((f) => [f * 1e6, 800]);
// E and P tables have the same length, so a match by state count would pick the wrong one
const pmgr = {
  'voltage-states1-sram': hz(600, 972, 1332, 1704, 2064),
  'voltage-states5-sram': hz(600, 1284, 1968, 2724, 3204),
  'voltage-states9': hz(396, 528, 720, 924, 1128, 1278),
};
const states = (names, busy) =>
  names.map((name) => ({ name, residency: busy[name] ?? 0 }));
const cpuStates = ['IDLE', 'V0', 'V1', 'V2', 'V3', 'V4'];
const cpu = (channel, busy) => ({
  group: 'CPU Stats',
  channel,
  states: states(cpuStates, busy),
});
const channels = [
  cpu('ECPU0', { IDLE: 500, V4: 500 }),
  ...[1, 2, 3].map((i) => cpu(`ECPU${i}`, { IDLE: 1000 })),
  cpu('PCPU0', { V1: 250, V4: 750 }),
  ...[1, 2, 3].map((i) => cpu(`PCPU${i}`, { IDLE: 1000 })),
  {
    group: 'GPU Stats',
    channel: 'GPUPH',
    states: states(['OFF', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'], {
      OFF: 500,
      P6: 500,
    }),
  },
];
const sysctl = {
  'machdep.cpu.brand_string': 'Apple M1',
  'hw.model': 'MacBookAir10,1',
  'hw.perflevel0.name': 'Performance',
  'hw.perflevel1.name': 'Efficiency',
  'hw.nperflevels': 2,
  'hw.perflevel0.physicalcpu': 4,
  'hw.perflevel1.physicalcpu': 4,
  'hw.physicalcpu': 8,
  'hw.memsize': 8 * 2 ** 30,
};
const fake = {
  pmgr: () => pmgr,
  irSample: () => ({}),
  irDelta: () => channels,
  sysctlString: (k) => sysctl[k] ?? null,
  sysctlNumber: (k) => sysctl[k] ?? null,
  gpuCores: () => 8,
};
const id = require.resolve('../build/Release/macos_smc_native.node');
require.cache[id] = { id, filename: id, loaded: true, exports: fake };

const smc = require('../lib/index.js');

(async () => {
  const f = await smc.frequencies();
  assert.deepStrictEqual(f.cpu.tiers, [
    { name: 'Performance', cores: 4, mhz: 2724, maxMhz: 3204, usage: 25 },
    { name: 'Efficiency', cores: 4, mhz: 2064, maxMhz: 2064, usage: 12.5 },
  ]);
  const [e0, e1] = f.cpu.cores;
  const p0 = f.cpu.cores[4];
  assert.deepStrictEqual(e0, {
    name: 'ECPU0',
    tier: 'Efficiency',
    mhz: 2064,
    minMhz: 600,
    maxMhz: 2064,
    usage: 50,
  });
  assert.strictEqual(e1.mhz, null);
  assert.deepStrictEqual(p0, {
    name: 'PCPU0',
    tier: 'Performance',
    mhz: 2724,
    minMhz: 600,
    maxMhz: 3204,
    usage: 100,
  });
  assert.deepStrictEqual(f.gpu, { mhz: 1278, maxMhz: 1278, usage: 50 });
  console.log('M1 fixture ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
