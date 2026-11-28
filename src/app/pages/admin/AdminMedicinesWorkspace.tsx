"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ADMIN_SERVICE,
  type MarketplaceCategory,
} from "@/app/services/admin-service/admin-service";
import MedicinesPage from "../dashboard/MedicinesPage";
import AdminRecordsPage from "./AdminRecordsPage";

const inputClass =
  "mt-1 w-full rounded-lg border border-g200 bg-w px-3 py-2 text-sm text-g900";
const secondary =
  "rounded-lg border border-g200 bg-w px-3 py-2 text-sm font-semibold text-g700 disabled:opacity-50";
const tabClass = `${secondary} aria-pressed:border-p aria-pressed:bg-pl aria-pressed:text-p`;

function MarketplaceCategories() {
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [selected, setSelected] = useState<MarketplaceCategory | null>(null);
  const [label, setLabel] = useState("");
  const [position, setPosition] = useState("0");
  const [active, setActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const submitting = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setLoadError("");
    const response = await ADMIN_SERVICE.marketplaceCategories();
    if (id !== request.current) return;
    if (response.success && Array.isArray(response.data?.items))
      setCategories(response.data.items);
    else
      setLoadError(
        response.message || "We couldn’t load the categories. Try again.",
      );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const openCategory = (category: MarketplaceCategory | null) => {
    setSelected(category);
    setLabel(category?.label ?? "");
    setPosition(String(category?.position ?? 0));
    setActive(category?.active ?? true);
    setSaveError("");
    setNotice("");
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || !label.trim()) return;
    submitting.current = true;
    setSaving(true);
    setSaveError("");
    setNotice("");
    try {
      const fields = { label: label.trim(), position: Number(position) };
      const response = selected
        ? await ADMIN_SERVICE.updateMarketplaceCategory({
            ...fields,
            value: selected.value,
            active,
          })
        : await ADMIN_SERVICE.createMarketplaceCategory(fields);
      if (!response.success) {
        setSaveError(
          response.message || "We couldn’t save this category. Try again.",
        );
        return;
      }
      openCategory(null);
      setNotice(selected ? "Category saved." : "Category added.");
      await load();
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <section
      className="rounded-2xl border border-g200 bg-w p-5 sm:p-6"
      aria-labelledby="marketplace-categories-title"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="marketplace-categories-title"
            className="text-xl font-bold text-g900"
          >
            Marketplace categories
          </h2>
          <p className="mt-1 text-sm text-g600">
            Active categories appear when sellers create a listing.
          </p>
        </div>
        <button
          type="button"
          className={secondary}
          disabled={loading || saving}
          onClick={() => void load()}
        >
          Reload categories
        </button>
      </header>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(265px,0.65fr)]">
        <div className="min-w-0" aria-busy={loading}>
          {loadError && (
            <p role="alert" className="mb-3 text-sm text-err">
              {loadError}
            </p>
          )}
          {loading && !categories.length && (
            <p className="text-sm text-g600">Loading categories…</p>
          )}
          {!loading && !loadError && !categories.length && (
            <p className="text-sm text-g600">
              No categories yet. Add the first one to make it available to
              sellers.
            </p>
          )}
          <ul className="divide-y divide-g200">
            {categories.map((category) => (
              <li
                key={category.value}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <strong className="block break-words text-sm text-g900">
                    {category.label}
                  </strong>
                  <span className="text-xs text-g600">
                    {category.active ? "Active" : "Inactive"} · Display order{" "}
                    {category.position}
                  </span>
                </div>
                <button
                  type="button"
                  className={secondary}
                  disabled={saving}
                  aria-label={`Edit ${category.label}`}
                  onClick={() => openCategory(category)}
                >
                  Edit
                </button>
              </li>
            ))}
          </ul>
        </div>
        <form
          onSubmit={save}
          className="space-y-3 rounded-xl border border-g200 bg-g50 p-4"
        >
          <h3 className="font-semibold text-g900">
            {selected ? "Edit category" : "Add category"}
          </h3>
          <label className="block text-sm text-g700">
            Category name
            <input
              className={inputClass}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              disabled={saving}
              maxLength={selected ? 200 : 100}
              required
            />
          </label>
          <label className="block text-sm text-g700">
            Display order
            <input
              className={inputClass}
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              type="number"
              min={0}
              max={2147483647}
              step={1}
              disabled={saving}
              required
            />
            <span className="mt-1 block text-xs text-g600">
              Lower numbers appear first.
            </span>
          </label>
          {selected && (
            <label className="block text-sm text-g700">
              Availability
              <select
                className={inputClass}
                value={active ? "active" : "inactive"}
                onChange={(event) => setActive(event.target.value === "active")}
                disabled={saving}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <span className="mt-1 block text-xs text-g600">
                Existing listings keep their saved category.
              </span>
            </label>
          )}
          {saveError && (
            <p role="alert" className="text-sm text-err">
              {saveError}
            </p>
          )}
          {notice && (
            <output className="block text-sm text-g700">{notice}</output>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving || !label.trim()}
              className="rounded-lg bg-p px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : selected ? "Save changes" : "Add category"}
            </button>
            {selected && (
              <button
                type="button"
                disabled={saving}
                className={secondary}
                onClick={() => openCategory(null)}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}

export default function AdminMedicinesWorkspace({
  permissions,
}: {
  permissions: string[];
}) {
  const [view, setView] = useState<"catalogue" | "categories" | "records">(
    "catalogue",
  );
  const canManageCategories = permissions.includes("medicine.update");
  return (
    <div className="space-y-4">
      <nav aria-label="Medicine management" className="flex flex-wrap gap-2">
        <button
          type="button"
          className={tabClass}
          aria-pressed={view === "catalogue"}
          onClick={() => setView("catalogue")}
        >
          Medicine catalogue
        </button>
        <button
          type="button"
          className={tabClass}
          aria-pressed={view === "records"}
          onClick={() => setView("records")}
        >
          Network records
        </button>
        {canManageCategories && (
          <button
            type="button"
            className={tabClass}
            aria-pressed={view === "categories"}
            onClick={() => setView("categories")}
          >
            Marketplace categories
          </button>
        )}
      </nav>
      {canManageCategories && view === "categories" ? (
        <MarketplaceCategories />
      ) : view === "records" ? (
        <AdminRecordsPage resource="medicines" />
      ) : (
        <MedicinesPage admin permissions={permissions} />
      )}
    </div>
  );
}
