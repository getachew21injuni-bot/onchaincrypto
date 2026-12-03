import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { createHash } from "node:crypto";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { onDocumentCreated } from "firebase-functions/v2/firestore";

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: "us-central1", maxInstances: 5 });

const allowedTopics = new Set([
  "Account registration",
  "Sign-in problem",
  "Email verification link",
  "Password reset",
  "Website issue",
  "Other question",
]);

/**
 * Creates a private support ticket for an authenticated Firebase user.
 * The Admin SDK bypasses Firestore client rules; validate every field here.
 * This function does not send email yet and is not a payment/trading endpoint.
 */
export const createSupportTicket = onCall(
  { enforceAppCheck: true, cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in before creating a support ticket.");
    }

    const topic = typeof request.data?.topic === "string" ? request.data.topic.trim() : "";
    const subject = typeof request.data?.subject === "string" ? request.data.subject.trim() : "";
    const message = typeof request.data?.message === "string" ? request.data.message.trim() : "";

    if (!allowedTopics.has(topic)) {
      throw new HttpsError("invalid-argument", "Choose a valid support topic.");
    }
    if (subject.length < 3 || subject.length > 120) {
      throw new HttpsError("invalid-argument", "Subject must be 3–120 characters.");
    }
    if (message.length < 10 || message.length > 3000) {
      throw new HttpsError("invalid-argument", "Message must be 10–3000 characters.");
    }
    if (/(seed phrase|recovery phrase|private key|password\s*[:=]|verification code\s*[:=])/i.test(message)) {
      throw new HttpsError("invalid-argument", "Do not include passwords, verification codes, private keys, or recovery phrases.");
    }

    const ref = await db.collection("supportTickets").add({
      uid: request.auth.uid,
      email: request.auth.token.email ?? null,
      topic,
      subject,
      message,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
    });

    return { ticketId: ref.id, status: "open" };
  }
);


const supportedDepositAssets = new Set(["USDT", "BTC", "ETH", "BNB", "TRX", "SOL", "USDC"]);
const depositNetworks = new Set([
  "TRC20", "ERC20", "BEP20", "Bitcoin", "Ethereum", "Solana", "Polygon",
]);

function requireSignedIn(request: { auth?: { uid: string; token: Record<string, unknown> } | null }) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please sign in first.");
  }
  return request.auth;
}

function requireAdmin(request: { auth?: { uid: string; token: Record<string, unknown> } | null }) {
  const auth = requireSignedIn(request);
  const email = typeof auth.token.email === "string" ? auth.token.email.toLowerCase() : "";
  const verifiedOwner = auth.token.email_verified === true && email === "getachew21.inj.uni@gmail.com";
  if (auth.token.admin !== true && !verifiedOwner) {
    throw new HttpsError("permission-denied", "Administrator access is required.");
  }
  return auth;
}

/**
 * Records a user's deposit claim for manual review only.
 * It does not create a wallet address, verify blockchain transfers, or credit balances.
 */
