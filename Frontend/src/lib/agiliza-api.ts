import { apiRequest, clearAuthToken } from "@/lib/api";
import type { AuthUser } from "@/lib/auth-api";
import type { CalendarItem } from "@/lib/agenda-calendar";
import type { Goal } from "@/lib/agiliza-data";

export type AppTask = {
  id: number;
  title: string;
  description: string;
  area: string;
  areaId: number | null;
  date: string;
  startTime: string;
  dueTime: string | null;
  time: string;
  duration: number;
  priority: string;
  complexity: string;
  criticality: string;
  done: boolean;
  status: string;
  overdue: boolean;
  important: boolean;
  postponed: number;
  spent: number;
  spentSeconds: number;
  timerStartedAt: string | null;
  startedAt: string | null;
  overdueDays: number;
  goal: string;
  goalId: number | null;
  completedAt: string | null;
  recurrenceId: number | null;
  subtasks: { id: number; title: string; status: string; done: boolean }[];
};

export type Appointment = {
  id: number;
  title: string;
  date: string;
  time: string;
  endTime: string;
  area: string;
  areaId: number | null;
  kind: "appointment";
};

export type UserPreferences = {
  preferences: Record<string, boolean | string | number>;
  availability: Record<string, unknown>;
  routineProfile: "estudante" | "trabalho" | "ambos";
};

export type TaskInput = {
  title: string;
  area: string;
  date: string;
  startTime: string;
  dueTime?: string | null;
  description?: string;
  duration?: number;
  priority?: string;
  criticality?: string;
  complexity?: string;
  important?: boolean;
  goalId?: number | null;
  status?: string;
  recurrence?: {
    frequency: "diaria" | "semanal" | "mensal";
    interval: number;
    endDate: string;
    weekDays?: number[];
  };
};

export type AreaItem = { id: number; name: string; color: string | null; taskCount: number };

export async function fetchTasks() {
  const result = await apiRequest<{ tasks: AppTask[] }>("/api/tasks");
  return result.tasks;
}

export async function createTask(task: TaskInput) {
  const result = await apiRequest<{ task: AppTask }>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(task),
  });
  return result.task;
}

export type TaskUpdate = Partial<TaskInput> & {
  status?: string;
  areaId?: number | null;
  goalId?: number | null;
  spent?: number;
  reason?: string;
  note?: string;
  scope?: "task" | "series";
};

export async function updateTask(id: number, patch: TaskUpdate) {
  const result = await apiRequest<{ task: AppTask }>(`/api/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return result.task;
}

export async function startTaskTimer(id: number) {
  await apiRequest<void>(`/api/tasks/${id}/timer/start`, { method: "POST" });
}

export async function pauseTaskTimer(id: number) {
  await apiRequest<void>(`/api/tasks/${id}/timer/pause`, { method: "POST" });
}

export async function addTaskSubtask(taskId: number, title: string) {
  const result = await apiRequest<{ subtask: { id: number; title: string; done: boolean } }>(
    `/api/tasks/${taskId}/subtasks`,
    { method: "POST", body: JSON.stringify({ title }) },
  );
  return result.subtask;
}

export async function updateTaskSubtask(
  taskId: number,
  subtaskId: number,
  patch: { title?: string; done?: boolean },
) {
  await apiRequest<void>(`/api/tasks/${taskId}/subtasks/${subtaskId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteTaskSubtask(taskId: number, subtaskId: number) {
  await apiRequest<void>(`/api/tasks/${taskId}/subtasks/${subtaskId}`, { method: "DELETE" });
}

export async function fetchTaskHistory(taskId: number) {
  return apiRequest<{
    events: {
      type: string;
      summary: string;
      reason: string | null;
      note: string | null;
      createdAt: string;
    }[];
    sessions: { startedAt: string; finishedAt: string | null; durationSeconds: number }[];
  }>(`/api/tasks/${taskId}/history`);
}

export async function fetchAppointments() {
  const result = await apiRequest<{ appointments: Appointment[] }>("/api/appointments");
  return result.appointments;
}

export async function createAppointment(item: Omit<CalendarItem, "id" | "kind" | "done">) {
  const result = await apiRequest<{ appointment: Appointment }>("/api/appointments", {
    method: "POST",
    body: JSON.stringify(item),
  });
  return result.appointment;
}

export async function updateAppointment(
  id: number,
  patch: Partial<Pick<Appointment, "title" | "date" | "time" | "area">>,
) {
  const result = await apiRequest<{ appointment: Appointment }>(`/api/appointments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return result.appointment;
}

export async function fetchAreas() {
  const result = await apiRequest<{ areas: AreaItem[] }>("/api/areas");
  return result.areas;
}

export async function createArea(name: string, color?: string) {
  const result = await apiRequest<{ area: AreaItem }>("/api/areas", {
    method: "POST",
    body: JSON.stringify({ name, color }),
  });
  return result.area;
}

export async function fetchGoals() {
  const result = await apiRequest<{ goals: Goal[] }>("/api/goals");
  return result.goals.map((goal) => ({ ...goal, area: goal.area ?? "" }));
}

export async function createGoal(goal: Omit<Goal, "id">) {
  const result = await apiRequest<{ goal: Goal }>("/api/goals", {
    method: "POST",
    body: JSON.stringify(goal),
  });
  return { ...result.goal, area: result.goal.area ?? "" };
}

export async function deleteGoal(id: number) {
  await apiRequest<void>(`/api/goals/${id}`, { method: "DELETE" });
}

export async function fetchPreferences() {
  return apiRequest<UserPreferences>("/api/preferences");
}

export async function savePreferences(value: UserPreferences) {
  return apiRequest<UserPreferences>("/api/preferences", {
    method: "PUT",
    body: JSON.stringify(value),
  });
}

export async function fetchProfile() {
  const result = await apiRequest<{ user: AuthUser }>("/api/auth/me");
  return result.user;
}

export async function saveProfile(profile: Omit<AuthUser, "id">) {
  const result = await apiRequest<{ user: AuthUser }>("/api/account/profile", {
    method: "PATCH",
    body: JSON.stringify(profile),
  });
  return result.user;
}

export async function logout() {
  try {
    await apiRequest<void>("/api/auth/logout", { method: "POST" });
  } finally {
    clearAuthToken();
  }
}

export async function changePassword(currentPassword: string, newPassword: string) {
  await apiRequest<void>("/api/auth/password", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function deleteAccount(password: string) {
  await apiRequest<void>("/api/account", {
    method: "DELETE",
    body: JSON.stringify({ password }),
  });
  clearAuthToken();
}
