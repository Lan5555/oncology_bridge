export function inventoryAccessMessage(response: {
  status?: number;
  message?: string;
}): string | undefined {
  if (response.status === 401)
    return "Your session has ended. Sign in again to continue.";
  if (/verified facility membership/i.test(response.message ?? ""))
    return "Your account and facility need to be verified before you can add stock. Ask your administrator to check your access.";
  if (
    response.status === 403 ||
    /missing permission:\s*inventory\.manage/i.test(response.message ?? "")
  )
    return "You don’t have access to add stock at this facility. Ask your administrator to enable stock access for your account.";
  return undefined;
}

export function addStockError(response: {
  status?: number;
  message?: string;
}): string {
  const access = inventoryAccessMessage(response);
  if (access) return access;
  if (response.status === 409)
    return "This batch is already in inventory. Open the existing batch to update its stock.";
  if (response.status === 404)
    return "This medicine is no longer available for stock entry. Reload the medicine list and choose it again.";
  if (response.status === 400)
    return "Check the batch number, expiry date, selling unit, and quantity, then try again.";
  return "We couldn’t add the batch. Your details are still here. Check inventory for this batch before trying again.";
}
