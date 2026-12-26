const DURATION_PATTERN = /^(\d+)([smhdw])$/;

type DurationUnit = 's' | 'm' | 'h' | 'd' | 'w';

const UNIT_TO_MS: Record<DurationUnit, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/** Converts a simple duration such as `15m`, `24h`, or `30d` into milliseconds. */
export function parseDurationToMs(duration: string): number {
  const match = DURATION_PATTERN.exec(duration.trim());

  if (!match) {
    throw new Error(`Invalid duration "${duration}". Use a value like 15m, 24h, or 30d.`);
  }

  const [, amountText, unit] = match;

  return Number(amountText) * UNIT_TO_MS[unit as DurationUnit];
}
