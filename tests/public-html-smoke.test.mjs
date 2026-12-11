import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { Script } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";

const html = await readFile("public/index.html", "utf8");
const legacyEntry = await readFile("index.html", "utf8");
const supportChat = await readFile("public/support-chat.js", "utf8");
const supportPage = await readFile("public/support-page.js", "utf8");
const admin = await readFile("public/admin.html", "utf8");
const serverTrades = await readFile("public/server-trades.js", "utf8");
const tradeEngine = await readFile("workers/onchainspro-wallet-api-v2/trade-engine.js", "utf8");
const tradeWorker = await readFile("workers/onchainspro-wallet-api-v2/worker.js", "utf8");
const userAccountHistory = await readFile("public/user-account-history.js", "utf8");


test("Admin user details show each customer's completed trading profit and loss", () => {
  const accountHistoryModule = userAccountHistory.replace(/^import.*$/gm, "");
  assert.doesNotThrow(() => new Script(accountHistoryModule, { filename: "public/user-account-history.js" }));
  assert.ok(admin.includes("await import('./user-account-history.js')"), "Admin user details must load the account-history module when opened");
  assert.ok(userAccountHistory.includes('getAll("tradeLedger","uid",uid)'), "The selected user's server trade ledger must be read");
  assert.ok(userAccountHistory.includes("Total trading profit") && userAccountHistory.includes("Total trading losses") && userAccountHistory.includes("Net earnings"), "Admin must display gross profit, gross loss and net earnings");
  assert.ok(userAccountHistory.includes("completedEarnings"), "Only completed trades with recorded P/L are included");
  assert.ok(userAccountHistory.includes("This report is read-only"), "The earnings view must not modify customer funds");
});

test("Admin activity records signed-in page views, button clicks, and every restored Quick Trade result once", () => {
  assert.ok(html.includes('id="oc-complete-user-activity-tracking"'), "Expected one delegated user activity tracker");
  assert.ok(html.includes('window.ocRecordActivity?.("page_view"'), "Authenticated page navigation must be recorded");
  assert.ok(html.includes('window.ocRecordActivity?.("button_click"'), "Authenticated button clicks must be recorded");
  assert.ok(html.includes('"button_click"'), "Firestore activity sync must accept button-click events");
  assert.ok(admin.includes('<option value="button_click">Button clicks</option>'), "Admin must be able to filter button clicks");
  assert.ok(serverTrades.includes('if (completedActivityId && !activityCompletedTradeIds.has(completedActivityId))'), "Restored completed trades must be logged even if this browser did not observe the running state");
  assert.ok(serverTrades.includes('"quick-trade-completed-" + completedActivityId'), "Trade completion events must use a stable event key to avoid duplicate records across reloads");
});


test("Admin support inbox puts the newest conversation first and displays activity times", async () => {
  const supportAdmin = await readFile("public/support-admin.js", "utf8");
  assert.ok(supportAdmin.includes("timestampMillis(b.updatedAt||b.createdAt)-timestampMillis(a.updatedAt||a.createdAt)"), "Conversations must sort by latest activity, newest first");
  assert.ok(supportAdmin.includes("Last activity: "), "Each conversation must display its latest activity time");
  assert.ok(supportAdmin.includes("formatInboxTime(m.createdAt)"), "Each message must display its sent time");
  assert.ok(supportAdmin.includes('onSnapshot(query(collection(db,"supportTickets"),limit(100))'), "The inbox must update live when a new message arrives");
});

test("Admin KYC identity documents open in the in-platform full-screen viewer", () => {
  assert.ok(admin.includes("imageViewer.className='oc-kyc-image-viewer'"), "KYC details must include an in-platform document viewer");
  assert.ok(admin.includes('data-kyc-image-index="'), "Both submitted ID images must open from their own preview controls");
  assert.ok(admin.includes("viewerImage.src=item.url"), "The selected private Firestore image must be displayed in the viewer");
  assert.ok(admin.includes("imageViewer.hidden=false"), "Opening a KYC image must reveal the in-page viewer");
  assert.ok(admin.includes("viewerClose.addEventListener('click',hideKycImage)"), "The full-screen KYC image must have an in-platform close control");
  assert.ok(admin.includes("event.target===imageViewer)hideKycImage()"), "Clicking outside the KYC image must close its viewer");
  assert.ok(admin.includes("event.key==='Escape'&&!imageViewer.hidden"), "Escape must close the KYC image viewer");
  assert.ok(!admin.includes('target="_blank" rel="noopener noreferrer">Open document'), "KYC documents must not open a separate browser tab");
});

test("Admin deposit receipts open in the in-page viewer", () => {
  assert.ok(admin.includes('class="oc-receipt-open"'), "Receipt preview must use an in-page viewer trigger");
  assert.ok(!admin.includes('target="_blank" rel="noopener noreferrer" title="Open full payment screenshot"'), "Receipt clicks must not open a separate browser tab");
  assert.ok(admin.includes('id="ocReceiptViewer"'), "The admin receipt viewer dialog must exist");
  assert.ok(admin.includes("event.key==='Escape'&&!modal.hidden"), "Escape must close the receipt viewer");
  assert.ok(admin.includes("if(event.target===modal)hide()"), "Clicking the viewer backdrop must close it");
});

test("Admin Trades view uses the secure administrator-only Worker endpoint and shows live status and P/L", () => {
  assert.ok(tradeWorker.includes("async function adminTradeMonitor(env, claims)"), "Worker must expose an administrator-only trade monitor");
  assert.ok(tradeWorker.includes('url.pathname === "/v1/admin/trades"'), "Worker must expose the Admin trade read route");
  assert.ok(tradeWorker.includes('admins.includes(email)'), "Worker must independently authorize the configured admin email");
  assert.ok(admin.includes("window.adminGetTrades=async function"), "Admin Trades view must load live server trade data");
  assert.ok(admin.includes("NOT TRADING") && admin.includes("TRADING"), "Admin must see whether each registered user has an active trade");
  assert.ok(admin.includes("Profit / Loss") && admin.includes("Active trades now"), "Admin must see active trades and completed profit/loss results");
  assert.ok(tradeWorker.includes('list("userTradeState", "updatedAt", 500)'), "Admin Worker must read canonical wallet snapshots for Buy & Hold visibility");
  assert.ok(tradeWorker.includes('item.kind === "buy-hold"'), "Admin Worker must identify Buy & Hold history entries");
  assert.ok(admin.includes("Buy & Hold order history") && admin.includes("Current coin holdings"), "Admin must display Buy & Hold orders and current holdings");
  assert.ok(tradeWorker.includes('item.kind === "conversion"'), "Admin Worker must identify conversion history entries");
  assert.ok(admin.includes("Conversion history (latest 1,000)"), "Admin must display conversion history");
  assert.ok(html.includes("kind:'conversion'") && html.includes("state.history.unshift(item)"), "Conversion history must be persisted with the cloud wallet state");
});

