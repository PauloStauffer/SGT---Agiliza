import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Clock3, Plus, Target } from "lucide-react";
import { useState } from "react";

import { AppButton } from "@/components/AppButton";
import { weekDates } from "@/lib/agenda-calendar";
import { fmtMin } from "@/lib/agiliza-data";
import { summarizeWeek, type TimeEntry } from "@/lib/life-wheel";
import { cn } from "@/lib/utils";

const tones = [
  { fill: "fill-primary", text: "text-primary", soft: "bg-primary-soft", dot: "bg-primary" },
  {
    fill: "fill-highlight",
    text: "text-highlight-foreground",
    soft: "bg-highlight-soft",
    dot: "bg-highlight",
  },
  { fill: "fill-success", text: "text-success", soft: "bg-success-soft", dot: "bg-success" },
  { fill: "fill-info", text: "text-info", soft: "bg-info-soft", dot: "bg-info" },
  {
    fill: "fill-warning",
    text: "text-warning-foreground",
    soft: "bg-warning-soft",
    dot: "bg-warning",
  },
  { fill: "fill-danger", text: "text-danger", soft: "bg-danger-soft", dot: "bg-danger" },
];

const point = (radius: number, angle: number) =>
  `${250 + radius * Math.cos(angle)},${250 + radius * Math.sin(angle)}`;

const sector = (radius: number, start: number, end: number) =>
  `M250,250 L${point(radius, start)} A${radius},${radius} 0 0 1 ${point(radius, end)} Z`;

type LifeWheelProps = {
  entries: TimeEntry[];
  date: string;
  setDate: (value: string) => void;
  areas: string[];
  goals: Record<string, number>;
  setGoal: (area: string, minutes: number) => void;
  saveGoal: (area: string, minutes: number) => void;
  plan: (area: string, date: string) => void;
};

