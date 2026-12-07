"use client";

import { useRef, useState } from "react";
import { prescriptionLocalTime } from "@/app/lib/prescription-display";
import { INVOICE_SERVICE } from "@/app/services/invoice-service/invoice-service";

type PatientLink = { url: string; code: string; expiresAt: string };

export default function PatientLinkActions({
  reference,
}: {
  reference: string;
}) {
  const [link, setLink] = useState<PatientLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const locked = useRef(false);

  async function update(revoke: boolean) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    setLink(null);
    try {
      const result = revoke
        ? await INVOICE_SERVICE.revokePatientLink(reference)
        : await INVOICE_SERVICE.createPatientLink(reference);
      if (!result.success) {
        setError(result.message || "The patient link could not be updated.");
        return;
      }
      if (revoke) {
        setNotice("Patient link revoked.");
        return;
      }
      const { token, code, expiresAt } = result.data ?? {};
      if (
        typeof token !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/.test(token) ||
        typeof code !== "string" ||
        !/^[A-F0-9]{16}$/.test(code) ||
        typeof expiresAt !== "string"
      ) {
        setError("The server did not return a complete patient link.");
        return;
      }
      setLink({
        url: `${window.location.origin}/patient-checkout#${token}`,
        code,
        expiresAt,
      });
      setNotice("Patient link created.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function copy(value: string, label: string) {
    setError("");
    setNotice("");
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied.`);
    } catch {
      setError(`Select and copy the ${label.toLowerCase()} from its field.`);
    }
  }

  return (
    <section
      className="mt-6 space-y-3 rounded-xl border border-g200 bg-g50 p-4 text-sm"
      aria-label="Patient checkout link"
    >
      <h2 className="font-semibold">Share with the patient</h2>
      <p className="text-g600">
        Send the link and access code separately to the intended patient. They
        can preview and download the prescription and pay while checkout is
        available.
      </p>
      <div className="flex flex-wrap gap-4 font-semibold text-p">
        <button
          type="button"
          disabled={busy}
          onClick={() => void update(false)}
          className="underline disabled:opacity-50"
        >
          {link ? "Replace patient link" : "Create patient link"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void update(true)}
          className="underline disabled:opacity-50"
        >
          Revoke patient link
        </button>
      </div>
      <p className="text-xs text-g500">
        Creating a link replaces any previous link for this invoice.
      </p>
      {link && (
        <>
          {(
            [
              ["Patient link", link.url],
              ["Access code", link.code],
            ] as const
          ).map(([label, value]) => (
            <label key={label} className="grid gap-1 text-xs font-semibold">
              {label}
              <span className="flex gap-2">
                <input
                  className="min-w-0 flex-1 rounded border border-g200 bg-w px-2 py-2 font-normal"
                  readOnly
                  value={value}
                />
                <button
                  type="button"
                  onClick={() => void copy(value, label)}
                  className="shrink-0 font-semibold text-p underline"
                >
                  Copy {label.toLowerCase()}
                </button>
              </span>
            </label>
          ))}
          <p className="text-xs text-g500">
            Prescription access expires {prescriptionLocalTime(link.expiresAt)}.
            The invoice has its own payment deadline.
          </p>
        </>
      )}
      {notice && <output className="block text-xs">{notice}</output>}
      {error && (
        <p role="alert" className="text-xs text-err">
          {error}
        </p>
      )}
    </section>
  );
}