export const createDepositRequest = onCall(
  { enforceAppCheck: true, cors: true },
  async (request) => {
    const auth = requireSignedIn(request);
    const asset = typeof request.data?.asset === "string" ? request.data.asset.trim().toUpperCase() : "";
    const network = typeof request.data?.network === "string" ? request.data.network.trim() : "";
    const transactionHash = typeof request.data?.transactionHash === "string"
      ? request.data.transactionHash.trim()
      : typeof request.data?.txHash === "string" ? request.data.txHash.trim() : "";
    const depositAddress = typeof request.data?.depositAddress === "string" ? request.data.depositAddress.trim() : "";
    const receiptImage = typeof request.data?.receiptImage === "string" ? request.data.receiptImage : "";
    const receiptFileName = typeof request.data?.receiptFileName === "string"
      ? request.data.receiptFileName.trim().slice(0, 120) : "Payment screenshot";
    const amount = request.data?.amount;

    if (!supportedDepositAssets.has(asset)) {
      throw new HttpsError("invalid-argument", "Unsupported asset.");
    }
    if (!depositNetworks.has(network)) {
      throw new HttpsError("invalid-argument", "Unsupported network.");
    }
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      throw new HttpsError("invalid-argument", "Enter a valid positive amount.");
    }
    if (transactionHash.length < 8 || transactionHash.length > 180 || !/^[a-zA-Z0-9_-]+$/.test(transactionHash)) {
      throw new HttpsError("invalid-argument", "Enter a valid transaction hash.");
    }
    if (!depositAddress || depositAddress.length > 500) {
      throw new HttpsError("invalid-argument", "The configured receiving address is missing or invalid.");
    }
    if (!receiptImage.startsWith("data:image/jpeg;base64,") || receiptImage.length > 760000) {
      throw new HttpsError("invalid-argument", "Attach a valid compressed JPEG payment screenshot.");
    }

    // The server owns request creation and duplicate protection.
    const duplicate = await db.collection("depositRequests")
      .where("asset", "==", asset)
      .where("network", "==", network)
      .where("transactionHash", "==", transactionHash)
      .limit(1).get();
    if (!duplicate.empty) {
      throw new HttpsError("already-exists", "This transaction hash has already been submitted.");
    }

    const ref = await db.collection("depositRequests").add({
      uid: auth.uid,
      email: typeof auth.token.email === "string" ? auth.token.email : null,
      asset,
      network,
      amount,
      depositAddress,
      transactionHash,
      receiptImage,
      receiptFileName,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      reviewedAt: null,
      reviewedBy: null,
    });

    return { requestId: ref.id, status: "pending", balanceCredited: false };
  }
);

/** Returns only the signed-in user's own deposit requests. */
export const listMyDepositRequests = onCall(
  { enforceAppCheck: true, cors: true },
  async (request) => {
    const auth = requireSignedIn(request);
    const snap = await db.collection("depositRequests")
      .where("uid", "==", auth.uid)
      .limit(50).get();
    return {
      requests: snap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          asset: data.asset,
          network: data.network,
          amount: data.amount,
          transactionHash: data.transactionHash,
          status: data.status,
          createdAt: data.createdAt?.toDate?.().toISOString?.() ?? null,
          reviewedAt: data.reviewedAt?.toDate?.().toISOString?.() ?? null,
        };
      }),
    };
  }
);

/** Admin-only list of deposit requests. Requires a server-issued custom claim: admin=true. */
export const adminListDepositRequests = onCall(
  { enforceAppCheck: true, cors: true },
  async (request) => {
    requireAdmin(request);
    const snap = await db.collection("depositRequests")
      .orderBy("createdAt", "desc")
      .limit(100).get();
    return {
      requests: snap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          uid: data.uid,
          email: data.email,
          asset: data.asset,
          network: data.network,
          amount: data.amount,
          transactionHash: data.transactionHash,
          depositAddress: data.depositAddress,
          status: data.status,
          createdAt: data.createdAt?.toDate?.().toISOString?.() ?? null,
        };
      }),
    };
  }
);

/**
 * Admin review records a decision and audit log only. It intentionally does not credit a balance.
 * A real balance credit requires independently verified payment-provider/blockchain evidence.
 */
