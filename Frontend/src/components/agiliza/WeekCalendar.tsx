import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { AppButton } from "@/components/AppButton";
import type { AvailabilityKind } from "@/components/AvailabilityGrid";
import { cn } from "@/lib/utils";
import { demoDate, itemsFor, weekDates, type CalendarItem } from "@/lib/agenda-calendar";
import {
  analyzePeriodLoads,
  detectScheduleConflicts,
  suggestTaskSlots,
  type ScheduledItem,
  type SlotSuggestion,
} from "@/lib/smart-scheduler";

export function WeekCalendar({
  items,
  save,
  areas,
  availability,
}: {
  items: ScheduledItem[];
  save: (items: CalendarItem[]) => void | Promise<void>;
  areas: string[];
  availability?: Record<string, unknown> | AvailabilityKind[][];
}) {
  const [date, setDate] = useState(demoDate);
  const [draft, setDraft] = useState<CalendarItem[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const days = weekDates(date);
  const first = days[0] ?? date;
  const last = days[6] ?? date;
  const shift = (amount: number) =>
    setDate(format(addDays(new Date(`${date}T12:00:00`), amount), "yyyy-MM-dd"));
  const update = (id: string, patch: Partial<CalendarItem>) =>
    setDraft((current) => current?.map((item) => (item.id === id ? { ...item, ...patch } : item)) ?? null);

  // Inteligência da semana: conflitos, sobrecargas e sugestões
  const weekItems = useMemo(() => items.filter((i) => days.includes(i.date)), [items, days]);
  const conflicts = useMemo(() => detectScheduleConflicts(weekItems), [weekItems]);
  const conflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      ids.add(c.itemA.id);
      ids.add(c.itemB.id);
    }
    return ids;
  }, [conflicts]);

  const periodLoads = useMemo(
    () => analyzePeriodLoads(days, weekItems, availability),
    [days, weekItems, availability],
  );
  const overloadedCount = useMemo(
    () => periodLoads.filter((p) => p.overloaded).length,
    [periodLoads],
  );

  const suggestions = useMemo(
    () => suggestTaskSlots(days, weekItems, availability),
    [days, weekItems, availability],
  );

  const applySuggestion = async (suggestion: SlotSuggestion) => {
    setApplyingId(suggestion.taskId);
    try {
      const updated = items.map((item) =>
        item.id === suggestion.taskId
          ? { ...item, date: suggestion.date, time: suggestion.time }
          : item,
      );
      await save(updated);
    } finally {
      setApplyingId(null);
    }
  };

  const applyAllSuggestions = async () => {
    if (suggestions.length === 0) return;
    setApplyingId("all");
    try {
      const map = new Map(suggestions.map((s) => [s.taskId, s]));
      const updated = items.map((item) => {
        const s = map.get(item.id);
        return s ? { ...item, date: s.date, time: s.time } : item;
      });
      await save(updated);
      setShowSuggestions(false);
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <section aria-label="Calendário semanal" className="mb-6 border-b border-border pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-5 text-primary" />
          <h2 className="section-title">Sua semana</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {suggestions.length > 0 && (
            <AppButton
              variant="secondary"
              size="sm"
              onClick={() => setShowSuggestions((v) => !v)}
              className="border-primary/40 bg-primary-soft/50 text-primary hover:bg-primary-soft"
            >
              <Sparkles className="size-3.5" />
              Sugerir encaixes ({suggestions.length})
            </AppButton>
          )}
          <AppButton
            variant="secondary"
            size="sm"
            onClick={() => setDraft(items.map((item) => ({ ...item })))}
          >
            <Pencil className="size-3.5" />
            Alterar agenda
          </AppButton>
        </div>
      </div>

      {/* Alertas de Conflito e Sobrecarga */}
      {(conflicts.length > 0 || overloadedCount > 0) && (
        <div
          role="status"
          className="mb-4 space-y-1.5 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger"
        >
          {conflicts.length > 0 && (
            <div className="flex items-start gap-2 font-medium">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p>
                  {conflicts.length === 1
                    ? "1 conflito de horário detectado nesta semana:"
                    : `${conflicts.length} conflitos de horário detectados nesta semana:`}
                </p>
                <ul className="mt-1 list-disc pl-4 font-normal">
                  {conflicts.slice(0, 3).map((c) => (
                    <li key={c.id}>
                      <strong>{format(new Date(`${c.date}T12:00:00`), "dd/MM")}:</strong> {c.reason}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {overloadedCount > 0 && (
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4 shrink-0" />
              {overloadedCount === 1
                ? "1 turno está acima da sua disponibilidade configurada."
                : `${overloadedCount} turnos estão acima da sua disponibilidade configurada.`}
            </p>
          )}
        </div>
      )}

      {/* Painel de Sugestões de Encaixe */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="mb-4 rounded-lg border border-primary/30 bg-primary-soft/30 p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Sparkles className="size-4" />
              Encaixes recomendados com base nos seus turnos livres
            </div>
            <div className="flex items-center gap-2">
              <AppButton
                size="sm"
                disabled={applyingId !== null}
                onClick={applyAllSuggestions}
              >
                <Check className="size-3.5" />
                {applyingId === "all" ? "Aplicando..." : "Aplicar todos"}
              </AppButton>
              <AppButton
                variant="ghost"
                size="icon"
                className="size-7 min-h-7"
                aria-label="Fechar sugestões"
                onClick={() => setShowSuggestions(false)}
              >
                <X className="size-3.5" />
              </AppButton>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions.map((s) => (
              <div
                key={s.taskId}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-card p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">{s.title}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {format(new Date(`${s.date}T12:00:00`), "EEE dd/MM", { locale: ptBR })} às{" "}
                    <strong className="text-foreground">{s.time}</strong> ({s.duration}min)
                  </p>
                  <p className="text-[11px] text-primary">{s.reason}</p>
                </div>
                <AppButton
                  variant="secondary"
                  size="sm"
                  disabled={applyingId !== null}
                  onClick={() => applySuggestion(s)}
                >
                  {applyingId === s.taskId ? "..." : "Encaixar"}
                </AppButton>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <AppButton
          variant="ghost"
          size="icon"
          className="size-8 min-h-8"
          aria-label="Semana anterior"
          onClick={() => shift(-7)}
        >
          <ChevronLeft className="size-4" />
        </AppButton>
        <p className="text-sm font-semibold">
          {format(new Date(`${first}T12:00:00`), "d MMM", { locale: ptBR })} –{" "}
          {format(new Date(`${last}T12:00:00`), "d MMM yyyy", { locale: ptBR })}
        </p>
        <AppButton
          variant="ghost"
          size="icon"
          className="size-8 min-h-8"
          aria-label="Próxima semana"
          onClick={() => shift(7)}
        >
          <ChevronRight className="size-4" />
        </AppButton>
        <AppButton variant="ghost" size="sm" onClick={() => setDate(demoDate)}>
          Hoje
        </AppButton>
      </div>

      <div className="overflow-x-auto">
        <div
          className="grid min-w-[840px] grid-cols-[72px_repeat(7,minmax(0,1fr))] border-l border-t border-border"
          role="table"
          aria-label="Tarefas e compromissos da semana"
        >
          <div className="border-b border-r border-border bg-muted/40" />
          {days.map((day) => (
            <div
              key={day}
              className={cn(
                "border-b border-r border-border py-3 text-center",
                day === demoDate ? "bg-primary-soft/40" : "bg-muted/40",
              )}
            >
              <p className="text-xs capitalize text-muted-foreground">
                {format(new Date(`${day}T12:00:00`), "EEE", { locale: ptBR })}
              </p>
              <p className={cn("mt-1 font-display text-lg font-semibold", day === demoDate && "text-primary")}>
                {day.slice(-2)}
              </p>
            </div>
          ))}
          {["Sem horário", "Manhã", "Tarde", "Noite"].map((period) => (
            <CalendarRow
              key={period}
              period={period}
              days={days}
              items={items}
              conflictIds={conflictIds}
              overloadedDays={
                new Set(
                  periodLoads
                    .filter((l) => l.period === period && l.overloaded)
                    .map((l) => l.date),
                )
              }
            />
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-primary" />
          Tarefas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-success" />
          Compromissos
        </span>
        {conflictIds.size > 0 && (
          <span className="flex items-center gap-1.5 text-danger">
            <span className="size-2 rounded-full bg-danger" />
            Conflito de horário
          </span>
        )}
      </div>

      {draft && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-overlay p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-agenda-title"
            className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id="edit-agenda-title" className="section-title">
                Alterar agenda
              </h2>
              <AppButton
                variant="ghost"
                size="icon"
                aria-label="Fechar edição"
                onClick={() => setDraft(null)}
              >
                <X className="size-4" />
              </AppButton>
            </div>
            {saveError && (
              <p role="alert" className="mb-3 rounded-lg bg-danger/10 p-3 text-sm text-danger">
                {saveError}
              </p>
            )}
            <div className="divide-y divide-border">
              {draft.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_150px_110px]"
                >
                  <label className="text-xs text-muted-foreground">
                    {item.kind === "task" ? "Tarefa" : "Compromisso"}
                    <input
                      aria-label={`Título de ${item.title}`}
                      value={item.title}
                      onChange={(e) => update(item.id, { title: e.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Data
                    <input
                      aria-label={`Data de ${item.title}`}
                      type="date"
                      value={item.date}
                      onChange={(e) => update(item.id, { date: e.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Horário
                    <input
                      aria-label={`Horário de ${item.title}`}
                      type="time"
                      value={item.time}
                      onChange={(e) => update(item.id, { time: e.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground"
                    />
                  </label>
                </div>
              ))}
            </div>
            <AppButton
              variant="ghost"
              size="sm"
              onClick={() =>
                setDraft((current) => [
                  ...(current ?? []),
                  {
                    id: `appointment-new-${Date.now()}`,
                    title: "",
                    date,
                    time: "09:00",
                    area: areas[0] ?? "",
                    kind: "appointment",
                  },
                ])
              }
            >
              <Plus className="size-4" />
              Novo compromisso
            </AppButton>
            <div className="mt-5 flex justify-end gap-2">
              <AppButton variant="secondary" disabled={saving} onClick={() => setDraft(null)}>
                Cancelar
              </AppButton>
              <AppButton
                disabled={saving || draft.some((item) => !item.title.trim() || !item.date)}
                onClick={async () => {
                  setSaving(true);
                  setSaveError("");
                  try {
                    await save(draft);
                    setDraft(null);
                  } catch (error) {
                    setSaveError(
                      error instanceof Error ? error.message : "Não foi possível salvar a agenda.",
                    );
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {saving ? "Salvando..." : "Salvar alterações"}
              </AppButton>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function CalendarRow({
  period,
  days,
  items,
  conflictIds,
  overloadedDays,
}: {
  period: string;
  days: string[];
  items: ScheduledItem[];
  conflictIds: Set<string>;
  overloadedDays: Set<string>;
}) {
  return (
    <>
      <div className="border-b border-r border-border bg-muted/30 px-2 py-3 text-xs font-medium text-muted-foreground">
        {period}
      </div>
      {days.map((day) => {
        const isOverloaded = overloadedDays.has(day);
        return (
          <div
            key={day}
            className={cn(
              "min-h-20 space-y-1.5 border-b border-r border-border p-1.5",
              day === demoDate && "bg-primary-soft/10",
              isOverloaded && "bg-warning-soft/20",
            )}
          >
            {isOverloaded && (
              <p className="text-[10px] font-semibold text-warning-foreground">Turno sobrecarregado</p>
            )}
            {itemsFor(items, day, period).map((item) => {
              const hasConflict = conflictIds.has(item.id);
              return (
                <div
                  key={item.id}
                  title={`${item.title} · ${item.area}${hasConflict ? " (Conflito de horário)" : ""}`}
                  className={cn(
                    "rounded-md border-l-2 px-2 py-1.5",
                    hasConflict
                      ? "border-danger bg-danger/10"
                      : item.kind === "task"
                        ? "border-primary bg-primary-soft/50"
                        : "border-success bg-success-soft/50",
                    item.done && "opacity-60",
                  )}
                >
                  <p
                    className={cn(
                      "text-[10px] font-medium tabular-nums",
                      hasConflict ? "font-bold text-danger" : "text-muted-foreground",
                    )}
                  >
                    {item.time || "Sem horário"}
                    {hasConflict ? " · Conflito" : ""}
                  </p>
                  <p className={cn("mt-0.5 break-words text-xs font-medium leading-4", item.done && "line-through")}>
                    {item.title}
                  </p>
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}