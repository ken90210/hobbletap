export const ORDER_STEPS = ["submitted", "awaiting_payment", "paid", "in_production", "shipped", "delivered"] as const;
export const ORDER_STATUS_LABEL: Record<string, string> = {
  submitted: "Quote requested",
  awaiting_payment: "Awaiting payment",
  paid: "Paid",
  in_production: "In production",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const PACKAGE_LABEL: Record<string, string> = {
  card: "NFC Card",
  profile: "Networking Profile",
  complete: "NFC Card + Digital Profile",
  offer80: "Smart Card + Networking Profile",
};
