"use client";

import { useEffect, useState } from "react";
import {
  MARKETPLACE_SERVICE,
  type SellerListing,
} from "@/app/services/marketplace-service/marketplace-service";

const button =
  "rounded-lg border border-g200 bg-w px-3 py-2 text-xs font-semibold text-g800 disabled:opacity-50";
const money = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
});
const statusLabels = {
  PUBLISHED: "Published",
  PENDING_REVIEW: "Awaiting review",
  SUSPENDED: "Suspended",
};

export default function SellerListings({
  revision,
  onEdit,
}: {
  revision: number;
  onEdit: (listing: SellerListing) => void;
}) {
  const [rows, setRows] = useState<SellerListing[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Refresh after a successful edit or an explicit retry.
  useEffect(() => {
    let current = true;
    setLoading(true);
    setMessage("");
    void MARKETPLACE_SERVICE.sellerListings(page).then((response) => {
      if (!current) return;
      if (response.success && Array.isArray(response.data?.items)) {
        setRows(response.data.items);
        setHasMore(response.data.total > page * response.data.limit);
      } else {
        setRows([]);
        setHasMore(false);
        setMessage(
          response.message ||
            "Couldn’t load your facility’s listings. Please try again.",
        );
      }
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [page, retry, revision]);

  return (
    <section
      id="seller-listings"
      aria-labelledby="seller-listings-heading"
      aria-busy={loading}
      className="mb-6 rounded-2xl border border-g200 bg-w p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="seller-listings-heading"
            className="text-base font-semibold text-g900"
          >
            My listings
          </h2>
          <p className="mt-1 text-xs text-g600">
            Manage the Marketplace listings from your facility.
          </p>
        </div>
        <button
          type="button"
          className={button}
          disabled={loading}
          onClick={() => setRetry((value) => value + 1)}
        >
          Refresh listings
        </button>
      </header>
      {message && (
        <p role="alert" className="mt-4 text-sm text-err">
          {message}
        </p>
      )}
      {loading ? (
        <p className="mt-4 text-sm text-g600">Loading listings…</p>
      ) : !message && !rows.length ? (
        <p className="mt-4 text-sm text-g600">
          Your facility doesn’t have any listings yet.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-g200">
          {rows.map((listing) => (
            <li
              key={listing.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-g900">
                  {listing.name}
                </p>
                <p className="mt-1 text-xs text-g600">
                  Batch {listing.batchNumber} ·{" "}
                  {statusLabels[listing.status] ?? listing.status} ·{" "}
                  {money.format(listing.unitPriceNaira)} per {listing.unit} ·{" "}
                  {listing.availableQuantity} available
                </p>
              </div>
              {listing.canEdit ? (
                <button
                  type="button"
                  aria-label={`Edit listing for ${listing.name}, batch ${listing.batchNumber}`}
                  className={button}
                  onClick={() => onEdit(listing)}
                >
                  Edit listing
                </button>
              ) : (
                <span className="text-xs text-g600">Editing unavailable</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || hasMore) && (
        <nav
          aria-label="Your listings pages"
          className="mt-3 flex items-center gap-2"
        >
          <button
            type="button"
            className={button}
            disabled={loading || page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span className="text-xs text-g600">Page {page}</span>
          <button
            type="button"
            className={button}
            disabled={loading || !hasMore}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