export function LifeWheel({
  entries,
  date,
  setDate,
  areas,
  goals,
  setGoal,
  saveGoal,
  plan,
}: LifeWheelProps) {
  const [selected, setSelected] = useState("Trabalho");
  const { total, rows } = summarizeWeek(entries, date, goals, areas);
  const active = rows.find((row) => row.name === selected) ?? rows[0];
  const activeIndex = Math.max(
    0,
    rows.findIndex((row) => row.name === active?.name),
  );
  const tone = tones[activeIndex % tones.length] ?? tones[0]!;
  const days = weekDates(date);
  const scale = Math.max(60, ...rows.map((row) => Math.max(row.minutes, row.goal)));
  const unknown = rows.reduce((sum, row) => sum + row.unknown, 0);

  const shiftWeek = (offset: number) => {
    setDate(format(addDays(new Date(`${date}T12:00:00`), offset), "yyyy-MM-dd"));
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow">Equilíbrio da rotina</p>
          <h2 className="mt-1 font-display text-2xl font-bold">Roda da Vida</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Tempo planejado na semana por área da vida
          </p>
        </div>
        <div className="flex items-center gap-1">
          <AppButton
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Semana anterior da roda"
            onClick={() => shiftWeek(-7)}
          >
            <ChevronLeft className="size-4" />
          </AppButton>
          <span className="text-sm font-semibold">
            {format(new Date(`${days[0]}T12:00:00`), "d MMM", { locale: ptBR })} –{" "}
            {format(new Date(`${days[6]}T12:00:00`), "d MMM yyyy", { locale: ptBR })}
          </span>
          <AppButton
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Próxima semana da roda"
            onClick={() => shiftWeek(7)}
          >
            <ChevronRight className="size-4" />
          </AppButton>
        </div>
      </section>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,1fr)]">
        <section aria-label="Distribuição de tempo por área" className="min-w-0">
          <div className="mx-auto w-full max-w-[560px]">
            <svg
              viewBox="0 0 490 500"
              role="img"
              aria-label={`Roda da Vida: ${fmtMin(total)} planejados nesta semana`}
              className="block aspect-square w-full"
            >
              {rows.map((row, index) => {
                const start = -Math.PI / 2 + (index * Math.PI * 2) / rows.length;
                const end = start + (Math.PI * 2) / rows.length;
                const radius = (180 * row.minutes) / scale;
                const color = tones[index % tones.length] ?? tones[0]!;
                const middle = (start + end) / 2;
                const labelX = 250 + 216 * Math.cos(middle);
                const labelY = 250 + 216 * Math.sin(middle);

                return (
                  <g key={row.name}>
                    <path d={sector(180, start, end)} className={cn(color.fill, "opacity-10")} />
                    {radius > 0 && (
                      <path
                        d={sector(radius, start, end)}
                        className={cn(
                          color.fill,
                          row.name === active?.name ? "opacity-80" : "opacity-50",
                        )}
                      >
                        <title>
                          {row.name}: {fmtMin(row.minutes)} · {Math.round(row.share)}% do tempo
                        </title>
                      </path>
                    )}
                    {row.goal > 0 && (
                      <path
                        d={`M${point((180 * row.goal) / scale, start)} A${(180 * row.goal) / scale},${(180 * row.goal) / scale} 0 0 1 ${point((180 * row.goal) / scale, end)}`}
                        className="fill-none stroke-foreground"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                      />
                    )}
                    <line
                      x1="250"
                      y1="250"
                      x2={250 + 180 * Math.cos(start)}
                      y2={250 + 180 * Math.sin(start)}
                      className="stroke-border"
                    />
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      className="fill-foreground text-[12px] font-semibold"
                    >
                      {row.name}
                    </text>
                    <text
                      x={labelX}
                      y={labelY + 16}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[11px]"
                    >
                      {fmtMin(row.minutes)}
                    </text>
                  </g>
                );
              })}
              {Array.from({ length: 10 }, (_, index) => (
                <circle
                  key={index}
                  cx="250"
                  cy="250"
                  r={(index + 1) * 18}
                  className="fill-none stroke-border"
                  strokeWidth="0.8"
                />
              ))}
              <circle cx="250" cy="250" r="37" className="fill-card stroke-border" />
              <text
                x="250"
                y="249"
                textAnchor="middle"
                className="fill-foreground text-[15px] font-bold"
              >
                {fmtMin(total)}
              </text>
              <text
                x="250"
                y="265"
                textAnchor="middle"
                className="fill-muted-foreground text-[10px]"
              >
                na semana
              </text>
            </svg>
          </div>
          <div className="flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
            <span>Centro: 0h · borda: {fmtMin(scale)}</span>
            <span className="flex items-center gap-2">
              <span className="w-5 border-t-2 border-dashed border-foreground" />
              Meta semanal
            </span>
          </div>
          {!total && (
            <p role="status" className="mt-5 text-center text-sm text-muted-foreground">
              Nenhum tempo planejado nesta semana.
            </p>
          )}
        </section>

        <section className="min-w-0 space-y-5" aria-label="Planejamento por área">
          <div className="grid grid-cols-2 gap-2">
            {rows.map((row, index) => {
              const color = tones[index % tones.length] ?? tones[0]!;
              return (
                <AppButton
                  type="button"
                  key={row.name}
                  variant="ghost"
                  aria-pressed={active?.name === row.name}
                  onClick={() => setSelected(row.name)}
                  className={cn(
                    "h-auto min-h-16 justify-start rounded-lg border px-3 py-3 text-left",
                    color.soft,
                    active?.name === row.name
                      ? "border-foreground/40 ring-1 ring-foreground/20"
                      : "border-transparent",
                  )}
                >
                  <span className={cn("size-2 shrink-0 rounded-full", color.dot)} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm text-foreground">{row.name}</span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {fmtMin(row.minutes)} · {Math.round(row.share)}%
                    </span>
                  </span>
                </AppButton>
              );
            })}
          </div>

          {active && (
            <div className="border-t border-border pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold">{active.name}</h3>
                <Clock3 className={cn("size-5", tone.text)} />
              </div>
              <dl className="my-4 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Tempo planejado</dt>
                  <dd className="mt-1 text-lg font-bold">{fmtMin(active.minutes)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Atividades</dt>
                  <dd className="mt-1 text-lg font-bold">{active.count}</dd>
                </div>
              </dl>
              <label className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <Target className="size-4 text-muted-foreground" />
                  Meta semanal (horas)
                </span>
                <input
                  type="number"
                  min="0"
                  max="168"
                  step="0.5"
                  aria-label={`Meta semanal de ${active.name} em horas`}
                  value={active.goal / 60}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value) && value >= 0 && value <= 168) {
                      setGoal(active.name, Math.round(value * 60));
                    }
                  }}
                  onBlur={() => saveGoal(active.name, active.goal)}
                  className="h-10 w-24 rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <p className="mb-4 mt-3 text-sm text-muted-foreground">
                {!active.goal
                  ? "Sem meta definida."
                  : active.remaining
                    ? `Faltam ${fmtMin(active.remaining)} para a meta semanal.`
                    : "Meta semanal atingida."}
              </p>
              <AppButton
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => plan(active.name, date)}
              >
                <Plus className="size-4" />
                Planejar tarefa em {active.name}
              </AppButton>
            </div>
          )}
        </section>
      </div>

      <section className="border-t border-border py-4 text-xs leading-5 text-muted-foreground">
        <p>
          A roda mostra tempo estimado das tarefas e compromissos, não tempo efetivamente gasto nem
          avaliação de satisfação. Itens separados são somados mesmo quando representam a mesma
          atividade.
        </p>
        {unknown > 0 && (
          <p className="mt-1 text-warning-foreground">
            {unknown} compromisso(s) sem duração não entram no total.
          </p>
        )}
        <p className="mt-1">Metas são salvas nas preferências da sua conta.</p>
      </section>
    </div>
  );
}
