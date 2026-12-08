import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  Archive,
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
  UserRound,
  X,
} from "lucide-react";
import { addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { AppButton } from "@/components/AppButton";
import { BrandLockup } from "@/components/BrandLogo";
import { CleanHome } from "@/components/agiliza/CleanHome";
import { LifeWheel } from "@/components/agiliza/LifeWheel";
import { TaskCards } from "@/components/agiliza/TaskCards";
import { WeekCalendar } from "@/components/agiliza/WeekCalendar";
import {
  type AppTask,
  type AreaItem,
  createAppointment,
  createTask,
  fetchAppointments,
  fetchAreas,
  fetchProfile,
  fetchPreferences,
  fetchTasks,
  savePreferences,
  type UserPreferences,
  updateAppointment,
  updateTask,
} from "@/lib/agiliza-api";
import { ApiError, getAuthToken } from "@/lib/api";
import { demoDate, type CalendarItem } from "@/lib/agenda-calendar";
import {
  appointmentDurationMinutes,
  lifeWheelGoalPreferenceKey,
  readLifeWheelGoals,
  type TimeEntry,
} from "@/lib/life-wheel";
import { filterPanelTasks, type TaskOrder } from "@/lib/painel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/painel")({
  beforeLoad: () => {
    if (typeof window !== "undefined" && !getAuthToken()) {
      throw redirect({ to: "/login" });
    }
  },
  head: () => ({
    meta: [
      { title: "Painel — Agiliza" },
      {
        name: "description",
        content:
          "Organize tarefas, compromissos e áreas da vida em um planejamento simples e inteligente.",
      },
      { property: "og:title", content: "Painel — Agiliza" },
      {
        property: "og:description",
        content: "Planeje seu dia, equilibre suas prioridades e avance no seu ritmo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Painel,
});

type View = "Hoje" | "Agenda" | "Tarefas" | "Entrada" | "Áreas" | "Histórico";
type ScheduleEntry = { time: string; title: string; meta: string; type: string };
type AppointmentCalendarItem = CalendarItem & { durationMin?: number | undefined };

const navItems: { label: View; icon: typeof LayoutDashboard }[] = [
  { label: "Hoje", icon: LayoutDashboard },
  { label: "Agenda", icon: CalendarDays },
  { label: "Tarefas", icon: CheckCircle2 },
  { label: "Entrada", icon: Inbox },
  { label: "Áreas", icon: Target },
  { label: "Histórico", icon: History },
];

function Painel() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("Hoje");
  const [tasks, setTasks] = useState<AppTask[]>([]);
  const [appointments, setAppointments] = useState<AppointmentCalendarItem[]>([]);
  const [areas, setAreas] = useState<AreaItem[]>([]);
  const [lifeWheelGoals, setLifeWheelGoals] = useState<Record<string, number>>({});
  const [lifeWheelDate, setLifeWheelDate] = useState(demoDate);
  const [profileName, setProfileName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [energy, setEnergy] = useState<"Baixa" | "Média" | "Alta">("Alta");
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [taskDefaults, setTaskDefaults] = useState({ area: "", date: demoDate });
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | null>(null);
  const userPreferences = useRef<UserPreferences>({
    preferences: {},
    availability: {},
    routineProfile: "ambos",
  });
  const preferenceSaveQueue = useRef<Promise<void>>(Promise.resolve());

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [loadedTasks, loadedAppointments, loadedAreas, user, preferences] = await Promise.all([
        fetchTasks(),
        fetchAppointments(),
        fetchAreas(),
        fetchProfile(),
        fetchPreferences(),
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
      setAreas(loadedAreas);
      setProfileName(user.name);
      userPreferences.current = preferences;
      setLifeWheelGoals(readLifeWheelGoals(preferences.preferences));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        void navigate({ to: "/login" });
      } else {
        setLoadError(
          error instanceof Error ? error.message : "Não foi possível carregar os dados do painel.",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const visibleTasks = tasks.filter((task) => task.status !== "Caixa de entrada");
  const inboxTasks = tasks.filter((task) => task.status === "Caixa de entrada");
  const calendarItems: CalendarItem[] = [
    ...visibleTasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      date: task.date,
      time: task.startTime,
      area: task.area,
      kind: "task" as const,
      done: task.done,
    })),
    ...appointments,
  ];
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
  const todaySchedule: ScheduleEntry[] = calendarItems
    .filter((item) => item.date === demoDate)
    .sort((left, right) => left.time.localeCompare(right.time))
    .map((item) => ({
      time: item.time || "—",
      title: item.title,
      meta: item.area || "Sem área",
      type: item.area === "Saúde" ? "health" : item.area === "Estudos" ? "study" : "work",
    }));

  const reportRequestError = useCallback(
    (error: unknown, fallback: string) => {
      if (error instanceof ApiError && error.status === 401) {
        void navigate({ to: "/login" });
        return;
      }
      notify(error instanceof Error ? error.message : fallback);
    },
    [navigate, notify],
  );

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
        reportRequestError(error, "Não foi possível salvar a meta semanal.");
      });
    },
    [notify, reportRequestError],
  );

  const planLifeWheelTask = useCallback((area: string, date: string) => {
    setTaskDefaults({ area, date });
    setNewTaskOpen(true);
  }, []);

  const saveAgenda = useCallback(
    async (items: CalendarItem[]) => {
      try {
        await Promise.all(
          items.map(async (item) => {
            if (item.kind === "task") {
              const taskId = Number(item.id.slice("task-".length));
              const previous = tasks.find((task) => task.id === taskId);
              if (
                previous &&
                (previous.title !== item.title ||
                  previous.date !== item.date ||
                  previous.startTime !== item.time ||
                  previous.area !== item.area)
              ) {
                await updateTask(taskId, {
                  title: item.title,
                  date: item.date,
                  startTime: item.time,
                  area: previous.areaId ? item.area : "",
                });
              }
              return;
            }

            const appointmentId = Number(item.id.slice("appointment-".length));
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
              return;
            }

            await createAppointment(item);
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
      } catch (error) {
        reportRequestError(error, "Não foi possível salvar a agenda.");
        throw error;
      }
    },
    [appointments, notify, reportRequestError, tasks],
  );

  const toggleTask = useCallback(
    async (id: number) => {
      const current = tasks.find((task) => task.id === id);
      if (!current) return;
      try {
        const updated = await updateTask(id, {
          status: current.done ? "Não iniciada" : "Concluída",
        });
        setTasks((items) => items.map((task) => (task.id === id ? updated : task)));
      } catch (error) {
        reportRequestError(error, "Não foi possível atualizar a tarefa.");
      }
    },
    [reportRequestError, tasks],
  );

  const addTask = useCallback(
    async (
      title: string,
      area: string,
      date: string,
      startTime: string,
      duration: number,
      priority: string,
      complexity: string,
    ) => {
      try {
        const task = await createTask({
          title,
          area,
          date,
          startTime,
          duration,
          priority,
          complexity,
        });
        setTasks((items) => [...items, task]);
        notify("Tarefa adicionada à sua agenda");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          void navigate({ to: "/login" });
        }
        throw error;
      }
    },
    [navigate, notify],
  );

  const addInboxTask = useCallback(
    async (title: string) => {
      const task = await createTask({
        title,
        area: "",
        date: "",
        startTime: "",
        status: "Caixa de entrada",
      });
      setTasks((items) => [...items, task]);
      notify("Item salvo na caixa de entrada");
    },
    [notify],
  );

  const organizeInboxTask = useCallback(
    async (id: number) => {
      const task = tasks.find((item) => item.id === id);
      if (!task) return;
      try {
        const updated = await updateTask(id, {
          status: "Não iniciada",
          date: demoDate,
          startTime: "",
          area: areas[0]?.name ?? "",
        });
        setTasks((items) => items.map((item) => (item.id === id ? updated : item)));
        notify("Item adicionado às tarefas");
      } catch (error) {
        reportRequestError(error, "Não foi possível organizar o item.");
        throw error;
      }
    },
    [areas, notify, reportRequestError, tasks],
  );

  const openNewTask = useCallback(() => {
    setTaskDefaults({ area: areas[0]?.name ?? "", date: demoDate });
    setNewTaskOpen(true);
  }, [areas]);

  const firstName = profileName.trim().split(/\s+/)[0] || "Olá";
  const todayLabel = format(new Date(`${demoDate}T12:00:00`), "EEEE, d 'de' MMMM", {
    locale: ptBR,
  });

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
          tasksCount={visibleTasks.length}
          inboxCount={inboxTasks.length}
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
              <p className="text-xs font-semibold uppercase text-muted-foreground">{todayLabel}</p>
              <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">
                {view === "Hoje" ? `Olá, ${firstName}!` : view}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <AppButton asChild variant="ghost" className="hidden sm:inline-flex">
                <Link to="/">Painel principal</Link>
              </AppButton>
              <AppButton className="shrink-0" disabled={loading} onClick={openNewTask}>
                <Plus className="size-4" />
                <span className="hidden sm:inline">Nova tarefa</span>
              </AppButton>
            </div>
          </header>

          {loading ? (
            <p role="status" className="py-12 text-center text-muted-foreground">
              Carregando seus dados...
            </p>
          ) : loadError ? (
            <section
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft p-5 text-sm"
            >
              <p>{loadError}</p>
              <AppButton variant="secondary" className="mt-3" onClick={() => void loadDashboard()}>
                Tentar novamente
              </AppButton>
            </section>
          ) : (
            <>
              {view === "Hoje" && (
                <CleanHome
                  tasks={visibleTasks}
                  schedule={todaySchedule}
                  toggleTask={(id) => void toggleTask(id)}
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
                  />
                  <AgendaView entries={todaySchedule} />
                </>
              )}
              {view === "Tarefas" && (
                <TasksView
                  tasks={visibleTasks}
                  areas={areas}
                  toggleTask={(id) => void toggleTask(id)}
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
                  <AreasView areas={areas} tasks={visibleTasks} />
                </div>
              )}
              {view === "Histórico" && <HistoryView tasks={tasks} />}
            </>
          )}
        </main>
      </div>

      <nav
        aria-label="Navegação mobile"
        className="fixed inset-x-3 bottom-3 z-30 flex justify-around rounded-xl border border-border bg-card p-1.5 shadow-xl lg:hidden"
      >
        {navItems.slice(0, 5).map(({ label, icon: Icon }) => (
          <button
            type="button"
            key={label}
            aria-current={view === label ? "page" : undefined}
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
          areas={areas}
          defaults={taskDefaults}
          close={() => setNewTaskOpen(false)}
          add={addTask}
        />
      )}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 right-5 z-50 flex items-center gap-2 rounded-lg bg-sidebar px-4 py-3 text-sm font-semibold text-sidebar-foreground shadow-xl lg:bottom-6"
        >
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
  tasksCount,
  inboxCount,
  profileName,
}: {
  view: View;
  setView: (view: View) => void;
  energy: string;
  setEnergy: (energy: "Baixa" | "Média" | "Alta") => void;
  mobileNav: boolean;
  closeMobile: () => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  tasksCount: number;
  inboxCount: number;
  profileName: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const collapsed = manuallyCollapsed && !hovered && !keyboardFocus;
  const labelClass = collapsed ? "lg:hidden" : "";
  const initials =
    profileName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "U";

  return (
    <>
      {mobileNav && (
        <button
          type="button"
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
          if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
            setKeyboardFocus(true);
          }
        }}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setKeyboardFocus(false);
          }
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
            aria-label="Fechar menu"
            onClick={closeMobile}
          >
            <X className="size-5" />
          </AppButton>
        </div>

        <nav className="space-y-1">
          {navItems.map(({ label, icon: Icon }) => {
            const count = label === "Tarefas" ? tasksCount : label === "Entrada" ? inboxCount : 0;
            return (
              <AppButton
                variant="ghost"
                key={label}
                aria-label={label}
                aria-current={view === label ? "page" : undefined}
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
                {count > 0 && (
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
            );
          })}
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
          <div
            className={cn(
              "flex items-center gap-3 border-t border-sidebar-border pt-4",
              collapsed && "lg:justify-center",
            )}
          >
            <div
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold"
            >
              {initials}
            </div>
            <div className={cn("min-w-0", labelClass)}>
              <p className="truncate text-sm font-semibold">{profileName || "Minha conta"}</p>
              <p className="text-xs text-sidebar-muted">Minha rotina</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

function TaskRow({ task, toggle }: { task: AppTask; toggle: () => void }) {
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
        type="button"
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
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", task.done && "line-through")}>
          {task.title}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {task.area || "Sem área"} · {task.time} · {task.complexity}
        </p>
      </div>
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
        {task.done ? "Concluída" : task.overdue ? "Atrasada" : task.priority}
      </span>
    </div>
  );
}

function AgendaView({ entries }: { entries: ScheduleEntry[] }) {
  return (
    <div className="space-y-3">
      <h2 className="section-title">Agenda de hoje</h2>
      {entries.length === 0 ? (
        <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
          Nenhuma tarefa ou compromisso para hoje.
        </p>
      ) : (
        <section aria-label="Agenda do dia" className="space-y-1.5">
          {entries.map((item, index) => (
            <div
              key={`${item.time}-${item.title}-${index}`}
              className="grid grid-cols-[42px_minmax(0,1fr)] items-center gap-2 sm:gap-3"
            >
              <p className="text-xs font-medium tabular-nums text-muted-foreground">{item.time}</p>
              <div
                className={cn(
                  "min-h-14 w-full rounded-lg border-l-2 px-3 py-2",
                  item.type === "health"
                    ? "border-success/60 bg-success-soft/80"
                    : item.type === "study"
                      ? "border-highlight/60 bg-highlight-soft/80"
                      : "border-primary/60 bg-primary-soft/80",
                )}
              >
                <p className="text-sm font-medium leading-5 text-foreground">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.meta}</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function TasksView({
  tasks,
  areas,
  toggleTask,
  openNew,
}: {
  tasks: AppTask[];
  areas: AreaItem[];
  toggleTask: (id: number) => void;
  openNew: () => void;
}) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [order, setOrder] = useState<TaskOrder>("priority");
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const filtered = useMemo(
    () => filterPanelTasks(tasks, query, area, order),
    [tasks, query, area, order],
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center gap-3 border-b border-border pb-5">
        <label className="flex min-w-0 basis-60 flex-1 items-center gap-2 rounded-lg border border-input bg-card px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            aria-label="Buscar tarefas"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar tarefas"
            className="h-10 w-full min-w-0 bg-transparent text-sm outline-none"
          />
        </label>
        <select
          aria-label="Filtrar por área"
          value={area}
          onChange={(event) => setArea(event.target.value)}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="">Todas as áreas</option>
          {areas.map((item) => (
            <option key={item.id} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Ordenar tarefas"
          value={order}
          onChange={(event) => setOrder(event.target.value as TaskOrder)}
          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="priority">Por prioridade</option>
          <option value="date">Por prazo</option>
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
          <TaskCards tasks={filtered} toggleTask={toggleTask} />
        ) : (
          <div className="space-y-2">
            {filtered.map((task) => (
              <TaskRow key={task.id} task={task} toggle={() => toggleTask(task.id)} />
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
  tasks: AppTask[];
  add: (title: string) => Promise<void>;
  organize: (id: number) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [organizingId, setOrganizingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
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

  const organizeTask = async (id: number) => {
    setOrganizingId(id);
    setError("");
    try {
      await organize(id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível organizar o item.");
    } finally {
      setOrganizingId(null);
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
              <AppButton
                variant="secondary"
                size="sm"
                disabled={organizingId !== null}
                onClick={() => void organizeTask(task.id)}
              >
                {organizingId === task.id ? "Organizando..." : "Organizar"}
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

function AreasView({ areas, tasks }: { areas: AreaItem[]; tasks: AppTask[] }) {
  const colors = [
    { bar: "bg-primary", card: "bg-primary-soft", icon: Brain },
    { bar: "bg-highlight", card: "bg-highlight-soft", icon: Target },
    { bar: "bg-success", card: "bg-success-soft", icon: Activity },
    { bar: "bg-info", card: "bg-info-soft", icon: UserRound },
  ];

  if (areas.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Nenhuma área cadastrada. Configure suas áreas no onboarding.
      </p>
    );
  }

  return (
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
            <div
              className="mt-5 h-2 overflow-hidden rounded-full bg-muted"
              aria-label={`${progress}% concluído`}
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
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
  );
}

function HistoryView({ tasks }: { tasks: AppTask[] }) {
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
            const plannedCount = planned[index] ?? 0;
            const completedCount = completed[index] ?? 0;
            const plannedHeight = plannedCount ? Math.max(5, (plannedCount / max) * 100) : 0;
            const completedHeight = completedCount ? Math.max(5, (completedCount / max) * 100) : 0;
            const label = format(new Date(`${day}T12:00:00`), "EEE", {
              locale: ptBR,
            });

            return (
              <div
                key={day}
                className="flex flex-1 flex-col items-center gap-2"
                aria-label={`${label}: ${plannedCount} planejadas, ${completedCount} concluídas`}
              >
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
  defaults,
  areas,
}: {
  defaults: { area: string; date: string };
  areas: AreaItem[];
  close: () => void;
  add: (
    title: string,
    area: string,
    date: string,
    startTime: string,
    duration: number,
    priority: string,
    complexity: string,
  ) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaults.date);
  const [duration, setDuration] = useState(30);
  const [startTime, setStartTime] = useState("");
  const [area, setArea] = useState(defaults.area);
  const [priority, setPriority] = useState("Média");
  const [complexity, setComplexity] = useState("Média");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await add(title.trim(), area, date, startTime, duration, priority, complexity);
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
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-task-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="eyebrow">Criação rápida</p>
            <h2 id="new-task-title" className="section-title">
              Nova tarefa
            </h2>
          </div>
          <AppButton type="button" variant="ghost" size="icon" aria-label="Fechar" onClick={close}>
            <X className="size-5" />
          </AppButton>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          {error && (
            <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
              {error}
            </p>
          )}
          <label className="block text-sm font-semibold">
            Título
            <input
              required
              maxLength={255}
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="O que precisa ser feito?"
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">
              Área
              <select
                value={area}
                onChange={(event) => setArea(event.target.value)}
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
                required
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
              />
            </label>
          </div>
          <label className="block text-sm font-semibold">
            Horário
            <input
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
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
          <label className="block text-sm font-semibold">
            Duração (minutos)
            <input
              required
              type="number"
              min={1}
              max={1440}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal"
            />
          </label>
          <AppButton
            type="submit"
            className="w-full"
            disabled={
              saving ||
              !title.trim() ||
              !date ||
              !Number.isInteger(duration) ||
              duration < 1 ||
              duration > 1440
            }
          >
            <Plus className="size-4" />
            {saving ? "Salvando..." : "Adicionar à agenda"}
          </AppButton>
        </form>
      </section>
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
