import {
  createDefaultAvailabilityGrid,
  isAvailabilityGrid,
  type AvailabilityKind,
} from "@/components/AvailabilityGrid";
import type { CalendarItem } from "@/lib/agenda-calendar";

export type ScheduledItem = CalendarItem & {
  duration?: number | undefined;
  endTime?: string | undefined;
  priority?: string | undefined;
};

export type ScheduleConflict = {
  id: string;
  date: string;
  itemA: ScheduledItem;
  itemB: ScheduledItem;
  reason: string;
};

export type PeriodLoad = {
  date: string;
  period: "Manhã" | "Tarde" | "Noite";
  availability: AvailabilityKind;
  capacityMinutes: number;
  scheduledMinutes: number;
  overloaded: boolean;
};

export type SlotSuggestion = {
  taskId: string;
  title: string;
  area: string;
  date: string;
  time: string;
  period: "Manhã" | "Tarde" | "Noite";
  duration: number;
  reason: string;
};

const PERIOD_WINDOWS: Record<
  "Manhã" | "Tarde" | "Noite",
  { row: number; startMin: number; endMin: number; capacityMin: number }
> = {
  Manhã: { row: 0, startMin: 8 * 60, endMin: 12 * 60, capacityMin: 240 },
  Tarde: { row: 1, startMin: 13 * 60, endMin: 18 * 60, capacityMin: 240 },
  Noite: { row: 2, startMin: 18 * 60 + 30, endMin: 22 * 60 + 30, capacityMin: 240 },
};

const PRIORITY_WEIGHT: Record<string, number> = {
  "Muito alta": 4,
  Alta: 3,
  Média: 2,
  Baixa: 1,
};

function parseMinutes(time?: string): number | null {
  if (!time || !time.includes(":")) return null;
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function formatMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getInterval(item: ScheduledItem): [number, number] | null {
  const start = parseMinutes(item.time);
  if (start === null) return null;
  const explicitEnd = parseMinutes(item.endTime);
  if (explicitEnd !== null && explicitEnd > start) {
    return [start, explicitEnd];
  }
  const dur = item.duration && item.duration > 0 ? item.duration : item.kind === "appointment" ? 60 : 45;
  return [start, start + dur];
}

function dayColumnIndex(dateStr: string): number {
  const jsDay = new Date(`${dateStr}T12:00:00`).getDay(); // 0 = Dom, 1 = Seg...
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function extractGrid(availability?: Record<string, unknown> | AvailabilityKind[][]): AvailabilityKind[][] {
  if (isAvailabilityGrid(availability)) return availability;
  if (availability && typeof availability === "object" && !Array.isArray(availability)) {
    const candidate = availability["grid"];
    if (isAvailabilityGrid(candidate)) return candidate;
  }
  return createDefaultAvailabilityGrid();
}

/**
 * 1. Detecta sobreposições de horário entre tarefas e compromissos no mesmo dia.
 */
export function detectScheduleConflicts(items: ScheduledItem[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const active = items.filter((i) => !i.done && Boolean(i.time));

  const byDate = new Map<string, ScheduledItem[]>();
  for (const item of active) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  for (const [date, dayItems] of byDate.entries()) {
    const sorted = [...dayItems].sort((a, b) => a.time.localeCompare(b.time));
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i]!;
      const intA = getInterval(a);
      if (!intA) continue;

      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j]!;
        const intB = getInterval(b);
        if (!intB) continue;

        if (intB[0] < intA[1]) {
          conflicts.push({
            id: `${a.id}__${b.id}`,
            date,
            itemA: a,
            itemB: b,
            reason: `"${a.title}" (${formatMinutes(intA[0])}–${formatMinutes(intA[1])}) sobrepõe "${b.title}" (${formatMinutes(intB[0])}–${formatMinutes(intB[1])})`,
          });
        }
      }
    }
  }

  return conflicts;
}

/**
 * 2. Calcula a carga agendada por dia e turno vs. a grade de disponibilidade do usuário.
 */