test("confirmed email login routes to Home once Firebase returns a credential", () => {
  const emailStart = html.indexOf('document.getElementById("signInForm").addEventListener("submit"');
  const emailEnd = html.indexOf('document.getElementById("resetPasswordBtn").addEventListener("click"', emailStart);
  assert.ok(emailStart >= 0 && emailEnd > emailStart, "Expected the email sign-in handler");
  const emailHandler = html.slice(emailStart, emailEnd);
  assert.ok(emailHandler.includes("const credential = await signInWithEmailAndPassword(auth, email, password);"), "Firebase must confirm the credentials first");
  assert.ok(emailHandler.includes("window.onchaincryptoCurrentUser = signedInUser;"), "The confirmed user must be shared with the page router");
  assert.ok(emailHandler.includes("openHomeAfterAuth();"), "A successful email login must route to Home immediately");
  assert.ok(html.includes("if (user) { openHomeAfterAuth(); }"), "The central observer must remain the session-restoration fallback");
  const authRouterStart = html.indexOf("async function openHomeAfterAuth()");
  const authRouter = html.slice(authRouterStart, authRouterStart + 2400);
  assert.ok(authRouter.includes("Support is an explicit user destination, never an automatic post-login or restored-hash destination."), "Support must not be opened automatically after login or session restoration");
  assert.match(authRouter, /const routeNames = new Set\(\[[^\]]*\]\);/, "The auth router must retain its explicit destination allowlist");
  assert.ok(!authRouter.match(/const routeNames = new Set\(\[[^\]]*"support"/), "Support must be excluded from automatic auth destinations");
  assert.ok(!html.includes('id="oc-logout-independent-click-fallback"'), "Do not add a second logout click handler");
});
test("legacy GitHub Pages entry redirects to the Firebase production site", () => {
  assert.ok(legacyEntry.includes('https://onchaincrypto-d976b.firebaseapp.com/'), "Legacy Pages entry must redirect to Firebase Hosting");
  assert.ok(legacyEntry.includes("window.location.replace("), "Legacy Pages entry must perform a browser redirect");
  assert.ok(!legacyEntry.includes("firebase deploy"), "Legacy Pages entry must not deploy or initialize a second application");
});

test("all inline classic JavaScript parses", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const failures = [];
  let checked = 0;
  for (let index = 0; index < scripts.length; index += 1) {
    const [, attributes, source] = scripts[index];
    if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
    const type = (attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || "text/javascript";
    if (!/^(text\/javascript|application\/javascript|text\/ecmascript|application\/ecmascript)$/i.test(type)) continue;
    checked += 1;
    const id = (attributes.match(/\bid\s*=\s*["']([^"']+)/i) || [])[1] || "inline-" + (index + 1);
    try {
      new Script(source, { filename: "public/index.html#" + id });
    } catch (error) {
      failures.push(id + ": " + error.stack);
    }
  }
  assert.ok(checked > 0, "Expected inline JavaScript to be checked");
  assert.deepEqual(failures, [], failures.join("\n"));
});

test("HTML element IDs are unique", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  const seen = new Set();
  const duplicates = new Set();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  assert.deepEqual([...duplicates], [], "Duplicate IDs: " + [...duplicates].join(", "));
});

test("market, trade summary, and withdrawal validation elements are present", () => {
  for (const id of ["marketRows", "priceChart", "timedTradeChart", "timedResultBoard", "timedBoardClose", "withdrawNetwork", "withdrawAddressCheck"]) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), "Missing required element: " + id);
  }
  assert.ok(html.includes('id="timedBoardPnlChart"'), "The completed-trade profit graph must be present");
  assert.ok(html.includes("function drawTimedPnlGraph("), "The completed-trade profit graph renderer must exist");
  assert.ok(serverTrades.includes('"timedBoardPnlChart"'), "Server-confirmed settlement must draw the completed-trade graph");
  assert.ok(serverTrades.includes("ocDismissedTradeResult"), "Closing a result must keep it dismissed after refresh");
  assert.ok(html.includes("data-api.binance.vision/api/v3/klines"), "Expected an independent chart-history fallback");
  assert.ok(html.includes("networksByAsset"), "Expected asset-specific withdrawal network rules");
});

test("home quick actions remain visible without an auto-hide controller", () => {
  const start = html.indexOf('id="page-home"');
  const end = html.indexOf('id="page-markets"', start);
  assert.ok(start >= 0 && end > start, "Expected home and market page sections");
  const home = html.slice(start, end);
  const actions = [...home.matchAll(/class="quick-action(?:\s+[^"]*)?"/g)];
  assert.equal(actions.length, 9, "Expected nine Home actions");
  assert.ok(html.includes('html body #page-home .quick-action-grid > button.quick-action:not(.oc-copy-trading-auth-only){display:flex!important;visibility:visible!important;opacity:1!important}'), "Home shortcuts must remain visible regardless of Home panel wrappers");
  assert.ok(html.includes('html body #page-home .quick-action-grid.oc-collapsed > button.quick-action:nth-child(n+5):not(.oc-copy-trading-auth-only){display:flex!important;visibility:visible!important;opacity:1!important}'), "Home shortcuts must remain visible even if the legacy collapsed class remains, while preserving the Copy Trading sign-in restriction");
  assert.ok(!html.includes('id="oc-quick-actions-more-script"'), "The automatic Home shortcut hiding script must be removed");
  assert.ok(!html.includes('id="oc-quick-actions-more-style"'), "The automatic Home shortcut hiding style must be removed");
  assert.ok(!html.includes('oc-quick-action-hidden'), "Home shortcuts must not receive the hidden state");
});
test("install-button observer cannot loop across the login page", () => {
  assert.ok(html.includes("if(button.hidden!==shouldHide)button.hidden=shouldHide;"), "Install button visibility must only change when needed");
  assert.ok(html.includes("observer.observe(homePage,{attributes:true,attributeFilter:['class']})"), "Observe only Home visibility changes");
  assert.ok(!html.includes("observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','style','hidden']})"), "Do not observe every descendant style/hidden mutation");
});

test("wallet forms allow manual deposit requests without blockchain proof or configured addresses", () => {
  assert.ok(html.includes('for="depositNetwork">Select network</label>'));
  assert.ok(html.includes('for="withdrawNetwork">Select network</label>'));
  assert.ok(html.includes('const fallback=["Bitcoin","Ethereum","TRC20","ERC20","BEP20","Solana"'));
  assert.ok(html.includes("Transaction reference (optional)"));
  assert.ok(html.includes("Payment screenshot (optional)"));
  assert.ok(html.includes("A transaction hash, screenshot, and configured receiving address are optional."));
  assert.ok(html.includes("manual request available"));
});


test("public copy uses neutral Quick Trade wording and keeps transaction disclosures", () => {
  const lower = html.toLowerCase();
  for (const phrase of [
    "demo usdt balances only",
    "demo-trade outcome",
    "simulated environment",
    "simulated balances",
    "demo wallet balance",
    "deposits unavailable",
    "real orders stay unavailable",
    "copy execution is not available yet",
  ]) {
    assert.ok(!lower.includes(phrase), "Legacy public wording remains: " + phrase);
  }
  assert.ok(html.includes("Quick Trade calculates outcomes from public market prices"));
  assert.ok(html.includes("it does not place external exchange orders"));
  assert.ok(html.includes("No receiving address configured"));
  assert.ok(html.includes("You can still submit a manual deposit request without a configured address."));
});

test("OnChainSpro uses one authoritative auth observer for login state and route access", () => {
  assert.ok(html.includes("window.ocAuthReady = new Promise(resolve => { resolveOcAuthReady = resolve; });"), "The main auth observer must publish the initial auth-ready promise");
  assert.ok(html.includes("resolveOcAuthReady(user);"), "The main auth observer must resolve the shared auth-ready promise");
  assert.ok(!html.includes("onAuthStateChanged(auth, user => finish(user)"), "Do not create a second one-shot auth observer");
  assert.ok(!html.includes("window.ocForceSignInScreen"), "Do not retain a separate force-login controller");
  assert.ok(!html.includes("A signed-out visitor must always land on the actual sign-in form"), "Do not retain the duplicate click/pageshow login guard");
  assert.ok(html.includes("browserLocalPersistence, browserSessionPersistence"), "Support both local and session persistence");
  assert.ok(html.includes("trying session persistence"), "Fall back to session persistence when local storage is blocked");
  assert.ok(html.includes("const guest=window.ocLoggedOut===true&&!authenticatedUser;"), "The central router must enforce the private-page sign-in rule");
});

