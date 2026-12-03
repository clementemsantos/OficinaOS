import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
export function PartWarrantyFields({
  days,
  coverage,
  onDays,
  onCoverage,
}: {
  days: string;
  coverage: string;
  onDays: (value: string) => void;
  onCoverage: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <Field hint={t("delivery.days_hint")} label={t("delivery.part_days")}>
        <Input
          max={36_500}
          min={0}
          onChange={(event) => onDays(event.target.value)}
          step={1}
          type="number"
          value={days}
        />
      </Field>
      <Field label={t("delivery.coverage")}>
        <Textarea
          maxLength={1000}
          onChange={(event) => onCoverage(event.target.value)}
          value={coverage}
        />
      </Field>
    </div>
  );
}
