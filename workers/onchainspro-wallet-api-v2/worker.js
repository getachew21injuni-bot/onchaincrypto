import { createTradeEngine } from "./trade-engine.js";



// OnChainSpro trusted wallet API v2 — wallet and server-side Quick Trade API.

//

// This Worker exposes authenticated wallet reads, audited administrator USDT adjustments, and server-owned Quick Trade lifecycle.

// Conversions, transfers, deposits and withdrawals remain disabled until their

// server-side business rules and source records are migrated. Never trust client-supplied P/L.



const PROJECT_ID = "onchaincrypto-d976b";



const ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

const RESOURCE_ROOT = `projects/${PROJECT_ID}/databases/(default)/documents`;



const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;



const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";



const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {

   status,

   headers: {

      "content-type": "application/json; charset=utf-8",

      "cache-control": "no-store",

      ...headers

   }

});



const b64u = bytes => {

   let s = "";

   for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);

   return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

};



function decode64(value) {

   if (!/^[A-Za-z0-9_-]+$/.test(value)) {

      throw new Error("Malformed token.");

   }



   const s = value.replace(/-/g, "+").replace(/_/g, "/");



   return Uint8Array.from(

      atob(s + "=".repeat((4 - s.length % 4) % 4)),

      c => c.charCodeAt(0)

   );

}



const decodePart = part =>

   JSON.parse(new TextDecoder().decode(decode64(part)));



function pemDer(pem) {

   const body = String(pem || "").replace(

      /-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,

      ""

   );



   // FIX: normalize Base64 and remove trailing padding before validation.

   const normalized = body

      .replace(/\+/g, "-")

      .replace(/\//g, "_")

      .replace(/=+$/g, "");



   return decode64(normalized);

}



async function verifyUserToken(token) {

   const parts = String(token || "").split(".");



   if (parts.length !== 3) {

      throw new Error("A valid Firebase sign-in token is required.");

   }



   const head = decodePart(parts[0]);

   const claims = decodePart(parts[1]);



   if (head.alg !== "RS256" || !head.kid) {

      throw new Error("Unsupported token signature.");

   }



   const response = await fetch(JWKS_URL, {

      cf: { cacheTtl: 300 }

   });



   if (!response.ok) {

      throw new Error("Firebase token verification is temporarily unavailable.");

   }



   const keys = await response.json();



   const jwk = keys.keys?.find(

      k => k.kid === head.kid && k.alg === "RS256"

   );



   if (!jwk) {

      throw new Error("Firebase token signing key was not found.");

   }



   const key = await crypto.subtle.importKey(

      "jwk",

      jwk,

      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },

      false,

      ["verify"]

   );



   const valid = await crypto.subtle.verify(

      "RSASSA-PKCS1-v1_5",

      key,

      decode64(parts[2]),

      new TextEncoder().encode(parts[0] + "." + parts[1])

   );



   const now = Math.floor(Date.now() / 1000);



   if (

      !valid ||

      claims.iss !== ISSUER ||

      claims.aud !== PROJECT_ID ||

      typeof claims.sub !== "string" ||

      !claims.sub ||

      claims.sub.length > 128 ||

      !Number.isFinite(claims.exp) ||

      claims.exp <= now ||

      !Number.isFinite(claims.iat) ||

      claims.iat > now + 60 ||

      now - claims.iat > 3600

   ) {

      throw new Error("Firebase sign-in token is invalid or expired.");

   }



   return claims;

}



async function serviceToken(env) {

   let account;



   try {

      account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT || "");

   } catch {

      throw new Error("Worker service-account secret is invalid.");

   }



   if (

      account.project_id !== PROJECT_ID ||

      !account.client_email ||

      !account.private_key

   ) {

      throw new Error("Worker service-account configuration is invalid.");

   }



   const now = Math.floor(Date.now() / 1000);



   const header = b64u(

      new TextEncoder().encode(

         JSON.stringify({ alg: "RS256", typ: "JWT" })

      )

   );



   const payload = b64u(

      new TextEncoder().encode(

         JSON.stringify({

            iss: account.client_email,

            scope: "https://www.googleapis.com/auth/datastore",

            aud: "https://oauth2.googleapis.com/token",

            iat: now,

            exp: now + 3600

         })

      )

   );



   const unsigned = header + "." + payload;



   const key = await crypto.subtle.importKey(

      "pkcs8",

      pemDer(account.private_key),

      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },

      false,

      ["sign"]

   );



   const sig = await crypto.subtle.sign(

      "RSASSA-PKCS1-v1_5",

      key,

      new TextEncoder().encode(unsigned)

   );



   const assertion = unsigned + "." + b64u(sig);



   const response = await fetch("https://oauth2.googleapis.com/token", {

      method: "POST",

      headers: {

         "content-type": "application/x-www-form-urlencoded"

      },

      body: new URLSearchParams({

         grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",

         assertion

      })

   });



   if (!response.ok) {

      throw new Error("Google service-account authentication failed.");

   }



   const result = await response.json();



   if (!result.access_token) {

      throw new Error("Google did not issue a service token.");

   }



   return result.access_token;

}



function fromFirestore(v) {

   if (!v || typeof v !== "object") return v;



   if ("stringValue" in v) return v.stringValue;

   if ("integerValue" in v) return Number(v.integerValue);

   if ("doubleValue" in v) return v.doubleValue;

   if ("booleanValue" in v) return v.booleanValue;

   if ("timestampValue" in v) return v.timestampValue;

   if ("nullValue" in v) return null;



   if ("arrayValue" in v) {

      return (v.arrayValue.values || []).map(fromFirestore);

   }



   if ("mapValue" in v) {

      return Object.fromEntries(

         Object.entries(v.mapValue.fields || {}).map(

            ([k, x]) => [k, fromFirestore(x)]

         )

      );

   }



   return null;

}



