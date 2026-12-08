import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

import { AppButton } from "@/components/AppButton";

export function TaskTimerControl({
  startedAt,
  spentSeconds,
  toggle,
  disabled = false,
}: {
  startedAt: string | null;
  spentSeconds: number;
  toggle: () => void;
  disabled?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  const running = Boolean(startedAt);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running, startedAt]);

  const activeSeconds = startedAt ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000)) : 0;
  const seconds = spentSeconds + activeSeconds;
  const formatted = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-[4.5rem] text-xs font-semibold tabular-nums" aria-live="off">
        {formatted}
      </span>
      <AppButton
        type="button"
        size="sm"
        variant={running ? "warning" : "secondary"}
        disabled={disabled}
        aria-label={running ? "Pausar cronômetro" : "Iniciar cronômetro"}
        onClick={toggle}
      >
        {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        {running ? "Pausar" : "Iniciar"}
      </AppButton>
    </div>
  );
}
