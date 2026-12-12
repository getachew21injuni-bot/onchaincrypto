/**
 * Canonical OnChainSpro admin module registry.
 *
 * This file is the single ownership map for admin navigation and backend work.
 * It intentionally does not perform financial actions or grant permissions.
 */
export const ADMIN_MODULES = Object.freeze([
  { id: "dashboard", label: "Dashboard", owner: "platform-overview", source: "derived-server-metrics", writes: false, backend: "connected-with-gaps" },
  { id: "users", label: "Users", owner: "customer-accounts", source: "firebase-auth-and-firestore-profiles", writes: true, backend: "partial" },
  { id: "login-history", label: "Login History", owner: "authentication-audit", source: "server-auth-events", writes: false, backend: "partial" },
  { id: "user-activity", label: "User Activity", owner: "customer-activity", source: "server-activity-records", writes: false, backend: "partial" },
  { id: "notifications", label: "Notifications", owner: "platform-notifications", source: "firestore-notifications", writes: true, backend: "partial" },
  { id: "kyc", label: "KYC", owner: "identity-verification", source: "private-kyc-records-and-storage", writes: true, backend: "partial" },
  { id: "email", label: "Email", owner: "transactional-email", source: "email-provider-and-delivery-log", writes: true, backend: "partial" },
  { id: "analytics", label: "Analytics", owner: "platform-analytics", source: "derived-server-records", writes: false, backend: "partial" },
  { id: "deposits", label: "Deposits", owner: "deposit-lifecycle", source: "deposit-requests-and-chain-verification", writes: true, backend: "manual-claim-review-only" },
  { id: "withdrawals", label: "Withdrawals", owner: "withdrawal-lifecycle", source: "withdrawal-requests-and-payout-provider", writes: true, backend: "request-review-only" },
  { id: "transfers", label: "Internal Transfers", owner: "internal-transfer-ledger", source: "wallet-ledger", writes: true, backend: "partial" },
  { id: "addresses", label: "Addresses", owner: "deposit-address-book", source: "server-managed-network-addresses", writes: true, backend: "partial" },
  { id: "trades", label: "Trades", owner: "trade-order-lifecycle", source: "server-trade-engine", writes: true, backend: "platform-records-only" },
  { id: "brokerage", label: "Brokerage", owner: "brokerage-integration", source: "brokerage-provider-and-eligibility-records", writes: true, backend: "eligibility-only" },
  { id: "trade-controls", label: "Trade Controls", owner: "trade-policy-controls", source: "server-enforced-trade-policy", writes: true, backend: "settings-present-enforcement-review-required" },
  { id: "assets", label: "Assets", owner: "asset-catalog", source: "server-asset-catalog-and-wallet-ledger", writes: true, backend: "partial" },
  { id: "support", label: "Support", owner: "customer-support", source: "support-conversations", writes: true, backend: "partial" },
  { id: "settings", label: "Settings", owner: "platform-configuration", source: "server-platform-settings", writes: true, backend: "partial" },
  { id: "trade-ledger", label: "Trade Ledger", owner: "trade-accounting", source: "immutable-trade-ledger", writes: false, backend: "server-read-only" },
  { id: "audit-log", label: "Audit Log", owner: "administrator-audit", source: "immutable-admin-audit-events", writes: false, backend: "server-read-only" }
]);

/** Legacy route names that resolve to one canonical module. */
export const ADMIN_MODULE_ALIASES = Object.freeze({
  History: "audit-log"
});

export function getAdminModule(idOrLabel) {
  const alias = ADMIN_MODULE_ALIASES[idOrLabel];
  if (alias) return ADMIN_MODULES.find((module) => module.id === alias) ?? null;
  return ADMIN_MODULES.find((module) =>
    module.id === idOrLabel || module.label === idOrLabel
  ) ?? null;
}
