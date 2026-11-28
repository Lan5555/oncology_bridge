const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function setup(userSession = true, responseStatus = 200, responseData = {}) {
  const requests = [];
  const sessions = new Map([["adminSession", JSON.stringify({ token: "admin-token" })]]);
  if (userSession) sessions.set("userSession", JSON.stringify({ token: "facility-token" }));
  const cache = new Map();
  function load(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const filename = path.join(__dirname, "..", relative);
    const exports = {};
    cache.set(relative, exports);
    const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(code, {
      exports, Blob, Uint8Array, atob, FormData, Event, URLSearchParams,
      process: { env: { NEXT_PUBLIC_BASE_URL: "https://backend.test" } },
      localStorage: { getItem: (key) => sessions.get(key) ?? null },
      window: { dispatchEvent() {} },
      fetch: async (url, options) => { requests.push({ url, ...options }); return { ok: responseStatus < 400, status: responseStatus, text: async () => JSON.stringify({ success: responseStatus < 400, message: responseStatus === 409 ? "Already reviewed" : "OK", data: responseData }) }; },
      require: (name) => {
        if (name === "@/app/hooks/service/core-service") return load("src/app/hooks/service/core-service.ts");
        if (name === "../api-routes" || name === "@/app/services/api-routes") return load("src/app/services/api-routes.ts");
        if (name === "./net-response" || name === "@/app/hooks/service/net-response") return load("src/app/hooks/service/net-response.ts");
        if (name === "@/app/lib/medicine-availability") return load("src/app/lib/medicine-availability.ts");
        throw new Error(`Unexpected import ${name}`);
      },
    });
    return exports;
  }
  return { load, requests };
}

test("prescription creation preserves the selected pharmacy and optional TNM while normalizing all ICD values", async () => {
  const app = setup();
  const { PRESCRIPTION_SERVICE } = app.load("src/app/services/prescription-service/prescription-service.ts");
  const payload = { patient_ref: "patient-code", icd10: "  non-c diagnosis value  ", insurer: "managed-option", drug_id: "medicine-id", qty: 3, pharmacy_facility_id: "chosen-pharmacy" };
  await PRESCRIPTION_SERVICE.create(payload);
  const sent = JSON.parse(app.requests[0].body);
  assert.equal(sent.icd10, "NON-C DIAGNOSIS VALUE");
  assert.equal(sent.pharmacy_facility_id, "chosen-pharmacy");
  assert.equal(Object.hasOwn(sent, "tnm_stage"), false);
  assert.equal(Object.hasOwn(sent, "prescriber_id"), false);
  assert.equal(payload.icd10, "  non-c diagnosis value  ");
  await PRESCRIPTION_SERVICE.update("prescription-id", { icd10: "  e11.9  " });
  assert.deepEqual(JSON.parse(app.requests[1].body), { icd10: "E11.9" });
});

test("prescription writes never borrow a stored admin session", async () => {
  const app = setup(false);
  const { PRESCRIPTION_SERVICE } = app.load("src/app/services/prescription-service/prescription-service.ts");
  await PRESCRIPTION_SERVICE.create({ icd10: "e11.9" });
  await PRESCRIPTION_SERVICE.update("prescription-id", { icd10: "j45" });
  assert.ok(app.requests.every((request) => request.headers.Authorization === undefined));
});

