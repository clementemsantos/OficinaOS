import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import { useCustomerSearch } from "@/hooks/use-customer-search";
import api, { getErrorMessage } from "@/lib/api";

interface EventRow {
  customer?: { name: string };
  customerId: string | null;
  endsAt: string;
  id: string;
  internalNotes: string;
  isPublic: boolean;
  job?: { jobCode: string };
  jobId: string | null;
  publicDescription: string;
  shareToken: string;
  startsAt: string;
  title: string;
  updatedAt: string;
}
const empty = {
  title: "",
  startsAt: "",
  endsAt: "",
  publicDescription: "",
  internalNotes: "",
  isPublic: false,
  customerId: null as string | null,
  jobId: null as string | null,
};
function localTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
export default function AppointmentsPage() {
  const { t } = useTranslation();
  const canEdit = useCan({ jobs: ["edit"] });
  const search = useCustomerSearch();
  const [params] = useSearchParams();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [rows, setRows] = useState<EventRow[]>([]);
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [form, setForm] = useState({
    ...empty,
    title: params.get("title") ?? "",
    jobId: params.get("jobId"),
    customerId: params.get("customerId"),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const load = useCallback(async () => {
    try {
      const from = new Date(`${month}-01T00:00:00`);
      const to = new Date(from);
      to.setMonth(to.getMonth() + 1);
      const { data } = await api.get("/appointments", {
        params: { from: from.toISOString(), to: to.toISOString() },
      });
      setRows(data.data);
      setTruncated(data.truncated);
    } catch (failure) {
      setError(getErrorMessage(failure, t("tasks.failed")));
    }
  }, [month, t]);
  useEffect(() => {
    load();
  }, [load]);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const data = {
        ...form,
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        ...(editing ? { expectedUpdatedAt: editing.updatedAt } : {}),
      };
      if (editing) {
        await api.patch(`/appointments/${editing.id}`, data);
      } else {
        await api.post("/appointments", data);
      }
      setEditing(null);
      setForm(empty);
      search.clear();
      await load();
    } catch (failure) {
      setError(getErrorMessage(failure, t("tasks.failed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <h1 className="font-bold text-2xl">{t("appointments.title")}</h1>
      <p>{t("appointments.visibility_hint")}</p>
      <Field label={t("appointments.month")}>
        <Input
          onChange={(event) => {
            if (event.target.value) {
              setMonth(event.target.value);
            }
          }}
          type="month"
          value={month}
        />
      </Field>
      {error && <p role="alert">{error}</p>}
      {truncated && <p>{t("appointments.truncated")}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {["when", "subject", "customer", "visibility", "actions"].map(
                (key) => (
                  <th className="p-3" key={key}>
                    {t(`appointments.${key}`)}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr className="border-outline-variant border-b" key={row.id}>
                <td className="p-3">
                  {new Date(row.startsAt).toLocaleString()}
                  <br />
                  {new Date(row.endsAt).toLocaleString()}
                </td>
                <td className="p-3">
                  {row.title}
                  {row.jobId && (
                    <p>
                      <Link to={`/jobs/${row.jobId}`}>{row.job?.jobCode}</Link>
                    </p>
                  )}
                  <p className="text-on-surface-variant">{row.internalNotes}</p>
                </td>
                <td className="p-3">
                  {row.customerId && (
                    <Link to={`/customers/${row.customerId}`}>
                      {row.customer?.name}
                    </Link>
                  )}
                </td>
                <td className="p-3">
                  {t(
                    row.isPublic
                      ? "appointments.public"
                      : "appointments.private"
                  )}
                </td>
                <td className="space-y-2 p-3">
                  {row.isPublic && (
                    <a
                      className="block text-primary underline"
                      href={`/appointment/${row.shareToken}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {t("appointments.client_link")}
                    </a>
                  )}
                  {canEdit && (
                    <>
                      <Button
                        onClick={() => {
                          setEditing(row);
                          setForm({
                            title: row.title,
                            startsAt: localTime(row.startsAt),
                            endsAt: localTime(row.endsAt),
                            publicDescription: row.publicDescription,
                            internalNotes: row.internalNotes,
                            isPublic: row.isPublic,
                            customerId: row.customerId,
                            jobId: row.jobId,
                          });
                          search.clear();
                        }}
                      >
                        {t("edit")}
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await api.delete(`/appointments/${row.id}`);
                            await load();
                          } catch (failure) {
                            setError(
                              getErrorMessage(failure, t("tasks.failed"))
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                        variant="secondary"
                      >
                        {t("appointments.cancel")}
                      </Button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit && (
        <form
          className="space-y-4 rounded-xl bg-surface-container-low p-5"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <h2 className="font-bold">
            {t(editing ? "appointments.edit" : "appointments.new")}
          </h2>
          <Field label={t("appointments.subject")} required>
            <Input
              maxLength={200}
              onChange={(event) =>
                setForm((old) => ({ ...old, title: event.target.value }))
              }
              required
              value={form.title}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["startsAt", "endsAt"] as const).map((field) => (
              <Field key={field} label={t(`appointments.${field}`)} required>
                <Input
                  onChange={(event) =>
                    setForm((old) => ({ ...old, [field]: event.target.value }))
                  }
                  required
                  type="datetime-local"
                  value={form[field]}
                />
              </Field>
            ))}
          </div>
          <Field label={t("appointments.customer")}>
            <Input
              onChange={(event) => search.setQuery(event.target.value)}
              value={search.query}
            />
          </Field>
          {search.results.map((customer) => (
            <Button
              key={customer.id}
              onClick={() => {
                setForm((old) => ({
                  ...old,
                  customerId: customer.id,
                  jobId: null,
                }));
                search.clear();
              }}
              type="button"
              variant="secondary"
            >
              {customer.name} · {customer.phone}
            </Button>
          ))}
          {form.customerId && (
            <p>
              <Link to={`/customers/${form.customerId}`}>
                {t("appointments.selected_customer")}
              </Link>{" "}
              <Button
                onClick={() =>
                  setForm((old) => ({
                    ...old,
                    customerId: null,
                    jobId: null,
                  }))
                }
                type="button"
                variant="secondary"
              >
                {t("remove")}
              </Button>
            </p>
          )}
          <Field label={t("appointments.publicDescription")}>
            <Textarea
              maxLength={2000}
              onChange={(event) =>
                setForm((old) => ({
                  ...old,
                  publicDescription: event.target.value,
                }))
              }
              value={form.publicDescription}
            />
          </Field>
          <Field label={t("appointments.internalNotes")}>
            <Textarea
              maxLength={8000}
              onChange={(event) =>
                setForm((old) => ({
                  ...old,
                  internalNotes: event.target.value,
                }))
              }
              value={form.internalNotes}
            />
          </Field>
          <label className="flex gap-2">
            <input
              checked={form.isPublic}
              onChange={(event) =>
                setForm((old) => ({ ...old, isPublic: event.target.checked }))
              }
              type="checkbox"
            />
            {t("appointments.make_public")}
          </label>
          <Button disabled={busy} type="submit">
            {t("save")}
          </Button>
          {editing && (
            <Button
              onClick={() => {
                setEditing(null);
                setForm(empty);
              }}
              type="button"
              variant="secondary"
            >
              {t("cancel")}
            </Button>
          )}
        </form>
      )}
    </div>
  );
}
