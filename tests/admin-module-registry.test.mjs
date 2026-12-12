import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_MODULES, ADMIN_MODULE_ALIASES, getAdminModule } from "../public/admin-module-registry.js";

test("admin module IDs and labels are unique", () => {
  const ids = ADMIN_MODULES.map((module) => module.id);
  const labels = ADMIN_MODULES.map((module) => module.label);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(labels).size, labels.length);
});

test("every admin capability has exactly one owning module", () => {
  const owners = ADMIN_MODULES.map((module) => module.owner);
  assert.equal(new Set(owners).size, owners.length);
  for (const module of ADMIN_MODULES) {
    assert.ok(module.source, module.id + " must define a source of truth");
    assert.ok(module.backend, module.id + " must declare backend readiness");
  }
});

test("trade ledger and administrator audit log are distinct canonical modules", () => {
  assert.equal(getAdminModule("trade-ledger").owner, "trade-accounting");
  assert.equal(getAdminModule("audit-log").owner, "administrator-audit");
  assert.notEqual(getAdminModule("trade-ledger").owner, getAdminModule("audit-log").owner);
});

test("ledger modules are explicitly server-backed and read-only", () => {
  for (const id of ["trade-ledger", "audit-log"]) {
    const module = getAdminModule(id);
    assert.equal(module.writes, false);
    assert.equal(module.backend, "server-read-only");
  }
});

test("legacy History route resolves to the single Audit Log owner", () => {
  assert.equal(ADMIN_MODULE_ALIASES.History, "audit-log");
  assert.equal(getAdminModule("History").id, "audit-log");
});

test("registry covers all required OnChainSpro admin areas", () => {
  const required = [
    "Dashboard", "Users", "Login History", "User Activity", "Notifications",
    "KYC", "Email", "Analytics", "Deposits", "Withdrawals", "Internal Transfers",
    "Addresses", "Trades", "Brokerage", "Trade Controls", "Assets", "Support",
    "Settings", "Trade Ledger", "Audit Log"
  ];
  for (const label of required) assert.ok(getAdminModule(label), label + " is missing");
});