test("Support opens as a compact closable BIBYT-style dialog", () => {
  assert.ok(html.includes('id="oc-support-dialog"') && html.includes('role="dialog" aria-modal="true"'), "Support content must be contained in an accessible dialog");
  assert.ok(html.includes('id="oc-support-dialog-close"'), "Support dialog must show a visible close control");
  assert.ok(html.includes('if(page==="support" && currentName && currentName!=="support") window.__ocSupportReturnPage=currentName;'), "Opening Support must remember the page to return to");
  assert.ok(supportPage.includes("#page-support:not(.hidden){position:fixed!important;inset:0!important") && supportPage.includes("#page-support:not(.hidden)>.oc-support-dialog{display:block!important;position:relative"), "Support must render as a centered overlay dialog instead of a full page");
  assert.ok(supportPage.includes("max-height:min(86dvh,820px)"), "Desktop Support dialog must stay within a height-limited viewport");
  assert.ok(supportPage.includes("max-height:calc(100dvh - 18px - env(safe-area-inset-bottom))"), "Mobile Support dialog must fit the available screen height");
  assert.ok(supportPage.includes('event.key==="Escape"'), "Escape must close the Support dialog");
  assert.ok(supportPage.includes('window.__ocSupportReturnPage||"home"'), "Closing Support must return to the previous page");
  assert.ok(html.includes("support-page.js?v=20261211-support-modal-3"), "The compact dialog module must bypass cached full-page styling");
});

test("Support menu, links, and floating launcher always route to the dedicated Support page", () => {
  assert.ok(html.includes('id="oc-support-launcher-route"'), "The floating Support launcher must have a dedicated capture-phase router");
  assert.ok(html.includes('launcher.addEventListener("click",async event=>{'), "The launcher must route through one click listener");
  assert.ok(html.includes('window.ocPendingPage="support";'), "The launcher must preserve Support as the requested route while Firebase/KYC startup is still resolving");
  assert.ok(html.includes('launcher.dataset.ocRouteBound="true"'), "The launcher route must be installed only once");
  assert.ok(html.includes('route("support");return;'), "The floating launcher must navigate to the Support page");
  assert.ok(html.includes("support-chat.js?v=20261211-support-inbox-unread-2"), "The support module cache must be refreshed");
  assert.ok(!supportChat.includes("btn.onclick=()=>{void openSupportPage()}"), "The support module must not overwrite the page launcher route");
  assert.ok(html.includes('event.stopImmediatePropagation();const page=String(btn.dataset.menuPage||"").trim().toLowerCase();'), "Support menu navigation must prevent competing click handlers from changing the destination");
  assert.ok(html.includes('const route=window.__ocNavigatePage;if(typeof route==="function")route(page);'), "Support menu navigation must use the authoritative page router after Firebase auth is ready");
  assert.ok(html.includes('window.__ocNavigatePage("support")'), "Support links must open the dedicated Support page instead of opening the assistant home view");
  assert.ok(html.includes('try{if(window.ocAuthReady)await window.ocAuthReady;}catch(error){console.warn("Support navigation auth readiness:"'), "Support routing must wait for Firebase auth restoration");
});

test("floating support launcher is visible only on Home and never opens by itself", () => {
  assert.ok(supportChat.includes('function syncHomeVisibility(){const visible=isHomeSurfaceVisible();'), "Launcher visibility must be derived from the actual Home surface");
  assert.ok(supportChat.includes('btn.style.setProperty("display",visible?"flex":"none","important")'), "Launcher must be hidden outside Home even against static CSS");
  assert.ok(supportChat.includes('homeObserver.observe(mainSurface,{attributes:true,subtree:true,attributeFilter:["class","style","hidden"]})'), "Page navigation changes must refresh launcher visibility");
  assert.ok(!supportChat.includes('display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important'), "No forced-visible launcher CSS may override Home-only visibility");
  assert.ok(!supportChat.includes('btn.style.setProperty("display","flex","important")'), "Initialization must not force the launcher visible");
  assert.ok(supportChat.includes('box.classList.remove("open")'), "Leaving Home must close the assistant");
  assert.ok(supportChat.includes('box.id="oc-chat"') && supportChat.includes('#oc-chat{display:none;'), "The assistant panel must remain closed until a user action");
  assert.ok(html.includes('launcher.addEventListener("click",async event=>{'), "Opening Support must be bound to an explicit launcher click");
});

