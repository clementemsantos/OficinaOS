import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api, { getErrorMessage } from "@/lib/api";

interface FollowRow {
  crmTags?: string[];
  customer?: string;
  id: string;
  jobCode?: string;
  lastActivity?: string;
  name?: string;
  nextFollowUpAt?: string;
}
export function BusinessFollowups() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"stalled" | "contacts">("stalled");
  const [filter, setFilter] = useState({ days: 7, q: "" });
  const [rows, setRows] = useState<FollowRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const load = useCallback(
    async (after?: string) => {
      const ticket = ++generation.current;
      setBusy(true);
      setError("");
      try {
        const { data } = await api.get(
          mode === "stalled"
            ? "/operations/stalled"
            : "/customers/crm/followups",
          { params: { ...filter, cursor: after } }
        );
        if (ticket !== generation.current) {
          return;
        }
        setRows((old) => (after ? [...old, ...data.data] : data.data));
        setCursor(data.nextCursor);
      } catch (failure) {
        if (ticket === generation.current) {
          setError(getErrorMessage(failure, t("tasks.failed")));
        }
      } finally {
        if (ticket === generation.current) {
          setBusy(false);
        }
      }
    },
    [mode, filter, t]
  );
  useEffect(() => {
    setRows([]);
    setCursor(null);
    load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  return (
    <section className="space-y-3 rounded-xl bg-surface-container-low p-4">
      <h2 className="font-bold text-lg">{t("crm.followups")}</h2>
      <div className="flex flex-wrap gap-2">
        {(["stalled", "contacts"] as const).map((value) => (
          <Button
            aria-pressed={mode === value}
            key={value}
            onClick={() => setMode(value)}
            variant="secondary"
          >
            {t(`crm.${value}`)}
          </Button>
        ))}
      </div>
      <p>{t(`crm.${mode}_hint`)}</p>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          setFilter({
            days: Number(values.get("days")),
            q: String(values.get("q") ?? ""),
          });
        }}
      >
        <label htmlFor="follow-days">
          {t("crm.days")}
          <Input
            defaultValue={7}
            id="follow-days"
            max={3650}
            min={1}
            name="days"
            required
            type="number"
          />
        </label>
        <label htmlFor="follow-q">
          {t("marketing.search")}
          <Input id="follow-q" maxLength={100} name="q" />
        </label>
        <Button disabled={busy} type="submit">
          {t("orders_list.filter")}
        </Button>
      </form>
      {busy && <p role="status">{t("loading")}</p>}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {["record", "customer", "date"].map((key) => (
                  <th className="p-2" key={key}>
                    {t(`crm.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="p-2">
                    <Link
                      className="text-primary underline"
                      to={
                        mode === "stalled"
                          ? `/jobs/${row.id}`
                          : `/customers/${row.id}`
                      }
                    >
                      {row.jobCode ?? row.name}
                    </Link>
                  </td>
                  <td className="p-2">
                    {row.customer ?? row.crmTags?.join(", ")}
                  </td>
                  <td className="p-2">
                    {new Date(
                      row.lastActivity ?? row.nextFollowUpAt ?? ""
                    ).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!(busy || rows.length) && <p>{t("operations.empty")}</p>}
        </div>
      )}
      {cursor && !error && (
        <Button disabled={busy} onClick={() => load(cursor)}>
          {t("tasks.more")}
        </Button>
      )}
    </section>
  );
}
