import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, CalendarClock, KeyRound, Laptop, LogOut, Scale, Shield, Smartphone, SlidersHorizontal, Tablet, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { AppButton } from "@/components/AppButton";
import { Field } from "@/components/AuthShell";
import { AvailabilityGrid, createDefaultAvailabilityGrid, isAvailabilityGrid, type AvailabilityKind } from "@/components/AvailabilityGrid";
import { PageShell, Toggle } from "@/components/PageShell";
import { ApiError } from "@/lib/api";
import { changePassword, deleteAccount, fetchPreferences, logout, savePreferences, type UserPreferences } from "@/lib/agiliza-api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — Agiliza" },
      { name: "description", content: "Preferências, disponibilidade, avisos, dispositivos e segurança da sua conta Agiliza." },
      { property: "og:title", content: "Configurações — Agiliza" },
      { property: "og:description", content: "Adapte o Agiliza à sua rotina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const tabs = [
  { id: "prefs", label: "Preferências", icon: SlidersHorizontal },
  { id: "disp", label: "Disponibilidade", icon: CalendarClock },
  { id: "avisos", label: "Avisos", icon: Bell },
  { id: "equilibrio", label: "Equilíbrio", icon: Scale },
  { id: "dispositivos", label: "Dispositivos", icon: Laptop },
  { id: "seguranca", label: "Segurança", icon: Shield },
] as const;
type Tab = (typeof tabs)[number]["id"];

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return <section className="bg-muted/70 p-6"><h2 className="section-title">{title}</h2>{desc && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}<div className="mt-4">{children}</div></section>;
}
function Select({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (value: string) => void }) {
  return <label className="block text-sm font-semibold">{label}<select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 font-normal">{options.map((o) => <option key={o}>{o}</option>)}</select></label>;
}

function SettingsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("prefs");
  const [t, setT] = useState({ energy: true, autoplan: true, quickCapture: true, delivery: true, neglected: true, inbox: true, daily: true, email: false, push: true, balance: true, sync: true });
  const set = (k: keyof typeof t) => (v: boolean) => setT({ ...t, [k]: v });
  const [settings, setSettings] = useState({
    organization: "Prazos primeiro",
    taskDuration: "30 min",
    weekStart: "Segunda-feira",
    pause: "10 min",
    deliveryNotice: "3 dias antes",
    appointmentNotice: "30 min antes",
    frequency: "Diariamente até o prazo",
    balanceLimit: "50",
    wakeTime: "07:00",
    endTime: "22:00",
    maxFocus: "6",
  });
  const [preferences, setPreferences] = useState<UserPreferences>({ preferences: {}, availability: {}, routineProfile: "ambos" });
  const [availabilityGrid, setAvailabilityGrid] = useState<AvailabilityKind[][]>(createDefaultAvailabilityGrid);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetchPreferences()
      .then((loaded) => {
        if (!active) return;
        setPreferences(loaded);
        const values = loaded.preferences;
        setT((current) => ({
          energy: typeof values["energy"] === "boolean" ? values["energy"] : current.energy,
          autoplan: typeof values["autoplan"] === "boolean" ? values["autoplan"] : current.autoplan,
          quickCapture: typeof values["quickCapture"] === "boolean" ? values["quickCapture"] : current.quickCapture,
          delivery: typeof values["delivery"] === "boolean" ? values["delivery"] : current.delivery,
          neglected: typeof values["neglected"] === "boolean" ? values["neglected"] : current.neglected,
          inbox: typeof values["inbox"] === "boolean" ? values["inbox"] : current.inbox,
          daily: typeof values["daily"] === "boolean" ? values["daily"] : current.daily,
          email: typeof values["email"] === "boolean" ? values["email"] : current.email,
          push: typeof values["push"] === "boolean" ? values["push"] : current.push,
          balance: typeof values["balance"] === "boolean" ? values["balance"] : current.balance,
          sync: typeof values["sync"] === "boolean" ? values["sync"] : current.sync,
        }));
        setSettings((current) => ({
          ...current,
          organization: typeof values["organization"] === "string" ? values["organization"] : current.organization,
          taskDuration: typeof values["taskDuration"] === "string" ? values["taskDuration"] : current.taskDuration,
          weekStart: typeof values["weekStart"] === "string" ? values["weekStart"] : current.weekStart,
          pause: typeof values["pause"] === "string" ? values["pause"] : current.pause,
          deliveryNotice: typeof values["deliveryNotice"] === "string" ? values["deliveryNotice"] : current.deliveryNotice,
          appointmentNotice: typeof values["appointmentNotice"] === "string" ? values["appointmentNotice"] : current.appointmentNotice,
          frequency: typeof values["frequency"] === "string" ? values["frequency"] : current.frequency,
          balanceLimit: typeof values["balanceLimit"] === "string" ? values["balanceLimit"] : current.balanceLimit,
          wakeTime: typeof values["wakeTime"] === "string" ? values["wakeTime"] : current.wakeTime,
          endTime: typeof values["endTime"] === "string" ? values["endTime"] : current.endTime,
          maxFocus: typeof values["maxFocus"] === "string" ? values["maxFocus"] : current.maxFocus,
        }));
        const grid = loaded.availability["grid"];
        if (isAvailabilityGrid(grid)) setAvailabilityGrid(grid);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof ApiError && reason.status === 401) navigate({ to: "/login" });
        else setError(reason instanceof Error ? reason.message : "Não foi possível carregar as configurações.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate]);

  const setSetting = (key: keyof typeof settings, value: string) => setSettings((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const updated = await savePreferences({
        ...preferences,
        preferences: { ...preferences.preferences, ...t, ...settings },
        availability: { ...preferences.availability, grid: availabilityGrid },
      });
      setPreferences(updated);
      setSaved(true);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) await navigate({ to: "/login" });
      else setError(reason instanceof Error ? reason.message : "Não foi possível salvar as configurações.");
    } finally {
      setSaving(false);
    }
  };
  const updatePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordMessage("");
    setError("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("A nova senha deve ter entre 8 e 128 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Senha atualizada.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível alterar a senha.");
    }
  };
  const signOut = async () => {
    try {
      await logout();
      await navigate({ to: "/login" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível encerrar a sessão.");
    }
  };
  const removeAccount = async () => {
    const password = window.prompt("Confirme sua senha para excluir a conta.");
    if (password === null) return;
    try {
      await deleteAccount(password);
      await navigate({ to: "/login" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível excluir a conta.");
    }
  };

  return (
    <PageShell eyebrow="Ajustes" title="Configurações">
      <div className="grid gap-6 md:grid-cols-[220px_1fr]">
        <nav className="flex min-w-0 gap-1 overflow-x-auto md:flex-col">
          {tabs.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setTab(id)} className={cn("flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold", tab === id ? "bg-sidebar text-sidebar-foreground" : "text-muted-foreground hover:bg-accent")}><Icon className="size-4" />{label}</button>)}
          <button type="button" onClick={() => void signOut()} className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold text-danger hover:bg-danger-soft md:mt-4"><LogOut className="size-4" />Sair</button>
        </nav>

        <div className="min-w-0 space-y-4">
          {loading && <p role="status" className="text-sm text-muted-foreground">Carregando configurações...</p>}
          {error && <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">{error}</p>}
          {tab === "prefs" && <>
            <Card title="Organização" desc="Como o Agiliza deve ordenar e sugerir suas tarefas.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Critério principal" options={["Prazos primeiro", "Prioridade primeiro", "Tarefas curtas primeiro", "Blocos de foco longos"]} value={settings.organization} onChange={(value) => setSetting("organization", value)} />
                <Select label="Duração padrão de nova tarefa" options={["15 min", "30 min", "45 min", "1 hora"]} value={settings.taskDuration} onChange={(value) => setSetting("taskDuration", value)} />
                <Select label="Início da semana" options={["Segunda-feira", "Domingo"]} value={settings.weekStart} onChange={(value) => setSetting("weekStart", value)} />
                <Select label="Pausa entre tarefas" options={["Sem pausa", "5 min", "10 min", "15 min"]} value={settings.pause} onChange={(value) => setSetting("pause", value)} />
              </div>
              <div className="mt-4 divide-y divide-border">
                <Toggle checked={t.energy} onChange={set("energy")} label="Considerar nível de energia" desc="Com energia baixa, evitar tarefas complexas não urgentes." />
                <Toggle checked={t.autoplan} onChange={set("autoplan")} label="Planejar o dia automaticamente" desc="Distribuir tarefas nos horários livres a cada manhã." />
                <Toggle checked={t.quickCapture} onChange={set("quickCapture")} label="Captura rápida vai para a Caixa de entrada" desc="Organize os detalhes depois." />
              </div>
            </Card>
          </>}
          {tab === "disp" && <>
            <Card title="Semana típica" desc="Defina dias e horários de trabalho, estudo, livres e indisponíveis."><AvailabilityGrid value={availabilityGrid} onChange={setAvailabilityGrid} /></Card>
            <Card title="Horário habitual"><div className="grid gap-4 sm:grid-cols-3"><Field label="Acordo às" type="time" value={settings.wakeTime} onChange={(event) => setSetting("wakeTime", event.target.value)} /><Field label="Encerro o dia às" type="time" value={settings.endTime} onChange={(event) => setSetting("endTime", event.target.value)} /><Field label="Máx. de foco por dia" type="number" value={settings.maxFocus} onChange={(event) => setSetting("maxFocus", event.target.value)} min={1} max={14} /></div></Card>
          </>}
          {tab === "avisos" && <>
            <Card title="Avisos antecipados" desc="Escolha quando e com que frequência ser lembrado.">
              <div className="grid gap-4 sm:grid-cols-3">
                <Select label="Entregas de trabalhos" options={["1 dia antes", "3 dias antes", "1 semana antes"]} value={settings.deliveryNotice} onChange={(value) => setSetting("deliveryNotice", value)} />
                <Select label="Compromissos" options={["10 min antes", "30 min antes", "1 hora antes"]} value={settings.appointmentNotice} onChange={(value) => setSetting("appointmentNotice", value)} />
                <Select label="Frequência" options={["Uma vez", "Diariamente até o prazo", "A cada 2 dias"]} value={settings.frequency} onChange={(value) => setSetting("frequency", value)} />
              </div>
              <div className="mt-4 divide-y divide-border">
                <Toggle checked={t.delivery} onChange={set("delivery")} label="Prazos se aproximando" desc="Tarefas que vencem em breve ou já venceram." />
                <Toggle checked={t.neglected} onChange={set("neglected")} label="Tarefas negligenciadas" desc="Avisar quando uma tarefa for adiada 3 vezes ou mais." />
                <Toggle checked={t.inbox} onChange={set("inbox")} label="Lembrar de organizar a Caixa de entrada" />
                <Toggle checked={t.daily} onChange={set("daily")} label="Resumo para encerrar o dia" desc="Às 21:30 com o que foi feito e o que fica para amanhã." />
              </div>
            </Card>
            <Card title="Canais"><div className="divide-y divide-border"><Toggle checked={t.push} onChange={set("push")} label="Notificações no aparelho" /><Toggle checked={t.email} onChange={set("email")} label="E-mail" /></div></Card>
          </>}
          {tab === "equilibrio" && <Card title="Equilíbrio entre áreas" desc="Receba um alerta quando uma área concentrar tempo demais.">
            <Toggle checked={t.balance} onChange={set("balance")} label="Alertar concentração excessiva" />
            <label className="mt-3 block text-sm font-semibold">Limite por área: <span className="text-primary">{settings.balanceLimit}% da semana</span><input type="range" min={30} max={80} value={settings.balanceLimit} onChange={(event) => setSetting("balanceLimit", event.target.value)} className="mt-3 w-full accent-primary" /></label>
          </Card>}
          {tab === "dispositivos" && <Card title="Seus dispositivos" desc="Sua agenda fica atualizada em todos eles.">
            <Toggle checked={t.sync} onChange={set("sync")} label="Sincronização automática" />
            <div className="mt-3 space-y-2">{[{ i: Laptop, n: "Notebook · Chrome", s: "Este dispositivo" }, { i: Smartphone, n: "iPhone 14", s: "Sincronizado há 2 min" }, { i: Tablet, n: "Tablet Samsung", s: "Sincronizado ontem" }].map(({ i: Icon, n, s }) => <div key={n} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3"><Icon className="size-5 text-primary" /><div className="flex-1"><p className="text-sm font-semibold">{n}</p><p className="text-xs text-muted-foreground">{s}</p></div>{s !== "Este dispositivo" && <AppButton variant="ghost" size="sm">Desconectar</AppButton>}</div>)}</div>
          </Card>}
          {tab === "seguranca" && <>
            <Card title="Alterar senha"><form onSubmit={updatePassword}><div className="grid gap-4 sm:grid-cols-3"><Field label="Senha atual" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /><Field label="Nova senha" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><Field label="Confirmar" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></div><AppButton type="submit" className="mt-4"><KeyRound className="size-4" />Atualizar senha</AppButton>{passwordMessage && <p role="status" className="mt-3 text-sm font-semibold text-success">{passwordMessage}</p>}</form></Card>
            <Card title="Zona de perigo" desc="Excluir a conta remove permanentemente suas tarefas, áreas e histórico."><AppButton variant="secondary" className="text-danger" onClick={() => void removeAccount()}><Trash2 className="size-4" />Excluir conta</AppButton></Card>
          </>}
          <div className="flex items-center gap-3"><AppButton disabled={loading || saving} onClick={() => void save()}>{saving ? "Salvando..." : "Salvar configurações"}</AppButton>{saved && <span role="status" className="text-sm font-semibold text-success">Salvo!</span>}</div>
        </div>
      </div>
    </PageShell>
  );
}