test("all OnChain navigation uses one Firebase-authoritative router", () => {
  const normalizedHtml = html.replace(/\r\n/g, "\n");
  assert.match(normalizedHtml, /function showPage\(page\)\s*\{\s*\/\/ Keep every in-module navigation request on the same authoritative router\./, "Legacy in-module navigation must delegate to the central router");
  assert.ok(normalizedHtml.includes("return window.__ocNavigatePage(page);"), "All in-module page changes must use the central router");
  assert.ok(!normalizedHtml.includes("function showPage(page){const guest="), "The legacy guest-aware router must not remain");
  assert.ok(!normalizedHtml.includes('id="oc-login-first-logout-guard"'), "The separate login click/pageshow guard must be removed");
  assert.ok(normalizedHtml.includes("const authenticatedUser=window.ocFirebaseAuth?.currentUser||window.onchaincryptoCurrentUser||null;"), "The central router must trust Firebase currentUser before the cached window value");
  assert.ok(normalizedHtml.includes("window.ocSetAuthScreenVisibility?.(true);"), "A confirmed login must expose signed-in pages before routing Home");
});

test("authentication navigation controls have one click handler each", () => {
  for (const id of ["mobileRegisterBtn", "signin-nav", "showRegisterBtn", "registerLoginBtn"]) {
    const handlers = [...html.matchAll(new RegExp("getElementById\\(['\\\"]" + id + "['\\\"]\\)\\??\\.addEventListener\\(['\\\"]click['\\\"]", "g"))];
    assert.equal(handlers.length, 1, id + " should have one shared click handler");
  }
});

test("unguarded event listeners only target elements present in the HTML", () => {
  const declaredIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
  const references = [...html.matchAll(/(?:\$\(\s*["']([^"']+)["']\s*\)|getElementById\(\s*["']([^"']+)["']\s*\))\.addEventListener/g)]
    .map(match => match[1] || match[2]);
  const missing = [...new Set(references.filter(id => !declaredIds.has(id)))];
  assert.deepEqual(missing, [], "Missing elements used by unguarded event listeners: " + missing.join(", "));
});


test("Quick Trade confirmation validates the selected funding asset", () => {
  assert.ok(html.includes('window.ocValidateQuickTradeForm=validatePlan;'), "Expected one shared Quick Trade validator");
  assert.ok(html.includes('const funding=window.__ocTradeFundingCoin||"USDT";'), "Expected the selected funding asset");
  assert.ok(html.includes('const fundingPrice=funding==="USDT"?1:Number(priceFor(funding)?.current_price||0);'), "USDT funding must use its fixed 1:1 quote and not depend on the market ticker list");
  assert.ok(html.includes("stake>fundingBalance+1e-10"), "Expected validation against the selected asset balance");
  assert.ok(html.includes('if(typeof window.ocValidateQuickTradeForm==="function")window.ocValidateQuickTradeForm();'), "Expected the secondary control to reuse the shared validator");
});

test("wallet sync cannot trade on failed restore or overwrite results on unchanged admin snapshots", () => {
  assert.ok(html.includes("tradeCloudReadyUid=null;"), "A failed wallet restore must block trading");
  assert.ok(html.includes("lastAdminBalance"), "Admin wallet snapshots must track the last applied balance");
  assert.ok(html.includes("data.demoBalanceUSDT!==lastAdminBalance"), "Unchanged admin profile snapshots must not overwrite trade results");
});


test("wallet state subscribes to Firestore for live cross-device balance and history updates", () => {
  assert.ok(html.includes("let stopTradeStateSync=null;"), "Expected a managed live wallet listener");
  assert.ok(html.includes("function applyRemoteTradeState(snap,user){"), "Expected remote wallet snapshots to update the account view");
  assert.ok(html.includes("stopTradeStateSync=onSnapshot(ref,{includeMetadataChanges:true}"), "Wallet must listen for server-confirmed Firestore changes");
  assert.ok(html.includes("watchCloudTradeState(ref,user);"), "The listener must start after the account wallet restore");
  assert.ok(html.includes("if(stopTradeStateSync){stopTradeStateSync();stopTradeStateSync=null;}"), "The listener must stop when the signed-in account changes");
  assert.ok(html.includes("state={balance:Math.round(balance*100)/100,holdings,history};"), "Remote balance, holdings and trade history must replace the stale device view together");
});

test("Support navigation intent survives the asynchronous Firebase/KYC startup route", () => {
  const authStart = html.indexOf("async function openHomeAfterAuth()");
  const authEnd = html.indexOf("function showNewUserWelcomeOnce", authStart);
  assert.ok(authStart >= 0 && authEnd > authStart, "Expected the initial authenticated route handler");
  const authHandler = html.slice(authStart, authEnd);
  const pendingRead = authHandler.indexOf("const pendingPage = String(window.ocPendingPage ||");
  const pendingClear = authHandler.indexOf("window.ocPendingPage = null;");
  assert.ok(pendingRead >= 0 && pendingClear > pendingRead, "Startup must read the pending route before clearing it");
  assert.ok(authHandler.includes('const pendingPage = String(window.ocPendingPage || ""'), "The startup route must prioritize an explicit pending page");
  assert.ok(authHandler.includes("window.ocPendingPage = null;"), "The pending route must be consumed after it is read");
  assert.ok(html.includes('window.ocPendingPage=page;if(page==="support")'), "Support menu clicks must publish their route intent before navigation");
  assert.ok(html.includes('function ensureSupportMenuEntry(){if(!moreMenu||moreMenu.querySelector(\'[data-menu-page="support"]\'))return;'), "The account menu must always expose a Support destination");
  assert.ok(html.includes('ensureMoreMenuContent();ensureSupportMenuEntry();'), "Support must be inserted when the account menu opens");
  assert.ok(html.includes('if(guest && !["register","public-market","support"].includes(page)) page="register";'), "Visitors must be able to open Support without being forced to Sign In");
  assert.ok(html.includes('const destinationPage = user&&!gate.allowed&&requestedDestination!=="support" ? "kyc" : requestedDestination;'), "KYC gating must not redirect a user away from Support");
  const privatePages = html.match(/const ocKycPrivatePages=new Set\(\[([^\]]+)\]\)/)?.[1] || "";
  assert.ok(!privatePages.includes('"support"'), "Support must not be treated as a KYC-private page");
});

test("customer support opens directly into one persistent agent conversation", () => {
  assert.ok(html.includes('const route=window.__ocNavigatePage;if(typeof route==="function")route(page);'), "The Support navigation item must use the dedicated page router, not the chat welcome screen");
  assert.ok(html.includes('if(typeof window.__ocNavigatePage==="function")window.__ocNavigatePage("support");else showPage("support");return}'), "The Contact Support action must route to the dedicated Support page");

  assert.ok(!html.includes("ocVisitorSupportBot"), "The duplicate visitor-only bot shell must be removed");
  assert.ok(!html.includes("oc-visitor-support-bot-script"), "The duplicate visitor-only answer script must be removed");
  assert.ok(supportChat.includes('btn.id="oc-support-button"'), "The support launcher must exist");
  assert.ok(html.includes('id="oc-support-button"') && html.includes("support-chat.js?v=20261211-support-inbox-unread-2"), "The launcher must be present in static HTML and load the corrected support module");
  assert.ok(!/id="oc-support-button"[^>]*onclick=/.test(html), "The launcher must not have an inline click handler that the module can overwrite");
  assert.ok(html.includes('id="oc-support-launcher-route"') && html.includes('route("support");return;'), "The static launcher must route directly to the dedicated Support page");
  assert.ok(!supportChat.includes("btn.onclick=()=>{void openSupportPage()}"), "The chat module must not overwrite the static launcher navigation handler");
  assert.ok(supportChat.includes('supportEntry.addEventListener("click",openChat)'), "Talk to an agent inside the Support page must still open the existing chat");
  assert.ok(supportChat.includes('document.getElementById("oc-support-button")||document.createElement("button")'), "The support module must reuse the static launcher instead of creating a duplicate");
  assert.ok(supportChat.includes('setProperty("z-index","2147483647","important")'), "The launcher must stay above page overlays");
  assert.ok(supportChat.includes('box.id="oc-chat"'), "The support chat panel must exist");
  assert.ok(supportChat.includes("<b>OnChainSpro Support</b>"), "The chat must open as OnChainSpro Support");
  assert.ok(supportChat.includes("Support topics"), "Original common questions must be visible when Support opens");
  for (const topic of ['data-topic="Deposit"','data-topic="Withdrawal"','data-topic="KYC / Identity verification"','data-topic="Registration"']) assert.ok(supportChat.includes(topic), "Missing original support topic: "+topic);
  assert.ok(!supportChat.includes('id="oc-ai-mode"')&&!supportChat.includes('id="oc-agent-mode"'), "Restore the original single Support experience instead of the newer mode tabs");
  assert.ok(!supportChat.includes('<details class="oc-help-details"'), "Original common questions must be visible, not collapsed behind a disclosure");
  assert.ok(supportChat.includes('tickets.filter(t=>["open","in_progress"].includes(String(t.status||"open")))'), "The latest active customer conversation must resume automatically");
  assert.ok(supportChat.includes('source:"website-chat"'), "A first message must create a persistent support ticket");
  assert.ok(supportChat.includes('senderRole:"customer"'), "Customer messages must be saved with the customer role");
  assert.ok(!supportChat.includes("Your conversations")&&!supportChat.includes("← Conversations"), "Customers must not be sent to a conversation picker");
  assert.ok(supportChat.includes('const publicPage=document.getElementById("page-public-market")'), "Visitors should see the support launcher on the public market home");
  assert.ok(supportChat.includes('const page=document.getElementById("page-home")'), "The support launcher must remain available on signed-in Home");
  assert.ok(!supportChat.includes("signInAnonymously"), "Opening support must not create a login session");
  assert.ok(!supportChat.includes("mailto:")&&!supportChat.includes("onchainsprosupport@gmail.com"), "The support chat must not expose direct email contact");
});

