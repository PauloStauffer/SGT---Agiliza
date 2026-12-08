import { Check, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { AppButton } from "@/components/AppButton";
import {
  addTaskSubtask,
  deleteTaskSubtask,
  fetchTaskHistory,
  fetchTasks,
  updateTask,
  updateTaskSubtask,
  type AppTask,
  type AreaItem,
} from "@/lib/agiliza-api";
import type { Goal } from "@/lib/agiliza-data";

const delayReasons = [
  "Falta de tempo",
  "Interrupção",
  "Tarefa mais urgente apareceu",
  "Complexidade subestimada",
  "Esquecimento",
  "Falta de informação",
  "Dependência de outra pessoa",
  "Procrastinação",
  "Imprevisto",
];

export function TaskDetailsDialog({
  task,
  areas,
  goals,
  onClose,
  onUpdate,
  notify,
}: {
  task: AppTask;
  areas: AreaItem[];
  goals: Goal[];
  onClose: () => void;
  onUpdate: (task: AppTask) => void;
  notify: (message: string) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? "");
  const [areaId, setAreaId] = useState(task.areaId ? String(task.areaId) : "");
  const [goalId, setGoalId] = useState(task.goalId ? String(task.goalId) : "");
  const [date, setDate] = useState(task.date ?? "");
  const [startTime, setStartTime] = useState(task.startTime ?? "");
  const [dueTime, setDueTime] = useState(task.dueTime ?? "");
  const [duration, setDuration] = useState(task.duration);
  const [priority, setPriority] = useState(task.priority);
  const [criticality, setCriticality] = useState(task.criticality);
  const [complexity, setComplexity] = useState(task.complexity);
  const [important, setImportant] = useState(task.important);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [events, setEvents] = useState<
    { summary: string; reason: string | null; note: string | null; createdAt: string }[]
  >([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchTaskHistory(task.id)
      .then((history) => {
        if (active) setEvents(history.events);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Não foi possível carregar o histórico.",
          );
      });
    return () => {
      active = false;
    };
  }, [task.id]);

  const refresh = async () => {
    const tasks = await fetchTasks();
    const updated = tasks.find((item) => item.id === task.id);
    if (updated) onUpdate(updated);
  };

  const save = async () => {
    if (!title.trim()) {
      setError("Informe um título para a tarefa.");
      return;
    }
    if (date !== task.date && task.date && !reason) {
      setError("Selecione o motivo do reagendamento.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await updateTask(task.id, {
        title: title.trim(),
        description,
        areaId: areaId ? Number(areaId) : null,
        goalId: goalId ? Number(goalId) : null,
        date,
        startTime,
        dueTime: dueTime || null,
        duration,
        priority,
        criticality,
        complexity,
        important,
        ...(date !== task.date ? { reason, note } : {}),
      });
      onUpdate(updated);
      setEvents((current) =>
        date !== task.date
          ? [
              {
                summary: "Prazo da tarefa alterado.",
                reason,
                note,
                createdAt: new Date().toISOString(),
              },
              ...current,
            ]
          : current,
      );
      notify("Tarefa atualizada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a tarefa.");
    } finally {
      setSaving(false);
    }
  };

  const addSubtask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subtaskTitle.trim()) return;
    setSaving(true);
    setError("");
    try {
      await addTaskSubtask(task.id, subtaskTitle.trim());
      setSubtaskTitle("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível adicionar a etapa.");
    } finally {
      setSaving(false);
    }
  };

  const changeSubtask = async (id: number, done: boolean) => {
    setSaving(true);
    setError("");
    try {
      await updateTaskSubtask(task.id, id, { done });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a etapa.");
    } finally {
      setSaving(false);
    }
  };

  const removeSubtask = async (id: number) => {
    setSaving(true);
    setError("");
    try {
      await deleteTaskSubtask(task.id, id);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível remover a etapa.");
    } finally {
      setSaving(false);
    }
  };

  const completedSubtasks = task.subtasks.filter((subtask) => subtask.done).length;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-overlay" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-details-title"
        className="h-full w-full max-w-2xl overflow-y-auto bg-card p-5 shadow-2xl sm:p-7"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="mb-6 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">
              {task.status}
              {task.overdue ? ` · Atrasada há ${task.overdueDays} dia(s)` : ""}
            </p>
            <h2 id="task-details-title" className="section-title">
              {task.title}
            </h2>
          </div>
          <AppButton variant="ghost" size="icon" aria-label="Fechar detalhes" onClick={onClose}>
            <X className="size-5" />
          </AppButton>
        </header>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="space-y-4">
          <label className="block text-sm font-semibold">
            Título
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={255}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Descrição
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={4000}
              className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 font-normal"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Área
              <select
                value={areaId}
                onChange={(event) => setAreaId(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                <option value="">Sem área</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Meta
              <select
                value={goalId}
                onChange={(event) => setGoalId(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                <option value="">Sem meta</option>
                {goals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Prazo
              <input
                type="date"
                value={date ?? ""}
                onChange={(event) => setDate(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Horário de início
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Horário limite
              <input
                type="time"
                value={dueTime ?? ""}
                onChange={(event) => setDueTime(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Duração estimada (min)
              <input
                type="number"
                min={1}
                max={1440}
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Prioridade
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                {["Muito alta", "Alta", "Média", "Baixa"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Criticidade
              <select
                value={criticality}
                onChange={(event) => setCriticality(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                {["Baixa", "Média", "Alta"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Complexidade
              <select
                value={complexity}
                onChange={(event) => setComplexity(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                {["Baixa", "Média", "Alta"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={important}
              onChange={(event) => setImportant(event.target.checked)}
            />
            Tarefa importante
          </label>
          {date !== task.date && task.date && (
            <div className="grid gap-3 rounded-lg border border-warning/40 bg-warning-soft/30 p-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Motivo do reagendamento
                <select
                  required
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
                >
                  <option value="">Selecione um motivo</option>
                  {delayReasons.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Observação
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={1000}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
                />
              </label>
            </div>
          )}

          <section className="rounded-lg border border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">
                Etapas ({completedSubtasks}/{task.subtasks.length})
              </h3>
            </div>
            {task.subtasks.length > 0 && (
              <div className="mt-3 h-2 overflow-hidden rounded bg-muted">
                <div
                  className="h-full bg-success"
                  style={{ width: `${(completedSubtasks / task.subtasks.length) * 100}%` }}
                />
              </div>
            )}
            <div className="mt-3 space-y-2">
              {task.subtasks.map((subtask) => (
                <div
                  key={subtask.id}
                  className="flex items-center gap-2 rounded-md border border-border px-3 py-2"
                >
                  <button
                    type="button"
                    aria-label={
                      subtask.done
                        ? `Reabrir etapa ${subtask.title}`
                        : `Concluir etapa ${subtask.title}`
                    }
                    disabled={saving}
                    onClick={() => void changeSubtask(subtask.id, !subtask.done)}
                    className="grid size-5 place-items-center rounded border border-border"
                  >
                    {subtask.done && <Check className="size-3.5 text-success" />}
                  </button>
                  <span
                    className={
                      subtask.done
                        ? "flex-1 text-sm line-through text-muted-foreground"
                        : "flex-1 text-sm"
                    }
                  >
                    {subtask.title}
                  </span>
                  <button
                    type="button"
                    aria-label={`Excluir etapa ${subtask.title}`}
                    disabled={saving}
                    onClick={() => void removeSubtask(subtask.id)}
                    className="text-muted-foreground hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <form className="mt-3 flex gap-2" onSubmit={(event) => void addSubtask(event)}>
              <input
                value={subtaskTitle}
                onChange={(event) => setSubtaskTitle(event.target.value)}
                maxLength={255}
                placeholder="Nova etapa"
                className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
              />
              <AppButton
                type="submit"
                variant="secondary"
                disabled={saving || !subtaskTitle.trim()}
              >
                <Plus className="size-4" />
                Adicionar
              </AppButton>
            </form>
          </section>

          <section className="rounded-lg border border-border p-4">
            <h3 className="font-semibold">Histórico</h3>
            {events.length ? (
              <ul className="mt-2 space-y-2">
                {events.map((event, index) => (
                  <li key={`${event.createdAt}-${index}`} className="text-sm">
                    <span>{event.summary}</span>
                    {event.reason && (
                      <span className="text-muted-foreground"> · {event.reason}</span>
                    )}
                    {event.note && <p className="text-xs text-muted-foreground">{event.note}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
            )}
          </section>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <AppButton type="button" variant="secondary" onClick={onClose}>
              Fechar
            </AppButton>
            <AppButton type="button" disabled={saving} onClick={() => void save()}>
              {saving ? "Salvando..." : "Salvar tarefa"}
            </AppButton>
          </div>
        </div>
      </section>
    </div>
  );
}
