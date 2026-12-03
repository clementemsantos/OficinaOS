import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import api from "@/lib/api";

interface PublicAppointment {
  endsAt: string;
  publicDescription: string;
  startsAt: string;
  title: string;
}
export default function PublicAppointmentPage() {
  const { token } = useParams();
  const { t } = useTranslation();
  const [row, setRow] = useState<PublicAppointment | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .get(`/public/appointments/${token}`)
      .then(({ data }) => {
        if (active) {
          setRow(data);
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [token]);
  if (failed) {
    return <p className="p-6">{t("appointments.unavailable")}</p>;
  }
  if (!row) {
    return <p className="p-6">{t("loading")}</p>;
  }
  const stamp = (value: string) =>
    new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: row.title,
    details: row.publicDescription,
    dates: `${stamp(row.startsAt)}/${stamp(row.endsAt)}`,
  });
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="font-bold text-2xl">{row.title}</h1>
      <p>
        {new Date(row.startsAt).toLocaleString()} —{" "}
        {new Date(row.endsAt).toLocaleString()}
      </p>
      <p className="whitespace-pre-wrap">{row.publicDescription}</p>
      <a
        className="text-primary underline"
        href={`https://calendar.google.com/calendar/render?${google}`}
        rel="noreferrer"
        target="_blank"
      >
        {t("appointments.add_google")}
      </a>
    </main>
  );
}