test("Firebase auth persistence is local and the visitor route guard trusts the live Firebase user", () => {
  assert.ok(html.includes("setPersistence,") && html.includes("setPersistence(auth, browserLocalPersistence)"), "Use Firebase browser-local persistence explicitly");
  assert.ok(html.includes("await authPersistenceReady;"), "Wait for persistent storage before starting a sign-in flow");
  assert.ok(html.includes("const authenticatedUser=window.ocFirebaseAuth?.currentUser||window.onchaincryptoCurrentUser||null;"), "The single route controller must check Firebase currentUser before the cached window value");
  assert.ok(html.includes("if(authenticatedUser){"), "A restored Firebase session must override a stale guest flag");
});
test("the single assistant uses one theme and closes on outside clicks or navigation", () => {
  assert.ok(!html.includes("ocVisitorSupportBot"), "No second visitor bot launcher or panel should remain");
  assert.ok(!html.includes("oc-role-based-bot-visibility"), "No competing role-based bot visibility rules should remain");
  assert.ok(supportChat.includes('style.id="oc-single-assistant-theme"'), "One shared color theme must style the assistant");
  assert.ok(supportChat.includes("#20d9ff") && supportChat.includes("#102641"), "The shared assistant must use the Onchain navy and cyan palette");
  assert.ok(html.includes('id="oc-bot-dismiss-controller"'), "Expected one assistant dismissal controller");
  assert.ok(html.includes('document.addEventListener("pointerdown"'), "Clicking outside the assistant must close it");
  assert.ok(html.includes('window.addEventListener("popstate",closeAssistant)'), "Browser navigation must close the assistant");
  assert.ok(html.includes('window.addEventListener("hashchange",closeAssistant)'), "Hash navigation must close the assistant");
});

test("support launcher is Home-only while existing customer conversations remain available", async () => {
  const supportAdminSource = await readFile("public/support-admin.js", "utf8");
  const firestoreRulesSource = await readFile("firestore.rules", "utf8");
  assert.ok(supportChat.includes('if(!user||user.isAnonymous)body.insertAdjacentHTML'), "Visitors must sign in before sending a private support message");
  assert.ok(supportChat.includes("function showHome()"), "The support entry point must load the customer's existing conversation");
  assert.ok(supportChat.includes("function newTicket()"), "A new conversation must be available when no active thread exists");
  assert.ok(supportChat.includes('if(u&&!u.isAnonymous)offT=onSnapshot'), "Only signed-in accounts should subscribe to their support conversations");
  assert.ok(supportChat.includes('source:"website-chat"'), "Signed-in support tickets must retain the existing admin inbox source");
  assert.ok(supportChat.includes('function syncHomeVisibility(){const visible=isHomeSurfaceVisible();'), "The support launcher must be limited to public Home and signed-in Home");
  assert.ok(supportChat.includes('btn.style.setProperty("display",visible?"flex":"none","important")'), "The launcher must hide on customer pages other than Home");
  assert.ok(supportChat.includes('function openChat(){box.classList.add("open");markSupportMessagesRead();showHome()}'), "Opening Support must mark admin replies as read");
  assert.ok(supportChat.includes("function refreshSupportUnread()"), "The Support launcher must show unread admin replies");
  assert.ok(supportChat.includes("function markSupportMessagesRead()"), "Support read receipts must be saved to the ticket");
  assert.ok(supportChat.includes("lastAdminMessageAt") && supportChat.includes("customerReadAt"), "Unread state must compare admin and customer read timestamps");
  assert.ok(html.includes('filter(item=>item.kind!=="support_reply")'), "Support replies must not appear in Notifications");
  assert.ok(supportChat.includes("Number.isInteger(t.unreadForCustomer)") && supportChat.includes("unreadForCustomer:0"), "The red Support badge must count unread messages and clear them only when Support is opened");
  assert.ok(supportAdminSource.includes("unreadForCustomer:increment(1)") && supportAdminSource.includes("unreadForCustomer:1"), "Every admin reply and direct support message must increment the Support unread counter");
  assert.ok(!supportAdminSource.includes("onchain-support-email"), "Support messages must not be routed through email notifications");
  assert.ok(!firestoreRulesSource.includes("'support_reply'"), "Firestore must reject support messages in the generic notifications collection");
  assert.ok(!supportChat.includes("mailto:")&&!supportChat.includes("onchainsprosupport@gmail.com"), "The support chat must contain no direct email contact");
  assert.ok(admin.includes("mailto:onchainsprosupport@gmail.com"), "Direct email support must remain available in the Admin Email section");
  assert.ok(!supportChat.includes("ocSubmitGuestSupport"), "The old separate visitor ticket workflow must not be used");
});


test("Quick Trade uses concise positive copy and its result Close button restores the trade form", () => {
  assert.ok(html.includes("Live trades · Automatic wallet updates."));
  assert.ok(html.includes('form.classList.remove("oc-stage-complete","oc-stage-running","oc-stage-error");form.classList.add("oc-stage-config");'));
  assert.ok(html.includes('document.getElementById("timedBoardClose")?.addEventListener("click"'));
  assert.ok(html.includes("resultBoard.dataset.dismissed='true'"));
  assert.ok(html.includes("resultBoard.hidden=true;resultBoard.style.display='none'"));
});

test("Quick Trade uses the external server-owned trade adapter", () => {
  assert.ok(html.includes('<script src="/server-trades.js"></script>'), "The page must load the server trade adapter");
  assert.ok(serverTrades.includes('const API = "https://onchainspro-wallet-api-v2.getachew21-inj-uni.workers.dev"'), "The adapter must target the configured trade Worker");
  assert.ok(serverTrades.includes("await user.getIdToken()"), "Trade API requests must use the signed-in Firebase ID token");
  assert.ok(serverTrades.includes('request("/v1/trades", { method: "POST"'), "Starting a trade must call the server endpoint");
  assert.ok(serverTrades.includes('request("/v1/trades")'), "The browser must restore active and recent trades from the server");
});

test("server trade adapter blocks the old browser settlement handler", () => {
  assert.ok(serverTrades.includes('event.target?.closest?.("#timedConfirmBtn")'), "The adapter must capture the confirmation action");
  assert.ok(serverTrades.includes("event.stopImmediatePropagation()"), "The old browser-only trade handler must not run");
  assert.ok(serverTrades.includes("void startServerTrade()"), "Confirmation must use the server-owned trade flow");
  assert.ok(!serverTrades.includes("window.ocTradeCloudReadyUid !== user.uid"), "Confirmation must not wait on the browser-side wallet-sync flag");
  assert.ok(serverTrades.includes('if (!user?.uid)'), "The adapter must still require an authenticated user");
  assert.ok(serverTrades.includes('request("/v1/trades"'), "The server must validate and reserve the trade before it starts");
  assert.ok(!serverTrades.includes("localStorage"), "Active trades must not depend on browser-local storage");
});

test("server trade refresh returns live price samples and retries due settlement for the signed-in account", () => {
  assert.ok(tradeEngine.includes("const beforeSettlement = await activeQuery();"), "The account refresh must inspect its own active trades");
  assert.ok(tradeEngine.includes("await settleOne(access, item);"), "The account refresh must retry expired settlement without waiting for the cron minute");
  assert.ok(tradeEngine.includes("latestPrice:"), "Active trades must expose a server-quoted current price");
  assert.ok(tradeEngine.includes("priceSampledAt:"), "Active trade price samples must include server timestamps");
  assert.ok(tradeEngine.includes("const prices = new Map();"), "Active trades on the same pair should share one quote per refresh");
});

test("running Quick Trade graph and estimated P/L update from server samples", () => {
  assert.ok(serverTrades.includes("const tradeSamples = new Map();"), "The browser must retain graph samples for each active server trade");
  assert.ok(serverTrades.includes("trade.latestPrice"), "The graph must consume the server mark price");
  assert.ok(serverTrades.includes("drawTimedTradeGraph(samples, entry)"), "The running graph must redraw as server samples arrive");
  assert.ok(serverTrades.includes("const estimated = Number(trade.amountUSDT)"), "Running estimated P/L must be derived from the current server price");
});

