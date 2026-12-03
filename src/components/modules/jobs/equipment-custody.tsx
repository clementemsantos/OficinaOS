import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
export function EquipmentCustody({
  value,
  onChange,
}: {
  value: boolean | null;
  onChange: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  const selected = value === null ? "" : String(value);
  return (
    <Field label={t("repair_record.custody")} required>
      <select
        aria-label={t("repair_record.custody")}
        className="h-12 w-full rounded-xl bg-surface-container-highest px-4"
        onChange={(event) => {
          if (event.target.value) {
            onChange(event.target.value === "true");
          }
        }}
        required
        value={selected}
      >
        <option disabled value="">
          {t("repair_record.choose")}
        </option>
        <option value="true">{t("repair_record.yes")}</option>
        <option value="false">{t("repair_record.no")}</option>
      </select>
    </Field>
  );
}

export function EquipmentCustodySummary({ value }: { value: boolean | null }) {
  const { t } = useTranslation();
  let key = "repair_record.unknown";
  if (value === true) {
    key = "repair_record.yes";
  }
  if (value === false) {
    key = "repair_record.no";
  }
  return (
    <div>
      <p>{t("repair_record.custody")}</p>
      <p className="font-bold">{t(key)}</p>
    </div>
  );
}
