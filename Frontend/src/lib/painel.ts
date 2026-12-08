import type { AppTask } from "@/lib/agiliza-api";

export type TaskOrder = "priority" | "date";
export type PanelTask = Pick<AppTask, "area" | "date" | "priority" | "title">;

const priorityRank: Record<string, number> = {
  "Muito alta": 4,
  Alta: 3,
  Média: 2,
  Baixa: 1,
};

export function filterPanelTasks<T extends PanelTask>(
  tasks: readonly T[],
  query: string,
  area: string,
  order: TaskOrder,
) {
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");

  return tasks
    .filter((task) => {
      const matchesQuery = task.title.toLocaleLowerCase("pt-BR").includes(normalizedQuery);
      return matchesQuery && (!area || task.area === area);
    })
    .sort((left, right) => {
      if (order === "date") return left.date.localeCompare(right.date);
      return (priorityRank[right.priority] ?? 0) - (priorityRank[left.priority] ?? 0);
    });
}
