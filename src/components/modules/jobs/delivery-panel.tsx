import type { DeliveryDocument } from "@shared/schemas/delivery";
import QRCode from "qrcode";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import SignaturePad from "@/components/reports/signature-pad";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCan } from "@/hooks/use-can";
import api, { getErrorMessage } from "@/lib/api";

interface Preview {
  balanceDue: string;
  document: DeliveryDocument;
  documentHash: string;
}
interface Receipt {
  createdAt: string;
  document: DeliveryDocument;
  proofHash: string;
  recipientName: string;
  signatureDataUrl: string;
  unpaidBalance: string;
}
export default function DeliveryPanel({
  jobId,
  status,
  onChanged,
}: {
  jobId: string;
  status: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const deliver = useCan({ jobStatus: ["DELIVERED"] });
  const admin = useCan({ settings: ["edit"] });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [recipient, setRecipient] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [issued, setIssued] = useState<{ code: string; qr: string } | null>(
    null
  );
  const [manual, setManual] = useState(false);
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = async (run: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await run();
    } catch (failure) {
      setError(getErrorMessage(failure, t("delivery.failed")));
    } finally {
      setBusy(false);
    }
  };
  if (!(deliver && ["DONE", "DELIVERED"].includes(status))) {
    return null;
  }
  return (
    <section className="space-y-4 rounded-xl bg-surface-container-low p-5">
      <h2 className="font-bold text-lg">{t("delivery.title")}</h2>
      {!(preview || receipt) && (
        <Button
          disabled={busy}
          onClick={() =>
            action(async () => {
              if (status === "DELIVERED") {
                const { data } = await api.get<Receipt>(
                  `/jobs/${jobId}/delivery/receipt`
                );
                setReceipt(data);
              } else {
                const { data } = await api.get<Preview>(
                  `/jobs/${jobId}/delivery/preview`
                );
                setPreview(data);
                setRecipient(data.document.customer);
              }
            })
          }
        >
          {t(status === "DELIVERED" ? "delivery.view" : "delivery.prepare")}
        </Button>
      )}
      {preview && (
        <>
          <p className="text-sm">{t("delivery.optional_hint")}</p>
          <p className="font-semibold">
            {preview.document.jobCode} · {preview.document.device} ·{" "}
            {preview.document.serial ?? "—"}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {["item", "quantity", "days", "coverage"].map((key) => (
                    <th className="p-2" key={key}>
                      {t(`delivery.${key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.document.items.map((item) => (
                  <tr key={item.id}>
                    <td className="p-2">{item.name}</td>
                    <td className="p-2">{item.quantity}</td>
                    <td className="p-2">{item.days}</td>
                    <td className="p-2">{item.coverage || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {t("delivery.total")}: {preview.document.total}{" "}
            {preview.document.currency}
          </p>
          <p>
            {t("delivery.balance")}: {preview.balanceDue}{" "}
            {preview.document.currency}
          </p>
          <p className="text-sm">{preview.document.statement}</p>
          <Button
            disabled={busy}
            onClick={() =>
              action(async () => {
                const { data } = await api.post<{
                  code: string;
                  qrText: string;
                }>(`/jobs/${jobId}/delivery/pickup-code`);
                setIssued({
                  code: data.code,
                  qr: await QRCode.toDataURL(data.qrText, { width: 220 }),
                });
              })
            }
            variant="secondary"
          >
            {t("delivery.issue")}
          </Button>
          {issued && (
            <div className="space-y-2">
              <p>{t("delivery.share_hint")}</p>
              <p className="font-mono font-semibold">{issued.code}</p>
              <img
                alt={t("delivery.qr")}
                height={220}
                src={issued.qr}
                width={220}
              />
            </div>
          )}
          <Field label={t("delivery.recipient")}>
            <Input
              maxLength={160}
              onChange={(event) => {
                setRecipient(event.target.value);
                setSignature(null);
              }}
              value={recipient}
            />
          </Field>
          {admin && (
            <Field horizontal label={t("delivery.manual")}>
              <Checkbox
                checked={manual}
                onChange={(event) => setManual(event.target.checked)}
              />
            </Field>
          )}
          {manual ? (
            <Field label={t("delivery.reason")}>
              <Textarea
                maxLength={500}
                minLength={10}
                onChange={(event) => setReason(event.target.value)}
                value={reason}
              />
            </Field>
          ) : (
            <Field label={t("delivery.code")}>
              <Input
                autoComplete="off"
                maxLength={160}
                onChange={(event) => setCode(event.target.value)}
                value={code}
              />
            </Field>
          )}
          <Field label={t("delivery.signature")}>
            <SignaturePad key={recipient} onChange={setSignature} />
          </Field>
          {Number(preview.balanceDue) > 0 && (
            <Field horizontal label={t("delivery.ack")}>
              <Checkbox
                checked={ack}
                onChange={(event) => setAck(event.target.checked)}
              />
            </Field>
          )}
          <Button
            disabled={
              busy ||
              !signature ||
              recipient.trim().length < 2 ||
              (manual ? reason.trim().length < 10 : !code.trim()) ||
              (Number(preview.balanceDue) > 0 && !ack)
            }
            onClick={() =>
              action(async () => {
                await api.post(`/jobs/${jobId}/delivery/confirm`, {
                  documentHash: preview.documentHash,
                  recipientName: recipient,
                  signatureDataUrl: signature,
                  acknowledgeUnpaid: ack,
                  ...(manual ? { manualReason: reason } : { pickupCode: code }),
                });
                setPreview(null);
                setSignature(null);
                setCode("");
                setIssued(null);
                onChanged();
              })
            }
          >
            {t("delivery.confirm")}
          </Button>
        </>
      )}
      {receipt && (
        <div className="space-y-3">
          <p>
            {receipt.recipientName} ·{" "}
            {new Date(receipt.createdAt).toLocaleString()}
          </p>
          <p>{receipt.document.device}</p>
          <p>{receipt.document.statement}</p>
          <ul>
            {receipt.document.items.map((item) => (
              <li key={item.id}>
                {item.name} · {item.days} {t("delivery.days")} · {item.coverage}
              </li>
            ))}
          </ul>
          <img
            alt={t("delivery.signature")}
            className="max-w-full bg-white"
            height={150}
            src={receipt.signatureDataUrl}
            width={300}
          />
          <p className="break-all font-mono text-xs">{receipt.proofHash}</p>
        </div>
      )}
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