test("latest completed server trade restores after a page reload", () => {
  assert.ok(serverTrades.includes(": recent[0];"), "A reload without an active trade must restore the newest completed ledger result");
  assert.ok(serverTrades.includes("completedId !== lastCompletedTradeId"), "The same completed result must not reopen on every polling cycle");
});

test("server adapter restores active trades across devices and displays server results", () => {
  assert.ok(serverTrades.includes("window.ocRestoreServerTrades = async function ()"), "The adapter must restore trades after wallet readiness");
  assert.ok(serverTrades.includes('window.addEventListener("focus"'), "Returning to a device must refresh its trade state");
  assert.ok(serverTrades.includes('document.addEventListener("visibilitychange"'), "A visible device must refresh its trade state");
  assert.ok(serverTrades.includes("pollTimer = setInterval("), "The adapter must periodically synchronize active trades");
  assert.ok(serverTrades.includes("renderRunning({ ...current, tradeId: current.id }, active.length)"), "All devices must render the same server-owned active trade");
  assert.ok(serverTrades.includes("renderCompleted(completed)"), "A device must display the server-settled result");
  assert.ok(serverTrades.includes("SETTLED BY SERVER"), "The result view must identify server settlement");
});

test("Quick Trade completion display is concise and hides internal plan metadata", () => {
  assert.ok(html.includes("Live trades · Automatic wallet updates."), "Use a short Quick Trade description");
  assert.ok(serverTrades.includes('textContent = "Your trade is complete."'), "Show a simple completion message without server timestamps or duration");
  assert.ok(!html.includes("ocBoardPlanValue"), "Do not inject investment plan details into the completed-trade result");
  assert.ok(serverTrades.includes('won ? "Trade Won" : lost ? "Trade Lost" : "Trade Complete"'), "Use a clean result title");
});

test("Quick Trade countdown begins immediately and reconciles to the server start time", () => {
  assert.ok(!serverTrades.includes("provisionalExpiry"), "Do not consume trade duration while server confirmation is pending");
  assert.ok(serverTrades.includes('if ($("timedCountdown")) $("timedCountdown").textContent = "—";'), "Keep the countdown paused until the server confirms the trade");
  assert.ok(serverTrades.includes('showMessage("Starting your trade securely…")'), "Keep the user informed while the server confirms");
  assert.ok(serverTrades.includes('if (countdownTimer) clearInterval(countdownTimer);'), "The provisional timer must be replaced by the server-authoritative timer");
  assert.ok(serverTrades.includes('if ($("timedCountdown")) $("timedCountdown").textContent = "—";'), "A rejected trade must clear its provisional countdown");
  assert.ok(tradeEngine.includes("const committedAt = Date.parse(reservation?.commitTime) || Date.now();"), "The full duration must start from Firestore's successful reservation commit time");
  assert.ok(tradeEngine.includes("trade.expiresAt = new Date(committedAt + p.duration * 1000);"), "The server must set expiry to the full duration after the reservation commits");
  assert.ok(tradeEngine.includes("for (let attempt = 0; attempt < 3 && !finalized; attempt++)"), "Expiry finalization must retry transient Firestore failures");
  assert.ok(tradeEngine.includes("const entry = await quote(symbol);") && tradeEngine.includes("const guard = await readDoc(access, \"activeTradeGuards\", uid);"), "Entry pricing and reservation checks must finish before the countdown starts");
});

test("server trade engine atomically creates and reserves trades in Firestore", () => {
  assert.ok(tradeEngine.includes('readDoc(access, "userTradeState", uid)'), "Trade creation must read the cloud wallet");
  assert.ok(tradeEngine.includes('fundingAsset !== "USDT"'), "Trade creation must reject non-USDT funding until coin holdings can be reserved and deducted");
  assert.ok(tradeEngine.includes('readDoc(access, "activeTradeGuards", uid)'), "Trade creation must account for existing active reservations");
  assert.ok(tradeEngine.includes('writeDoc(enc("activeTrades", id)'), "The server must create an active trade record");
  assert.ok(tradeEngine.includes('writeDoc(enc("activeTradeGuards", uid), nextGuard'), "The server must reserve the trade amount");
  assert.ok(tradeEngine.includes("{ updateTime: wallet.updateTime }"), "The wallet write must use a concurrency precondition");
  assert.ok(tradeEngine.includes('writeDoc(enc("userTradeState", uid)'), "The server must serialize trade creation against wallet updates");
  assert.ok(tradeEngine.includes("const enc = (collection, id)") && tradeEngine.includes("ROOT.replace(") && tradeEngine.includes("encodeURIComponent(id)"), "Commit document names must be converted from REST URLs to Firestore resource names");
});

test("Firestore trade commit exposes the HTTP failure class and logs sanitized diagnostics", () => {
  assert.ok(tradeEngine.includes("const responseText = await response.text();"), "Read the Firestore response body once for diagnostics");
  assert.ok(tradeEngine.includes('console.error("Firestore trade commit rejected"'), "Log Firestore's safe status and message for diagnosis");
  assert.ok(tradeEngine.includes('httpStatus: response.status'), "Preserve the HTTP status in Worker logs");
  assert.ok(tradeEngine.includes("firestoreStatus"), "Preserve Google's structured error status in Worker logs");
  assert.ok(tradeEngine.includes('"Firestore trade commit failed (HTTP "'), "Return the Firestore HTTP failure class");
  assert.ok(tradeEngine.includes('(firestoreMessage ? ": " + firestoreMessage : ".")'), "Expose the bounded Google error message so invalid writes can be diagnosed");
  assert.ok(tradeEngine.includes('if (response.status === 409 || response.status === 412) throw new Error("TRADE_CONFLICT");'), "Keep concurrency conflicts distinct");
});

test("server settlement atomically updates wallet, active trade, reservation and ledger", () => {
  assert.ok(tradeEngine.includes("async function settleOne(access, item)"), "The server must own the settlement routine");
  assert.ok(tradeEngine.includes('writeDoc(enc("userTradeState", uid), { uid, balance: after'), "Settlement must commit the updated cloud balance");
  assert.ok(tradeEngine.includes('writeDoc(enc("activeTrades", item.id), completed'), "Settlement must mark the active trade completed");
  assert.ok(tradeEngine.includes('writeDoc(enc("activeTradeGuards", uid), nextGuard'), "Settlement must release the active reservation");
  assert.ok(tradeEngine.includes('writeDoc(enc("tradeLedger", item.id), ledger, { exists: false })'), "Settlement must create one idempotent ledger record");
  assert.ok(tradeEngine.includes("const before = safeNumber(wallet.data.balance), after = round2(Math.max(0, before + pnl))"), "The server must calculate the resulting wallet balance");
  assert.ok(tradeEngine.includes("holdings: wallet.data.holdings || {}, history"), "Settlement must preserve other coin holdings and update history");
});

test("server trade engine enforces current account and platform outcome settings", () => {
  assert.ok(tradeEngine.includes('readDoc(access, "platformSettings", "demoTradeControl")'), "The server must read the latest global controls");
  assert.ok(tradeEngine.includes('readDoc(access, "users", uid)'), "The server must read the account controls");
  assert.ok(tradeEngine.includes('u.tradingEnabled === false || u.accountStatus === "suspended"'), "Disabled or suspended accounts must not start trades");
  assert.ok(tradeEngine.includes('globalMode === "win" || globalMode === "lose"'), "Global forced outcomes must take priority");
  assert.ok(tradeEngine.includes('userMode === "inherit" ? globalMode : userMode'), "Per-user controls must apply when global mode is market-based");
});