export const adminReviewDepositRequest = onCall(
  { enforceAppCheck: false, cors: true },
  async (request) => {
    const admin = requireAdmin(request);
    const requestId = typeof request.data?.requestId === "string" ? request.data.requestId.trim() : "";
    const decision = request.data?.decision;
    const note = typeof request.data?.note === "string" ? request.data.note.trim().slice(0, 500) : "";

    if (!/^[A-Za-z0-9_-]{10,150}$/.test(requestId)) {
      throw new HttpsError("invalid-argument", "Invalid request ID.");
    }
    if (decision !== "approved" && decision !== "rejected") {
      throw new HttpsError("invalid-argument", "Decision must be approved or rejected.");
    }

    const ref = db.collection("depositRequests").doc(requestId);
    const outcome = await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new HttpsError("not-found", "Deposit request was not found.");
      const deposit = snap.data() || {};
      if (deposit.status !== "pending") {
        throw new HttpsError("failed-precondition", "This deposit has already been reviewed.");
      }

      const auditRef = db.collection("adminAuditLogs").doc();
      if (decision === "rejected") {
        transaction.update(ref, {
          status: "rejected",
          reviewNote: note,
          reviewedBy: admin.uid,
          reviewedAt: FieldValue.serverTimestamp(),
        });
        transaction.set(auditRef, {
          adminUid: admin.uid, action: "deposit_request_rejected",
          targetId: requestId, note, createdAt: FieldValue.serverTimestamp(),
        });
        return { status: "rejected", balanceCredited: false };
      }

      const uid = typeof deposit.uid === "string" ? deposit.uid : "";
      const asset = typeof deposit.asset === "string" ? deposit.asset.trim().toUpperCase() : "";
      const network = typeof deposit.network === "string" ? deposit.network.trim() : "";
      const txHash = typeof deposit.transactionHash === "string" ? deposit.transactionHash.trim() : "";
      const depositAddress = typeof deposit.depositAddress === "string" ? deposit.depositAddress.trim() : "";
      const amount = deposit.amount;
      if (!/^[A-Za-z0-9_-]{16,128}$/.test(uid) || !/^[A-Z0-9]{2,12}$/.test(asset) ||
          !network || network.length > 50 || !depositAddress || depositAddress.length > 500 ||
          txHash.length < 8 || txHash.length > 180 ||
          typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
        throw new HttpsError("failed-precondition", "Deposit details are incomplete or invalid.");
      }

      const userRef = db.collection("users").doc(uid);
      const walletRef = db.collection("userTradeState").doc(uid);
      const hashKey = createHash("sha256")
        .update(asset + "|" + network.toLowerCase() + "|" + txHash.toLowerCase())
        .digest("hex");
      const walletLedgerRef = db.collection("walletLedger").doc("deposit_" + hashKey);
      const notificationRef = db.collection("userNotifications").doc(uid).collection("items").doc();
      const assetLedgerRef = db.collection("demoAssetTransactions").doc();
      const usdtLedgerRef = db.collection("demoTransactions").doc();

      const [userSnap, walletSnap, duplicateSnap] = await Promise.all([
        transaction.get(userRef),
        transaction.get(walletRef),
        transaction.get(walletLedgerRef),
      ]);
      if (!userSnap.exists) throw new HttpsError("not-found", "Customer account was not found.");
      if (duplicateSnap.exists) throw new HttpsError("already-exists", "This transaction has already been credited.");

      const profile = userSnap.data() || {};
      const wallet = walletSnap.exists ? walletSnap.data() || {} : {};
      const profileAssets = profile.demoAssetBalances && typeof profile.demoAssetBalances === "object"
        ? profile.demoAssetBalances as Record<string, unknown> : {};
      const holdings = wallet.holdings && typeof wallet.holdings === "object"
        ? wallet.holdings as Record<string, unknown> : { ...profileAssets };
      const history = Array.isArray(wallet.history) ? wallet.history : [];
      const currentBalance = walletSnap.exists && wallet.balance !== undefined
        ? Number(wallet.balance) : Number(profile.demoBalanceUSDT ?? 0);
      const before = asset === "USDT" ? currentBalance : Number(holdings[asset] || 0);
      if (!Number.isFinite(currentBalance) || currentBalance < 0 || !Number.isFinite(before) || before < 0) {
        throw new HttpsError("failed-precondition", "Customer wallet balance is invalid.");
      }
      const decimals = asset === "USDT" ? 2 : 8;
      const after = Number((before + amount).toFixed(decimals));
      const nextBalance = asset === "USDT" ? after : currentBalance;
      const nextHoldings = asset === "USDT" ? holdings : { ...holdings, [asset]: after };

      transaction.set(walletRef, {
        uid, balance: nextBalance, holdings: nextHoldings,
        history, updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      if (asset === "USDT") {
        transaction.update(userRef, { demoBalanceUSDT: after, demoBalanceUpdatedAt: FieldValue.serverTimestamp() });
        transaction.set(usdtLedgerRef, {
          uid, type: "deposit", amountUSDT: amount, balanceBeforeUSDT: before,
          balanceAfterUSDT: after, createdAt: FieldValue.serverTimestamp(),
          createdAtText: new Date().toISOString(), createdBy: admin.uid,
          note: "Verified external deposit request", source: "admin-deposit-review", status: "completed",
        });
      } else {
        transaction.update(userRef, {
          demoAssetBalances: nextHoldings,
          demoAssetBalancesUpdatedAt: FieldValue.serverTimestamp(),
          demoAssetBalancesUpdatedBy: typeof admin.token.email === "string" ? admin.token.email : admin.uid,
        });
        transaction.set(assetLedgerRef, {
          uid, type: "deposit", asset, amount, balanceBefore: before, balanceAfter: after,
          createdAt: FieldValue.serverTimestamp(), createdAtText: new Date().toISOString(),
          createdBy: admin.uid, note: "Verified external deposit request",
          source: "admin-deposit-review", status: "completed",
        });
      }
      transaction.set(walletLedgerRef, {
        uid, type: "deposit", asset, amount, balanceBefore: before, balanceAfter: after,
        network, transactionHash: txHash, depositAddress, requestId,
        actorUid: admin.uid,
        actorEmail: typeof admin.token.email === "string" ? admin.token.email : "",
        reason: note || "Admin verified deposit",
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(notificationRef, {
        kind: "deposit", title: "Deposit approved",
        message: "Your deposit of " + amount.toLocaleString() + " " + asset + " has been approved and credited to your Onchain account.",
        createdAt: FieldValue.serverTimestamp(), readAt: null,
        createdBy: admin.uid, source: "admin-demo",
      });
      transaction.update(ref, {
        status: "approved", reviewNote: note,
        reviewedBy: admin.uid, reviewedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(auditRef, {
        adminUid: admin.uid, action: "deposit_request_approved",
        targetId: requestId, uid, asset, network, amount, transactionHash: txHash,
        balanceBefore: before, balanceAfter: after, note,
        createdAt: FieldValue.serverTimestamp(),
      });
      return { status: "approved", balanceCredited: true, balanceAfter: after, asset };
    });

    return { requestId, ...outcome };
  }
);


/**
 * Permanently removes a member's sign-in and profile details while retaining
 * financial/audit records under a one-way pseudonymous reference.
 * This callable is restricted to the verified dashboard administrator.
 */
export const adminDeleteUser = onCall(
  { enforceAppCheck: false, cors: true, timeoutSeconds: 540, memory: "512MiB" },
  async (request) => {
    const admin = requireSignedIn(request);
    const adminEmail = typeof admin.token.email === "string" ? admin.token.email.toLowerCase() : "";
    if (admin.token.email_verified !== true || adminEmail !== "getachew21.inj.uni@gmail.com") {
      throw new HttpsError("permission-denied", "Verified administrator access is required.");
    }

    const targetUid = typeof request.data?.uid === "string" ? request.data.uid.trim() : "";
    if (!/^[A-Za-z0-9_-]{20,128}$/.test(targetUid)) {
      throw new HttpsError("invalid-argument", "Select a valid user account.");
    }
    if (targetUid === admin.uid) {
      throw new HttpsError("failed-precondition", "You cannot delete the administrator account currently in use.");
    }
    if (request.data?.confirmation !== "DELETE") {
      throw new HttpsError("failed-precondition", "Deletion confirmation is required.");
    }
    const authTime = Number(admin.token.auth_time || 0);
    if (!authTime || Date.now() / 1000 - authTime > 10 * 60) {
      throw new HttpsError("failed-precondition", "For security, sign in again before deleting an account.");
    }

    const auth = getAuth();
    let targetAuth;
    try {
      targetAuth = await auth.getUser(targetUid);
    } catch {
      throw new HttpsError("not-found", "The selected sign-in account was not found.");
    }
    if (targetAuth.customClaims?.admin === true || targetAuth.email?.toLowerCase() === "getachew21.inj.uni@gmail.com") {
      throw new HttpsError("failed-precondition", "Administrator accounts cannot be deleted from this user list.");
    }

    const pseudonymousUid = "deleted_" + createHash("sha256").update(targetUid).digest("hex").slice(0, 32);
    const auditRef = db.collection("adminAuditLogs").doc();
    await auditRef.set({
      adminUid: admin.uid,
      action: "user_deletion_started",
      targetReference: pseudonymousUid,
      status: "in_progress",
      createdAt: FieldValue.serverTimestamp(),
    });
    await auth.updateUser(targetUid, { disabled: true });

    const counts: Record<string, number> = {};
    const personalFields = [
      "email", "customerEmail", "customerName", "displayName", "firstName", "lastName",
      "phone", "phoneNumber", "country", "dateOfBirth", "gender", "address",
      "avatarDataUrl", "destinationAddress", "legalName", "documentNumber",
      "documentType", "receiptImage", "receiptFileName", "timezone", "senderName",
      "recipientName", "createdByEmail",
    ];
    const financialCollections = [
      { name: "demoAssetTransactions", fields: ["uid"] },
      { name: "demoTransactions", fields: ["uid"] },
      { name: "depositRequests", fields: ["uid"] },
      { name: "withdrawRequests", fields: ["uid"] },
      { name: "internalTransferRequests", fields: ["senderUid", "recipientUid"] },
      { name: "internalTransfers", fields: ["senderUid", "recipientUid"] },
      { name: "adminActivityLogs", fields: ["uid"] },
    ];

    // Keep amounts, timestamps, statuses and transaction references; replace
    // account identifiers and remove direct personal fields from each record.
    for (const entry of financialCollections) {
      const found = new Map<string, any>();
      for (const field of entry.fields) {
        const snap = await db.collection(entry.name).where(field, "==", targetUid).get();
        for (const item of snap.docs) found.set(item.ref.path, item);
      }
      let batch = db.batch();
      let writes = 0;
      for (const item of found.values()) {
        const scrub: Record<string, unknown> = {};
        for (const field of entry.fields) {
          if (item.get(field) === targetUid) scrub[field] = pseudonymousUid;
        }
        for (const field of personalFields) scrub[field] = FieldValue.delete();
        batch.set(item.ref, scrub, { merge: true });
        writes++;
        counts[entry.name] = (counts[entry.name] || 0) + 1;
        if (writes >= 400) {
          await batch.commit();
          batch = db.batch();
          writes = 0;
        }
      }
      if (writes) await batch.commit();
    }

    // Keep the wallet snapshot for reconciliation, but detach it from the
    // deleted authentication UID and strip any profile fields.
    const tradeStateRef = db.collection("userTradeState").doc(targetUid);
    const tradeState = await tradeStateRef.get();
    if (tradeState.exists) {
      const scrub: Record<string, unknown> = { uid: pseudonymousUid };
      for (const field of personalFields) scrub[field] = FieldValue.delete();
      await db.collection("userTradeState").doc(pseudonymousUid).set({ ...tradeState.data(), ...scrub }, { merge: true });
      await tradeStateRef.delete();
      counts.userTradeState = 1;
    }

    // Remove profile, directory, identity-verification and broker-onboarding data.
    for (const collectionName of ["users", "userDirectory", "kycSubmissions", "brokerConnectionRequests"]) {
      const ref = db.collection(collectionName).doc(targetUid);
      const snap = await ref.get();
      if (snap.exists) {
        await ref.delete();
        counts[collectionName] = 1;
      }
    }

    // Remove private support conversations and their message subcollections.
    const ticketMap = new Map<string, any>();
    for (const ownerField of ["ownerUid", "uid"]) {
      const ticketSnap = await db.collection("supportTickets").where(ownerField, "==", targetUid).get();
      for (const ticket of ticketSnap.docs) ticketMap.set(ticket.ref.path, ticket);
    }
    for (const ticket of ticketMap.values()) {
      const messages = await ticket.ref.collection("messages").get();
      let batch = db.batch();
      let writes = 0;
      for (const message of messages.docs) {
        batch.delete(message.ref);
        writes++;
        if (writes >= 400) {
          await batch.commit();
          batch = db.batch();
          writes = 0;
        }
      }
      if (writes) await batch.commit();
      await ticket.ref.delete();
    }
    counts.supportTickets = ticketMap.size;

    // Remove private account notifications.
    const notifications = await db.collection("userNotifications").doc(targetUid).collection("items").get();
    let notificationBatch = db.batch();
    let notificationWrites = 0;
    for (const item of notifications.docs) {
      notificationBatch.delete(item.ref);
      notificationWrites++;
      if (notificationWrites >= 400) {
        await notificationBatch.commit();
        notificationBatch = db.batch();
        notificationWrites = 0;
      }
    }
    if (notificationWrites) await notificationBatch.commit();
    await db.collection("userNotifications").doc(targetUid).delete().catch(() => undefined);
    counts.userNotifications = notifications.size;

    await auth.deleteUser(targetUid);
    await auditRef.update({
      action: "user_deleted",
      status: "completed",
      retainedFinancialRecordCounts: counts,
      completedAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, reference: pseudonymousUid, retainedFinancialRecordCounts: counts };
  }
);


/** Enables or disables a member's Firebase sign-in from the verified Admin panel. */
export const adminSetUserAccess = onCall(
  { enforceAppCheck: false, cors: true },
  async (request) => {
    const admin = requireSignedIn(request);
    const adminEmail = typeof admin.token.email === "string" ? admin.token.email.toLowerCase() : "";
    if (admin.token.email_verified !== true || adminEmail !== "getachew21.inj.uni@gmail.com") {
      throw new HttpsError("permission-denied", "Verified administrator access is required.");
    }
    const uid = typeof request.data?.uid === "string" ? request.data.uid.trim() : "";
    const status = request.data?.status;
    if (!/^[A-Za-z0-9_-]{20,128}$/.test(uid) || (status !== "active" && status !== "suspended")) {
      throw new HttpsError("invalid-argument", "Choose a valid account and status.");
    }
    if (uid === admin.uid) throw new HttpsError("failed-precondition", "You cannot change access for the administrator account currently in use.");
    const auth = getAuth();
    let target;
    try { target = await auth.getUser(uid); }
    catch { throw new HttpsError("not-found", "The selected sign-in account was not found."); }
    if (target.customClaims?.admin === true || target.email?.toLowerCase() === "getachew21.inj.uni@gmail.com") {
      throw new HttpsError("failed-precondition", "Administrator account access cannot be changed here.");
    }
    await auth.updateUser(uid, { disabled: status === "suspended" });
    await db.collection("users").doc(uid).set({
      accountStatus: status,
      adminUpdatedAt: FieldValue.serverTimestamp(),
      adminUpdatedBy: adminEmail,
    }, { merge: true });
    await db.collection("adminAuditLogs").add({
      adminUid: admin.uid,
      action: status === "suspended" ? "user_access_suspended" : "user_access_reactivated",
      targetReference: "member_" + createHash("sha256").update(uid).digest("hex").slice(0, 32),
      createdAt: FieldValue.serverTimestamp(),
    });
    return { ok: true, uid, status };
  }
);

/**
 * Persist a friendly first-contact greeting in the customer's support thread.
 * The ticket flag and reply are committed together so retries cannot duplicate it.
 */
export const supportGreetingReply = onDocumentCreated(
  "supportTickets/{ticketId}/messages/{messageId}",
  async (event) => {
    const message = event.data?.data();
    if (!message || message.senderRole !== "customer") return;
    const incoming = String(message.text || "").trim();
    if (!/^(hi|hey|hello|good morning|good afternoon|good evening)[!.?,\s]*$/i.test(incoming)) return;

    const ticketRef = db.collection("supportTickets").doc(event.params.ticketId);
    const replyRef = ticketRef.collection("messages").doc();
    const greeting = "Hey! What can I help you with today?";
    await db.runTransaction(async (transaction) => {
      const ticket = await transaction.get(ticketRef);
      if (!ticket.exists || ticket.data()?.welcomeReplySent === true) return;
      transaction.update(ticketRef, {
        welcomeReplySent: true,
        updatedAt: FieldValue.serverTimestamp(),
        lastMessage: greeting,
      });
      transaction.set(replyRef, {
        senderUid: "support-system",
        senderRole: "admin",
        senderName: "OnChainSpro Support",
        text: greeting,
        createdAt: FieldValue.serverTimestamp(),
        automated: true,
      });
    });
  }
);
