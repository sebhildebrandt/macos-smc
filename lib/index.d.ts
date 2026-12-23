export interface SmcValue {
  key: string;
  value: number;
}

export interface CoreTier {
  /** perflevel name, e.g. "Performance", "Efficiency", "Super" */
  name: string | null;
  cores: number;
}

export interface Chip {
  /** e.g. "Apple M5 Max" */
  name: string | null;
  /** e.g. "Mac17,7" */
  model: string | null;
  generation: number | null;
  variant: 'Pro' | 'Max' | 'Ultra' | null;
  cpuCores: number | null;
  /** perflevel0 = fastest */
  tiers: CoreTier[];
  gpuCores: number | null;
  memoryBytes: number | null;
}

export interface SensorGroup {
  max: number | null;
  avg: number | null;
  sensors: SmcValue[];
}

/** °C */
export interface Temperatures {
  cpu: SensorGroup;
  gpu: SensorGroup;
  battery: number | null;
  ssd: number | null;
  wifi: number | null;
}

export interface Fan {
  id: number;
  rpm: number;
  min: number | null;
  max: number | null;
  target: number | null;
  /** rpm position within min..max, 0–100 */
  percent: number | null;
}

export interface CpuTierSample {
  name: string | null;
  cores: number;
  /** residency-weighted active frequency */
  mhz: number | null;
  maxMhz: number | null;
  /** 0–100 */
  usage: number | null;
}

export interface CpuCoreSample {
  /** IOReport channel, e.g. "PCPU0" */
  name: string;
  tier: string | null;
  mhz: number | null;
  usage: number | null;
}

export interface Sample {
  /** actual measured interval in ms */
  interval: number;
  cpu: {
    mhz: number | null;
    usage: number | null;
    watts: number | null;
    tiers: CpuTierSample[];
    cores: CpuCoreSample[];
  };
  gpu: {
    mhz: number | null;
    maxMhz: number | null;
    usage: number | null;
    watts: number | null;
  };
  ane: { watts: number | null };
  dram: { watts: number | null };
  system: {
    /** SMC PSTR, total system power */
    watts: number | null;
    /** SMC PDTR, AC adapter input power */
    adapterWatts: number | null;
    /** SMC PHPC, SoC heat dissipation estimate */
    socHeatWatts: number | null;
  };
}

export interface CpuCoreFrequency extends CpuCoreSample {
  /** lowest / highest DVFS state of this core */
  minMhz: number | null;
  maxMhz: number | null;
}

export interface Frequencies {
  /** measured interval in ms (time since the previous call) */
  interval: number;
  cpu: {
    mhz: number | null;
    usage: number | null;
    tiers: CpuTierSample[];
    cores: CpuCoreFrequency[];
  };
  gpu: {
    mhz: number | null;
    maxMhz: number | null;
    usage: number | null;
  };
}

export function version(): string;
export function chip(): Chip;
export function temperatures(): Temperatures;
export function fans(): Fan[];
/**
 * @param intervalMs 0–60000, default 500. Rejects with RangeError otherwise.
 * CPU/ANE/DRAM watts older than 3.5 s make it wait for the next counter update (up to 2.5 s more,
 * 5 s on the first call or more than 5 s after the last counter update used).
 * `sample(0)` never waits: MHz, usage and GPU watts are always null (they need two readings),
 * CPU/ANE/DRAM watts may be. Use `frequencies()` for MHz / usage without waiting.
 */
export function sample(intervalMs?: number): Promise<Sample>;
/**
 * CPU / GPU frequencies and usage since the previous call - returns without waiting.
 * The first call (or one more than 5 s after the previous) measures ~100 ms, calls less than 50 ms apart wait for the rest.
 */
export function frequencies(): Promise<Frequencies>;
/**
 * Disables the unified buffer cache for a file descriptor opened by node (fcntl F_NOCACHE),
 * e.g. to measure real disk throughput. Already cached pages are not evicted - set it before writing.
 * @returns true if the flag was set
 */
export function noCache(fd: number): boolean;
