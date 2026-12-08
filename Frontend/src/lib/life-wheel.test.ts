import { deepStrictEqual, strictEqual } from "node:assert";
import { test } from "node:test";

import {
  appointmentDurationMinutes,
  durationMinutes,
  lifeWheelGoalPreferenceKey,
  readLifeWheelGoals,
  summarizeWeek,
} from "./life-wheel.ts";

test("summarizes scheduled tasks and appointments in the selected week", () => {
  const result = summarizeWeek(
    [
      { area: "Trabalho", date: "2026-11-16", durationMin: 90 },
      { area: "Trabalho", date: "2026-11-17", time: "30min" },
      { area: "Saúde", date: "2026-11-18", durationMin: 40 },
      { area: "Trabalho", date: "2026-11-23", durationMin: 60 },
    ],
    "2026-11-19",
    {},
    ["Casa"],
  );

  strictEqual(result.total, 160);
  strictEqual(result.rows.find((row) => row.name === "Trabalho")?.minutes, 120);
  strictEqual(result.rows.find((row) => row.name === "Trabalho")?.share, 75);
  strictEqual(result.rows.find((row) => row.name === "Casa")?.minutes, 0);
});

test("weekly goals are bounded at zero remaining time", () => {
  const result = summarizeWeek(
    [{ area: "Saúde", date: "2026-11-18", durationMin: 90 }],
    "2026-11-19",
    { Saúde: 60, Trabalho: 30 },
  );

  strictEqual(result.rows.find((row) => row.name === "Saúde")?.remaining, 0);
  strictEqual(result.rows.find((row) => row.name === "Trabalho")?.remaining, 30);
});

test("does not invent time for entries without duration", () => {
  const result = summarizeWeek([{ area: "Pessoal", date: "2026-11-18" }], "2026-11-19", {});

  strictEqual(result.total, 0);
  strictEqual(result.rows.find((row) => row.name === "Pessoal")?.unknown, 1);
  strictEqual(result.rows[0]?.share, 0);
});

test("parses task duration formats and appointment time ranges", () => {
  strictEqual(durationMinutes("1h30"), 90);
  strictEqual(durationMinutes("50min"), 50);
  strictEqual(durationMinutes("1h"), 60);
  strictEqual(appointmentDurationMinutes("09:15", "10:00"), 45);
  strictEqual(appointmentDurationMinutes("23:30", "00:15"), 45);
  strictEqual(appointmentDurationMinutes("09:00", ""), undefined);
});

test("reads only valid persisted life-wheel goals", () => {
  deepStrictEqual(
    readLifeWheelGoals({
      [lifeWheelGoalPreferenceKey("Saúde")]: 180,
      [lifeWheelGoalPreferenceKey("Trabalho")]: "240",
      [lifeWheelGoalPreferenceKey("Estudos")]: 10081,
      unrelated: 60,
    }),
    { Saúde: 180, Trabalho: 240 },
  );
});
