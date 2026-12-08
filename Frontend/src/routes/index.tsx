import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import {
  Activity,
  Archive,
  ArrowRight,
  Brain,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  List,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Target,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, format } from "date-fns";

import { AppButton } from "@/components/AppButton";
import { LifeWheel } from "@/components/agiliza/LifeWheel";
import { WeekCalendar } from "@/components/agiliza/WeekCalendar";
import { demoDate, type CalendarItem } from "@/lib/agenda-calendar";
import type { ScheduledItem } from "@/lib/smart-scheduler";
import { BrandLockup } from "@/components/BrandLogo";
import { CleanHome } from "@/components/agiliza/CleanHome";
import { TaskCards } from "@/components/agiliza/TaskCards";
import { TaskTimerControl } from "@/components/agiliza/TaskTimerControl";
import { TaskDetailsDialog } from "@/components/agiliza/TaskDetailsDialog";
import { ApiError, getAuthToken } from "@/lib/api";
import {
  createAppointment,
  createTask,
  fetchAppointments,
  fetchAreas,
  fetchProfile,
  fetchPreferences,
  fetchTasks,
  pauseTaskTimer,
  savePreferences,
  startTaskTimer,
  updateAppointment,
  updateTask,
  type AppTask,
  type AreaItem,
  type TaskInput,
  type UserPreferences,
  createGoal,
  deleteGoal,
  fetchGoals,
} from "@/lib/agiliza-api";
import type { Goal } from "@/lib/agiliza-data";
import {
  appointmentDurationMinutes,
  lifeWheelGoalPreferenceKey,
  readLifeWheelGoals,
  type TimeEntry,
} from "@/lib/life-wheel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (typeof window !== "undefined" && !getAuthToken()) {
      throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: "Agiliza — Gestão inteligente do tempo" },
      {
        name: "description",
        content:
          "Organize tarefas, compromissos e áreas da vida em um planejamento simples e inteligente.",
      },
      { property: "og:title", content: "Agiliza — Gestão inteligente do tempo" },
      {
        property: "og:description",
        content: "Planeje seu dia, equilibre suas prioridades e avance no seu ritmo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type View = "Hoje" | "Agenda" | "Tarefas" | "Entrada" | "Áreas" | "Metas" | "Histórico";
type Task = AppTask;
type ScheduleEntry = { time: string; title: string; meta: string; type: string };

const navItems: { label: View; icon: typeof LayoutDashboard; count?: number }[] = [
  { label: "Hoje", icon: LayoutDashboard },
  { label: "Agenda", icon: CalendarDays },
  { label: "Tarefas", icon: CheckCircle2 },
  { label: "Entrada", icon: Inbox },
  { label: "Áreas", icon: Target },
  { label: "Metas", icon: Target },
  { label: "Histórico", icon: History },
];

function Index() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("Hoje");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [appointments, setAppointments] = useState<
    (CalendarItem & { durationMin?: number | undefined; endTime?: string | undefined })[]
  >([]);
  const [areas, setAreas] = useState<AreaItem[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [lifeWheelGoals, setLifeWheelGoals] = useState<Record<string, number>>({});
  const [lifeWheelDate, setLifeWheelDate] = useState(demoDate);
  const [profileName, setProfileName] = useState("");
  const [loading, setLoading] = useState(true);
  const [energy, setEnergy] = useState<"Baixa" | "Média" | "Alta">("Alta");
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [taskDefaults, setTaskDefaults] = useState({ area: "", date: demoDate });
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [toast, setToast] = useState("");
  const userPreferences = useRef<UserPreferences>({
    preferences: {},
    availability: {},
    routineProfile: "ambos",
  });
  const preferenceSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const inboxTasks = tasks.filter((task) => task.status === "Caixa de entrada");
  const visibleTasks = tasks.filter((task) => task.status !== "Caixa de entrada");
  const selectedTask = tasks.find((task) => task.id === selectedTaskId);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchTasks(),
      fetchAppointments(),
      fetchAreas(),
      fetchGoals(),
      fetchProfile(),
      fetchPreferences(),
    ])
      .then(([loadedTasks, loadedAppointments, loadedAreas, loadedGoals, user, preferences]) => {
        if (!active) return;
        setTasks(loadedTasks);
        setAppointments(
          loadedAppointments.map((item) => ({
            id: `appointment-${item.id}`,
            title: item.title,
            date: item.date,
            time: item.time,
            endTime: item.endTime,
            area: item.area,
            kind: "appointment",
            durationMin: appointmentDurationMinutes(item.time, item.endTime),
          })),
        );
        setAreas(loadedAreas);
        setGoals(loadedGoals);
        setProfileName(user.name);
        userPreferences.current = preferences;
        setLifeWheelGoals(readLifeWheelGoals(preferences.preferences));
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          navigate({ to: "/login" });
        } else {
          notify(error instanceof Error ? error.message : "Não foi possível carregar seus dados.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, notify]);

  const calendarItems: ScheduledItem[] = [
    ...visibleTasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      date: task.date,
      time: task.startTime,
      area: task.area,
      kind: "task" as const,
      done: task.done,
      duration: task.duration,
      priority: task.priority,
    })),
    ...appointments.map((appointment) => ({
      ...appointment,
      ...(appointment.durationMin !== undefined ? { duration: appointment.durationMin } : {}),
    })),
  ];
  const todaySchedule: ScheduleEntry[] = calendarItems
    .filter((item) => item.date === demoDate)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((item) => ({
      time: item.time || "—",
      title: item.title,
      meta: item.area,
      type: item.area === "Saúde" ? "health" : item.area === "Estudos" ? "study" : "work",
    }));
  const lifeWheelEntries: TimeEntry[] = [
    ...visibleTasks.map((task) => ({
      area: task.area || "Sem área",
      date: task.date,
      durationMin: task.duration > 0 ? task.duration : undefined,
      time: task.time,
    })),
    ...appointments.map((appointment) => ({
      area: appointment.area || "Sem área",
      date: appointment.date,
      durationMin: appointment.durationMin,
    })),
  ];

  const saveAgenda = async (items: CalendarItem[]) => {
    await Promise.all(
      items.map(async (item) => {
        if (item.kind === "task") {
          const id = Number(item.id.slice("task-".length));
          const previous = tasks.find((task) => task.id === id);
          if (
            previous &&
            (previous.title !== item.title ||
              previous.date !== item.date ||
              previous.startTime !== item.time ||
              previous.area !== item.area)
          ) {
            await updateTask(id, {
              title: item.title,
              date: item.date,
              startTime: item.time,
              area: previous.areaId ? item.area : "",
            });
          }
          return;
        }

        const suffix = item.id.slice("appointment-".length);
        const appointmentId = Number(suffix);
        if (Number.isInteger(appointmentId) && appointmentId > 0) {
          const previous = appointments.find((appointment) => appointment.id === item.id);
          if (
            previous &&
            (previous.title !== item.title ||
              previous.date !== item.date ||
              previous.time !== item.time ||
              previous.area !== item.area)
          ) {
            await updateAppointment(appointmentId, {
              title: item.title,
              date: item.date,
              time: item.time,
              area: item.area,
            });
          }
        } else {
          await createAppointment(item);
        }
      }),
    );
    const [loadedTasks, loadedAppointments] = await Promise.all([
      fetchTasks(),
      fetchAppointments(),
    ]);
    setTasks(loadedTasks);
    setAppointments(
      loadedAppointments.map((item) => ({
        id: `appointment-${item.id}`,
        title: item.title,
        date: item.date,
        time: item.time,
        area: item.area,
        kind: "appointment",
        durationMin: appointmentDurationMinutes(item.time, item.endTime),
      })),
    );
    notify("Agenda atualizada");
  };

  const setLifeWheelGoal = useCallback((area: string, minutes: number) => {
    setLifeWheelGoals((current) => ({ ...current, [area]: minutes }));
  }, []);

  const saveLifeWheelGoal = useCallback(
    (area: string, minutes: number) => {
      const operation = preferenceSaveQueue.current.then(async () => {
        const current = userPreferences.current;
        const updated = {
          ...current,
          preferences: {
            ...current.preferences,
            [lifeWheelGoalPreferenceKey(area)]: minutes,
          },
        };
        userPreferences.current = updated;
        userPreferences.current = await savePreferences(updated);
        notify(`Meta semanal de ${area} salva.`);
      });
      preferenceSaveQueue.current = operation.catch((error: unknown) => {
        notify(error instanceof Error ? error.message : "Não foi possível salvar a meta semanal.");
      });
    },
    [notify],
  );

  const planLifeWheelTask = useCallback((area: string, date: string) => {
    setTaskDefaults({ area, date });
    setNewTaskOpen(true);
  }, []);

  const openNewTask = useCallback(() => {
    setTaskDefaults({ area: areas[0]?.name ?? "", date: demoDate });
    setNewTaskOpen(true);
  }, [areas]);

  const toggleTask = async (id: number) => {
    const current = tasks.find((task) => task.id === id);
    if (!current) return;
    try {
      const updated = await updateTask(id, { status: current.done ? "Não iniciada" : "Concluída" });
      setTasks((items) => items.map((task) => (task.id === id ? updated : task)));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível atualizar a tarefa.");
    }
  };

  const toggleTaskTimer = async (id: number) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    try {
      if (task.timerStartedAt) await pauseTaskTimer(id);
      else await startTaskTimer(id);
      setTasks(await fetchTasks());
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível atualizar o cronômetro.");
    }
  };

  const addTask = async (
    title: string,
    area: string,
    date: string,
    startTime: string,
    selectedGoal: string,
    details: Partial<TaskInput>,
  ) => {
    const goalId = Number(selectedGoal);
    await createTask({
      title,
      area,
      date,
      startTime,
      ...(Number.isInteger(goalId) && goalId > 0 ? { goalId } : {}),
      ...details,
    });
    setTasks(await fetchTasks());
    notify("Tarefa adicionada à sua agenda");
  };
  const addInboxTask = async (title: string) => {
    const task = await createTask({
      title,
      area: "",
      date: "",
      startTime: "",
      status: "Caixa de entrada",
    });
    setTasks((current) => [...current, task]);
    notify("Item salvo na caixa de entrada");
  };
  const organizeInboxTask = async (id: number) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    try {
      const updated = await updateTask(id, {
        status: "Não iniciada",
        date: demoDate,
        startTime: "",
        area: areas[0]?.name ?? "",
      });
      setTasks((current) => current.map((item) => (item.id === id ? updated : item)));
      notify("Item adicionado às tarefas");
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "Não foi possível organizar o item.");
    }
  };
  const addGoal = async (title: string, area: string, target: string) => {
    const goal = await createGoal({ title, area, target: target || "sem data" });
    setGoals((current) => [...current, goal]);
    notify("Meta criada");
  };
  const removeGoal = async (id: number) => {
    try {
      await deleteGoal(id);
      setGoals((current) => current.filter((goal) => goal.id !== id));
      setTasks((current) =>
        current.map((task) => (task.goalId === id ? { ...task, goal: "", goalId: null } : task)),
      );
      notify("Meta removida");
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "Não foi possível remover a meta.");
    }
  };

  return (
    <div className="home-clean min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen w-full">
        <Sidebar
          view={view}
          setView={setView}
          energy={energy}
          setEnergy={setEnergy}
          mobileNav={mobileNav}
          closeMobile={() => setMobileNav(false)}
          collapsed={sidebarCollapsed}
          toggleCollapsed={() => setSidebarCollapsed((current) => !current)}
          profileName={profileName}
        />

        <main className="min-w-0 flex-1 px-4 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-8">
          <header className="mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pb-3 pt-3 sm:flex sm:gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:pt-7">
            <AppButton
              variant="secondary"
              size="icon"
              className="lg:hidden"
              aria-label="Abrir menu"
              onClick={() => setMobileNav(true)}
            >
              <Menu className="size-5" />
            </AppButton>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                {new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date())}
              </p>
              <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">
                {view === "Hoje"
                  ? `Olá${profileName ? `, ${profileName.split(" ")[0]}` : ""}!`
                  : view}
              </h1>
            </div>
            <AppButton className="shrink-0" onClick={openNewTask}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">Nova tarefa</span>
            </AppButton>
          </header>

          {loading ? (
            <p role="status" className="py-12 text-center text-sm text-muted-foreground">
              Carregando seus dados...
            </p>
          ) : (
            <>
              {view === "Hoje" && (
                <CleanHome
                  tasks={visibleTasks}
                  schedule={todaySchedule}
                  toggleTask={toggleTask}
                  energy={energy}
                  openTasks={() => setView("Tarefas")}
                  openAgenda={() => setView("Agenda")}
                  openNew={openNewTask}
                />
              )}
              {view === "Agenda" && (
                <>
                  <WeekCalendar
            items={calendarItems}
            save={saveAgenda}
            areas={areas.map((area) => area.name)}
            availability={userPreferences.current.availability}
          />
                  <AgendaView notify={notify} entries={todaySchedule} />
                </>
              )}
              {view === "Tarefas" && (
                <TasksView
                  tasks={visibleTasks}
                  toggleTask={toggleTask}
                  toggleTimer={toggleTaskTimer}
                  openTask={setSelectedTaskId}
                  openNew={openNewTask}
                />
              )}
              {view === "Entrada" && (
                <InboxView tasks={inboxTasks} add={addInboxTask} organize={organizeInboxTask} />
              )}
              {view === "Áreas" && (
                <div className="space-y-8">
                  <LifeWheel
                    entries={lifeWheelEntries}
                    date={lifeWheelDate}
                    setDate={setLifeWheelDate}
                    areas={areas.map((area) => area.name)}
                    goals={lifeWheelGoals}
                    setGoal={setLifeWheelGoal}
                    saveGoal={saveLifeWheelGoal}
                    plan={planLifeWheelTask}
                  />
                  <AreasView areas={areas} tasks={tasks} />
                </div>
              )}
              {view === "Metas" && (
                <GoalsView
                  goals={goals}
                  tasks={tasks}
                  areas={areas}
                  create={addGoal}
                  remove={removeGoal}
                />
              )}
              {view === "Histórico" && <HistoryView tasks={tasks} />}
            </>
          )}
        </main>
      </div>

      <nav className="fixed inset-x-3 bottom-3 z-30 flex justify-around rounded-xl border border-border bg-card p-1.5 shadow-xl lg:hidden">
        {navItems.slice(0, 6).map(({ label, icon: Icon }) => (
          <button
            key={label}
            onClick={() => setView(label)}
            className={cn(
              "flex min-w-12 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold",
              view === label ? "bg-primary-soft text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </nav>

      {newTaskOpen && (
        <NewTaskModal
          close={() => setNewTaskOpen(false)}
          areas={areas}
          goals={goals}
          defaults={taskDefaults}
          add={addTask}
        />
      )}
      {selectedTask && (
        <TaskDetailsDialog
          task={selectedTask}
          areas={areas}
          goals={goals}
          onClose={() => setSelectedTaskId(null)}
          onUpdate={(updated) =>
            setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)))
          }
          notify={notify}
        />
      )}
      {toast && (
        <div className="fixed bottom-24 right-5 z-50 flex items-center gap-2 rounded-lg bg-sidebar px-4 py-3 text-sm font-semibold text-sidebar-foreground shadow-xl lg:bottom-6">
          <Check className="size-4 text-highlight" />
          {toast}
        </div>
      )}
    </div>
  );
}

