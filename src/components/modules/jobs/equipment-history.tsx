import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import api, { getErrorMessage } from "@/lib/api";

interface Row {
  createdAt: string;
  id: string;
  jobCode: string;
  partsUsed: { partName: string; quantity: number; rmaQuantity: number }[];
  repairs: { repairName: string }[];
  reportedProblem: string;
  status: string;
}
export function EquipmentHistory({
  customerId,
  serial,
}: {
  customerId?: string | null;
  serial?: string | null;
}) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!(customerId && serial)) {
    return null;
  }
  const load = async (after?: string) => {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.get("/equipment/history", {
        params: { customerId, serial, cursor: after },
      });
      setRows((old) => (after ? [...(old ?? []), ...data.data] : data.data));
      setCursor(data.nextCursor);
    } catch (failure) {
      setError(getErrorMessage(failure, t("tasks.failed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3">
      <Button disabled={busy} onClick={() => load()} variant="secondary">
        {t("delivery.equipment_history")}
      </Button>
      {rows && (
        <>
          <p className="text-sm">{t("delivery.history_hint")}</p>
          {!rows.length && <p>{t("operations.empty")}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {["job", "date", "fault", "work"].map((key) => (
                    <th className="p-2" key={key}>
                      {t(`delivery.${key}`)}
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
                        to={`/jobs/${row.id}`}
                      >
                        {row.jobCode}
                      </Link>
                      <p>{t(`status.${row.status}`)}</p>
                    </td>
                    <td className="p-2">
                      {new Date(row.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-2">{row.reportedProblem}</td>
                    <td className="p-2">
                      {row.repairs.map((item) => item.repairName).join(", ")}
                      <p>
                        {row.partsUsed
                          .map(
                            (part) =>
                              `${part.partName} × ${Math.max(0, part.quantity - part.rmaQuantity)}`
                          )
                          .join(", ")}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {cursor && (
        <Button disabled={busy} onClick={() => load(cursor)}>
          {t("tasks.more")}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
