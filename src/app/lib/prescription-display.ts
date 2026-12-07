export interface PrescriptionDisplayRow {
  id: string;
  patientRef: string;
  createdBy: string;
  createdAt: string | null;
  description: string | null;
  prescriberId: string | null;
  code: string;
  drug: string;
  quantity: number | null;
  insurer: string;
  pharmacy: string;
  status: string;
  order: string;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Use the browser's local timezone rather than forcing a server or facility timezone. */
export function prescriptionLocalTime(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    Number.isNaN(Date.parse(value))
  )
    return "Not provided";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Keep patient references and clinical/dispensing states distinct from purchase orders. */
export function prescriptionDisplayRow(
  row: Record<string, unknown>,
): PrescriptionDisplayRow {
  const medicine =
    text(row.drug) ??
    text(object(row.medicine).generic_name) ??
    text(object(row.medicine).name) ??
    text(row.drugName);
  const quantity = row.qty ?? row.quantity;
  const strength = text(object(row.medicine).strength);
  return {
    id: text(row.id) ?? "",
    patientRef: text(row.patient_ref) ?? "Not provided",
    createdBy: text(object(row.prescriber).name) ?? "Not provided",
    createdAt: text(row.created_at) ?? null,
    description: text(row.description) ?? null,
    prescriberId: text(object(row.prescriber).id) ?? null,
    code: text(row.icd10) ?? "Not provided",
    drug: medicine
      ? [medicine, strength].filter(Boolean).join(" · ")
      : "Medicine not provided",
    quantity:
      typeof quantity === "number" && Number.isFinite(quantity)
        ? quantity
        : null,
    insurer: text(row.insurer) ?? "Not provided",
    pharmacy:
      text(object(row.pharmacy).name) ??
      text(row.pharmacy_name) ??
      "Not provided",
    status: text(row.auth_status) ?? "Not provided",
    order: text(row.order_stage) ?? "Not provided",
  };
}

export function prescriptionDocumentFields(record: PrescriptionDisplayRow) {
  return [
    ["Medicine", record.drug],
    ["Prescribed quantity", String(record.quantity ?? "Not provided")],
    ["Patient reference", record.patientRef],
    ["Diagnosis / ICD-10", record.code],
    ["Prescriber", record.createdBy],
    ["Selected pharmacy", record.pharmacy],
    ["Created at", prescriptionLocalTime(record.createdAt)],
    ["Authorization", record.status],
    ["Dispensing stage", record.order],
    [
      "Prescription description",
      record.description ?? "No description recorded",
    ],
  ];
}

export function prescriptionDocumentHtml(record: PrescriptionDisplayRow) {
  const escapeHtml = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const fields = prescriptionDocumentFields(record)
    .map(
      ([label, value]) =>
        `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Oncosourz prescription</title><style>body{font:16px/1.5 system-ui,sans-serif;color:#18273c;margin:2rem auto;padding:0 1rem;max-width:44rem}dt{font-weight:700}dd{margin:0 0 1rem;white-space:pre-wrap;overflow-wrap:anywhere}</style><main><p>Oncosourz</p><h1>Prescription</h1><dl>${fields}</dl></main></html>`;
}

export function downloadPrescription(record: PrescriptionDisplayRow) {
  const url = URL.createObjectURL(
    new Blob([prescriptionDocumentHtml(record)], {
      type: "text/html;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "oncosourz-prescription.html";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
