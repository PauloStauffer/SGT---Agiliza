import { deepStrictEqual } from "node:assert";
import { test } from "node:test";
import { filterPanelTasks, type PanelTask } from "./painel.ts";

const tasks: PanelTask[] = [
  { title: "Ler capítulo", area: "Estudos", date: "2026-11-18", priority: "Alta" },
  { title: "Relatório", area: "Trabalho", date: "2026-11-17", priority: "Muito alta" },
  { title: "Revisar prova", area: "Estudos", date: "2026-11-17", priority: "Baixa" },
];

test("filters panel tasks by area and case-insensitive title", () => {
  deepStrictEqual(
    filterPanelTasks(tasks, "REVISAR", "Estudos", "priority").map((task) => task.title),
    ["Revisar prova"],
  );
});

test("sorts panel tasks by priority or date without mutating the source", () => {
  deepStrictEqual(
    filterPanelTasks(tasks, "", "", "priority").map((task) => task.title),
    ["Relatório", "Ler capítulo", "Revisar prova"],
  );
  deepStrictEqual(
    filterPanelTasks(tasks, "", "", "date").map((task) => task.title),
    ["Relatório", "Revisar prova", "Ler capítulo"],
  );
  deepStrictEqual(
    tasks.map((task) => task.title),
    ["Ler capítulo", "Relatório", "Revisar prova"],
  );
});
