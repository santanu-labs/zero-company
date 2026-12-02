export type StandupSlot = "morning" | "evening";

export interface ScheduleConfig {
  timezone: string;
  morningTime: string;
  eveningTime: string;
  weekdaysOnly: boolean;
  /** Minutes after the slot time during which a tick may still start it. */
  windowMinutes?: number;
}

export interface LocalClock {
  date: string; // YYYY-MM-DD in the configured timezone
  minutes: number; // minutes since local midnight
  weekday: number; // 0 = Sunday
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function parseClockTime(value: string): number {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) throw new Error(`Invalid time "${value}", expected HH:MM`);
  return Number(match[1]) * 60 + Number(match[2]);
}

export function localClock(now: Date, timezone: string): LocalClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  };
}

/**
 * Returns the slot that should start now, or null. `alreadyStarted` tells the
 * scheduler which slots already ran on the local date, so a 5-minute tick
 * starts each standup exactly once.
 */
export function dueSlot(
  now: Date,
  config: ScheduleConfig,
  alreadyStarted: (slot: StandupSlot, localDate: string) => boolean,
): { slot: StandupSlot; localDate: string } | null {
  const clock = localClock(now, config.timezone);
  if (config.weekdaysOnly && (clock.weekday === 0 || clock.weekday === 6)) return null;
  const window = config.windowMinutes ?? 15;
  const slots: Array<[StandupSlot, string]> = [
    ["morning", config.morningTime],
    ["evening", config.eveningTime],
  ];
  for (const [slot, time] of slots) {
    const start = parseClockTime(time);
    if (clock.minutes >= start && clock.minutes < start + window && !alreadyStarted(slot, clock.date)) {
      return { slot, localDate: clock.date };
    }
  }
  return null;
}