function Sidebar({
  view,
  setView,
  energy,
  setEnergy,
  mobileNav,
  closeMobile,
  collapsed: manuallyCollapsed,
  toggleCollapsed,
  profileName,
}: {
  view: View;
  setView: (v: View) => void;
  energy: string;
  setEnergy: (e: "Baixa" | "Média" | "Alta") => void;
  mobileNav: boolean;
  closeMobile: () => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  profileName: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const collapsed = manuallyCollapsed && !hovered && !keyboardFocus;
  const labelClass = collapsed ? "lg:hidden" : "";
  return (
    <>
      {mobileNav && (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
          onClick={closeMobile}
        />
      )}
      <aside
        id="main-sidebar"
        aria-label="Menu principal"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocusCapture={(event) => {
          if (event.target.matches(":focus-visible")) setKeyboardFocus(true);
        }}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false);
        }}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 shrink-0 flex-col bg-sidebar px-5 py-6 text-sidebar-foreground transition-[width,transform,padding] duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:h-screen lg:border-r lg:border-border lg:translate-x-0",
          collapsed ? "lg:w-20 lg:px-3" : "lg:w-60",
          mobileNav ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div
          className={cn(
            "mb-10 flex items-center justify-between gap-2",
            collapsed && "lg:flex-col lg:gap-4",
          )}
        >
          <div className="min-w-0">
            <BrandLockup textClassName={cn("text-sidebar-foreground", labelClass)} />
          </div>
          <AppButton
            variant="ghost"
            size="icon"
            className="hidden shrink-0 text-sidebar-muted lg:inline-flex"
            aria-label={
              manuallyCollapsed ? "Fixar barra lateral expandida" : "Ativar expansão automática"
            }
            title={
              manuallyCollapsed ? "Fixar barra lateral expandida" : "Ativar expansão automática"
            }
            aria-expanded={!collapsed}
            aria-controls="main-sidebar"
            onClick={toggleCollapsed}
          >
            {manuallyCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </AppButton>
          <AppButton
            variant="ghost"
            size="icon"
            className="text-sidebar-muted lg:hidden"
            onClick={closeMobile}
          >
            <X className="size-5" />
          </AppButton>
        </div>
        <nav className="space-y-1">
          {navItems.map(({ label, icon: Icon, count }) => (
            <AppButton
              variant="ghost"
              key={label}
              aria-label={label}
              title={collapsed ? label : undefined}
              onClick={() => {
                setView(label);
                closeMobile();
              }}
              className={cn(
                "w-full justify-start gap-3 px-3 py-2.5",
                collapsed && "lg:justify-center",
                view === label
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className={labelClass}>{label}</span>
              {count && (
                <span
                  className={cn(
                    "ml-auto rounded bg-sidebar-border px-1.5 py-0.5 text-[10px]",
                    labelClass,
                  )}
                >
                  {count}
                </span>
              )}
            </AppButton>
          ))}
        </nav>
        <div className="mt-auto space-y-4">
          <div className="border-t border-sidebar-border py-4">
            <div
              className={cn(
                "mb-3 flex items-center justify-between",
                collapsed && "lg:justify-center",
              )}
            >
              <span className={cn("text-xs font-bold uppercase text-sidebar-muted", labelClass)}>
                Energia agora
              </span>
              <Activity className="size-4 text-highlight" />
            </div>
            <div className={cn("grid grid-cols-3 gap-1.5", collapsed && "lg:grid-cols-1")}>
              {(["Baixa", "Média", "Alta"] as const).map((level) => (
                <AppButton
                  variant="ghost"
                  size="sm"
                  key={level}
                  title={`Energia ${level.toLowerCase()}`}
                  aria-label={`Energia ${level.toLowerCase()}`}
                  aria-pressed={energy === level}
                  onClick={() => setEnergy(level)}
                  className={cn(
                    "px-1",
                    energy === level
                      ? "bg-highlight text-highlight-foreground"
                      : "bg-sidebar-border text-sidebar-muted hover:text-sidebar-foreground",
                  )}
                >
                  {level}
                </AppButton>
              ))}
            </div>
            <p className={cn("mt-3 text-xs text-sidebar-muted", labelClass)}>
              {energy === "Alta"
                ? "Bom momento para tarefas complexas."
                : energy === "Média"
                  ? "Prefira tarefas de ritmo constante."
                  : "Escolha algo curto e simples."}
            </p>
          </div>
          <AppButton
            asChild
            variant="ghost"
            className={cn("w-full justify-start", collapsed && "lg:justify-center lg:px-0")}
          >
            <Link
              to="/configuracoes"
              aria-label="Configurações"
              title={collapsed ? "Configurações" : undefined}
            >
              <Settings2 className="size-4 shrink-0" />
              <span className={labelClass}>Configurações</span>
            </Link>
          </AppButton>
          <Link
            to="/perfil"
            className={cn(
              "flex items-center gap-3 border-t border-sidebar-border pt-4",
              collapsed && "lg:justify-center",
            )}
          >
            <div
              title={profileName}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold"
            >
              {profileName
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase()}
            </div>
            <div className={cn("min-w-0", labelClass)}>
              <p className="truncate text-sm font-semibold">{profileName}</p>
              <p className="text-xs text-sidebar-muted">Minha rotina</p>
            </div>
          </Link>
        </div>
      </aside>
    </>
  );
}

function TaskRow({
  task,
  toggle,
  toggleTimer,
  openTask,
}: {
  task: Task;
  toggle: () => void;
  toggleTimer: () => void;
  openTask: () => void;
}) {
  return (
    <div
      className={cn(
        "group flex items-center gap-3 rounded-lg border border-border p-3 transition-all hover:border-primary/40 hover:bg-accent",
        task.done
          ? "bg-success-soft/70"
          : task.overdue
            ? "bg-danger-soft/70"
            : task.priority === "Muito alta" || task.priority === "Alta"
              ? "bg-primary-soft/70"
              : "bg-muted",
      )}
    >
      <button
        aria-label={task.done ? "Reabrir tarefa" : "Concluir tarefa"}
        onClick={toggle}
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-md border-2 transition-colors",
          task.done
            ? "border-success bg-success text-success-foreground"
            : "border-border group-hover:border-primary",
        )}
      >
        {task.done && <Check className="size-4" />}
      </button>
      <button type="button" onClick={openTask} className="min-w-0 flex-1 text-left">
        <p className={cn("truncate text-sm font-semibold", task.done && "line-through")}>
          {task.title}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {task.area} · {task.time} · {task.complexity}
        </p>
      </button>
      <span
        className={cn(
          "hidden rounded-md px-2 py-1 text-[10px] font-bold uppercase sm:block",
          task.overdue
            ? "bg-danger-soft text-danger"
            : task.priority === "Muito alta"
              ? "bg-primary-soft text-primary"
              : "bg-highlight-soft text-highlight-foreground",
        )}
      >
        {task.overdue ? "Atrasada" : task.priority}
      </span>
      <div className="flex items-center gap-2">
        <AppButton variant="ghost" size="sm" onClick={openTask}>
          Detalhes
        </AppButton>
        <TaskTimerControl
          startedAt={task.timerStartedAt}
          spentSeconds={task.spentSeconds}
          disabled={task.done}
          toggle={toggleTimer}
        />
      </div>
    </div>
  );
}