function fieldsFromFirestore(fields) {

   return Object.fromEntries(

      Object.entries(fields || {}).map(

         ([k, v]) => [k, fromFirestore(v)]

      )

   );

}



function toFirestore(v) {

   if (v === null) return { nullValue: null };



   if (typeof v === "string") {

      return { stringValue: v };

   }



   if (typeof v === "boolean") {

      return { booleanValue: v };

   }



   if (Number.isInteger(v)) {

      return { integerValue: String(v) };

   }



   if (typeof v === "number" && Number.isFinite(v)) {

      return { doubleValue: v };

   }



   if (Array.isArray(v)) {

      return {

         arrayValue: {

            values: v.map(toFirestore)

         }

      };

   }



   if (v && typeof v === "object") {

      return {

         mapValue: {

            fields: Object.fromEntries(

               Object.entries(v).map(([k, x]) => [k, toFirestore(x)])

            )

         }

      };

   }



   throw new Error("Unsupported Firestore value.");

}



async function readWallet(token, uid) {

   const response = await fetch(

      `${ROOT}/userTradeState/${encodeURIComponent(uid)}`,

      {

         headers: {

            authorization: "Bearer " + token

         }

      }

   );



   if (response.status === 404) return null;



   if (!response.ok) {

      throw new Error("Canonical Firestore wallet read failed.");

   }



   const doc = await response.json();



   return {

      data: fieldsFromFirestore(doc.fields),

      updateTime: doc.updateTime

   };

}



async function adminAdjustment(env, token, claims, body) {

   const admins = String(env.ADMIN_EMAILS || "")

      .split(",")

      .map(x => x.trim().toLowerCase())

      .filter(Boolean);



   const email = String(claims.email || "").toLowerCase();



   if (

      !(

         claims.admin === true ||

         (

            claims.email_verified === true &&

            email &&

            admins.includes(email)

         )

      )

   ) {

      return json({ error: "Administrator access is required." }, 403);

   }



   const uid = typeof body.uid === "string" ? body.uid.trim() : "";

   const requestId = typeof body.requestId === "string"

      ? body.requestId.trim()

      : "";

   const reason = typeof body.reason === "string"

      ? body.reason.trim().slice(0, 240)

      : "";



   const delta = Number(body.deltaUSDT);



   if (

      !uid ||

      uid.length > 128 ||

      uid.includes("/") ||

      !/^[A-Za-z0-9_-]{16,100}$/.test(requestId) ||

      !reason ||

      !Number.isFinite(delta) ||

      delta === 0 ||

      Math.abs(delta) > 1000000

   ) {

      return json({

         error: "A valid UID, unique requestId, reason and non-zero USDT adjustment are required."

      }, 400);

   }



   const access = await serviceToken(env);



   const wallet = await readWallet(access, uid);



   if (!wallet || !wallet.updateTime) {

      return json({

         error: "Canonical wallet record is missing; no balance was created."

      }, 409);

   }



   const balance = Number(wallet.data?.balance);



   if (!Number.isFinite(balance) || balance < 0) {

      return json({

         error: "Canonical wallet balance is invalid."

      }, 409);

   }



   const next = Math.round((balance + delta) * 100) / 100;



   if (next < 0) {

      return json({

         error: "Insufficient USDT balance for this adjustment."

      }, 409);

   }



   const ledgerName =

      `${ROOT}/walletLedger/${encodeURIComponent(requestId)}`;



   const prior = await fetch(ledgerName, {

      headers: {

         authorization: "Bearer " + access

      }

   });



   if (prior.ok) {

      return json({

         error: "This requestId has already been processed."

      }, 409);

   }



   if (prior.status !== 404) {

      throw new Error("Could not verify transaction idempotency.");

   }



   const writes = [

      {

         update: {

            name: `${ROOT}/userTradeState/${encodeURIComponent(uid)}`,

            fields: {

               uid: toFirestore(uid),

               balance: toFirestore(next),

               holdings: toFirestore(

                  wallet.data.holdings &&

                  typeof wallet.data.holdings === "object"

                     ? wallet.data.holdings

                     : {}

               ),

               history: toFirestore(

                  Array.isArray(wallet.data.history)

                     ? wallet.data.history

                     : []

               ),

               updatedAt: {

                  timestampValue: new Date().toISOString()

               }

            }

         },

         updateMask: {

            fieldPaths: [

               "uid",

               "balance",

               "holdings",

               "history",

               "updatedAt"

            ]

         },

         currentDocument: {

            updateTime: wallet.updateTime

         }

      },

      {

         update: {

            name: ledgerName,

            fields: {

               uid: toFirestore(uid),

               type: toFirestore("admin_adjustment"),

               asset: toFirestore("USDT"),

               amount: toFirestore(delta),

               balanceBefore: toFirestore(balance),

               balanceAfter: toFirestore(next),

               reason: toFirestore(reason),

               actorUid: toFirestore(claims.sub),

               actorEmail: toFirestore(email),

               requestId: toFirestore(requestId),

               createdAt: {

                  timestampValue: new Date().toISOString()

               }

            }

         },

         currentDocument: {

            exists: false

         }

      }

   ];



   const commit = await fetch(ROOT + ":commit", {

      method: "POST",

      headers: {

         authorization: "Bearer " + access,

         "content-type": "application/json"

      },

      body: JSON.stringify({ writes })

   });



   if (commit.status === 409 || commit.status === 412) {

      return json({

         error: "Wallet changed during this request. Refresh and retry with a new requestId."

      }, 409);

   }



   if (!commit.ok) {

      throw new Error("Atomic Firestore wallet transaction failed.");

   }



   return json({

      ok: true,

      uid,

      balance: next,

      requestId,

      ledger: "walletLedger/" + requestId

   });

}





