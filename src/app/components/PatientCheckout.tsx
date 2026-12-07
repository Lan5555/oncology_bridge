"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { hostedPaymentUrl, providerLabel } from "@/app/lib/marketplace-payment";
import {
  downloadPrescription,
  type PrescriptionDisplayRow,
  prescriptionDisplayRow,
  prescriptionDocumentFields,
  prescriptionLocalTime,
} from "@/app/lib/prescription-display";
import type { InvoiceData } from "@/app/services/bridge-data/bridge-data-service";
import { INVOICE_SERVICE } from "@/app/services/invoice-service/invoice-service";
import BrandLogo from "./BrandLogo";

type PatientPayment = Pick<
  InvoiceData,
  | "items"
  | "totalNaira"
  | "status"
  | "expiresAt"
  | "paymentProvider"
  | "authorizationUrl"
>;
const money = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
});
const primary =
  "inline-flex rounded-xl bg-p px-4 py-3 text-sm font-semibold text-white disabled:opacity-50";

export default function PatientCheckout() {
  const [token, setToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [data, setData] = useState<{
    record: PrescriptionDisplayRow;
    payment: PatientPayment;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(0);
  const locked = useRef(false);

  useEffect(() => {
    setToken(window.location.hash.slice(1));
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function load(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (locked.current || !token) return;
    locked.current = true;
    setLoading(true);
    setError("");
    try {
      const response = await INVOICE_SERVICE.openPatientLink(
        token,
        code.trim(),
      );
      const { prescription, payment } = response.data ?? {};
      if (
        !response.success ||
        !prescription ||
        !Array.isArray(payment?.items) ||
        !Number.isFinite(payment.totalNaira)
      ) {
        setData(null);
        setError(
          response.status === 404
            ? "This link or access code is invalid or has expired. Check the code or ask your care team for a new link."
            : "The patient checkout is unavailable right now. Please try again.",
        );
        return;
      }
      setNow(Date.now());
      setData({ record: prescriptionDisplayRow(prescription), payment });
    } finally {
      locked.current = false;
      setLoading(false);
    }
  }

  const payment = data?.payment;
  const expiry = Date.parse(payment?.expiresAt ?? "");
  const expired =
    payment?.status === "EXPIRED" ||
    (payment?.status === "AWAITING_PAYMENT" && expiry <= now);
  const paymentUrl =
    payment?.paymentProvider &&
    payment.status === "AWAITING_PAYMENT" &&
    expiry > now &&
    !loading
      ? hostedPaymentUrl(payment.authorizationUrl, payment.paymentProvider)
      : null;

  return (
    <main className="min-h-screen bg-g50 px-4 py-8 text-g800">
      <div className="mx-auto max-w-3xl space-y-5">
        <BrandLogo className="h-12 w-32 rounded-lg bg-white" />
        <section className="space-y-4 rounded-2xl border border-g200 bg-w p-5 sm:p-7">
          <h1 className="text-2xl font-bold">Prescription and payment</h1>
          {token !== null && !/^[A-Za-z0-9_-]{43}$/.test(token) ? (
            <p role="alert" className="text-sm">
              This patient link is incomplete. Open the link sent by your care
              team.
            </p>
          ) : token && !data ? (
            <form onSubmit={load} className="space-y-4">
              <p className="text-sm text-g600">
                Enter the access code from your care team.
              </p>
              <label className="grid max-w-xs gap-1 text-sm font-semibold">
                Access code
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  minLength={16}
                  maxLength={16}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={loading}
                  className="rounded-xl border border-g200 bg-w px-3 py-2 font-mono"
                />
              </label>
              <button type="submit" className={primary} disabled={loading}>
                {loading ? "Opening…" : "Open prescription"}
              </button>
            </form>
          ) : null}
          {error && (
            <p role="alert" className="text-sm text-err">
              {error}
            </p>
          )}
          {data && (
            <>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                {prescriptionDocumentFields(data.record).map(
                  ([label, value]) => (
                    <div
                      key={label}
                      className={
                        label === "Prescription description"
                          ? "sm:col-span-2"
                          : undefined
                      }
                    >
                      <dt className="font-semibold text-g500">{label}</dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words">
                        {value}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
              <button
                type="button"
                onClick={() => downloadPrescription(data.record)}
                className="text-sm font-semibold text-p underline"
              >
                Download prescription (HTML)
              </button>
            </>
          )}
        </section>
        {payment && (
          <section
            className="space-y-4 rounded-2xl border border-g200 bg-w p-5 sm:p-7"
            aria-labelledby="patient-payment-title"
          >
            <h2 id="patient-payment-title" className="text-xl font-bold">
              Payment
            </h2>
            <div className="divide-y divide-g200 text-sm">
              {payment.items.map((item, index) => (
                <div
                  key={`${item.description}-${index}`}
                  className="flex justify-between gap-3 py-3"
                >
                  <span>
                    {item.description} × {item.quantity}
                  </span>
                  <span>
                    {money.format(item.quantity * item.unitPriceNaira)}
                  </span>
                </div>
              ))}
            </div>
            <p className="flex justify-between gap-3 border-t border-g200 pt-3 font-bold">
              <span>Total</span>
              <span>{money.format(payment.totalNaira ?? 0)}</span>
            </p>
            <output className="block text-sm">
              {payment.status === "PAID"
                ? "Payment confirmed."
                : payment.status === "PAID_REVIEW"
                  ? "Payment received and under review. Please contact your care team before making another payment."
                  : expired
                    ? "This checkout has expired. Ask your care team for a new payment link."
                    : paymentUrl
                      ? `You can pay until ${prescriptionLocalTime(payment.expiresAt)}.`
                      : loading
                        ? "Checking payment status…"
                        : "Payment is currently unavailable. Refresh the status or contact your care team."}
            </output>
            <div className="flex flex-wrap items-center gap-4">
              {paymentUrl && payment.paymentProvider && (
                <a
                  className={primary}
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Pay with {providerLabel(payment.paymentProvider)}
                </a>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => void load()}
                className="text-sm font-semibold text-p underline disabled:opacity-50"
              >
                Refresh payment status
              </button>
            </div>
            {paymentUrl && (
              <p className="text-xs text-g500">
                After paying, return to this tab and refresh the payment status.
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
