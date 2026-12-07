"use client";

import { useEffect, useState } from "react";
import {
  type CheckoutPrescription,
  checkoutPrescriptions,
} from "@/app/lib/checkout-prescriptions";
import {
  prescriptionDisplayRow,
  prescriptionLocalTime,
} from "@/app/lib/prescription-display";
import { PRESCRIPTION_SERVICE } from "@/app/services/prescription-service/prescription-service";
import { unwrapArray } from "@/app/services/response-utils";

export default function CheckoutPrescriptionSelect({
  value,
  onChange,
  disabled,
  medicineId,
}: {
  value: string;
  onChange: (value: string, remainingQuantity: number | null) => void;
  disabled: boolean;
  medicineId?: string;
}) {
  const [options, setOptions] = useState<CheckoutPrescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Refresh explicitly reloads authorization changes for the same medicine and page.
  useEffect(() => {
    if (!medicineId) {
      setOptions([]);
      setHasMore(false);
      setLoading(false);
      setError(
        "This listing’s linked medicine is unavailable. Reload the marketplace before choosing a prescription.",
      );
      return;
    }
    let current = true;
    setLoading(true);
    setError("");
    if (page === 1) setOptions([]);
    void PRESCRIPTION_SERVICE.checkoutOptions(page, medicineId).then(
      (response) => {
        if (!current) return;
        if (!response.success) {
          setError(
            response.message || "Approved prescriptions could not be loaded.",
          );
          setLoading(false);
          return;
        }
        const data = response.data;
        const rows = unwrapArray(data);
        const approved = checkoutPrescriptions(rows, medicineId);
        setOptions((previous) => [
          ...new Map(
            (page === 1 ? approved : [...previous, ...approved]).map((item) => [
              item.id,
              item,
            ]),
          ).values(),
        ]);
        const total =
          data?.total ?? data?.pagination?.total ?? data?.meta?.total;
        const limit =
          data?.limit ?? data?.pagination?.limit ?? data?.meta?.limit ?? 25;
        setHasMore(
          typeof total === "number" && rows.length > 0 && page * limit < total,
        );
        setLoading(false);
      },
    );
    return () => {
      current = false;
    };
  }, [page, refresh, medicineId]);
  const selected = options.find((item) => item.id === value);
  const preview = selected ? prescriptionDisplayRow(selected.record) : null;
  const unavailable = options.filter((item) => item.remainingQuantity === 0);
  const allUsed = options.length > 0 && unavailable.length === options.length;
  return (
    <div className="space-y-2">
      <label className="grid gap-2 text-xs font-semibold text-g600">
        Approved prescription
        <select
          required
          disabled={disabled || loading || !options.length || allUsed}
          value={value}
          onChange={(event) => {
            const option = options.find(
              (item) => item.id === event.target.value,
            );
            onChange(event.target.value, option?.remainingQuantity ?? null);
          }}
          aria-describedby="checkout-prescription-help"
          className="w-full rounded-xl border border-g200 bg-w px-3.5 py-3 text-sm text-g800"
        >
          <option value="" disabled>
            {loading
              ? "Loading prescriptions…"
              : options.length
                ? allUsed
                  ? "No prescriptions with units remaining"
                  : "Select an approved prescription"
                : "No approved prescriptions available"}
          </option>
          {options.map((item) => (
            <option
              key={item.id}
              value={item.id}
              disabled={item.remainingQuantity === 0}
            >
              {item.label}
              {item.remainingQuantity === null
                ? ""
                : ` · ${item.remainingQuantity} remaining`}
              {typeof item.record.created_at === "string"
                ? ` · ${prescriptionLocalTime(item.record.created_at)}`
                : ""}
            </option>
          ))}
        </select>
      </label>
      <p
        id="checkout-prescription-help"
        className="text-[11px] leading-5 text-g500"
      >
        {!loading && allUsed
          ? "Open a prescription balance below to see why its units are unavailable."
          : !loading && !options.length && !error
            ? "No approved prescription for this medicine was found. Check authorization in Prescriptions, then refresh this list."
            : "Select the prescription for this medicine. Its approval, remaining quantity, and access are confirmed before payment."}
      </p>
      {!loading &&
        unavailable.map((item) => {
          const record = prescriptionDisplayRow(item.record);
          const usage = item.usage;
          return (
            <details
              key={item.id}
              className="rounded-xl border border-g200 bg-g50 p-3 text-xs text-g800"
            >
              <summary className="cursor-pointer font-semibold">
                {item.label} · 0 remaining
                {record.createdAt
                  ? ` · ${prescriptionLocalTime(record.createdAt)}`
                  : ""}
              </summary>
              <dl className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-g500">Prescribed quantity</dt>
                  <dd>{record.quantity ?? "Not recorded"}</dd>
                </div>
                {usage && (
                  <>
                    <div>
                      <dt className="text-g500">Units on purchases</dt>
                      <dd>
                        {usage.used_quantity - usage.payment_review_quantity}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-g500">Units in payment review</dt>
                      <dd>{usage.payment_review_quantity}</dd>
                    </div>
                  </>
                )}
              </dl>
              {usage && usage.other_account_quantity > 0 && (
                <p className="mt-3">
                  {usage.other_account_quantity} of these units are linked to
                  purchases from another account. Those orders appear for the
                  account that placed them.
                </p>
              )}
              {usage?.buyer_invoice_reference && (
                <a
                  className="mt-3 inline-block font-semibold text-p underline"
                  href={`/pay/${encodeURIComponent(usage.buyer_invoice_reference)}`}
                >
                  View linked invoice
                </a>
              )}
              {(!usage || usage.used_quantity === 0) && (
                <p className="mt-3">
                  Ask the prescribing doctor to check the recorded quantity on
                  this prescription.
                </p>
              )}
            </details>
          );
        })}
      {preview && (
        <section
          aria-label="Selected prescription details"
          className="space-y-2 rounded-xl border border-g200 bg-g50 p-3 text-sm text-g800"
        >
          <p className="font-semibold">{preview.drug}</p>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-g500">Patient reference</dt>
              <dd>{preview.patientRef}</dd>
            </div>
            <div>
              <dt className="text-g500">Prescribed quantity</dt>
              <dd>{preview.quantity ?? "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-g500">Units remaining</dt>
              <dd>
                {selected?.remainingQuantity ?? "Checked when continuing"}
              </dd>
            </div>
            <div>
              <dt className="text-g500">Prescriber</dt>
              <dd>{preview.createdBy}</dd>
            </div>
            <div>
              <dt className="text-g500">Selected pharmacy</dt>
              <dd>{preview.pharmacy}</dd>
            </div>
          </dl>
          <div>
            <p className="text-xs font-semibold text-g500">
              Prescription description
            </p>
            <p className="whitespace-pre-wrap break-words text-xs">
              {preview.description ?? "No description recorded"}
            </p>
          </div>
        </section>
      )}
      {error && (
        <p role="alert" className="text-xs text-err">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-4 text-xs font-semibold text-p">
        <button
          type="button"
          disabled={disabled || loading || !medicineId}
          onClick={() => {
            onChange("", null);
            setPage(1);
            setRefresh((count) => count + 1);
          }}
          className="disabled:opacity-50"
        >
          Refresh prescriptions
        </button>
        {hasMore && (
          <button
            type="button"
            disabled={disabled || loading}
            onClick={() => setPage((current) => current + 1)}
            className="disabled:opacity-50"
          >
            Load more
          </button>
        )}
      </div>
    </div>
  );
}