async function readFirestoreDocument(access, collectionName, id) {
   const response = await fetch(`${ROOT}/${collectionName}/${encodeURIComponent(id)}`, {
      headers: { authorization: "Bearer " + access }
   });
   if (response.status === 404) return null;
   if (!response.ok) throw new Error("Firestore record could not be read: " + collectionName);
   const document = await response.json();
   return { data: fieldsFromFirestore(document.fields), updateTime: document.updateTime };
}

async function adminWalletAdjustment(env, claims, body) {
   const admins = String(env.ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
   const email = String(claims.email || "").toLowerCase();
   if (!(claims.admin === true || (claims.email_verified === true && email && admins.includes(email)))) {
      return json({ error: "Administrator access is required." }, 403);
   }
   const uid = typeof body.uid === "string" ? body.uid.trim() : "";
   const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
   const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "";
   const asset = typeof body.asset === "string" ? body.asset.trim().toUpperCase() : "";
   const delta = Number(body.delta);
   const allowedAssets = new Set(["USDT","BTC","ETH","BNB","SOL","XRP","USDC","DOGE","TRX","TON","ADA","AVAX","SHIB","LINK","BCH","SUI","XLM","DOT","LTC","NEAR","UNI","ETC","ICP","APT","FIL","HBAR","ARB","OP","RENDER","ATOM","VET","INJ","MKR","DAI","FDUSD","PAXG","XAUT","XAU"]);
   if (!uid || uid.length > 128 || uid.includes("/") ||
       !/^[A-Za-z0-9_-]{16,100}$/.test(requestId) || !reason ||
       !allowedAssets.has(asset) || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000000000) {
      return json({ error: "A valid user, supported asset, unique request ID, reason and non-zero adjustment are required." }, 400);
   }
   const access = await serviceToken(env);
   const wallet = await readWallet(access, uid);
   if (!wallet || !wallet.updateTime) {
      return json({ error: "Canonical wallet record is missing; no balance was created." }, 409);
   }
   const walletData = wallet.data || {};
   const balance = Number(walletData.balance);
   const holdings = walletData.holdings && typeof walletData.holdings === "object" && !Array.isArray(walletData.holdings) ? walletData.holdings : {};
   const before = asset === "USDT" ? balance : Number(holdings[asset] || 0);
   if (!Number.isFinite(balance) || balance < 0 || !Number.isFinite(before) || before < 0) {
      return json({ error: "Canonical wallet balance is invalid." }, 409);
   }
   const decimals = asset === "USDT" ? 2 : 8;
   const after = Number((before + delta).toFixed(decimals));
   if (!Number.isFinite(after) || after < 0) {
      return json({ error: "Insufficient " + asset + " wallet balance for this adjustment." }, 409);
   }
   const nextBalance = asset === "USDT" ? after : balance;
   const nextHoldings = asset === "USDT" ? holdings : { ...holdings, [asset]: after };
   const ledgerResourceName = `${RESOURCE_ROOT}/walletLedger/${encodeURIComponent(requestId)}`;
   const ledgerUrl = `${ROOT}/walletLedger/${encodeURIComponent(requestId)}`;
   const prior = await fetch(ledgerUrl, { headers: { authorization: "Bearer " + access } });
   if (prior.ok) return json({ error: "This request ID has already been processed." }, 409);
   if (prior.status !== 404) throw new Error("Could not verify wallet adjustment uniqueness.");
   const now = new Date().toISOString();
   const notificationName = `${RESOURCE_ROOT}/userNotifications/${encodeURIComponent(uid)}/items/admin_${encodeURIComponent(requestId)}`;
   const writes = [
      {
         update: {
            name: `${RESOURCE_ROOT}/userTradeState/${encodeURIComponent(uid)}`,
            fields: {
               uid: toFirestore(uid), balance: toFirestore(nextBalance),
               holdings: toFirestore(nextHoldings),
               history: toFirestore(Array.isArray(walletData.history) ? walletData.history : []),
               updatedAt: { timestampValue: now }
            }
         },
         updateMask: { fieldPaths: ["uid","balance","holdings","history","updatedAt"] },
         currentDocument: { updateTime: wallet.updateTime }
      },
      {
         update: {
            name: ledgerResourceName,
            fields: {
               uid: toFirestore(uid), type: toFirestore("admin_adjustment"),
               asset: toFirestore(asset), amount: toFirestore(delta),
               balanceBefore: toFirestore(before), balanceAfter: toFirestore(after),
               reason: toFirestore(reason), actorUid: toFirestore(claims.sub),
               actorEmail: toFirestore(email), requestId: toFirestore(requestId),
               source: toFirestore("admin-server-wallet"), createdAt: { timestampValue: now }
            }
         },
         currentDocument: { exists: false }
      },
      {
         update: {
            name: notificationName,
            fields: {
               kind: toFirestore(delta > 0 ? "wallet_credit" : "wallet_adjustment"),
               title: toFirestore(delta > 0 ? "Wallet credited" : "Wallet balance adjusted"),
               message: toFirestore(delta > 0 ? Math.abs(delta).toLocaleString() + " " + asset + " successfully received." : Math.abs(delta).toLocaleString() + " " + asset + " deducted from your wallet."),
               createdAt: { timestampValue: now }, readAt: { nullValue: null },
               createdBy: toFirestore(claims.sub), source: toFirestore("admin-server-wallet")
            }
         },
         currentDocument: { exists: false }
      }
   ];
   const commit = await fetch(ROOT + ":commit", {
      method: "POST",
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ writes })
   });
   if (commit.status === 409 || commit.status === 412) {
      return json({ error: "Wallet changed during this request. Refresh and retry with a new request ID." }, 409);
   }
   if (!commit.ok) {
      let firestoreError = {};
      try { firestoreError = await commit.json(); } catch { firestoreError = {}; }
      const detail = firestoreError?.error || {};
      const safeMessage = String(detail.message || "Firestore rejected the atomic wallet write.").slice(0, 500);
      return json({
         error: "Atomic server wallet adjustment failed: " + safeMessage,
         firestoreStatus: String(detail.status || "UNKNOWN").slice(0, 80),
         httpStatus: commit.status
      }, 502);
   }
   return json({ ok: true, uid, asset, balance: nextBalance, assetBalance: after, requestId, ledger: "walletLedger/" + requestId });
}