test("stock intake accepts facility-scoped medicine pages and distinguishes an incomplete response from an empty list", async () => {
  const payload = { facilityId: "facility-id", items: [{ id: "medicine-id" }], page: 1, limit: 100, total: 1 };
  const app = setup(true, 200, payload);
  const { INVENTORY_SERVICE, readIntakeMedicines } = app.load("src/app/services/inventory-service/inventory-service.ts");
  const response = await INVENTORY_SERVICE.listIntakeMedicines();
  assert.equal(app.requests[0].url, "https://backend.test/api/inventory/intake-medicines?page=1&limit=100");
  assert.equal(app.requests[0].headers.Authorization, "Bearer facility-token");
  assert.equal(readIntakeMedicines(response.data, 1).items[0].id, "medicine-id");

  const empty = { ...payload, items: [], total: 0 };
  assert.equal(readIntakeMedicines(empty, 1).items.length, 0);
  assert.equal(readIntakeMedicines({ ...empty, facilityId: undefined }, 1), null);
  assert.equal(readIntakeMedicines({ ...payload, items: [] }, 1), null);
  assert.equal(readIntakeMedicines({ ...payload, limit: 1, total: 2 }, 1).hasMore, true);
  assert.equal(readIntakeMedicines("<html>Unexpected response</html>", 1), null);
});

test("stock intake does not borrow a stored network admin session", async () => {
  const app = setup(false);
  const { INVENTORY_SERVICE } = app.load("src/app/services/inventory-service/inventory-service.ts");
  await INVENTORY_SERVICE.listIntakeMedicines();
  assert.equal(app.requests[0].headers.Authorization, undefined);
});

test("admin category and catalogue requests use the admin session even when a facility session exists", async () => {
  const app = setup();
  const { ADMIN_SERVICE } = app.load("src/app/services/admin-service/admin-service.ts");
  const { MEDICINE_SERVICE } = app.load("src/app/services/medicine-service/medicine-service.ts");
  const category = { label: "Biologics", position: 10 };
  await ADMIN_SERVICE.marketplaceCategories();
  await ADMIN_SERVICE.createMarketplaceCategory(category);
  await ADMIN_SERVICE.updateMarketplaceCategory({ ...category, value: "Biologics", active: false });
  await MEDICINE_SERVICE.list("page=2&limit=100", true);
  await MEDICINE_SERVICE.create({}, true);
  await MEDICINE_SERVICE.createBulk([], true);
  await MEDICINE_SERVICE.update("abc", { prescription_required: false }, { admin: true });
  await MEDICINE_SERVICE.remove("abc", true);
  assert.deepEqual(app.requests.map((entry) => [entry.method, new URL(entry.url).pathname]), [
    ["GET", "/admin/api/marketplace-categories"],
    ["POST", "/admin/api/marketplace-categories"],
    ["PATCH", "/admin/api/marketplace-categories"],
    ["GET", "/api/medicines"],
    ["POST", "/api/medicines"],
    ["POST", "/api/medicines/bulk"],
    ["PATCH", "/api/medicines/abc"],
    ["DELETE", "/api/medicines/abc"],
  ]);
  assert.ok(app.requests.every((entry) => entry.headers.Authorization === "Bearer admin-token"));
  assert.deepEqual(JSON.parse(app.requests[6].body), { prescription_required: false });
  assert.deepEqual(JSON.parse(app.requests[2].body), { ...category, value: "Biologics", active: false });
});

test("admin prescription review uses admin bearer tokens and exact decision payloads", async () => {
  const app = setup();
  const { ADMIN_PRESCRIPTION_SERVICE: service } = app.load("src/app/services/admin-service/admin-prescription-service.ts");
  await service.list(new URLSearchParams({ page: "2", limit: "20", authStatus: "Pending", q: "Clinic & name" }));
  await service.detail("prescription/1");
  const payload = { decision: "APPROVE", expectedVersion: 3, reason: "Reviewed saved record" };
  await service.decide("prescription/1", payload);
  assert.ok(app.requests.every((r) => r.headers.Authorization === "Bearer admin-token"));
  assert.equal(new URL(app.requests[0].url).pathname, "/admin/api/prescriptions");
  assert.equal(new URL(app.requests[0].url).searchParams.get("q"), "Clinic & name");
  assert.equal(app.requests[1].url, "https://backend.test/admin/api/prescriptions/prescription%2F1");
  assert.equal(app.requests[2].method, "POST");
  assert.equal(app.requests[2].url, "https://backend.test/admin/api/prescriptions/prescription%2F1/decision");
  assert.deepEqual(JSON.parse(app.requests[2].body), payload);
});