function AgendaView({
  notify,
  entries,
}: {
  notify: (m: string) => void;
  entries: ScheduleEntry[];
}) {
  return (
    <div className="space-y-3">
      <h2 className="section-title">Agenda de hoje</h2>
      <section aria-label="Compromissos do dia" className="space-y-1.5">
        {entries.map((item) => (
          <div
            key={`${item.time}-${item.title}`}
            className="grid grid-cols-[42px_minmax(0,1fr)] items-center gap-2 sm:gap-3"
          >
            <p className="text-xs font-medium tabular-nums text-muted-foreground">{item.time}</p>
            <AppButton
              variant="ghost"
              onClick={() => notify(`${item.title} selecionado`)}
              className={cn(
                "min-h-14 w-full justify-start gap-3 rounded-lg border-l-2 px-3 py-2 text-left hover:bg-accent",
                item.type === "health"
                  ? "border-success/60 bg-success-soft/80"
                  : item.type === "study"
                    ? "border-highlight/60 bg-highlight-soft/80"
                    : "border-primary/60 bg-primary-soft/80",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium leading-5 text-foreground">
                  {item.title}
                </span>
                <span className="block text-xs font-normal text-muted-foreground">{item.meta}</span>
              </span>
            </AppButton>
          </div>
        ))}
      </section>
    </div>
  );
}

function TasksView({
  tasks,
  toggleTask,
  toggleTimer,
  openTask,
  openNew,
}: {
  tasks: Task[];
  toggleTask: (id: number) => void;
  toggleTimer: (id: number) => void;
  openTask: (id: number) => void;
  openNew: () => void;
}) {
  const [query, setQuery] = useState("");
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const filtered = useMemo(
    () => tasks.filter((task) => task.title.toLowerCase().includes(query.toLowerCase())),
    [tasks, query],
  );
  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center gap-3 border-b border-border pb-5">
        <label className="flex min-w-0 basis-60 flex-1 items-center gap-2 rounded-lg border border-input bg-card px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="Buscar tarefas"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tarefas"
            className="h-10 w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>
        <select
          aria-label="Área"
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option>Todas as áreas</option>
          <option>Trabalho</option>
          <option>Estudos</option>
        </select>
        <select
          aria-label="Ordenação"
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option>Por prioridade</option>
          <option>Por prazo</option>
        </select>
        <AppButton onClick={openNew}>
          <Plus className="size-4" />
          Adicionar
        </AppButton>
      </section>
      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">{filtered.length} atividades</p>
            <h2 className="section-title">Todas as tarefas</h2>
          </div>
          <div
            role="group"
            aria-label="Visualização das tarefas"
            className="flex gap-1 rounded-lg bg-muted p-1"
          >
            <AppButton
              variant={layout === "cards" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={layout === "cards"}
              onClick={() => setLayout("cards")}
            >
              <LayoutGrid className="size-4" />
              Cartões
            </AppButton>
            <AppButton
              variant={layout === "list" ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
            >
              <List className="size-4" />
              Lista
            </AppButton>
          </div>
        </div>
        {filtered.length === 0 ? (
          <p role="status" className="py-10 text-center text-sm text-muted-foreground">
            Nenhuma tarefa encontrada.
          </p>
        ) : layout === "cards" ? (
          <TaskCards
            tasks={filtered}
            toggleTask={toggleTask}
            toggleTimer={toggleTimer}
            openTask={openTask}
          />
        ) : (
          <div className="space-y-2">
            {filtered.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                toggle={() => toggleTask(task.id)}
                toggleTimer={() => toggleTimer(task.id)}
                openTask={() => openTask(task.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function InboxView({
  tasks,
  add,
  organize,
}: {
  tasks: Task[];
  add: (title: string) => Promise<void>;
  organize: (id: number) => void;
}) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await add(title.trim());
      setTitle("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar o item.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="bg-muted/60 p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="eyebrow">Organize depois</p>
          <h2 className="section-title">Caixa de entrada</h2>
        </div>
        <span className="rounded-lg bg-primary-soft px-3 py-1.5 text-xs font-bold text-primary">
          {tasks.length} itens
        </span>
      </div>
      <form className="mb-4 flex gap-2" onSubmit={submit}>
        <input
          required
          maxLength={255}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Anote uma tarefa para organizar depois"
          className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm"
        />
        <AppButton type="submit" disabled={saving}>
          <Plus className="size-4" />
          {saving ? "Salvando..." : "Capturar"}
        </AppButton>
      </form>
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-danger/10 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      {tasks.length ? (
        <div className="space-y-2">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-card p-4"
            >
              <Archive className="size-4 text-muted-foreground" />
              <p className="flex-1 text-sm font-semibold">{task.title}</p>
              <AppButton variant="secondary" size="sm" onClick={() => organize(task.id)}>
                Organizar
              </AppButton>
            </div>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Sua caixa de entrada está vazia.
        </p>
      )}
    </section>
  );
}

function AreasView({ areas, tasks }: { areas: AreaItem[]; tasks: Task[] }) {
  const colors = [
    { bar: "bg-primary", card: "bg-primary-soft", icon: Brain },
    { bar: "bg-highlight", card: "bg-highlight-soft", icon: Target },
    { bar: "bg-success", card: "bg-success-soft", icon: Activity },
    { bar: "bg-info", card: "bg-info-soft", icon: UserRound },
  ];
  return areas.length ? (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {areas.map((area, index) => {
        const color = colors[index % colors.length]!;
        const related = tasks.filter((task) => task.areaId === area.id);
        const completed = related.filter((task) => task.done).length;
        const progress = related.length ? Math.round((completed / related.length) * 100) : 0;
        const Icon = color.icon;
        return (
          <section key={area.id} className={cn("rounded-lg border border-border p-5", color.card)}>
            <div
              className={cn(
                "mb-5 grid size-11 place-items-center rounded-lg text-primary-foreground",
                color.bar,
              )}
            >
              <Icon className="size-5" />
            </div>
            <h2 className="font-display text-xl font-bold">{area.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {related.length} {related.length === 1 ? "tarefa" : "tarefas"} · {completed}{" "}
              concluídas
            </p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", color.bar)}
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-xs font-semibold text-muted-foreground">
              {progress}% concluído
            </p>
          </section>
        );
      })}
    </div>
  ) : (
    <p className="py-10 text-center text-sm text-muted-foreground">
      Nenhuma área cadastrada. Configure suas áreas no onboarding.
    </p>
  );
}

function GoalsView({
  goals,
  tasks,
  areas,
  create,
  remove,
}: {
  goals: Goal[];
  tasks: Task[];
  areas: AreaItem[];
  create: (title: string, area: string, target: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [area, setArea] = useState(areas[0]?.name ?? "");
  const [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await create(title.trim(), area, target);
      setTitle("");
      setTarget("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível criar a meta.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <form className="rounded-xl bg-sidebar p-5 text-sidebar-foreground" onSubmit={submit}>
        <p className="eyebrow text-sidebar-muted">Nova meta</p>
        <h2 className="mt-1 font-display text-xl font-bold">Onde você quer chegar?</h2>
        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
        <input
          required
          maxLength={255}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ex.: Ler 6 livros no semestre"
          className="mt-4 h-11 w-full rounded-lg bg-sidebar-panel px-3 text-sm outline-none"
        />
        <select
          value={area}
          onChange={(event) => setArea(event.target.value)}
          className="mt-2 h-11 w-full rounded-lg bg-sidebar-panel px-3 text-sm"
        >
          <option value="">Sem área</option>
          {areas.map((item) => (
            <option key={item.id} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        <label className="mt-2 block text-sm font-semibold">
          Prazo
          <input
            type="date"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className="mt-1.5 h-11 w-full rounded-lg border border-sidebar-border bg-sidebar-panel px-3 text-sm"
          />
        </label>
        <AppButton type="submit" variant="warning" disabled={saving} className="mt-3 w-full">
          <Plus className="size-4" />
          {saving ? "Salvando..." : "Criar meta"}
        </AppButton>
        <p className="mt-3 text-xs text-sidebar-muted">Associe uma tarefa à meta ao criá-la.</p>
      </form>
      <div className="space-y-4 xl:col-span-2">
        {goals.length === 0 && (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            Você ainda não criou metas.
          </p>
        )}
        {goals.map((goal) => {
          const linked = tasks.filter((task) => task.goalId === goal.id);
          const completed = linked.filter((task) => task.done).length;
          const progress = linked.length ? Math.round((completed / linked.length) * 100) : 0;
          return (
            <section key={goal.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-start gap-3">
                <div className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Target className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="section-title mt-0 break-words">{goal.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {goal.area || "Sem área"} · até {goal.target || "sem data"}
                  </p>
                </div>
                <span className="font-display text-2xl font-bold">{progress}%</span>
                <button
                  type="button"
                  aria-label={`Excluir meta ${goal.title}`}
                  onClick={() => void remove(goal.id)}
                  className="rounded-md p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {linked.length ? (
                  linked.map((task) => (
                    <span
                      key={task.id}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs font-semibold",
                        task.done
                          ? "border-success/30 bg-success-soft text-success line-through"
                          : "border-border",
                      )}
                    >
                      {task.title}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Nenhuma tarefa associada ainda.
                  </span>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function HistoryView({ tasks }: { tasks: Task[] }) {
  const days = Array.from({ length: 7 }, (_, index) =>
    format(addDays(new Date(), index - 6), "yyyy-MM-dd"),
  );
  const planned = days.map(
    (day) => tasks.filter((task) => task.date === day && task.status !== "Caixa de entrada").length,
  );
  const completed = days.map(
    (day) => tasks.filter((task) => task.completedAt?.slice(0, 10) === day).length,
  );
  const max = Math.max(1, ...planned, ...completed);
  const lastWeekCompleted = tasks.filter(
    (task) => task.completedAt && task.completedAt.slice(0, 10) >= (days[0] ?? ""),
  ).length;
  const focusedMinutes = tasks
    .filter((task) => task.completedAt && task.completedAt.slice(0, 10) >= (days[0] ?? ""))
    .reduce((total, task) => total + task.spent, 0);
  const postponed = tasks.reduce((total, task) => total + task.postponed, 0);
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <section className="bg-muted/70 p-5 xl:col-span-2">
        <p className="eyebrow">Últimos 7 dias</p>
        <h2 className="section-title">Tarefas planejadas x concluídas</h2>
        <div className="mt-8 flex h-56 items-end gap-3 sm:gap-6">
          {days.map((day, index) => {
            const plannedHeight =
              (planned[index] ?? 0) ? Math.max(5, ((planned[index] ?? 0) / max) * 100) : 0;
            const completedHeight =
              (completed[index] ?? 0) ? Math.max(5, ((completed[index] ?? 0) / max) * 100) : 0;
            const label = new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(
              new Date(`${day}T12:00:00`),
            );
            return (
              <div key={day} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-44 items-end gap-1">
                  <div className="w-3 rounded-t bg-muted" style={{ height: `${plannedHeight}%` }} />
                  <div
                    className="w-3 rounded-t bg-primary"
                    style={{ height: `${completedHeight}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-muted-foreground">{label}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted-foreground" />
            Planejadas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-primary" />
            Concluídas
          </span>
        </div>
      </section>
      <section className="bg-sidebar p-5 text-sidebar-foreground">
        <p className="eyebrow text-sidebar-muted">Resumo</p>
        <h2 className="mt-1 font-display text-2xl font-bold">
          {lastWeekCompleted ? "Boa semana de progresso" : "Seu histórico"}
        </h2>
        <div className="mt-6 space-y-5">
          <Metric
            icon={CheckCircle2}
            value={String(lastWeekCompleted)}
            label="tarefas concluídas"
          />
          <Metric
            icon={Clock3}
            value={`${Math.floor(focusedMinutes / 60)}h ${focusedMinutes % 60}min`}
            label="tempo registrado"
          />
          <Metric icon={RefreshCw} value={String(postponed)} label="reagendamentos" />
        </div>
      </section>
    </div>
  );
}

function NewTaskModal({
  close,
  add,
  areas,
  goals,
  defaults,
}: {
  close: () => void;
  add: (
    title: string,
    area: string,
    date: string,
    startTime: string,
    goal: string,
    details: Partial<TaskInput>,
  ) => Promise<void>;
  areas: AreaItem[];
  goals: Goal[];
  defaults: { area: string; date: string };
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaults.date);
  const [startTime, setStartTime] = useState("");
  const [area, setArea] = useState(defaults.area || areas[0]?.name || "");
  const [goal, setGoal] = useState("");
  const [description, setDescription] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [duration, setDuration] = useState(30);
  const [priority, setPriority] = useState("Média");
  const [criticality, setCriticality] = useState("Média");
  const [complexity, setComplexity] = useState("Média");
  const [important, setImportant] = useState(false);
  const [frequency, setFrequency] = useState<"" | "diaria" | "semanal" | "mensal">("");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [weekDays, setWeekDays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      await add(title.trim(), area, date, startTime, goal, {
        description,
        dueTime,
        duration,
        priority,
        criticality,
        complexity,
        important,
        ...(frequency
          ? {
              recurrence: {
                frequency,
                interval: 1,
                endDate: recurrenceEndDate,
                ...(frequency === "semanal" ? { weekDays } : {}),
              },
            }
          : {}),
      });
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar a tarefa.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-overlay p-4"
      onMouseDown={close}
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl animate-scale-in"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="eyebrow">Criação rápida</p>
            <h2 className="section-title">Nova tarefa</h2>
          </div>
          <AppButton variant="ghost" size="icon" onClick={close}>
            <X className="size-5" />
          </AppButton>
        </div>
        <div className="space-y-4">
          {error && (
            <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
              {error}
            </p>
          )}
          <label className="block text-sm font-semibold">
            Título
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="O que precisa ser feito?"
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <label className="block text-sm font-semibold">
            Descrição
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={4000}
              className="mt-1.5 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 font-normal outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">
              Área
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                <option value="">Sem área</option>
                {areas.map((item) => (
                  <option key={item.id} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Prazo
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Meta
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            >
              <option value="">Sem meta</option>
              {goals.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Horário
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">
              Horário limite
              <input
                type="time"
                value={dueTime}
                onChange={(event) => setDueTime(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Duração estimada
              <select
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              >
                {[15, 30, 45, 60, 90, 120, 180].map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </select>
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
            Marcar como importante
          </label>
          <label className="block text-sm font-semibold">
            Repetição
            <select
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as typeof frequency)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            >
              <option value="">Não se repete</option>
              <option value="diaria">Diariamente</option>
              <option value="semanal">Semanalmente</option>
              <option value="mensal">Mensalmente</option>
            </select>
          </label>
          {frequency && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <label className="block text-sm font-semibold">
                Repetir até
                <input
                  type="date"
                  min={date}
                  required
                  value={recurrenceEndDate}
                  onChange={(event) => setRecurrenceEndDate(event.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
                />
              </label>
              {frequency === "semanal" && (
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">Dias da semana</legend>
                  <div className="flex flex-wrap gap-2">
                    {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((label, index) => {
                      const day = index + 1;
                      return (
                        <label key={day} className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={weekDays.includes(day)}
                            onChange={(event) =>
                              setWeekDays((current) =>
                                event.target.checked
                                  ? [...current, day]
                                  : current.filter((value) => value !== day),
                              )
                            }
                          />
                          {label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </div>
          )}
          <AppButton
            className="w-full"
            disabled={
              !title.trim() || !date || (Boolean(frequency) && !recurrenceEndDate) || saving
            }
            onClick={() => void submit()}
          >
            <Plus className="size-4" />
            {saving ? "Salvando..." : "Adicionar à agenda"}
          </AppButton>
        </div>
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof CheckCircle2;
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-10 place-items-center rounded-lg bg-sidebar-accent text-highlight">
        <Icon className="size-5" />
      </div>
      <div>
        <p className="font-display text-xl font-bold">{value}</p>
        <p className="text-xs text-sidebar-muted">{label}</p>
      </div>
    </div>
  );
}
