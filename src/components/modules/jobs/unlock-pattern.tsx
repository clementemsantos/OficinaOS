import { appendPatternPoint } from "@shared/schemas/unlock-pattern";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

export function UnlockPattern({
  value,
  onChange,
  readOnly = false,
}: {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  const drawing = useRef(false);
  const current = useRef(value);
  current.current = value;
  const add = (point: number) => {
    current.current = appendPatternPoint(current.current, point);
    onChange?.(current.current);
  };
  const point = (digit: string) => {
    const n = Number(digit) - 1;
    return `${(n % 3) * 80 + 30},${Math.floor(n / 3) * 80 + 30}`;
  };
  return (
    <div className="space-y-2">
      <p className="font-semibold">{t("repair_record.pattern")}</p>
      {!readOnly && (
        <p className="text-sm">{t("repair_record.pattern_hint")}</p>
      )}
      <div
        className="relative grid w-[220px] touch-none grid-cols-3 gap-[20px]"
        onPointerCancel={() => {
          drawing.current = false;
        }}
        onPointerLeave={() => {
          drawing.current = false;
        }}
        onPointerMove={(event) => {
          if (!drawing.current) {
            return;
          }
          const node = document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest<HTMLButtonElement>("[data-pattern-point]");
          if (node) {
            add(Number(node.dataset.patternPoint));
          }
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full text-primary"
          viewBox="0 0 220 220"
        >
          <polyline
            fill="none"
            points={[...value].map(point).join(" ")}
            stroke="currentColor"
            strokeWidth="5"
          />
        </svg>
        {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
          <button
            aria-label={`${t("repair_record.point")} ${n}`}
            aria-pressed={value.includes(String(n))}
            className={`relative z-10 h-[60px] w-[60px] rounded-full border-2 font-bold ${value.includes(String(n)) ? "border-primary bg-primary-container text-on-primary-container" : "border-outline bg-surface-container-lowest"}`}
            data-pattern-point={n}
            disabled={readOnly}
            key={n}
            onClick={(event) => {
              if (event.detail === 0) {
                add(n);
              }
            }}
            onPointerDown={(event) => {
              event.preventDefault();
              drawing.current = true;
              add(n);
            }}
            onPointerEnter={() => {
              if (drawing.current) {
                add(n);
              }
            }}
            type="button"
          >
            {n}
          </button>
        ))}
      </div>
      {value && <p className="font-mono">{[...value].join(" → ")}</p>}
      {!readOnly && (
        <Button
          onClick={() => onChange?.("")}
          type="button"
          variant="secondary"
        >
          {t("repair_record.clear_pattern")}
        </Button>
      )}
    </div>
  );
}

export function UnlockPatternSummary({ value }: { value: string | null }) {
  return value ? <UnlockPattern readOnly value={value} /> : null;
}
