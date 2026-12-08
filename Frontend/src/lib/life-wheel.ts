import { weekDates } from "./agenda-calendar.ts";

export const lifeAreas = ["Trabalho", "Estudos", "Saúde", "Pessoal", "Família", "Relacionamento"];

export type TimeEntry = {
  area: string;
  date?: string;
  durationMin?: number | undefined;
  time?: string;
};

const goalPreferencePrefix = "lifeWheelGoal:";

export function lifeWheelGoalPreferenceKey(area: string) {
  return `${goalPreferencePrefix}${area}`;
}

export function readLifeWheelGoals(preferences: Record<string, boolean | string | number>) {
  const goals: Record<string, number> = {};

  for (const [key, value] of Object.entries(preferences)) {
    if (!key.startsWith(goalPreferencePrefix)) continue;
    const minutes = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(minutes) && minutes >= 0 && minutes <= 10080) {
      goals[key.slice(goalPreferencePrefix.length)] = minutes;
    }
  }

  return goals;
}

export function durationMinutes(value: string) {
  const hours = value.match(/(\d+)\s*h/i);
  const minutes = value.match(/(\d+)\s*min/i) ?? value.match(/h\s*(\d+)/i);
  return Number(hours?.[1] ?? 0) * 60 + Number(minutes?.[1] ?? 0);
}

export function appointmentDurationMinutes(startTime: string, endTime: string) {
  const parseTime = (value: string) => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  };

  const start = parseTime(startTime);
  const end = parseTime(endTime);
  if (start === null || end === null || start === end) return undefined;
  return end > start ? end - start : 24 * 60 - start + end;
}

export function summarizeWeek(
  entries: TimeEntry[],
  date: string,
  goals: Record<string, number>,
  areaNames: string[] = [],
) {
  const days = new Set(weekDates(date));
  const names = [...new Set([...lifeAreas, ...areaNames, ...entries.map((entry) => entry.area)])];
  const rows = names.map((name) => {
    const items = entries.filter(
      (entry) => entry.area === name && entry.date && days.has(entry.date),
    );
    const minutes = items.reduce(
      (sum, entry) => sum + Math.max(0, entry.durationMin ?? durationMinutes(entry.time ?? "")),
      0,
    );
    const goal = Math.max(0, goals[name] ?? 0);

    return {
      name,
      minutes,
      goal,
      remaining: Math.max(0, goal - minutes),
      count: items.length,
      unknown: items.filter(
        (entry) => entry.durationMin === undefined && durationMinutes(entry.time ?? "") === 0,
      ).length,
    };
  });
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);

  return {
    total,
    rows: rows.map((row) => ({
      ...row,
      share: total ? (row.minutes / total) * 100 : 0,
    })),
  };
}