async function submitDepositRequest(env, claims, body) {
   const uid = typeof claims.sub === "string" ? claims.sub.trim() : "";
   const asset = typeof body.asset === "string" ? body.asset.trim().toUpperCase() : "";
   const network = typeof body.network === "string" ? body.network.trim() : "";
   const amount = Number(body.amount);
   const depositAddress = typeof body.depositAddress === "string" ? body.depositAddress.trim().slice(0, 500) : "";
   const transactionHash = typeof body.transactionHash === "string" ? body.transactionHash.trim().slice(0, 180) : "";
   const receiptImage = typeof body.receiptImage === "string" ? body.receiptImage : "";
   const receiptFileName = typeof body.receiptFileName === "string" ? body.receiptFileName.trim().slice(0, 120) : "";
   if (!/^[A-Za-z0-9_-]{16,128}$/.test(uid) || !/^[A-Z0-9]{2,12}$/.test(asset) ||
       !network || network.length > 60 || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000 ||
       (transactionHash && !/^[A-Za-z0-9_-]{1,180}$/.test(transactionHash)) ||
       (receiptImage && (!receiptImage.startsWith("data:image/") || receiptImage.length > 760000))) {
      return json({ error: "Choose an asset and network and enter a valid amount. Reference and screenshot are optional." }, 400);
   }
   const access = await serviceToken(env);
   const profile = await readFirestoreDocument(access, "users", uid);
   if (!profile) return json({ error: "Customer account was not found." }, 404);
   const requestId = crypto.randomUUID().replace(/-/g, "");
   const now = new Date().toISOString();
   const name = `projects/${PROJECT_ID}/databases/(default)/documents/depositRequests/${requestId}`;
   const fields = {
      uid: toFirestore(uid),
      email: toFirestore(String(claims.email || "").slice(0, 180)),
      asset: toFirestore(asset),
      network: toFirestore(network),
      amount: toFirestore(amount),
      depositAddress: toFirestore(depositAddress),
      transactionHash: toFirestore(transactionHash),
      receiptImage: toFirestore(receiptImage),
      receiptFileName: toFirestore(receiptFileName),
      status: toFirestore("pending"),
      source: toFirestore("manual-request"),
      createdAt: { timestampValue: now },
      reviewedAt: { nullValue: null },
      reviewedBy: { nullValue: null }
   };
   const response = await fetch(ROOT + ":commit", {
      method: "POST",
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ writes: [{ update: { name, fields }, currentDocument: { exists: false } }] })
   });
   if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error("Deposit request could not be saved (HTTP " + response.status + "). " + detail.slice(0, 300));
   }
   return json({ ok: true, requestId, status: "pending", balanceCredited: false }, 201);
}