test("a stale prescription review remains a conflict and is not retried", async () => {
  const app = setup(true, 409);
  const { ADMIN_PRESCRIPTION_SERVICE: service } = app.load("src/app/services/admin-service/admin-prescription-service.ts");
  const response = await service.decide("prescription", { decision: "REJECT", expectedVersion: 1, reason: "Reviewed" });
  assert.equal(response.success, false);
  assert.equal(response.status, 409);
  assert.equal(app.requests.length, 1);
});

test("description creation and edits retain multiline input for backend trimming", async () => {
  const app = setup();
  const { PRESCRIPTION_SERVICE } = app.load("src/app/services/prescription-service/prescription-service.ts");
  const description = "  First line\nSecond line  ";
  await PRESCRIPTION_SERVICE.create({ icd10: "e11.9", description });
  await PRESCRIPTION_SERVICE.update("prescription", { description });
  assert.equal(JSON.parse(app.requests[0].body).description, description);
  assert.deepEqual(JSON.parse(app.requests[1].body), { description });
  assert.equal(app.requests[1].method, "PATCH");
  assert.ok(app.requests[1].url.endsWith("/api/prescriptions/prescription"));
  await PRESCRIPTION_SERVICE.update("prescription", { description: "" });
  assert.equal(JSON.parse(app.requests[2].body).description, "");
});

test("admin decisions reload the saved version before writing", async () => {
  const app = setup(true, 200, { id: "prescription", version: 4, description: "Saved description", allowedDecisions: ["APPROVE"] });
  const { ADMIN_PRESCRIPTION_SERVICE: service } = app.load("src/app/services/admin-service/admin-prescription-service.ts");
  const response = await service.decideCurrent("prescription", { decision: "APPROVE", expectedVersion: 4, reason: "Reviewed" });
  assert.equal(response.success, true);
  assert.deepEqual(app.requests.map((r) => [r.method ?? "GET", r.url]), [["GET", "https://backend.test/admin/api/prescriptions/prescription"], ["POST", "https://backend.test/admin/api/prescriptions/prescription/decision"]]);
  assert.ok(app.requests.every((r) => r.headers.Authorization === "Bearer admin-token"));
});

test("description edits or revoked eligibility prevent stale authorization decisions", async () => {
  for (const latest of [{ id: "prescription", version: 5, description: "Edited description", allowedDecisions: ["APPROVE"] }, { id: "prescription", version: 4, allowedDecisions: [] }]) {
    const app = setup(true, 200, latest);
    const { ADMIN_PRESCRIPTION_SERVICE: service } = app.load("src/app/services/admin-service/admin-prescription-service.ts");
    const response = await service.decideCurrent("prescription", { decision: "APPROVE", expectedVersion: 4, reason: "Reviewed" });
    assert.equal(response.success, false);
    assert.equal(response.status, 409);
    assert.equal(app.requests.length, 1);
  }
});

test("failure to refresh a review prevents the authorization write", async () => {
  const app = setup(true, 500);
  const { ADMIN_PRESCRIPTION_SERVICE: service } = app.load("src/app/services/admin-service/admin-prescription-service.ts");
  assert.equal((await service.decideCurrent("prescription", { decision: "REJECT", expectedVersion: 1, reason: "Reviewed" })).success, false);
  assert.equal(app.requests.length, 1);
});