export function analyzePeriodLoads(
  days: string[],
  items: ScheduledItem[],
  availability?: Record<string, unknown> | AvailabilityKind[][],
): PeriodLoad[] {
  const grid = extractGrid(availability);
  const loads: PeriodLoad[] = [];

  for (const date of days) {
    const col = dayColumnIndex(date);
    for (const period of ["Manhã", "Tarde", "Noite"] as const) {
      const meta = PERIOD_WINDOWS[period];
      const kind = grid[meta.row]?.[col] ?? "Livre";
      const capacityMinutes = kind === "Livre" ? meta.capacityMin : 0;

      const scheduledMinutes = items
        .filter((item) => !item.done && item.date === date && Boolean(item.time))
        .reduce((acc, item) => {
          const interval = getInterval(item);
          if (!interval) return acc;
          const overlapStart = Math.max(interval[0], meta.startMin);
          const overlapEnd = Math.min(interval[1], meta.endMin);
          return overlapEnd > overlapStart ? acc + (overlapEnd - overlapStart) : acc;
        }, 0);

      loads.push({
        date,
        period,
        availability: kind,
        capacityMinutes,
        scheduledMinutes,
        overloaded:
          (kind === "Indisponível" && scheduledMinutes > 0) ||
          (kind === "Livre" && scheduledMinutes > capacityMinutes),
      });
    }
  }

  return loads;
}

/**
 * 3. Sugere horários livres na semana para tarefas sem horário definido.
 */
export function suggestTaskSlots(
  days: string[],
  items: ScheduledItem[],
  availability?: Record<string, unknown> | AvailabilityKind[][],
): SlotSuggestion[] {
  const grid = extractGrid(availability);
  const suggestions: SlotSuggestion[] = [];

  // Tarefas sem horário definido ordenadas por data e prioridade
  const unscheduled = items
    .filter((item) => item.kind === "task" && !item.done && !item.time)
    .sort((a, b) => {
      const dateDiff = a.date.localeCompare(b.date);
      if (dateDiff !== 0) return dateDiff;
      return (PRIORITY_WEIGHT[b.priority ?? "Média"] ?? 2) - (PRIORITY_WEIGHT[a.priority ?? "Média"] ?? 2);
    });

  if (unscheduled.length === 0) return [];

  // Mapa de intervalos ocupados por dia (compromissos + tarefas já agendadas + sugestões já alocadas)
  const occupiedByDay = new Map<string, [number, number][]>();
  for (const day of days) {
    const intervals = items
      .filter((i) => !i.done && i.date === day && Boolean(i.time))
      .map((i) => getInterval(i))
      .filter((iv): iv is [number, number] => iv !== null)
      .sort((a, b) => a[0] - b[0]);
    occupiedByDay.set(day, intervals);
  }

  for (const task of unscheduled) {
    const duration = task.duration && task.duration > 0 ? task.duration : 45;
    // Tenta primeiro no próprio dia da tarefa, depois nos dias seguintes da semana
    const candidateDays = days.includes(task.date)
      ? [task.date, ...days.filter((d) => d > task.date)]
      : days;

    let placed = false;

    for (const day of candidateDays) {
      if (placed) break;
      const col = dayColumnIndex(day);
      const dayIntervals = occupiedByDay.get(day) ?? [];

      for (const period of ["Manhã", "Tarde", "Noite"] as const) {
        if (placed) break;
        const meta = PERIOD_WINDOWS[period];
        const kind = grid[meta.row]?.[col] ?? "Livre";

        // Prioriza turnos marcados como "Livre" ou compatíveis com a área (ex: Trabalho/Estudo)
        const matchesArea =
          (kind === "Trabalho" && task.area.toLowerCase().includes("trabalh")) ||
          (kind === "Estudo" && task.area.toLowerCase().includes("estud"));

        if (kind !== "Livre" && !matchesArea) continue;

        // Varre janelas livres de 15 em 15 minutos dentro do turno
        for (let cursor = meta.startMin; cursor + duration <= meta.endMin; cursor += 15) {
          const candidateEnd = cursor + duration;
          const hasOverlap = dayIntervals.some(
            ([occStart, occEnd]) => cursor < occEnd && candidateEnd > occStart,
          );

          if (!hasOverlap) {
            dayIntervals.push([cursor, candidateEnd]);
            dayIntervals.sort((a, b) => a[0] - b[0]);
            occupiedByDay.set(day, dayIntervals);

            suggestions.push({
              taskId: task.id,
              title: task.title,
              area: task.area,
              date: day,
              time: formatMinutes(cursor),
              period,
              duration,
              reason:
                kind === "Livre"
                  ? `Turno livre (${period.toLowerCase()}) sem conflitos`
                  : `Bloco dedicado a ${kind.toLowerCase()}`,
            });
            placed = true;
            break;
          }
        }
      }
    }
  }

  return suggestions;
}