async function adminReviewDeposit(env, claims, body) {
   const email = String(claims.email || "").toLowerCase();
   if (!(claims.admin === true || (claims.email_verified === true && email === "getachew21.inj.uni@gmail.com"))) {
      return json({ error: "Administrator access is required." }, 403);
   }
   const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
   const decision = body.decision;
   const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
   if (!/^[A-Za-z0-9_-]{10,150}$/.test(requestId) || !["approved", "rejected"].includes(decision)) {
      return json({ error: "A valid deposit request and decision are required." }, 400);
   }

   const access = await serviceToken(env);
   const requestRecord = await readFirestoreDocument(access, "depositRequests", requestId);
   if (!requestRecord) return json({ error: "Deposit request was not found." }, 404);
   if (requestRecord.data.status !== "pending") {
      return json({ error: "This deposit has already been reviewed." }, 409);
   }

   const now = new Date().toISOString();
   const DOCUMENT_ROOT = `projects/${PROJECT_ID}/databases/(default)/documents`;
   const requestName = `${DOCUMENT_ROOT}/depositRequests/${encodeURIComponent(requestId)}`;
   const auditName = `${DOCUMENT_ROOT}/adminAuditLogs/deposit_${encodeURIComponent(requestId)}`;
   const requestUpdate = {
      update: {
         name: requestName,
         fields: {
            status: toFirestore(decision),
            reviewNote: toFirestore(note),
            reviewedBy: toFirestore(claims.sub),
            reviewedAt: { timestampValue: now }
         }
      },
      updateMask: { fieldPaths: ["status", "reviewNote", "reviewedBy", "reviewedAt"] },
      currentDocument: { updateTime: requestRecord.updateTime }
   };

   if (decision === "rejected") {
      const uid = typeof requestRecord.data.uid === "string" ? requestRecord.data.uid.trim() : "";
      const notificationName = uid ? `${DOCUMENT_ROOT}/userNotifications/${encodeURIComponent(uid)}/items/deposit_${encodeURIComponent(requestId)}` : "";
      const writes = [
         requestUpdate,
         {
            update: {
               name: auditName,
               fields: {
                  adminUid: toFirestore(claims.sub),
                  action: toFirestore("deposit_request_rejected"),
                  targetId: toFirestore(requestId),
                  uid: toFirestore(uid),
                  note: toFirestore(note),
                  createdAt: { timestampValue: now }
               }
            },
            currentDocument: { exists: false }
         }
      ];
      if (notificationName) writes.push({
         update: {
            name: notificationName,
            fields: {
               kind: toFirestore("deposit_rejected"),
               title: toFirestore("Deposit request rejected"),
               message: toFirestore("Your deposit request was reviewed and rejected. Please contact support if you need assistance."),
               createdAt: { timestampValue: now },
               readAt: { nullValue: null },
               createdBy: toFirestore(claims.sub),
               source: toFirestore("admin-review")
            }
         },
         currentDocument: { exists: false }
      });
      const commit = await fetch(ROOT + ":commit", {
         method: "POST",
         headers: { authorization: "Bearer " + access, "content-type": "application/json" },
         body: JSON.stringify({ writes })
      });
      if (!commit.ok) {
         const detail = await commit.text().catch(() => "");
         if (commit.status === 409 || commit.status === 412) return json({ error: "This deposit request changed while it was being reviewed. Refresh the queue and check its current status." }, 409);
         throw new Error("Firestore could not save the deposit rejection (HTTP " + commit.status + "). " + detail.slice(0, 500));
      }
      return json({ ok: true, requestId, uid, status: "rejected", balanceCredited: false, notificationCreated: Boolean(notificationName) });
   }

   const deposit = requestRecord.data || {};
   const uid = typeof deposit.uid === "string" ? deposit.uid.trim() : "";
   const asset = typeof deposit.asset === "string" ? deposit.asset.trim().toUpperCase() : "";
   const network = typeof deposit.network === "string" ? deposit.network.trim() : "";
   const txHash = typeof deposit.transactionHash === "string" ? deposit.transactionHash.trim() : "";
   const depositAddress = typeof deposit.depositAddress === "string" ? deposit.depositAddress.trim() : "";
   const amount = Number(deposit.amount);
   if (!/^[A-Za-z0-9_-]{16,128}$/.test(uid) || !/^[A-Z0-9]{2,12}$/.test(asset) ||
       !network || network.length > 60 || depositAddress.length > 500 ||
       txHash.length > 180 || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      return json({ error: "Deposit details are incomplete or invalid." }, 409);
   }

   const [profile, wallet] = await Promise.all([
      readFirestoreDocument(access, "users", uid),
      readFirestoreDocument(access, "userTradeState", uid)
   ]);
   if (!profile) return json({ error: "Customer account was not found." }, 404);

   // Use the deposit request ID as the unique ledger key; no blockchain transaction hash is required.
   const walletLedgerId = "deposit_request_" + requestId;
   const walletLedgerUrl = `${ROOT}/walletLedger/${walletLedgerId}`;
   const walletLedgerName = `${DOCUMENT_ROOT}/walletLedger/${walletLedgerId}`;
   const priorLedger = await fetch(walletLedgerUrl, { headers: { authorization: "Bearer " + access } });
   if (priorLedger.ok) return json({ error: "This deposit request has already been credited." }, 409);
   if (priorLedger.status !== 404) throw new Error("Could not verify deposit request uniqueness.");

   // A registered customer may submit a deposit before their canonical wallet
   // document has been initialized. Create that wallet atomically as part of
   // this approval instead of making the administrator manually provision it.
   const walletExists = Boolean(wallet && wallet.updateTime);
   const walletData = walletExists ? (wallet.data || {}) : {};
   const holdings = walletData.holdings && typeof walletData.holdings === "object" && !Array.isArray(walletData.holdings)
      ? walletData.holdings : {};
   const history = Array.isArray(walletData.history) ? walletData.history : [];
   const currentBalance = walletExists ? Number(walletData.balance ?? 0) : 0;
   const before = asset === "USDT" ? currentBalance : Number(holdings[asset] || 0);
   if (!Number.isFinite(currentBalance) || currentBalance < 0 || !Number.isFinite(before) || before < 0) {
      return json({ error: "Customer wallet balance is invalid." }, 409);
   }
   const decimals = asset === "USDT" ? 2 : 8;
   const after = Number((before + amount).toFixed(decimals));
   const nextBalance = asset === "USDT" ? after : currentBalance;
   const nextHoldings = asset === "USDT" ? holdings : { ...holdings, [asset]: after };
   const walletWrite = {
      update: {
         name: `${DOCUMENT_ROOT}/userTradeState/${encodeURIComponent(uid)}`,
         fields: {
            uid: toFirestore(uid), balance: toFirestore(nextBalance),
            holdings: toFirestore(nextHoldings), history: toFirestore(history),
            updatedAt: { timestampValue: now }
         }
      },
      updateMask: { fieldPaths: ["uid", "balance", "holdings", "history", "updatedAt"] },
      currentDocument: wallet?.updateTime ? { updateTime: wallet.updateTime } : { exists: false }
   };
   const ledgerFields = {
      uid: toFirestore(uid), type: toFirestore("deposit"), asset: toFirestore(asset),
      amount: toFirestore(amount), balanceBefore: toFirestore(before), balanceAfter: toFirestore(after),
      network: toFirestore(network), transactionHash: toFirestore(txHash),
      depositAddress: toFirestore(depositAddress), requestId: toFirestore(requestId),
      actorUid: toFirestore(claims.sub), actorEmail: toFirestore(email),
      reason: toFirestore(note || "Administrator approved manual deposit request"),
      createdAt: { timestampValue: now }
   };
   const writes = [
      walletWrite,
      requestUpdate,
      {
         update: { name: walletLedgerName, fields: ledgerFields },
         currentDocument: { exists: false }
      },
      {
         update: {
            name: `${DOCUMENT_ROOT}/${asset === "USDT" ? "demoTransactions" : "demoAssetTransactions"}/deposit_${encodeURIComponent(requestId)}`,
            fields: asset === "USDT" ? {
               uid: toFirestore(uid), type: toFirestore("deposit"), amountUSDT: toFirestore(amount),
               balanceBeforeUSDT: toFirestore(before), balanceAfterUSDT: toFirestore(after),
               createdAt: { timestampValue: now }, createdAtText: toFirestore(now),
               createdBy: toFirestore(claims.sub), note: toFirestore("Manual deposit request approved by administrator"),
               source: toFirestore("admin-server-deposit"), status: toFirestore("completed")
            } : {
               uid: toFirestore(uid), type: toFirestore("deposit"), asset: toFirestore(asset),
               amount: toFirestore(amount), balanceBefore: toFirestore(before), balanceAfter: toFirestore(after),
               createdAt: { timestampValue: now }, createdAtText: toFirestore(now),
               createdBy: toFirestore(claims.sub), note: toFirestore("Manual deposit request approved by administrator"),
               source: toFirestore("admin-demo"), status: toFirestore("completed")
            }
         },
         currentDocument: { exists: false }
      },
      {
         update: {
            name: `${DOCUMENT_ROOT}/userNotifications/${encodeURIComponent(uid)}/items/deposit_${encodeURIComponent(requestId)}`,
            fields: {
               kind: toFirestore("deposit"), title: toFirestore("Deposit approved"),
               message: toFirestore("Your deposit of " + amount.toLocaleString() + " " + asset + " has been approved and credited to your Onchain account."),
               createdAt: { timestampValue: now }, readAt: { nullValue: null },
               createdBy: toFirestore(claims.sub), source: toFirestore("admin-review")
            }
         },
         currentDocument: { exists: false }
      },
      {
         update: {
            name: auditName,
            fields: {
               adminUid: toFirestore(claims.sub), action: toFirestore("deposit_request_approved"),
               targetId: toFirestore(requestId), uid: toFirestore(uid), asset: toFirestore(asset),
               network: toFirestore(network), amount: toFirestore(amount),
               transactionHash: toFirestore(txHash), balanceBefore: toFirestore(before),
               balanceAfter: toFirestore(after), note: toFirestore(note),
               createdAt: { timestampValue: now }
            }
         },
         currentDocument: { exists: false }
      }
   ];
   const commit = await fetch(ROOT + ":commit", {
      method: "POST",
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ writes })
   });
   if (commit.status === 409 || commit.status === 412) {
      return json({ error: "Wallet or deposit request changed during review. Refresh before retrying." }, 409);
   }
   if (!commit.ok) throw new Error("Atomic deposit approval failed in Firestore.");
   return json({ ok: true, requestId, uid, asset, status: "approved", balanceCredited: true, balanceAfter: after });
}

