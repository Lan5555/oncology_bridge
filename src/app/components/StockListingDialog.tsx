"use client";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ImagePlus,
  Loader2,
  Package,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  inventoryBatchRows,
  type ListingStock,
  listingStock,
  unavailableStockMessage,
} from "@/app/lib/listing-stock";
import { MEDICINE_CATALOGUE_CHANGED } from "@/app/lib/medicine-availability";
import { notifyResult } from "@/app/lib/notifications";
import { INVENTORY_SERVICE } from "@/app/services/inventory-service/inventory-service";
import {
  MARKETPLACE_SERVICE,
  type SellerListing,
} from "@/app/services/marketplace-service/marketplace-service";
import ApiOptionSelect from "./ApiOptionSelect";
import styles from "./StockListingDialog.module.css";

type ProductPhoto = File | SellerListing["images"][number];

export default function StockListingDialog({
  listing,
  onClose,
  onSubmitted,
}: {
  listing?: SellerListing;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}) {
  const uploadDialog = useRef<HTMLDialogElement>(null);
  const submitLock = useRef(false);
  const [photos, setPhotos] = useState<ProductPhoto[]>(listing?.images ?? []);
  const [previews, setPreviews] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [stock, setStock] = useState<ListingStock[]>([]);
  const [stockId, setStockId] = useState("");
  const [stockError, setStockError] = useState("");
  const [emptyStockMessage, setEmptyStockMessage] = useState("");
  const [loadingStock, setLoadingStock] = useState(true);
  const [stockPage, setStockPage] = useState(0);
  const [hasMoreStock, setHasMoreStock] = useState(false);
  const [price, setPrice] = useState(
    listing ? String(listing.unitPriceNaira) : "",
  );
  const [category, setCategory] = useState(listing?.category ?? "");
  const [listingQuantity, setListingQuantity] = useState(
    listing ? String(listing.availableQuantity) : "",
  );
  const selectedStock: ListingStock | undefined = listing
    ? {
        id: listing.inventoryItemId,
        name: listing.name,
        batch: listing.batchNumber,
        quantity: listing.maxAvailableQuantity,
        expiry: listing.expiresOn,
        unit: listing.unit,
        storage: listing.storage,
      }
    : stock.find((item) => item.id === stockId);
  const unit = selectedStock?.unit ?? "";
  const loadStock = useCallback(async (page: number) => {
    setLoadingStock(true);
    setStockError("");
    if (page === 1) {
      setStockId("");
      setStock([]);
    }
    const response = await INVENTORY_SERVICE.list(
      `category=all&page=${page}&limit=100`,
    );
    if (!response.success) {
      setStockError(response.message || "Inventory could not be loaded.");
      setLoadingStock(false);
      return;
    }
    const data = response.data;
    const rows = inventoryBatchRows(data);
    const eligible = listingStock(rows);
    setEmptyStockMessage(unavailableStockMessage(rows));
    setStock((current) => [
      ...new Map(
        (page === 1 ? eligible : [...current, ...eligible]).map((item) => [
          item.id,
          item,
        ]),
      ).values(),
    ]);
    const total = data?.total ?? data?.pagination?.total ?? data?.meta?.total;
    const limit =
      data?.limit ?? data?.pagination?.limit ?? data?.meta?.limit ?? 100;
    setHasMoreStock(
      typeof total === "number" && rows.length > 0 && page * limit < total,
    );
    setStockPage(page);
    setLoadingStock(false);
  }, []);
  useEffect(() => {
    const dialog = uploadDialog.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  useEffect(() => {
    if (listing) return;
    void loadStock(1);
    const refresh = () => void loadStock(1);
    window.addEventListener(MEDICINE_CATALOGUE_CHANGED, refresh);
    return () =>
      window.removeEventListener(MEDICINE_CATALOGUE_CHANGED, refresh);
  }, [listing, loadStock]);
  useEffect(() => {
    const temporary: string[] = [];
    const urls = photos.map((photo) => {
      if ("url" in photo) return photo.url;
      const url = URL.createObjectURL(photo);
      temporary.push(url);
      return url;
    });
    setPreviews(urls);
    return () => {
      temporary.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [photos]);

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || submitLock.current) return;
    if (!selectedStock) {
      setUploadError("Select an available inventory batch.");
      return;
    }
    if (!selectedStock.unit) {
      setUploadError(
        "This batch has no supported selling unit. Have its inventory selling unit recorded and reviewed before listing it.",
      );
      return;
    }
    if (!selectedStock.storage) {
      setUploadError(
        "The medicine's approved storage requirements are missing. Update the medicine record or ask your administrator to include them in the inventory response, then refresh stock.",
      );
      return;
    }
    if (!photos.length) {
      toast.error("Add at least one product photograph.");
      setUploadError("Add at least one product photograph.");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const count = Number(data.get("availableQuantity"));
    const quantityChanged = !listing || count !== listing.availableQuantity;
    if (
      quantityChanged &&
      (!Number.isInteger(count) || count < 1 || count > selectedStock.quantity)
    ) {
      setUploadError("Choose a quantity within this batch's available stock.");
      return;
    }
    data.delete("photos");
    let nextUpload = 0;
    const photoOrder = photos.map((photo) => {
      if ("id" in photo) return photo.id;
      data.append("images", photo);
      return `new:${nextUpload++}`;
    });
    if (listing) {
      data.delete("inventoryItemId");
      data.delete("unit");
      data.delete("storage");
      data.set("revision", listing.revision);
      data.set("photoOrder", JSON.stringify(photoOrder));
      if (!quantityChanged) data.delete("availableQuantity");
    } else {
      data.set("unit", selectedStock.unit);
      data.set("storage", selectedStock.storage);
    }
    if (quantityChanged) data.set("availableQuantity", String(count));
    data.set(
      "prescriptionRequired",
      String(
        listing?.clinicalPrescriptionRequired ||
          data.get("prescriptionRequired") === "on",
      ),
    );
    submitLock.current = true;
    setSaving(true);
    setUploadError("");
    const response = listing
      ? await MARKETPLACE_SERVICE.updateListing(listing.id, data)
      : await MARKETPLACE_SERVICE.createListing(data);
    notifyResult(
      response,
      listing ? "Listing updated." : "Medicine listing submitted.",
      listing
        ? "Listing changes could not be saved."
        : "Medicine listing could not be submitted.",
    );
    submitLock.current = false;
    setSaving(false);
    if (!response.success) {
      setUploadError(
        response.message ||
          (listing
            ? "The listing could not be updated. Your changes have been kept."
            : "The listing could not be published. Your details have been kept."),
      );
      return;
    }
    form.reset();
    setPhotos([]);
    if (listing) {
      onSubmitted("Listing updated.");
      return;
    }
    const status = response.data?.listing?.status;
    onSubmitted(
      status === "PENDING_REVIEW"
        ? "Listing submitted for review. It will appear in Marketplace after approval."
        : status === "PUBLISHED"
          ? "Listing published. Buyers can now find it in Marketplace."
          : "Listing submitted successfully. Publication status is managed by the backend.",
    );
  };

  const addPhotos = (incoming: File[]) => {
    const combined = [...photos];
    for (const file of incoming) {
      if (
        combined.some(
          (other) =>
            "size" in other &&
            other.name === file.name &&
            other.size === file.size &&
            other.lastModified === file.lastModified,
        )
      )
        continue;
      combined.push(file);
    }
    if (
      combined.length > 5 ||
      combined.some(
        (file) =>
          "size" in file &&
          (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 5 * 1024 * 1024 ||
            file.size === 0),
      )
    ) {
      setUploadError(
        "Choose up to 5 JPG, PNG or WebP images, no larger than 5 MB each.",
      );
      return;
    }
    setUploadError("");
    setPhotos(combined);
  };
  const stockValue = Number(price) * Number(listingQuantity);
  const money = (value: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(value);

  return (
    <dialog
      ref={uploadDialog}
      className={styles.dialog}
      aria-labelledby="stock-listing-title"
      aria-describedby="stock-listing-description"
      onClose={onClose}
      onCancel={(event) => {
        if (saving) event.preventDefault();
      }}
    >
      <form onSubmit={publish} className={styles.layout} aria-busy={saving}>
        <header className={styles.header}>
          <div className={styles.headerIcon}>
            <Package size={22} aria-hidden="true" />
          </div>
          <div className={styles.heading}>
            <p className={styles.eyebrow}>Inventory / Marketplace</p>
            <h2 id="stock-listing-title">
              {listing
                ? "Edit marketplace listing"
                : "Create marketplace listing"}
            </h2>
            <p id="stock-listing-description">
              {listing
                ? "Update what buyers see and how much stock is available for sale."
                : "Choose your stock and prepare it for buyers."}
            </p>
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label="Close listing dialog"
            disabled={saving}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className={styles.body}>
          <fieldset disabled={saving} className={styles.fields}>
            <legend className={styles.srOnly}>Listing information</legend>
            <div className={styles.main}>
              <section
                className={styles.section}
                aria-labelledby="listing-stock-heading"
              >
                <div className={styles.sectionHeading}>
                  <span>01</span>
                  <div>
                    <h3 id="listing-stock-heading">
                      {listing ? "Linked stock batch" : "Select a stock batch"}
                    </h3>
                    <p>
                      {listing
                        ? "This listing stays linked to the same inventory batch."
                        : "Link this listing to your facility’s inventory."}
                    </p>
                  </div>
                </div>
                {!listing && (
                  <>
                    <label className={styles.label} htmlFor="listing-stock">
                      Inventory batch <span>Required</span>
                    </label>
                    <select
                      id="listing-stock"
                      name="inventoryItemId"
                      required
                      className={styles.input}
                      value={stockId}
                      disabled={loadingStock || !stock.length}
                      onChange={(event) => {
                        setStockId(event.target.value);
                        setListingQuantity("");
                        setUploadError("");
                      }}
                    >
                      <option value="" disabled>
                        {loadingStock
                          ? "Loading your inventory…"
                          : stock.length
                            ? "Choose a medicine and batch"
                            : "No eligible batches available"}
                      </option>
                      {stock.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.batch} · {item.quantity} available
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {selectedStock ? (
                  <div className={styles.stockDetails}>
                    <div>
                      <Package size={15} />
                      <span>
                        Batch<strong>{selectedStock.batch}</strong>
                      </span>
                    </div>
                    <div>
                      <CalendarDays size={15} />
                      <span>
                        Expires
                        <strong>
                          {new Date(selectedStock.expiry).toLocaleDateString(
                            "en-NG",
                            { day: "numeric", month: "short", year: "numeric" },
                          )}
                        </strong>
                      </span>
                    </div>
                    <div>
                      <Check size={15} />
                      <span>
                        Available<strong>{selectedStock.quantity} units</strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className={styles.hint}>
                    {!loadingStock && !stock.length && !stockError
                      ? emptyStockMessage
                      : "Medicine details, batch number, and expiry are taken from the selected stock."}
                  </p>
                )}
                {stockError && (
                  <p role="alert" className={styles.inlineError}>
                    {stockError}
                  </p>
                )}
                {!listing && (
                  <div className={styles.stockActions}>
                    <button
                      type="button"
                      disabled={loadingStock}
                      onClick={() => void loadStock(1)}
                    >
                      <RefreshCw
                        size={13}
                        className={loadingStock ? styles.spin : undefined}
                      />
                      {loadingStock ? "Loading stock…" : "Refresh stock"}
                    </button>
                    {hasMoreStock && (
                      <button
                        type="button"
                        disabled={loadingStock}
                        onClick={() => void loadStock(stockPage + 1)}
                      >
                        Load more batches <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                )}
              </section>

              <section
                className={styles.section}
                aria-labelledby="listing-selling-heading"
              >
                <div className={styles.sectionHeading}>
                  <span>02</span>
                  <div>
                    <h3 id="listing-selling-heading">Selling details</h3>
                    <p>Set the price and quantity buyers will see.</p>
                  </div>
                </div>
                <div className={styles.grid}>
                  <ApiOptionSelect
                    context="marketplace"
                    field="categories"
                    label="Category"
                    name="category"
                    required
                    value={category}
                    onChange={setCategory}
                    emptyLabel="Choose a category"
                    unavailableLabel="No categories available"
                    emptyMessage={
                      listing
                        ? "There are no active categories to switch to. You can keep the current category."
                        : "No marketplace categories are set up yet. Ask your marketplace administrator to add a category, then reload this list."
                    }
                    reloadLabel="Reload categories"
                    retainedOption={
                      listing
                        ? {
                            value: listing.category,
                            label: `${listing.category} (current category)`,
                          }
                        : undefined
                    }
                    className={styles.label}
                    inputClassName={styles.input}
                  />
                  <label className={styles.label}>
                    Inventory selling unit
                    <input
                      className={styles.input}
                      name="unit"
                      value={unit}
                      readOnly
                      placeholder="Select a batch first"
                      aria-describedby="listing-unit-help"
                    />
                  </label>
                  <label className={styles.label}>
                    Price per unit (₦)
                    <input
                      className={styles.input}
                      name="unitPriceNaira"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      placeholder="0.00"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                    />
                  </label>
                  <label className={styles.label}>
                    {listing
                      ? "Quantity available to new buyers"
                      : "Quantity to list"}
                    <input
                      className={styles.input}
                      name="availableQuantity"
                      type="number"
                      min={listing?.availableQuantity === 0 ? 0 : 1}
                      step="1"
                      required
                      max={selectedStock?.quantity}
                      placeholder="Enter quantity"
                      value={listingQuantity}
                      onChange={(event) =>
                        setListingQuantity(event.target.value)
                      }
                      aria-describedby="listing-quantity-help"
                    />
                  </label>
                </div>
                <p
                  id="listing-unit-help"
                  className={
                    selectedStock && !unit ? styles.inlineError : styles.hint
                  }
                >
                  {selectedStock && !unit
                    ? "This batch has no supported selling unit. Ask your facility administrator to record and review its unit, then refresh stock."
                    : "The selling unit comes from the inventory batch and cannot be changed in a listing."}
                </p>
                <p id="listing-quantity-help" className={styles.hint}>
                  {selectedStock
                    ? `You can list up to ${selectedStock.quantity} ${unit ? `${unit}(s)` : "units"} from this batch.${listing ? " Stock reserved for existing orders is already excluded." : " Price and quantity must use this same unit."}`
                    : "Select a batch to see how much stock is available."}
                </p>
                <label className={styles.label}>
                  Storage requirements
                  <input
                    className={styles.input}
                    name="storage"
                    readOnly
                    value={selectedStock?.storage ?? ""}
                    placeholder={
                      selectedStock
                        ? "Approved storage requirements not available"
                        : "Select a batch first"
                    }
                    aria-describedby="listing-storage-help"
                  />
                </label>
                <p
                  id="listing-storage-help"
                  className={
                    selectedStock && !selectedStock.storage
                      ? styles.inlineError
                      : styles.hint
                  }
                >
                  {selectedStock && !selectedStock.storage
                    ? "The selected medicine's approved storage requirements were not returned. Have its medicine record and inventory response updated, then refresh stock."
                    : "Filled automatically from the selected medicine’s approved storage requirements."}
                </p>
                <label className={styles.label}>
                  Product description
                  <textarea
                    className={styles.input}
                    name="description"
                    defaultValue={listing?.description}
                    required
                    rows={3}
                    maxLength={2000}
                    placeholder="Describe the product, pack contents, and relevant details."
                  />
                </label>
                <label className={styles.prescription}>
                  <input
                    type="checkbox"
                    name="prescriptionRequired"
                    defaultChecked={listing?.prescriptionRequired ?? true}
                    disabled={listing?.clinicalPrescriptionRequired}
                  />
                  <ShieldCheck size={18} aria-hidden="true" />
                  <span>
                    <strong>Prescription required</strong>
                    <small>
                      {listing?.clinicalPrescriptionRequired
                        ? "The catalogue requires a prescription. A catalogue administrator can review this in Admin → Drug catalogue → Edit medicine."
                        : "Buyers must provide an approved prescription."}
                    </small>
                  </span>
                </label>
              </section>
            </div>

            <aside
              className={styles.aside}
              aria-label="Product photographs and listing summary"
            >
              <section
                className={styles.photoSection}
                aria-labelledby="listing-photos-heading"
              >
                <div className={styles.photoHeading}>
                  <h3 id="listing-photos-heading">Product photographs</h3>
                  <span>{photos.length}/5</span>
                </div>
                <p className={styles.hint}>
                  Show the actual medicine and its packaging. The first photo is
                  your cover.
                </p>
                <label className={styles.upload}>
                  <ImagePlus size={28} aria-hidden="true" />
                  <strong>
                    {photos.length >= 5
                      ? "Photo limit reached"
                      : photos.length
                        ? "Add more photographs"
                        : "Choose photographs"}
                  </strong>
                  <span>
                    {photos.length >= 5
                      ? "Remove a photo to add another"
                      : "JPG, PNG or WebP · Up to 5 MB each"}
                  </span>
                  <input
                    className={styles.fileInput}
                    type="file"
                    name="photos"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={photos.length >= 5}
                    onChange={(event) => {
                      addPhotos(Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }}
                  />
                </label>
                {previews.length > 0 && (
                  <div className={styles.previews}>
                    {previews.map((url, index) => (
                      <div key={url} className={styles.preview}>
                        {/* biome-ignore lint/performance/noImgElement: Local blob URLs are temporary upload previews. */}
                        <img
                          src={url}
                          alt={`Product photograph ${index + 1}`}
                        />
                        <button
                          type="button"
                          className={styles.removePhoto}
                          aria-label={`Remove photograph ${index + 1}`}
                          onClick={() =>
                            setPhotos((current) =>
                              current.filter((_, i) => i !== index),
                            )
                          }
                        >
                          <X size={13} />
                        </button>
                        {index === 0 ? (
                          <span className={styles.cover}>Cover</span>
                        ) : (
                          <button
                            type="button"
                            className={styles.makeCover}
                            onClick={() =>
                              setPhotos((current) => [
                                current[index],
                                ...current.filter((_, i) => i !== index),
                              ])
                            }
                          >
                            Make cover
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <p className={styles.hint}>
                  At least one photograph is required.
                </p>
              </section>

              <section
                className={styles.summary}
                aria-labelledby="listing-summary-heading"
              >
                <p className={styles.eyebrow}>At a glance</p>
                <h3 id="listing-summary-heading">Listing summary</h3>
                <p className={styles.summaryName}>
                  {selectedStock?.name ?? "Select a medicine batch"}
                </p>
                <dl>
                  <div>
                    <dt>Price per {unit || "unit"}</dt>
                    <dd>{Number(price) > 0 ? money(Number(price)) : "—"}</dd>
                  </div>
                  <div>
                    <dt>
                      {listing ? "Available to new buyers" : "Quantity to list"}
                    </dt>
                    <dd>{listingQuantity || "—"}</dd>
                  </div>
                  <div className={styles.total}>
                    <dt>Value of listed stock</dt>
                    <dd>
                      {Number.isFinite(stockValue) &&
                      Number(price) > 0 &&
                      Number(listingQuantity) > 0
                        ? money(stockValue)
                        : "—"}
                    </dd>
                  </div>
                </dl>
                <p className={styles.hint}>
                  {listing
                    ? "Changes apply to future purchases. Existing orders keep their original price and details."
                    : "Your listing appears in Marketplace once published or approved."}
                </p>
              </section>
            </aside>
          </fieldset>
        </div>

        <footer className={styles.footer}>
          {uploadError && (
            <p role="alert" className={styles.error}>
              {uploadError}
            </p>
          )}
          <div className={styles.footerRow}>
            <p>Review the batch, price, and photos before submitting.</p>
            <div className={styles.footerActions}>
              <button
                type="button"
                className={styles.secondary}
                disabled={saving}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={styles.primary}
                disabled={
                  saving ||
                  !category ||
                  !selectedStock?.unit ||
                  !selectedStock?.storage
                }
              >
                {saving ? (
                  <Loader2 size={16} className={styles.spin} />
                ) : (
                  <ArrowRight size={16} />
                )}
                {saving
                  ? listing
                    ? "Saving…"
                    : "Submitting…"
                  : listing
                    ? "Save changes"
                    : "Submit listing"}
              </button>
            </div>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
