import { getApps } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, collection, getDocs, getDoc, query, where, doc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const app=getApps()[0],auth=getAuth(app),db=getFirestore(app),byId=id=>document.getElementById(id);
const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ms=v=>{try{if(v&&typeof v.toMillis==="function")return v.toMillis();if(v&&typeof v.toDate==="function")return v.toDate().getTime();if(v&&typeof v.seconds==="number")return v.seconds*1000;const n=Date.parse(v);return Number.isFinite(n)?n:0}catch{return 0}};
const date=v=>ms(v)?new Date(ms(v)).toLocaleString():"—";
const num=v=>Number.isFinite(Number(v))?Number(v):0;
const fmt=(v,d=8)=>num(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:d});
const docs=s=>s.docs.map(d=>({id:d.id,...d.data()}));
const table=(headers,rows,empty)=>'<div class="table-wrap"><table style="min-width:760px"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.join(""):'<tr><td colspan="'+headers.length+'" class="empty">'+esc(empty)+'</td></tr>')+'</tbody></table></div>';
const tr=values=>'<tr>'+values.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>';
const getAll=async(name,field,uid)=>docs(await getDocs(query(collection(db,name),where(field,"==",uid))));
window.adminShowUserWalletDetails=async function(uid){
 const body=byId("detailBody");
 if(!uid){body.textContent="Missing user UID.";return;}
 body.innerHTML='<div class="content-panel"><p class="muted">Loading complete server-side account history…</p></div>';
 try{
  const admin=auth.currentUser;
  if(!admin||!admin.emailVerified||(admin.email||"").toLowerCase()!=="getachew21.inj.uni@gmail.com")throw new Error("verified-admin-required");
  await admin.getIdToken(true);
  const [profileSnap,walletSnap,ledger,serverTrades,profileUsdtLedger,profileAssetLedger,deposits,withdrawals,activity,logins,sentTransfers,receivedTransfers,sentRequests,receivedRequests,legacyDepositByUser,legacyWithdrawByUser]=await Promise.all([
   getDoc(doc(db,"users",uid)),getDoc(doc(db,"userTradeState",uid)),
   getAll("walletLedger","uid",uid),getAll("tradeLedger","uid",uid),getAll("demoTransactions","uid",uid),getAll("demoAssetTransactions","uid",uid),
   getAll("depositRequests","uid",uid),getAll("withdrawRequests","uid",uid),
   getAll("userActivityEvents","uid",uid),getAll("adminActivityLogs","uid",uid),
   getAll("internalTransfers","senderUid",uid),getAll("internalTransfers","recipientUid",uid),
   getAll("internalTransferRequests","senderUid",uid),getAll("internalTransferRequests","recipientUid",uid),
   getAll("deposits","uid",uid).catch(()=>[]),getAll("withdrawals","uid",uid).catch(()=>[])
  ]);
  const profile=profileSnap.exists()?profileSnap.data():{},wallet=walletSnap.exists()?walletSnap.data():null;
  const byTime=(a,b)=>ms(b.createdAt||b.updatedAt||b.time)-ms(a.createdAt||a.updatedAt||a.time);
  const allLedgerRows=[...ledger,...profileUsdtLedger,...profileAssetLedger];
  const ledgerSeen=new Set(),allLedgers=allLedgerRows.filter(x=>{
   const type=String(x.type||x.eventType||"").toLowerCase(),asset=String(x.asset||"USDT").toUpperCase();
   const amount=num(x.amount??x.amountUSDT??x.quantity),stamp=ms(x.createdAt||x.submittedAt);
   const before=x.balanceBefore??x.balanceBeforeUSDT??"",after=x.balanceAfter??x.balanceAfterUSDT??"";
   const reference=x.transactionHash||x.txHash||x.requestId||"";
   const signature="sig:"+[type,asset,amount,stamp,before,after].join("|");
   const keys=[signature,...(reference?["ref:"+reference]:[])];
   if(keys.some(key=>ledgerSeen.has(key)))return false;keys.forEach(key=>ledgerSeen.add(key));return true;
  });
  [ledger,serverTrades,profileUsdtLedger,profileAssetLedger,allLedgers,deposits,withdrawals,activity,logins,sentTransfers,receivedTransfers,sentRequests,receivedRequests,legacyDepositByUser,legacyWithdrawByUser].forEach(a=>a.sort(byTime));
  const transferIds=new Set(),transfers=[...sentTransfers.map(x=>({...x,direction:"Sent"})),...receivedTransfers.map(x=>({...x,direction:"Received"}))].filter(x=>{const k=x.id+":"+x.direction;if(transferIds.has(k))return false;transferIds.add(k);return true;}).sort(byTime);
  const holdings=wallet?.holdings&&typeof wallet.holdings==="object"?Object.entries(wallet.holdings).filter(([,q])=>num(q)>0):[];
  const symbols=[...new Set(holdings.map(([a])=>a.toUpperCase()).filter(a=>a!=="USDT"))],prices={USDT:1};
  if(symbols.length){
   try{const response=await fetch("https://api.binance.com/api/v3/ticker/price",{cache:"no-store"});if(response.ok){const ticks=await response.json(),needed=new Set(symbols.filter(s=>s!=="XAU").map(s=>s+"USDT"));ticks.forEach(t=>{if(needed.has(t.symbol)&&num(t.price)>0)prices[t.symbol.slice(0,-4)]=num(t.price);});}}catch(e){console.warn("Could not load live coin prices",e);}
   if(symbols.includes("XAU"))try{const r=await fetch("https://fapi.binance.com/fapi/v1/ticker/price?symbol=XAUUSDT",{cache:"no-store"});if(r.ok){const t=await r.json();if(num(t.price)>0)prices.XAU=num(t.price);}}catch(e){console.warn("Could not load gold price",e);}
  }
  const holdingRows=holdings.map(([asset,quantity])=>{const price=prices[asset.toUpperCase()]||0;return tr([asset.toUpperCase(),fmt(quantity),price?fmt(price,2):"Price unavailable",price?fmt(num(quantity)*price,2)+" USDT":"Not included in valued total"]);});
  const holdingsValue=holdings.reduce((s,[a,q])=>s+num(q)*(prices[a.toUpperCase()]||0),0),cash=num(wallet?.balance),portfolio=cash+holdingsValue;
  const ledgerRows=allLedgers.map(x=>tr([date(x.createdAt),x.type||x.eventType||x.asset||"Wallet change",x.asset||"USDT",fmt(x.amount??x.amountUSDT??x.quantity),x.balanceBefore??x.balanceBeforeUSDT??"—",x.balanceAfter??x.balanceAfterUSDT??"—",x.status||"Recorded",x.reason||x.requestId||x.transactionHash||"—"]));
  const requestRows=items=>items.map(x=>tr([date(x.createdAt||x.submittedAt),x.asset||x.coin||"—",x.network||x.chain||x.destinationAddress||x.walletAddress||"—",fmt(x.amount??x.amountUSDT??x.quantity),x.status||"pending",x.transactionHash||x.txHash||x.requestId||"—"]));
  const activityRows=activity.map(x=>tr([date(x.createdAt),x.type||x.eventType||"activity",x.title||x.action||"—",x.details||x.description||"—",x.status||"Recorded"]));
  const loginRows=logins.filter(x=>["login","logout","registration","sign_in","sign_out"].includes(String(x.eventType||x.type||"").toLowerCase())).map(x=>tr([date(x.createdAt),x.eventType||x.type,x.device||"—",x.browser||"—",x.timezone||"—"]));
  const transferRows=transfers.map(x=>tr([date(x.createdAt),x.direction,x.asset||"USDT",fmt(x.amount),x.status||"Completed",x.direction==="Sent"?(x.recipientName||x.recipientUid||"—"):(x.senderName||x.senderUid||"—")]));
  const requestTransferRows=[...sentRequests.map(x=>({...x,direction:"Sent request"})),...receivedRequests.map(x=>({...x,direction:"Received request"}))].sort(byTime).map(x=>tr([date(x.createdAt),x.direction,x.asset||"USDT",fmt(x.amount),x.status||"pending",x.senderUid||"—",x.recipientUid||"—"]));
  const tradeHistory=Array.isArray(wallet?.history)?wallet.history:[];
  const serverTradeIds=new Set(serverTrades.flatMap(x=>[x.id,x.tradeId,x.serverTradeId].filter(Boolean).map(String)));
  const legacyTradeHistory=tradeHistory.filter(x=>(x.kind==="quick-result"||x.serverTradeId||x.type==="quick-result")&&!serverTradeIds.has(String(x.serverTradeId||x.tradeId||x.id||"")));
  const earningsTrades=[...serverTrades,...legacyTradeHistory];
  const tradePnl=x=>Number(x.pnlUSDT??x.pnl??x.profitLoss??x.balanceAdjustment);
  const completedEarnings=earningsTrades.filter(x=>Number.isFinite(tradePnl(x)));
  const totalTradingProfit=completedEarnings.reduce((sum,x)=>sum+Math.max(0,tradePnl(x)),0);
  const totalTradingLoss=completedEarnings.reduce((sum,x)=>sum+Math.max(0,-tradePnl(x)),0);
  const netTradingEarnings=totalTradingProfit-totalTradingLoss;
  const tradingWins=completedEarnings.filter(x=>tradePnl(x)>0).length,tradingLosses=completedEarnings.filter(x=>tradePnl(x)<0).length;
  const earningsRows=completedEarnings.slice().sort(byTime).map(x=>{
   const pnl=tradePnl(x),result=String(x.status||(pnl>0?"win":pnl<0?"loss":"even")).toUpperCase();
   return tr([date(x.completedAt||x.time||x.createdAt),x.symbol||x.asset||"—",x.side||x.direction||"—",fmt(x.amountUSDT??x.amount??x.amountFunding??x.qty),(pnl>0?"+":"")+fmt(pnl,2)+" USDT",result]);
  });
  const earningsPanel='<section class="content-panel"><h3>Trading earnings · profit &amp; loss</h3><p class="muted">Totals use completed server trade-ledger records. Legacy completed quick-trade results are included only when no matching server ledger entry exists. This report is read-only.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0"><div class="content-panel"><small class="muted">Total trading profit</small><h2 style="color:#6ee7b7">+'+fmt(totalTradingProfit,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Total trading losses</small><h2 style="color:#fda4af">-'+fmt(totalTradingLoss,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Net earnings</small><h2 style="color:'+(netTradingEarnings>=0?'#6ee7b7':'#fda4af')+'">'+(netTradingEarnings>0?'+':'')+fmt(netTradingEarnings,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Completed results</small><h2>'+completedEarnings.length+'</h2><p class="muted">'+tradingWins+' wins · '+tradingLosses+' losses</p></div></div><h4>Completed trade results</h4>'+table(["Completed","Asset","Side","Trade amount","Profit / loss","Result"],earningsRows,"No completed trading profit/loss records found.")+'</section>';
  const tradeRows=tradeHistory.slice().sort(byTime).map(x=>tr([date(x.createdAt||x.time||x.updatedAt),x.side||x.type||"Trade",x.symbol||x.asset||"—",fmt(x.amount??x.amountUSDT??x.qty),x.status||"Recorded"]));
  const dayMap=new Map(),dayFor=record=>{const t=ms(record.createdAt||record.submittedAt||record.completedAt||record.time);if(!t)return null;const key=new Date(t).toISOString().slice(0,10),d=dayMap.get(key)||{date:key,deposits:0,withdrawals:0,ledgerIn:0,ledgerOut:0,events:0};dayMap.set(key,d);return d;};
  const amountOf=record=>num(record.amount??record.amountUSDT??record.quantity??record.qty);
  const completedStatuses=new Set(["approved","completed","confirmed","settled","success","successful","paid"]);
  const ledgerRefs=new Set(allLedgers.flatMap(x=>[x.requestId,x.transactionHash,x.txHash].filter(Boolean).map(String)));
  allLedgers.forEach(record=>{
   const d=dayFor(record);if(!d)return;const amount=amountOf(record),type=String(record.type||record.eventType||record.kind||"").toLowerCase();
   if(/deposit/.test(type))d.deposits+=amount;
   if(/withdraw|payout/.test(type))d.withdrawals+=amount;
   if(/deposit|credit|receive|reward|adjust.*add|transfer_received/.test(type))d.ledgerIn+=amount;
   if(/withdraw|debit|send|adjust.*subtract|transfer_sent/.test(type))d.ledgerOut+=amount;
   d.events++;
  });
  const addCompletedRequest=(record,kind)=>{
   const status=String(record.status||"").toLowerCase(),ref=String(record.requestId||record.transactionHash||record.txHash||record.id||"");
   if(!completedStatuses.has(status)|| (ref&&ledgerRefs.has(ref)))return;
   const d=dayFor(record);if(!d)return;if(kind==="deposit")d.deposits+=amountOf(record);else d.withdrawals+=amountOf(record);d.events++;
  };
  deposits.forEach(x=>addCompletedRequest(x,"deposit"));legacyDepositByUser.forEach(x=>addCompletedRequest(x,"deposit"));
  withdrawals.forEach(x=>addCompletedRequest(x,"withdraw"));legacyWithdrawByUser.forEach(x=>addCompletedRequest(x,"withdraw"));
  [...activity,...logins].forEach(record=>{const d=dayFor(record);if(d)d.events++;});
  const daily=[...dayMap.values()].sort((a,b)=>b.date.localeCompare(a.date)),dailyRows=daily.map(d=>tr([d.date,fmt(d.deposits,2),fmt(d.withdrawals,2),fmt(d.ledgerIn,2),fmt(d.ledgerOut,2),d.events]));
  const totalCount=allLedgers.length+deposits.length+withdrawals.length+activity.length+logins.length+transfers.length+sentRequests.length+receivedRequests.length+tradeHistory.length;
  body.innerHTML='<div style="display:grid;gap:14px"><section class="content-panel"><button type="button" class="icon-btn" id="ocWalletDetailsBack">← Back to users</button><h3>User account — complete available history</h3><p class="muted">'+esc(profile.displayName||[profile.firstName,profile.lastName].filter(Boolean).join(" ")||"User")+' · '+esc(profile.email||"")+'</p><p class="muted" style="overflow-wrap:anywhere">UID: '+esc(uid)+' · Account created: '+date(profile.createdAt||profile.registeredAt)+'</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px"><div class="content-panel"><small class="muted">Server USDT cash</small><h2>'+fmt(cash,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Holdings value</small><h2>'+fmt(holdingsValue,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Total portfolio</small><h2>'+fmt(portfolio,2)+' USDT</h2></div><div class="content-panel"><small class="muted">Available records</small><h2>'+totalCount+'</h2></div></div><p class="muted">Read-only. Wallet balance is not modified. Current holdings use live USDT prices when available; assets without a price are shown as unpriced and excluded from the total. Request records are not counted as completed deposits/withdrawals unless their status indicates completion.</p></section>'+earningsPanel+'<section class="content-panel"><h3>Current asset holdings — USDT equivalent</h3>'+table(["Asset","Quantity","Live price","USDT value"],holdingRows,"No current coin holdings.")+'<p class="muted">USDT cash: '+fmt(cash,2)+' · Priced holdings: '+fmt(holdingsValue,2)+' · Portfolio: '+fmt(portfolio,2)+' USDT</p></section><section class="content-panel"><h3>Daily deposit, withdrawal & wallet activity — all available dates</h3>'+table(["Day","Completed deposits","Completed withdrawals","Wallet credits*","Wallet debits*","Saved events"],dailyRows,"No dated server records found.")+'<p class="muted">*Ledger credit/debit totals are classified from recorded ledger types. Request totals and ledger totals are shown separately to avoid presenting requests as settled funds.</p></section><section class="content-panel"><h3>Wallet ledger — all matching records ('+ledger.length+')</h3>'+table(["Date","Type","Asset","Amount","Balance before","Balance after","Status","Reference / reason"],ledgerRows,"No wallet ledger records found.")+'</section><section class="content-panel"><h3>Deposit requests — all matching records ('+(deposits.length+legacyDepositByUser.length)+')</h3>'+table(["Submitted","Asset","Network / address","Amount","Status","Transaction / reference"],requestRows([...deposits,...legacyDepositByUser].sort(byTime)),"No deposit requests found.")+'</section><section class="content-panel"><h3>Withdrawal requests — all matching records ('+(withdrawals.length+legacyWithdrawByUser.length)+')</h3>'+table(["Submitted","Asset","Network / destination","Amount","Status","Transaction / reference"],requestRows([...withdrawals,...legacyWithdrawByUser].sort(byTime)),"No withdrawal requests found.")+'</section><section class="content-panel"><h3>Internal transfers — completed / recorded ('+transfers.length+')</h3>'+table(["Date","Direction","Asset","Amount","Status","Counterparty"],transferRows,"No internal transfers found.")+'</section><section class="content-panel"><h3>Internal transfer requests ('+requestTransferRows.length+')</h3>'+table(["Date","Direction","Asset","Amount","Status","Sender UID","Recipient UID"],requestTransferRows,"No transfer requests found.")+'</section><section class="content-panel"><h3>Trades — wallet snapshot history ('+tradeRows.length+')</h3>'+table(["Date","Side / type","Asset","Amount / quantity","Status"],tradeRows,"No trade history stored in the wallet snapshot.")+'</section><section class="content-panel"><h3>Account activity — all matching records ('+activity.length+')</h3>'+table(["Date","Type","Activity","Details","Status"],activityRows,"No account activity events found.")+'</section><section class="content-panel"><h3>Login / security events ('+loginRows.length+')</h3>'+table(["Date","Event","Device","Browser","Timezone"],loginRows,"No login records found in the audit feed.")+'</section><p class="muted">Coverage is every matching document currently returned by these Firestore collections. Older browser-only activity, deleted records, or activity never written to the server cannot be reconstructed.</p></div>';
  byId("ocWalletDetailsBack")?.addEventListener("click",()=>window.adminGetLiveCollection("Users"));
 }catch(error){console.error("Complete user account history failed",error);body.innerHTML='<div class="notice"><strong>Could not load account history.</strong><p>'+esc(error.code||error.message||"Firestore read failed")+'</p><p>Verify administrator access and read permissions for the account-history collections. No wallet balance or request was changed.</p><button type="button" class="icon-btn" id="ocWalletDetailsBack">← Back to users</button></div>';byId("ocWalletDetailsBack")?.addEventListener("click",()=>window.adminGetLiveCollection("Users"));}
};
window.__ocLoadCompleteAccountHistory=window.adminShowUserWalletDetails;