async function adminResetWallets(env, claims, body) {
  const admins = String(env.ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const email = String(claims.email || "").toLowerCase();
  if (!(claims.admin === true || (claims.email_verified === true && email && admins.includes(email)))) return json({ error: "Administrator access is required." }, 403);
  const uids = Array.isArray(body.uids) ? [...new Set(body.uids)] : [];
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "";
  const batchId = typeof body.batchId === "string" ? body.batchId.trim() : "";
  if (!uids.length || uids.length > 100 || uids.some(uid => typeof uid !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(uid)) || !reason || !/^[A-Za-z0-9_-]{16,80}$/.test(batchId)) {
    return json({ error: "Select 1–100 valid users and provide a reason and unique batch ID." }, 400);
  }
  const access = await serviceToken(env);
  const wallets = await Promise.all(uids.map(async uid => ({ uid, wallet: await readWallet(access, uid) })));
  const missing = wallets.filter(x => !x.wallet || !x.wallet.updateTime).map(x => x.uid);
  if (missing.length) return json({ error: "No wallet was changed. Canonical wallet records are missing for: " + missing.join(", ") }, 409);
  const now = new Date().toISOString(), writes = [];
  for (const { uid, wallet } of wallets) {
    const data = wallet.data || {};
    const beforeBalance = Number(data.balance);
    const beforeHoldings = data.holdings && typeof data.holdings === "object" && !Array.isArray(data.holdings) ? data.holdings : {};
    if (!Number.isFinite(beforeBalance) || beforeBalance < 0 || Object.values(beforeHoldings).some(value => !Number.isFinite(Number(value)) || Number(value) < 0)) {
      return json({ error: "No wallet was changed. A selected wallet contains invalid balance data: " + uid }, 409);
    }
    const afterHoldings = Object.fromEntries(Object.keys(beforeHoldings).map(asset => [asset, 0]));
    const ledgerId = "reset_" + batchId + "_" + uid;
    writes.push({
      update: { name: `${ROOT}/userTradeState/${encodeURIComponent(uid)}`, fields: {
        uid: toFirestore(uid), balance: toFirestore(0), holdings: toFirestore(afterHoldings), updatedAt: { timestampValue: now }
      }},
      updateMask: { fieldPaths: ["uid", "balance", "holdings", "updatedAt"] },
      currentDocument: { updateTime: wallet.updateTime }
    });
    writes.push({
      update: { name: `${ROOT}/walletLedger/${encodeURIComponent(ledgerId)}`, fields: {
        uid: toFirestore(uid), type: toFirestore("admin_wallet_reset"), asset: toFirestore("ALL"),
        amount: toFirestore(0), balanceBefore: toFirestore(beforeBalance), balanceAfter: toFirestore(0),
        holdingsBefore: toFirestore(beforeHoldings), holdingsAfter: toFirestore(afterHoldings),
        reason: toFirestore(reason), batchId: toFirestore(batchId), actorUid: toFirestore(claims.sub),
        actorEmail: toFirestore(email), createdAt: { timestampValue: now }
      }},
      currentDocument: { exists: false }
    });
  }
  const commit = await fetch(ROOT + ":commit", { method: "POST", headers: { authorization: "Bearer " + access, "content-type": "application/json" }, body: JSON.stringify({ writes }) });
  if (commit.status === 409 || commit.status === 412) return json({ error: "A selected wallet changed during confirmation. No wallets were reset; refresh and try again." }, 409);
  if (!commit.ok) throw new Error("Atomic multi-user wallet reset failed; Firestore did not confirm the batch.");
  return json({ ok: true, resetCount: uids.length, uids, batchId, audit: "walletLedger" });
}


async function adminAccountHistory(env, claims, uid) {
  const admins = String(env.ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const email = String(claims.email || "").toLowerCase();
  if (!(claims.admin === true || (claims.email_verified === true && email && admins.includes(email)))) return json({ error: "Administrator access is required." }, 403);
  if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(uid)) return json({ error: "A valid target user ID is required." }, 400);
  const access = await serviceToken(env);
  const [profileRecord, walletRecord] = await Promise.all([
    readFirestoreDocument(access, "users", uid), readFirestoreDocument(access, "userTradeState", uid)
  ]);
  if (!profileRecord && !walletRecord) return json({ error: "The selected user account was not found." }, 404);
  const profile = profileRecord?.data || {}, wallet = walletRecord?.data || {};
  async function queryBy(collectionId, fieldPath, value, limitCount = 150) {
    const response = await fetch(ROOT + ":runQuery", {
      method: "POST", headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], where: { fieldFilter: { field: { fieldPath }, op: "EQUAL", value: toFirestore(value) } }, limit: limitCount } })
    });
    if (!response.ok) throw new Error("Account history read failed: " + collectionId);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : []).filter(x => x.document).map(x => ({ id: x.document.name.split("/").pop(), ...(fieldsFromFirestore(x.document.fields) || {}) }));
  }
  const jobs = [
    ["walletLedger","uid",uid,"Server wallet ledger"],["demoTransactions","uid",uid,"Profile USDT ledger"],
    ["demoAssetTransactions","uid",uid,"Profile asset ledger"],["tradeLedger","uid",uid,"Completed trade ledger"],
    ["activeTrades","uid",uid,"Trade activity"],["depositRequests","uid",uid,"Deposit request queue"],
    ["withdrawalRequests","uid",uid,"Withdrawal request queue"],["userActivityEvents","uid",uid,"User activity event"],
    ["internalTransfers","senderUid",uid,"Internal transfer sent"],["internalTransfers","recipientUid",uid,"Internal transfer received"]
  ];
  const results = await Promise.all(jobs.map(async ([collectionId, field, value, label]) => {
    try { return (await queryBy(collectionId,field,value)).map(row => ({
      ...row, sourceLabel:label,
      type:collectionId==="internalTransfers"?(field==="senderUid"?"transfer_sent":"transfer_received"):(row.type||row.kind||collectionId),
      time:row.createdAt||row.completedAt||row.startedAt||row.time||null
    })); } catch { return []; }
  }));
  const walletHistory=(Array.isArray(wallet.history)?wallet.history:[]).map((item,index)=>({
    ...item,id:item.id||"wallet-history-"+index,uid,
    sourceLabel:item.kind==="conversion"||item.type==="convert"?"Trading wallet conversion":
      (item.kind==="buy-hold"||item.source==="onchain-portfolio"?"Buy & Hold history":"Trading wallet history"),
    time:item.time||item.createdAt||null
  }));
  const combined=[...results.flat(),...walletHistory],seen=new Set();
  const history=combined.filter(item=>{
    if(item.uid&&item.uid!==uid)return false;
    const key=(item.sourceLabel||"")+"|"+(item.id||"")+"|"+(item.requestId||item.tradeId||item.transferRequestId||"");
    if(seen.has(key))return false;seen.add(key);return true;
  }).sort((a,b)=>Date.parse(b.time||0)-Date.parse(a.time||0)).slice(0,1000);
  return json({ok:true,uid,profile:{
    displayName:profile.displayName||"",firstName:profile.firstName||"",lastName:profile.lastName||"",email:profile.email||"",
    demoBalanceUSDT:Number.isFinite(Number(profile.demoBalanceUSDT))?Number(profile.demoBalanceUSDT):null,
    demoAssetBalances:profile.demoAssetBalances&&typeof profile.demoAssetBalances==="object"?profile.demoAssetBalances:{}
  },canonicalWallet:{
    balance:Number.isFinite(Number(wallet.balance))?Number(wallet.balance):null,
    holdings:wallet.holdings&&typeof wallet.holdings==="object"?wallet.holdings:{},updatedAt:wallet.updatedAt||null
  },history,asOf:new Date().toISOString()},200);
}

