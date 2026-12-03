import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import api, { getErrorMessage } from "@/lib/api";

interface Crm {
  crmNotes: string;
  crmTags: string[];
  nextFollowUpAt: string | null;
  updatedAt: string;
}
export function CustomerCrm({ id }: { id: string }) {
  const { t } = useTranslation();
  const edit = useCan({ customers: ["edit"] });
  const [row, setRow] = useState<Crm | null>(null);
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const load = async () => {
    const { data } = await api.get<Crm>(`/customers/${id}/crm`);
    setRow(data);
    setNotes(data.crmNotes);
    setTags(data.crmTags.join(", "));
    setNext(
      data.nextFollowUpAt
        ? new Date(
            new Date(data.nextFollowUpAt).getTime() -
              new Date(data.nextFollowUpAt).getTimezoneOffset() * 60_000
          )
            .toISOString()
            .slice(0, 16)
        : ""
    );
  };
  const act = async (run: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await run();
    } catch (failure) {
      setError(getErrorMessage(failure, t("tasks.failed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-xl bg-surface-container-low p-4">
      <h2 className="font-bold">{t("crm.title")}</h2>
      {!row && (
        <Button disabled={busy} onClick={() => act(load)}>
          {t("crm.open")}
        </Button>
      )}
      {row && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            act(async () => {
              await api.patch(`/customers/${id}/crm`, {
                crmNotes: notes,
                crmTags: tags
                  .split(",")
                  .map((tag) => tag.trim())
                  .filter(Boolean),
                nextFollowUpAt: next ? new Date(next).toISOString() : null,
                expectedUpdatedAt: row.updatedAt,
              });
              await load();
              window.dispatchEvent(new Event("business-record-changed"));
              setSaved(true);
            });
          }}
        >
          <Field label={t("crm.notes")}>
            <Textarea
              disabled={!edit || busy}
              maxLength={8000}
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </Field>
          <Field hint={t("crm.tags_hint")} label={t("crm.tags")}>
            <Input
              disabled={!edit || busy}
              onChange={(event) => setTags(event.target.value)}
              value={tags}
            />
          </Field>
          <Field hint={t("crm.follow_hint")} label={t("crm.next")}>
            <Input
              disabled={!edit || busy}
              onChange={(event) => setNext(event.target.value)}
              type="datetime-local"
              value={next}
            />
          </Field>
          {edit && (
            <Button disabled={busy} type="submit">
              {t("save")}
            </Button>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{t("crm.saved")}</p>}
    </section>
  );
}