test("Worker exposes authenticated trade routes and scheduled settlement", () => {
  assert.ok(tradeWorker.includes('url.pathname === "/v1/trades" && request.method === "POST"'), "The Worker must expose trade creation");
  assert.ok(tradeWorker.includes('url.pathname === "/v1/trades" && request.method === "GET"'), "The Worker must expose trade restoration");
  assert.ok(tradeWorker.includes("trades.settleDue()"), "The scheduled Worker must settle expired trades");
  assert.ok(tradeWorker.includes("verifyUserToken"), "Trade routes must verify Firebase authentication");
});

test("server trade adapter and engine JavaScript parse", async () => {
  const directory = await mkdtemp(join(tmpdir(), "onchain-server-trade-check-"));
  try {
    for (const [name, source] of [["server-trades.js", serverTrades], ["trade-engine.mjs", tradeEngine], ["worker.mjs", tradeWorker]]) {
      const file = join(directory, name);
      await writeFile(file, source, "utf8");
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("Trade Gold is quoted and settled by the server", () => {
  assert.ok(html.includes('<option value="XAU">XAU — Gold</option>'), "Gold must remain selectable even when absent from the crypto market feed");
  assert.ok(html.includes("BINANCE:XAUUSDT.P"), "Gold selection must update the chart to the Gold market");
  assert.ok(tradeEngine.includes('if (symbol === "XAU")'), "The server must use its dedicated Gold quote path");
  assert.ok(tradeEngine.includes('symbol=XAUUSDT'), "The server must request the Gold/USDT market quote");
  assert.ok(tradeEngine.includes('ASSETS = new Set([...Object.keys(PRICE_IDS), "XAU"])'), "Gold must be allowed by server-side trade validation");
  assert.ok(serverTrades.includes('request("/v1/trades", { method: "POST"'), "Gold trades must use the same authenticated server endpoint");
  assert.ok(supportChat.includes("Choose Trade Gold on Home"), "The assistant must explain the Gold shortcut");
  assert.ok(supportChat.includes("Onchain market tools focus on cryptocurrency and Gold"), "The assistant must answer the Stocks topic accurately");
});

test("Admin trade-control help matches the enforced global and per-user priority", () => {
  assert.ok(admin.includes("A global forced Win/Loss applies to all accounts. Per-user outcome settings apply when the global setting is Market-Based."), "Admin help must describe the actual precedence");
  assert.ok(admin.includes("Win result (%)") && admin.includes("Loss result (%)"), "Admin percentages must be described as result percentages, not chances");
});

test("long listings start with four items and keep More/Less controls", () => {
  for (const marker of [
    'id="homeCoinCount">Showing top 4 coins',
    'id="marketListCount">Showing top 4 coins',
    'id="depositCoinCount">Showing 4 coins',
    'id="withdrawCoinCount">Showing 4 coins',
    'id="signalCountLabel" class="muted tiny">Showing up to 4 coin pairs',
    'const coinPickerExpanded={deposit:4,withdraw:4}',
    'let signalVisibleCount=4',
    'let category="crypto",limit=4,selectedAsset=null',
    'assets.slice(0,4)',
    'items.length>4&&!hidden',
  ]) {
    assert.ok(html.includes(marker), "Expected four-item listing behavior: " + marker);
  }
  assert.ok(html.includes('id="quickActionCount">Showing 4 quick actions'));
  assert.ok(html.includes('id="homeActivePairsToggle"'), "Active Coin Pairs keeps its More/Less toggle");
});

test("signed-in users receive live right-side account notifications by default", () => {
  assert.ok(html.includes('id="ocNotificationBell"'), "Expected a notification bell in the right-side header");
  assert.ok(html.includes('id="ocNotificationCount"'), "Expected an unread notification badge");
  assert.ok(html.includes("accountNotificationsInitialized"), "Existing notifications must not be replayed as new alerts on initial load");
  assert.ok(html.includes('snap.docChanges().filter(change=>change.type==="added")'), "New account notifications must trigger automatically from Firestore snapshots");
  assert.ok(html.includes('host.id="ocAccountNotificationToast"'), "New account updates must display a visible alert");
  assert.ok(html.includes('right:18px;left:auto;transform:none'), "Account alerts must be positioned on the right side");
  assert.ok(html.includes('badge.hidden=unread===0'), "The unread badge must update from the live notification feed");
  assert.ok(html.includes('data-notification-type=\\""+n.notificationType+"\\"'), "Account and market alerts must share one clickable list");
  assert.ok(html.includes('openedNotificationKey=openedNotificationKey===key?null:key'), "Only one notification detail may be open at a time");
  assert.ok(html.includes('setDoc(doc(db,"userNotificationReads",user.uid,"items",type==="market"?id:"account_"+id),{readAt:serverTimestamp()},{merge:true})'), "Market and account read receipts must be stored privately per user");
  assert.ok(html.includes('accountReadById.has("account_"+n.id)'), "Account notification read receipts must persist independently of notification snapshots");
  assert.ok(html.includes('stopMarketAlertReads=onSnapshot(collection(db,"userNotificationReads",user.uid,"items")'), "Market alert read states must synchronize live");
  assert.ok(html.includes('card.addEventListener("click",()=>{void activate();})'), "Tapping a notification must open its details and mark it read");
  assert.ok(html.includes('onAuthStateChanged(auth,user=>{byId("ocNotificationBell")?.classList.toggle("hidden",!user);renderUserNotifications(user||null);});'), "Every signed-in account must automatically subscribe to notifications");
});

test("account notifications use live event alerts without explanatory preference copy", () => {
  assert.ok(!html.includes("Automatically enabled for every registered account"), "Remove the explanatory always-on copy from the user profile");
  assert.ok(!html.includes("Live in-app notifications are automatically enabled for every registered account."), "Do not show notification preference explanations");
  assert.ok(!html.includes('id="profileNotificationsSection"'), "The empty notification preference panel should not remain in the profile");
  assert.ok(html.includes('kind:"kyc_submitted"'), "A successful KYC submission must create a user alert");
  assert.ok(admin.includes("kind:'account_status'"), "Admin account activation and suspension must create user alerts");
  assert.ok(admin.includes("kind:action==='approve'?'kyc_approved':'kyc_rejected'"), "KYC approval and rejection must create user alerts");
  assert.ok(!html.includes('id="prefNotifications"') && !html.includes('id="prefAllNotifications"'), "Users must not be able to disable required in-app account notifications");
  assert.ok(!html.includes('localStorage.setItem("oc_notification_preferences"'), "In-app notification delivery must not depend on a per-device preference");
});

test("KYC documents use private Firestore storage without Firebase Storage", () => {
  assert.ok(html.includes("async function compressKycImage(file)"), "KYC images must be compressed before saving");
  assert.ok(html.includes('doc(db,"kycSubmissions",user.uid,"documents","front")'), "Front ID must use a private Firestore subdocument");
  assert.ok(html.includes('doc(db,"kycSubmissions",user.uid,"documents","back")'), "Back ID must use a private Firestore subdocument");
  assert.ok(!html.includes("firebase-storage.js") && !html.includes("uploadBytes"), "The public KYC flow must not depend on Firebase Storage");
  assert.ok(admin.includes("getDoc(doc(db,'kycSubmissions',record.id,'documents',spec.side))"), "Admin review must fetch each ID image only when details are opened");
  assert.ok(!admin.includes("firebase-storage.js") && !admin.includes("getBytes("), "The admin review must not depend on Firebase Storage");
});

test("Firebase module initializes Firestore before publishing its shared helpers", () => {
  const authModuleStart = html.indexOf('window.ocFirebaseModuleStarted = true;');
  const dbDeclaration = html.indexOf("const db = getFirestore(app);", authModuleStart);
  const firestoreExport = html.indexOf("window.ocDepositFirestore = {", authModuleStart);
  assert.ok(authModuleStart >= 0, "Expected the Firebase module startup marker");
  assert.ok(dbDeclaration > authModuleStart, "Firestore must be initialized inside the Firebase module");
  assert.ok(firestoreExport > dbDeclaration, "Do not publish Firestore helpers before the db binding is initialized");
  assert.ok(html.includes('submitDepositRequest: async payload => {') && html.includes('depositApi + "/v1/deposits"'), "Deposit creation must use the authenticated Cloudflare Worker, not a browser Firestore write or billable Cloud Function");
});

test("OnChainSpro Support is a compact BIBYT-style AI and agent chat", () => {
  assert.ok(html.includes('id="oc-help-ai-form"'));
  assert.ok(html.includes('id="oc-support-ai-tab"'));
  assert.ok(html.includes('id="oc-support-agent-tab"'));
  assert.ok(html.includes('id="oc-help-ai-log"'));
  for (const topic of ["Deposit","Withdraw","KYC","Registration"]) assert.ok(html.includes(">"+topic+"</button>"), "Missing support topic: "+topic);
  assert.ok(!html.includes("Platform services") && !html.includes("Common questions"));
  assert.ok(!html.includes('id="support-ticket-section"'));
  assert.ok(html.includes('support-page.js?v=20261211-support-modal-3'));
  assert.ok(supportPage.includes('window.onchainAgentBridge.open()'), "Talk to an agent must connect the shared composer to the existing private support conversation");
  assert.ok(!supportPage.includes('byId("oc-chat")') && !supportPage.includes('append(agentChat)'), "Do not render a second live-chat board");
  assert.ok(supportChat.includes("You are the OnChainSpro platform support assistant"), "AI must retain full OnChainSpro service context");
});

test("Support page AI helper uses the existing authenticated assistant endpoint and safe fallback", () => {
  assert.ok(supportChat.includes("window.onchainAskSupport=async function(question)"), "Support page must reuse the existing assistant module");
  assert.ok(supportChat.includes('"Authorization":"Bearer "+token'), "Live AI requests must use the signed-in Firebase ID token");
  assert.ok(supportChat.includes("return {reply:botAnswer(message),source:\"help\"}"), "Built-in help must remain available when the AI endpoint is unavailable");
});

test("Talk to an agent switches the same support input to the existing admin conversation", () => {
  assert.ok(supportPage.includes('supportMode=agent?"agent":"ai"'));
  assert.ok(supportPage.includes('window.onchainAgentBridge.send(question)'));
  assert.ok(supportPage.includes('onchain-agent-messages'));
  assert.ok(supportPage.includes("lastAgentMirrorFingerprint"), "Unchanged live support messages must not rebuild the chat");
  assert.ok(supportPage.includes("if(fingerprint===lastAgentMirrorFingerprint)return"), "Live updates must preserve the support window and scroll state");
  assert.ok(!supportPage.includes('byId("oc-chat")') && !supportPage.includes('append(agentChat)'));
  assert.ok(supportChat.includes('window.onchainAgentBridge='));
  assert.ok(supportChat.includes('showHome();'), "Talk to an agent must initialize the existing private conversation without opening another panel");
  assert.ok(supportChat.includes('new CustomEvent("onchain-agent-messages"'));
});

test("OnChainSpro AI support module parses and points to the shared Worker", () => {
  const browserModule = supportChat.replace(/^import.*$/gm, "");
  assert.doesNotThrow(() => new Script(browserModule, { filename: "public/support-chat.js" }), "Support chat module must parse before the browser can expose onchainAskSupport");
  assert.ok(supportChat.includes('const AI_SUPPORT_ENDPOINT="https://onchainspro-ai-support.getachew21inj-uni.workers.dev/"'), "OnChainSpro must call the shared AI Worker hostname");
  assert.ok(supportChat.includes("window.onchainAskSupport=async function(question)"), "The AI bridge must be registered globally for the support page");
  assert.ok(supportPage.includes("attempt<80"), "The support page must allow the chat module time to initialize");
});

test("Support page interaction module parses and binds only existing controls", () => {
  assert.doesNotThrow(() => new Script(supportPage, { filename: "public/support-page.js" }));
  assert.ok(supportPage.includes('form?.addEventListener("submit"'), "AI question form must submit without navigating away");
  assert.ok(supportPage.includes('document.addEventListener("click",event=>{') && supportPage.includes('#page-support [data-help-question]'), "Suggested questions must be interactive through delegated clicks");
  assert.ok(supportPage.includes('window.onchainAskSupport(q)'), "The page must call the shared assistant module");
});

test("Support launcher stays available across customer pages without changing chat behavior", () => {
  const launcher = html.match(/<button id="oc-support-button"[\s\S]*?<\/button>/)?.[0] || "";
  assert.ok(launcher, "The existing Support launcher must remain in the page");
  assert.ok(html.includes('id="oc-support-launcher-visibility"'), "Support launcher visibility rules must be present");
  assert.ok(html.includes('#oc-support-button{display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}'), "Support must remain reachable across customer pages");
  assert.ok(html.includes('id="oc-support-launcher-route"'), "The existing Support navigation handler must remain intact");
  assert.ok(supportChat.includes('box.id="oc-chat"'), "The existing live chat must remain intact");
  assert.ok(supportChat.includes("window.onchainAskSupport=async function(question)"), "The existing AI support connection must remain intact");
});

test("Support refresh guard, emoji, private uploads and live online count are wired", async () => {
  const supportAdminSource = await readFile("public/support-admin.js", "utf8");
  const firestoreRulesSource = await readFile("firestore.rules", "utf8");
  const storageRulesSource = await readFile("storage.rules", "utf8");
  const browserSupportModule = supportChat.replace(/^import.*$/gm, "");
  assert.doesNotThrow(() => new Script(browserSupportModule, { filename: "public/support-chat.js" }));
  assert.doesNotThrow(() => new Script(supportPage, { filename: "public/support-page.js" }));
  assert.ok(supportPage.includes('navEntry()?.type!=="reload"'), "Refreshing must close a restored Support modal");
  assert.ok(html.includes('id="oc-help-emoji"') && html.includes('id="oc-help-attach"'), "Emoji and attachment controls must be in the Support composer");
  assert.ok(supportPage.includes('oc-support-emoji-menu') && supportPage.includes('insertEmoji') || supportPage.includes('emojiChoices'), "Emoji selection must insert into the message field");
  assert.ok(supportChat.includes("sendSupportAttachment(file)") && supportChat.includes("uploadBytes("), "Attachments must be uploaded, not represented by a decorative icon");
  assert.ok(supportChat.includes('collection(db,"supportOnline")') && html.includes('id="oc-support-online-count"'), "Online users must be counted inside Support");
  assert.ok(firestoreRulesSource.includes("match /supportOnline/{sessionId}") && firestoreRulesSource.includes("'attachment'"), "Firestore must authorize minimal presence and attachment metadata");
  assert.ok(storageRulesSource.includes("match /supportAttachments/{uid}/{ticketId}/{fileName}") && storageRulesSource.includes("allow read: if isAdmin()"), "Support attachments must be restricted to the ticket owner and administrator");
  assert.ok(supportAdminSource.includes("m.attachment.url") && supportAdminSource.includes("m.attachment.name"), "The admin inbox must display uploaded attachments");
});