async function adminTradeMonitor(env, claims) {
  const admins = String(env.ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const email = String(claims.email || "").toLowerCase();
  if (!(claims.admin === true || (claims.email_verified === true && email && admins.includes(email)))) {
    return json({ error: "Administrator access is required." }, 403);
  }
  const access = await serviceToken(env);
  async function list(collectionId, field, limitCount) {
    const response = await fetch(ROOT + ":runQuery", {
      method: "POST",
      headers: { authorization: "Bearer " + access, "content-type": "application/json" },
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId }],
        orderBy: [{ field: { fieldPath: field }, direction: "DESCENDING" }],
        limit: limitCount
      } })
    });
    if (!response.ok) throw new Error("Administrator trade records could not be read from Firestore (" + collectionId + ").");
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : []).filter(x => x.document).map(x => ({
      id: x.document.name.split("/").pop(),
      ...(fieldsFromFirestore(x.document.fields) || {})
    }));
  }
  const [activeTrades, recentTrades, walletStates] = await Promise.all([
    list("activeTrades", "startedAt", 500),
    list("tradeLedger", "completedAt", 500),
    list("userTradeState", "updatedAt", 500)
  ]);
  // Buy & Hold orders are recorded in each account wallet history.
  const walletHistory = walletStates.flatMap(wallet => (Array.isArray(wallet.history) ? wallet.history : []).map(item => ({ ...item, uid: wallet.id })));
  const holdTrades = walletHistory.filter(item => item.kind === "buy-hold" || item.source === "onchain-portfolio").sort((a,b) => Date.parse(b.time || 0) - Date.parse(a.time || 0)).slice(0,1000);
  const conversionTrades = walletHistory.filter(item => item.kind === "conversion" || item.type === "convert").sort((a,b) => Date.parse(b.time || 0) - Date.parse(a.time || 0)).slice(0,1000);
  const holdingsByUser = walletStates.flatMap(wallet => Object.entries(wallet.holdings && typeof wallet.holdings === "object" ? wallet.holdings : {}).filter(([asset,quantity]) => asset !== "USDT" && Number.isFinite(Number(quantity)) && Number(quantity) > 0).map(([asset,quantity]) => ({ uid: wallet.id, asset, quantity: Number(quantity), updatedAt: wallet.updatedAt || null })));
  return json({
    activeTrades: activeTrades.filter(x => x.status === "active"),
    recentTrades,
    holdTrades,
    conversionTrades,
    holdingsByUser,
    activeCount: activeTrades.filter(x => x.status === "active").length,
    completedCount: recentTrades.length,
    holdTradeCount: holdTrades.length,
    holdingCount: holdingsByUser.length,
    asOf: new Date().toISOString()
  }, 200);
}

