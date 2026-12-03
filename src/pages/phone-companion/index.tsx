import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import api, { getErrorMessage } from "@/lib/api";
export default function PhoneCompanionPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const phone = params.get("phone") ?? "";
  const [draft, setDraft] = useState(phone);
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>(
    []
  );
  const [error, setError] = useState("");
  useEffect(() => {
    if (!phone) {
      return;
    }
    let active = true;
    setError("");
    setCustomers([]);
    api
      .get("/phone-companion/lookup", { params: { phone } })
      .then(({ data }) => {
        if (active) {
          setCustomers(data.customers);
          if (data.customers.length === 1) {
            navigate(`/customers/${data.customers[0].id}`, { replace: true });
          }
        }
      })
      .catch((failure) => {
        if (active) {
          setError(getErrorMessage(failure, t("tasks.failed")));
        }
      });
    return () => {
      active = false;
    };
  }, [phone, t, navigate]);
  return (
    <section className="space-y-4">
      <h1 className="font-bold text-2xl">{t("phone_companion.title")}</h1>
      <p>{t("phone_companion.hint")}</p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          setParams({ phone: draft });
        }}
      >
        <Field label={t("phone_companion.number")}>
          <Input
            maxLength={32}
            onChange={(event) => setDraft(event.target.value)}
            type="tel"
            value={draft}
          />
        </Field>
        <Button type="submit">{t("search")}</Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {phone && <p className="font-bold">{phone}</p>}
      {customers.map((customer) => (
        <Link
          className="block rounded-xl bg-surface-container-low p-5 text-lg text-primary"
          key={customer.id}
          to={`/customers/${customer.id}`}
        >
          {customer.name} — {t("phone_companion.open")}
        </Link>
      ))}
      {phone && customers.length === 0 && !error && (
        <p>{t("phone_companion.no_match")}</p>
      )}
      <Link className="text-primary underline" to="/settings">
        {t("phone_companion.sms_settings")}
      </Link>
    </section>
  );
}
