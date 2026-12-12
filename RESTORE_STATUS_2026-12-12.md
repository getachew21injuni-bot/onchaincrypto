# OnChainSpro restoration checkpoint — 2026-12-12

## Preservation decision

This restoration branch is based on the latest verified `main` commit:

- Base commit: `9bbcd8b6bff7a2221a2a3704403e04d065a64e08`
- Branch: `restore/onchainspro-preserved-20261212`
- Repository: `getachew21injuni-bot/onchaincrypto`
- Firebase project configured by the repository: `onchaincrypto-d976b`

No production branch was reset, force-pushed, or overwritten. No Firebase Auth users, Firestore documents, balances, or Cloudflare resources were changed by this checkpoint.

## Existing platform components found

- Firebase Hosting app in `public/`, including `public/index.html`, `public/admin.html`, and `public/admin-dashboard.html`.
- Firebase Functions source in `functions/src/index.ts`.
- Firestore rules and indexes.
- Cloudflare Worker source in `workers/onchainspro-wallet-api-v2/`.
- Customer Support modules: `public/support-chat.js`, `public/support-page.js`, and `public/support-admin.js`.
- Existing support, KYC, account, trading, wallet, and admin UI modules.

## Latest main-branch deployment evidence

For base commit `9bbcd8b6bff7a2221a2a3704403e04d065a64e08`, GitHub Actions reported success for:

- Firebase Hosting only: run 48771689658.
- Firestore rules only: run 48771689604.
- Firestore Rules Tests: run 48771689590.

These are GitHub Actions results, not a live browser verification of every screen or backend integration.

## Important production limitations to resolve before enabling real deposits

The current `createDepositRequest` callable in `functions/src/index.ts` explicitly records a manual claim and does not verify a blockchain transaction, receiving address, token contract, amount on-chain, or confirmation count. Its transaction reference is optional. The current admin approval path can create wallet ledger and balance records after admin review, but it does not independently prove that funds arrived on-chain. Do not represent this as automated blockchain verification or enable real-fund reliance until an authoritative chain verifier, network-specific address validation, transaction-level idempotency, and reconciliation are implemented and tested.

The README also states that Quick Trade records platform account results and does not submit orders to an external exchange or provide on-chain custody. Platform balances must not be described as customer-held or on-chain assets without independently verified custody and settlement.

## Safe next steps

1. Inspect and test the Worker deposit routes and current Cloudflare deployment status.
2. Reconcile transaction-hash duplicate checking with the Firestore index definition.
3. Verify atomic admin deposit approval and immutable ledger behavior against the live rules.
4. Confirm authentication, KYC gate, customer website, admin dashboard, support messaging, and account persistence with end-to-end tests.
5. Deploy only targeted fixes after tests pass; never reset production user data as part of restoration.