export default {

   async fetch(request, env) {

      const origin = request.headers.get("Origin") || "";



      const configuredOrigins = String(env.ALLOWED_ORIGINS || "")
         .split(",").map(x => x.trim()).filter(Boolean);
      const trustedOrigins = new Set([
         ...configuredOrigins,
         "https://onchainspro.com",
         "https://www.onchainspro.com",
         "https://onchaincrypto-d976b.web.app",
         "https://onchaincrypto-d976b.firebaseapp.com"
      ]);
      const originAllowed = !origin || trustedOrigins.has(origin);
      const cors = origin && originAllowed ? {
         "access-control-allow-origin": origin,
         "access-control-allow-methods": "GET, POST, OPTIONS",
         "access-control-allow-headers": "Authorization, Content-Type",
         "access-control-max-age": "600",
         "access-control-expose-headers": "Content-Type",
         "vary": "Origin"
      } : {};

      if (!originAllowed) {
         return json({ error: "This website origin is not authorized to use the wallet API.", origin }, 403, { vary: "Origin" });
      }

      if (request.method === "OPTIONS") {

         return new Response(null, {

            status: 204,

            headers: cors

         });

      }



      if (

         new URL(request.url).pathname === "/health" &&

         request.method === "GET"

      ) {

         return json(

            { ok: true, mode: "wallet-api-v2-server-trades" },

            200,

            cors

         );

      }



      try {

         const auth = request.headers.get("Authorization") || "";



         if (!auth.startsWith("Bearer ")) {

            return json(

               { error: "Firebase sign-in token is required." },

               401,

               cors

            );

         }



         const claims = await verifyUserToken(auth.slice(7));



         const url = new URL(request.url);

      const trades = createTradeEngine({
        ROOT,
        serviceToken: () => serviceToken(env),
        toFirestore,
        fieldsFromFirestore
      });


      if (url.pathname === "/v1/deposits" && request.method === "POST") {
        const result = await submitDepositRequest(env, claims, await request.json());
        const headers = new Headers(result.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(result.body, { status: result.status, headers });
      }

      if (url.pathname === "/v1/admin/review-deposit" && request.method === "POST") {
        const result = await adminReviewDeposit(env, claims, await request.json());
        const headers = new Headers(result.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(result.body, { status: result.status, headers });
      }

      if (url.pathname === "/v1/admin/reset-wallets" && request.method === "POST") {
        const result = await adminResetWallets(env, claims, await request.json());
        const headers = new Headers(result.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(result.body, { status: result.status, headers });
      }

      if (url.pathname === "/v1/admin/account-history" && request.method === "GET") {
        const result = await adminAccountHistory(env, claims, url.searchParams.get("uid") || "");
        const headers = new Headers(result.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(result.body, { status: result.status, headers });
      }

      if (url.pathname === "/v1/admin/trades" && request.method === "GET") {
        const result = await adminTradeMonitor(env, claims);
        const headers = new Headers(result.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(result.body, { status: result.status, headers });
      }

      if (url.pathname === "/v1/trades" && request.method === "POST") {
        const result = await trades.create(claims.sub, await request.json());
        return json(result, 201, cors);
      }

      if (url.pathname === "/v1/trades" && request.method === "GET") {
        return json(await trades.list(claims.sub), 200, cors);
      }



         if (

            url.pathname === "/v1/wallet" &&

            request.method === "GET"

         ) {

            const access = await serviceToken(env);



            const wallet = await readWallet(access, claims.sub);



            if (!wallet) {

               return json({

                  error: "Canonical wallet record is missing; no balance was created."

               }, 404, cors);

            }



            return json({

               uid: claims.sub,

               wallet: wallet.data,

               updateTime: wallet.updateTime

            }, 200, cors);

         }



         if (url.pathname === "/v1/admin/adjust-wallet" && request.method === "POST") {
            const result = await adminWalletAdjustment(env, claims, await request.json());
            const headers = new Headers(result.headers);
            for (const [k, v] of Object.entries(cors)) headers.set(k, v);
            return new Response(result.body, { status: result.status, headers });
         }

         if (

            url.pathname === "/v1/admin/adjust-usdt" &&

            request.method === "POST"

         ) {

            const result = await adminAdjustment(

               env,

               null,

               claims,

               await request.json()

            );



            const headers = new Headers(result.headers);



            for (const [k, v] of Object.entries(cors)) {

               headers.set(k, v);

            }



            return new Response(result.body, {

               status: result.status,

               headers

            });

         }



         return json({

            error: "Route not found or not enabled in this migration stage."

         }, 404, cors);



      } catch (error) {

         return json({

            error: error?.message || "Wallet API request failed."

         }, 400, cors);

      }
  },
  async scheduled(event, env, ctx) {
    const trades = createTradeEngine({
      ROOT,
      serviceToken: () => serviceToken(env),
      toFirestore,
      fieldsFromFirestore
    });
    ctx.waitUntil(trades.settleDue());
  }
};
