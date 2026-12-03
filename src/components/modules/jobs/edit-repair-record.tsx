import { unlockPatternSchema } from "@shared/schemas/unlock-pattern";
import type { Job } from "@shared/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import api, { getErrorMessage } from "@/lib/api";
import { EquipmentCustody } from "./equipment-custody";
import { UnlockPattern } from "./unlock-pattern";

function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
export function EditRepairRecord({
  job,
  onChanged,
}: {
  job: Job;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    reportedProblem: job.reportedProblem,
    conditionNotes: job.conditionNotes ?? "",
    color: job.color ?? "",
    imei: job.imei ?? "",
    deviceUnlockCode: job.deviceUnlockCode ?? "",
    deviceUnlockPattern: job.deviceUnlockPattern ?? "",
    equipmentReceived: job.equipmentReceived,
    accessories: job.accessories.join(", "),
    estimatedCost: job.estimatedCost === null ? "" : String(job.estimatedCost),
    isUrgent: job.isUrgent,
    estimatedDate: job.estimatedDate
      ? localDateTime(new Date(job.estimatedDate))
      : "",
  });
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      if (reopening) {
        await api.patch(`/jobs/${job.id}/status`, {
          status: "IN_REPAIR",
          reason,
        });
      } else {
        await api.patch(`/jobs/${job.id}`, {
          ...form,
          expectedUpdatedAt: new Date(job.updatedAt).toISOString(),
          estimatedDate: form.estimatedDate
            ? new Date(form.estimatedDate).toISOString()
            : null,
          accessories: form.accessories
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean),
          estimatedCost:
            form.estimatedCost === "" ? null : Number(form.estimatedCost),
        });
      }
      setOpen(false);
      onChanged();
    } catch (failure) {
      setError(getErrorMessage(failure, t("tasks.failed")));
    } finally {
      setBusy(false);
    }
  };
  const canSave = reopening
    ? reason.trim().length >= 5
    : form.equipmentReceived !== null &&
      form.reportedProblem.trim().length > 0 &&
      unlockPatternSchema.safeParse(form.deviceUnlockPattern).success;
  if (["DELIVERED", "RETURNED", "CANCELLED"].includes(job.status)) {
    return null;
  }
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setReopening(false);
        }}
        variant="secondary"
      >
        {t("repair_record.edit")}
      </Button>
      {job.status === "DONE" && (
        <Button
          onClick={() => {
            setOpen(true);
            setReopening(true);
          }}
          variant="secondary"
        >
          {t("repair_record.reopen")}
        </Button>
      )}
      <Dialog
        actions={
          <>
            <Button
              disabled={busy}
              onClick={() => setOpen(false)}
              variant="secondary"
            >
              {t("cancel")}
            </Button>
            <Button disabled={!canSave || busy} loading={busy} onClick={save}>
              {t("save")}
            </Button>
          </>
        }
        dismissible={false}
        onClose={() => setOpen(false)}
        open={open}
        size="lg"
        title={t(reopening ? "repair_record.reopen" : "repair_record.edit")}
      >
        {reopening ? (
          <Field
            hint={t("repair_record.reopen_hint")}
            label={t("repair_record.reason")}
            required
          >
            <Textarea
              maxLength={500}
              minLength={5}
              onChange={(event) => setReason(event.target.value)}
              value={reason}
            />
          </Field>
        ) : (
          <div className="space-y-4">
            <p>{t("repair_record.edit_hint")}</p>
            <EquipmentCustody
              onChange={(value) =>
                setForm((old) => ({ ...old, equipmentReceived: value }))
              }
              value={form.equipmentReceived}
            />
            <Field label={t("repair_record.problem")} required>
              <Textarea
                maxLength={2000}
                onChange={(event) =>
                  setForm((old) => ({
                    ...old,
                    reportedProblem: event.target.value,
                  }))
                }
                value={form.reportedProblem}
              />
            </Field>
            <Field label={t("repair_record.condition")}>
              <Textarea
                maxLength={2000}
                onChange={(event) =>
                  setForm((old) => ({
                    ...old,
                    conditionNotes: event.target.value,
                  }))
                }
                value={form.conditionNotes}
              />
            </Field>
            {(
              [
                "color",
                "imei",
                "deviceUnlockCode",
                "accessories",
                "estimatedCost",
              ] as const
            ).map((field) => (
              <Field key={field} label={t(`repair_record.${field}`)}>
                <Input
                  maxLength={
                    (
                      { imei: 32, deviceUnlockCode: 64, color: 40 } as Record<
                        string,
                        number
                      >
                    )[field]
                  }
                  min={field === "estimatedCost" ? 0 : undefined}
                  onChange={(event) =>
                    setForm((old) => ({ ...old, [field]: event.target.value }))
                  }
                  step={field === "estimatedCost" ? "0.01" : undefined}
                  type={field === "estimatedCost" ? "number" : "text"}
                  value={form[field]}
                />
              </Field>
            ))}
            <Field label={t("intake.delivery_date")}>
              <Input
                onChange={(event) =>
                  setForm((old) => ({
                    ...old,
                    estimatedDate: event.target.value,
                  }))
                }
                type="datetime-local"
                value={form.estimatedDate}
              />
            </Field>
            <label className="flex gap-2">
              <input
                checked={form.isUrgent}
                onChange={(event) =>
                  setForm((old) => ({ ...old, isUrgent: event.target.checked }))
                }
                type="checkbox"
              />
              {t("intake.urgent")}
            </label>
            <UnlockPattern
              onChange={(value) =>
                setForm((old) => ({ ...old, deviceUnlockPattern: value }))
              }
              value={form.deviceUnlockPattern}
            />
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </Dialog>
    </>
  );
}
