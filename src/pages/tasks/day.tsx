import { agenda, shopDay } from "@shared/day-agenda";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import {
  type TaskRecord,
  TaskTable,
} from "@/components/modules/tasks/task-table";
import { Button } from "@/components/ui/button";
import api from "@/lib/api";

async function readDay(day: string, signal: AbortSignal) {
  const records = new Map<string, TaskRecord>();
  for (const completed of ["false", "true"]) {
    let cursor: string | undefined;
    do {
      const response = await api.get<{
        data: TaskRecord[];
        nextCursor: string | null;
      }>("/tasks", { signal, params: { day, completed, cursor } });
      for (const task of response.data.data) {
        records.set(task.id, task);
      }
      cursor = response.data.nextCursor ?? undefined;
    } while (cursor);
  }
  return agenda([...records.values()], day);
}

export default function DayPage() {
  const { t } = useTranslation();
  const [day, setDay] = useState(() => shopDay());
  const [revision, setRevision] = useState(0);
  return (
    <main className="space-y-5">
      <Link className="underline" to="/tasks">
        {t("tasks.title")}
      </Link>
      <h1 className="font-bold text-2xl">{t("dayPanel.title")}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label={t("dayPanel.title")}
          className="rounded-lg border bg-transparent p-2"
          max="9998-12-31"
          min="1900-01-01"
          onChange={(e) => setDay(e.target.value)}
          type="date"
          value={day}
        />
        <Button onClick={() => setDay(shopDay())}>{t("dayPanel.today")}</Button>
        <Button onClick={() => setRevision((n) => n + 1)}>
          {t("dayPanel.refresh")}
        </Button>
      </div>
      {day >= "1900-01-01" && day <= "9998-12-31" && (
        <Summary
          day={day}
          key={day + revision}
          reload={() => {
            setRevision((n) => n + 1);
            return Promise.resolve();
          }}
        />
      )}
    </main>
  );
}
function Summary({
  day,
  reload,
}: {
  day: string;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [result, setResult] = useState<Awaited<ReturnType<typeof readDay>>>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    readDay(day, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [day]);
  async function complete(id: string) {
    setBusy(true);
    try {
      await api.post(`/tasks/${id}/complete`);
      await reload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (failed) {
    return <p role="alert">{t("tasks.failed")}</p>;
  }
  if (!result) {
    return <progress aria-label={t("dayPanel.title")} />;
  }
  const total = result.done + result.open.length + result.overdue.length;
  if (!total) {
    return <p>{t("dayPanel.empty")}</p>;
  }
  return (
    <>
      <section className="space-y-2 rounded-xl bg-surface-container-low p-5">
        <strong>
          {t("dayPanel.done")} · {result.done}/{total} ({result.percent}%)
        </strong>
        <progress
          aria-label={t("dayPanel.done")}
          className="w-full"
          max={total}
          value={result.done}
        />
        <p>{t("dayPanel.note")}</p>
      </section>
      {(["overdue", "open"] as const).map((group) => (
        <section className="space-y-3" key={group}>
          <h2 className="font-semibold text-lg">
            {t(`dayPanel.${group}`)} · {result[group].length}
          </h2>
          {result[group].length > 0 && (
            <TaskTable
              busy={busy}
              onChanged={reload}
              onComplete={complete}
              tasks={result[group]}
            />
          )}
        </section>
      ))}
    </>
  );
}