test("managed options and pharmacy pagination call their exact protected routes", async () => {
  const app = setup();
  const { FORM_OPTIONS_SERVICE } = app.load("src/app/services/form-options-service/form-options-service.ts");
  const { PRESCRIPTION_SERVICE } = app.load("src/app/services/prescription-service/prescription-service.ts");
  await FORM_OPTIONS_SERVICE.options("prescription");
  await PRESCRIPTION_SERVICE.pharmacies(2);
  assert.deepEqual(app.requests.map((request) => [request.url, request.method, request.headers.Authorization]), [
    ["https://backend.test/api/form-options?context=prescription", "GET", "Bearer facility-token"],
    ["https://backend.test/api/prescriptions/pharmacies?page=2&limit=100", "GET", "Bearer facility-token"],
  ]);
});

test("transfer confirmations send empty bodies and encode transfer IDs", async () => {
  const app = setup();
  const { TRANSFER_SERVICE } = app.load("src/app/services/transfer-service/transfer-service.ts");
  await TRANSFER_SERVICE.dispatch("id/with space");
  await TRANSFER_SERVICE.deliver("transfer-id");
  assert.deepEqual(app.requests.map((request) => [request.url, request.method, JSON.parse(request.body)]), [
    ["https://backend.test/api/transfers/id%2Fwith%20space/dispatch", "POST", {}],
    ["https://backend.test/api/transfers/transfer-id/deliver", "POST", {}],
  ]);
});

test("facility lookups and custody confirmations never borrow a stored admin session", async () => {
  const app = setup(false);
  await app.load("src/app/services/form-options-service/form-options-service.ts").FORM_OPTIONS_SERVICE.options("settings");
  await app.load("src/app/services/prescription-service/prescription-service.ts").PRESCRIPTION_SERVICE.pharmacies();
  await app.load("src/app/services/transfer-service/transfer-service.ts").TRANSFER_SERVICE.dispatch("transfer-id");
  assert.ok(app.requests.every((request) => request.headers.Authorization === undefined));
});

test("managed options reject wrong contexts, missing groups, duplicates and fabricated labels", () => {
  const { readFormOptions } = setup().load("src/app/services/form-options-service/form-options-service.ts");
  const good = { context: "marketplace", options: { categories: [{ value: "managed-code", label: "Managed category" }] } };
  assert.equal(readFormOptions(good, "marketplace", "categories")[0].value, "managed-code");
  assert.equal(readFormOptions({ context: "marketplace", options: { categories: [] } }, "marketplace", "categories").length, 0);
  for (const data of [{}, { ...good, context: "settings" }, { context: "marketplace", options: {} }, { context: "marketplace", options: { categories: [{ value: "missing-label" }] } }, { ...good, options: { categories: [...good.options.categories, ...good.options.categories] } }]) {
    assert.throws(() => readFormOptions(data, "marketplace", "categories"));
  }
});

test("reports preserve real file bytes and reject missing or unsafe file responses", async () => {
  const { reportDownload } = setup().load("src/app/lib/report-download.ts");
  assert.equal(await reportDownload({ csv: "medicine,quantity\nDrug,3" }).blob.text(), "medicine,quantity\nDrug,3");
  const file = reportDownload({ fileName: "report.pdf", mimeType: "application/pdf", contentBase64: btoa("%PDF-test") });
  assert.equal(file.filename, "report.pdf");
  assert.equal(await file.blob.text(), "%PDF-test");
  for (const data of [{}, { fileName: "../report.pdf", mimeType: "application/pdf", contentBase64: "YQ==" }, { fileName: "report.html", mimeType: "text/html", contentBase64: "YQ==" }]) assert.throws(() => reportDownload(data));
});

test("the OpenAPI handoff has resolvable schemas and all new wired paths", () => {
  const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "../api-contracts/frontend-gaps.openapi.json"), "utf8"));
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.$ref) assert.ok(value.$ref.slice(2).split("/").reduce((current, key) => current?.[key], spec), value.$ref);
    Object.values(value).forEach(visit);
  };
  visit(spec);
  for (const route of ["/api/form-options", "/api/prescriptions/pharmacies", "/api/transfers/{id}/dispatch", "/api/transfers/{id}/deliver"]) assert.ok(spec.paths[route]);
});
