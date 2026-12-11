import{initializeApp,getApps}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import{getAuth,onAuthStateChanged}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import{getFirestore,collection,addDoc,query,where,limit,onSnapshot,orderBy,serverTimestamp,doc,updateDoc,setDoc}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import{getStorage,ref as storageRef,uploadBytes,getBytes}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js";
const cfg={apiKey:"AIzaSyD4Z3QwuXDmyxsuCLfBxLoISd1oIf0FR4M",authDomain:"onchaincrypto-d976b.firebaseapp.com",projectId:"onchaincrypto-d976b",storageBucket:"onchaincrypto-d976b.firebasestorage.app",messagingSenderId:"74771017244",appId:"1:74771017244:web:97e8b7d49d5b0e602d79d9"},app=getApps()[0]||initializeApp(cfg),auth=getAuth(app),db=getFirestore(app),storage=getStorage(app),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const style=document.createElement("style");style.id="oc-single-assistant-theme";style.textContent=`
#oc-support-button{position:fixed;right:18px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:99998;width:58px;height:58px;border:1px solid rgba(32,217,255,.7);border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#102641,#071426);color:#20d9ff;box-shadow:0 8px 28px #0007,0 0 18px #20d9ff26;cursor:pointer}
#oc-support-unread{position:absolute;right:-3px;top:-3px;min-width:19px;height:19px;padding:0 4px;border-radius:12px;background:#f6465d;color:#fff;border:2px solid #071426;font:800 11px/19px Arial;text-align:center;box-sizing:border-box;display:none;box-shadow:0 2px 8px #0008}#oc-chat{display:none;position:fixed;right:16px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:99999;width:min(360px,calc(100vw - 28px));height:min(520px,calc(100dvh - 122px - env(safe-area-inset-bottom)));max-height:calc(100dvh - 122px - env(safe-area-inset-bottom));min-height:330px;background:#071426;color:#eaf6ff;border:1px solid #1b4263;border-radius:18px;box-shadow:0 18px 48px #0009;font:14px/1.5 Inter,Arial,sans-serif;overflow:hidden;flex-direction:column}
#oc-chat.open{display:flex}#oc-chat header{padding:14px;background:linear-gradient(110deg,#102641,#071426);border-bottom:1px solid #1b4263;display:flex;justify-content:space-between;align-items:center;color:#f2f8ff}#oc-chat header button{background:transparent;border:0;color:#20d9ff;font-size:25px}
#oc-body{padding:13px;overflow:auto;flex:1;min-height:0}#oc-chat input,#oc-chat textarea{box-sizing:border-box;width:100%;padding:10px;margin:5px 0 9px;border:1px solid #1b4263;border-radius:9px;background:#0b1b30;color:#eaf6ff}#oc-chat textarea{min-height:58px;resize:vertical}#oc-chat input::placeholder,#oc-chat textarea::placeholder{color:#91abc5}
#oc-chat .oc-btn{padding:10px 12px;border:0;border-radius:9px;background:linear-gradient(135deg,#20d9ff,#438dff);color:#03101e;font-weight:750;cursor:pointer}#oc-chat .oc-secondary{background:#102641;color:#eaf6ff;border:1px solid #1b4263}
#oc-chat .oc-ticket{width:100%;text-align:left;padding:9px;margin:4px 0;border:1px solid #1b4263;border-radius:9px;background:#0b1b30;color:#eaf6ff;cursor:pointer}#oc-chat .oc-ticket:hover{border-color:#20d9ff}
#oc-chat .oc-msg{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;margin:12px 0;max-width:92%;border:1px solid #1b4263;border-radius:12px;background:#102641;color:#eaf6ff;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;line-height:1.6}#oc-chat .oc-msg .oc-message-content{display:block;min-width:0;flex:1;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}#oc-chat .oc-msg .oc-message-time{margin-top:8px!important}#oc-chat .mine{margin-left:auto;background:#123a50;border-color:#16799b}\n#oc-chat .oc-admin-message{margin-right:auto;border-color:#8b6b2c;background:linear-gradient(145deg,#1b2b3e,#102033)}#oc-chat .oc-admin-message-logo{width:34px;height:34px;flex:0 0 34px;border-radius:50%;object-fit:cover;border:1px solid #d9ad55;box-shadow:0 0 12px #d9ad5540}#oc-chat .oc-message-content{min-width:0;flex:1}#oc-chat .oc-admin-badge{display:inline-block;margin-left:5px;padding:1px 5px;border:1px solid #9d7a35;border-radius:5px;color:#f2ce7b;font-size:9px;letter-spacing:.5px;vertical-align:middle}#oc-chat .oc-message-avatar{width:30px;height:30px;flex:0 0 30px;border-radius:50%;display:grid;place-items:center;background:#17456a;color:#bfe7ff;font-size:10px;font-weight:800}#oc-chat .oc-presence-line{display:flex;align-items:center;gap:6px;margin-top:3px;font-size:12px;color:#91abc5}#oc-chat .oc-presence-dot{width:7px;height:7px;border-radius:50%;background:#718096;display:inline-block}#oc-chat .oc-presence-dot.online{background:#35d477;box-shadow:0 0 8px #35d47799}#oc-chat .oc-typing-dots{display:inline-flex;gap:3px;margin-right:6px;vertical-align:middle}#oc-chat .oc-typing-dots i{width:5px;height:5px;border-radius:50%;background:#45d7f5;animation:ocTypingPulse 1s infinite ease-in-out}#oc-chat .oc-typing-dots i:nth-child(2){animation-delay:.15s}#oc-chat .oc-typing-dots i:nth-child(3){animation-delay:.3s}@keyframes ocTypingPulse{0%,60%,100%{opacity:.35;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
#oc-compose{padding:10px;border-top:1px solid #1b4263;display:none;background:#071426}#oc-error{color:#ff9aa9}#oc-bot-input{min-height:66px}#oc-compose-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}#oc-talk-agent-send{background:#102641;color:#f2ce7b;border:1px solid #9d7a35;padding:10px 12px;border-radius:9px;font-weight:750;cursor:pointer}#oc-talk-agent-send[aria-pressed="true"]{background:#25432f;border-color:#35d477;color:#baf5cd}#oc-send{min-width:76px}
@media(max-width:700px){#oc-support-button{right:14px;bottom:calc(96px + env(safe-area-inset-bottom))}#oc-chat{right:12px;bottom:calc(96px + env(safe-area-inset-bottom));width:min(360px,calc(100vw - 24px));height:min(520px,calc(100dvh - 118px - env(safe-area-inset-bottom)));max-height:calc(100dvh - 118px - env(safe-area-inset-bottom))}}

#oc-chat .oc-support-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}
#oc-chat .oc-support-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 13px;border-top:1px solid #1b4263}
#oc-chat .oc-support-modes button{min-width:0;padding:10px 8px;border:1px solid #29435e;border-radius:9px;background:#0b1b30;color:#c9d8e8;font-size:12px;font-weight:750;cursor:pointer}
#oc-chat .oc-support-modes button.active{border-color:#d9ad55;background:linear-gradient(135deg,#332b1c,#1a2635);color:#f2ce7b}
#oc-chat .oc-common-help{padding:5px 13px;border-bottom:1px solid #1b4263}
#oc-chat .oc-help-details>summary{display:inline-flex;align-items:center;gap:7px;min-height:22px;color:#91abc5;font-size:11px;font-weight:750;cursor:pointer;list-style:none;user-select:none}
#oc-chat .oc-help-details>summary::-webkit-details-marker{display:none}
#oc-chat .oc-help-details>summary::after{content:"＋";color:#d9ad55;font-size:12px}
#oc-chat .oc-help-details[open]>summary::after{content:"−"}
#oc-chat .oc-help-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:8px 0 5px}
#oc-chat .oc-help-options .oc-ticket{min-height:34px;text-align:center;font-weight:750;margin:0}
#oc-chat #oc-compose{gap:8px}
#oc-chat #oc-reply{min-height:58px;max-height:110px;margin:0}
#oc-chat #oc-compose-actions{justify-content:flex-end}
#oc-chat #oc-send{width:42px;height:40px;min-width:42px;padding:0;font-size:21px}
#oc-chat .oc-mode-welcome{padding:10px 11px;margin:2px 0 10px;border:1px solid #29435e;border-radius:11px;background:#0b1b30;color:#dbe8f5}
#oc-chat .oc-mode-welcome b{color:#f2ce7b}


#oc-chat .oc-common-help{padding:8px 13px 10px;border-bottom:1px solid #1b4263}
#oc-chat .oc-common-help>p{font-size:13px!important;font-weight:800!important;color:#f2ce7b!important;margin:3px 0 8px!important}
#oc-chat .oc-common-help .oc-ticket{min-height:38px;text-align:center;font-weight:750;margin:0;background:linear-gradient(135deg,#14283b,#0b1b30);border-color:#8b6b2c;color:#f2d18b}
#oc-chat #oc-send{width:auto;height:auto;min-width:76px;padding:10px 12px;font-size:14px}
#oc-chat #oc-compose-actions{justify-content:flex-start}
`;document.head.append(style);
const btn=document.getElementById("oc-support-button")||document.createElement("button");btn.id="oc-support-button";btn.type="button";btn.title="Open OnChainSpro Support";btn.setAttribute("aria-label","Open OnChainSpro AI Support");btn.innerHTML='<span aria-hidden="true" style="font-size:30px;line-height:1">🎧</span><span id="oc-support-unread" aria-label="Unread support messages"></span>';btn.style.setProperty("z-index","2147483647","important");
const box=document.createElement("section");box.id="oc-chat";box.innerHTML='<header><div><b>OnChainSpro Support</b><div id="oc-support-presence" class="oc-presence-line"><span class="oc-presence-dot"></span><span>Support Team · Offline</span></div></div><button id="oc-x" aria-label="Close">×</button></header><div id="oc-body"></div><div id="oc-compose"><textarea id="oc-reply" maxlength="2000" placeholder="Write a message to support…"></textarea><div id="oc-compose-actions"><button type="button" id="oc-talk-agent-send" aria-pressed="false">Talk to an agent</button><button class="oc-btn" id="oc-send">Send</button><span id="oc-state" role="status" aria-live="polite"></span></div></div>';document.body.append(btn,box);
const body=box.querySelector("#oc-body"),compose=box.querySelector("#oc-compose"),reply=box.querySelector("#oc-reply");
body.addEventListener("click",async event=>{
 const link=event.target.closest("[data-support-attachment]");if(!link)return;
 event.preventDefault();link.setAttribute("aria-busy","true");
 try{const bytes=await getBytes(storageRef(storage,link.dataset.supportAttachment)),blob=new Blob([bytes],{type:link.dataset.supportType||"application/octet-stream"}),url=URL.createObjectURL(blob),download=document.createElement("a");download.href=url;download.download=link.dataset.supportName||"support-attachment";document.body.append(download);download.click();download.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 catch(error){console.error("Could not download support attachment:",error);const state=box.querySelector("#oc-state");if(state)state.textContent="Attachment download failed: "+(error.code||"permission error");}
 finally{link.removeAttribute("aria-busy");}
});let user=null,selectedSupportTopic="",tickets=[],active=null,offT=null,offM=null,offTicket=null,typingTimer=null,presenceTimer=null,statusRefreshTimer=null,latestPresenceData={},aiHistory=[];function supportTime(v){if(!v)return 0;if(typeof v.toMillis==="function")return v.toMillis();if(typeof v.seconds==="number")return v.seconds*1000;const n=Date.parse(v);return Number.isFinite(n)?n:0}function formatSupportTime(v){const ms=supportTime(v);return ms?new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(ms)):"Just now";}function refreshSupportUnread(){const count=tickets.filter(t=>supportTime(t.lastAdminMessageAt)>supportTime(t.customerReadAt)).length,badge=btn.querySelector("#oc-support-unread");if(badge){badge.textContent=count>99?"99+":String(count);badge.style.display=count?"block":"none";badge.title=count+" unread support conversation"+(count===1?"":"s");}btn.setAttribute("aria-label",count?"OnChainSpro Support, "+count+" unread messages":"Open OnChainSpro Support");}async function markSupportMessagesRead(){if(!user||user.isAnonymous)return;const unread=tickets.filter(t=>supportTime(t.lastAdminMessageAt)>supportTime(t.customerReadAt));await Promise.all(unread.map(t=>updateDoc(doc(db,"supportTickets",t.id),{customerReadAt:serverTimestamp()}).catch(e=>console.warn("Could not mark support conversation read:",e))));}const AI_SUPPORT_ENDPOINT="https://onchainspro-ai-support.getachew21inj-uni.workers.dev/";let aiBusy=false;function customerTyping(on){if(active&&user)updateDoc(doc(db,'supportTickets',active),{customerTyping:!!on,typingUpdatedAt:serverTimestamp()}).catch(()=>{});}function customerHeartbeat(){if(active&&user&&document.visibilityState==='visible')updateDoc(doc(db,'supportTickets',active),{customerLastSeen:serverTimestamp()}).catch(()=>{});}function stopPresence(){clearInterval(presenceTimer);clearInterval(statusRefreshTimer);presenceTimer=null;statusRefreshTimer=null;latestPresenceData={};}function refreshCustomerPresence(){const d=latestPresenceData||{},seen=typeof d.lastSeen?.toMillis==="function"?d.lastSeen.toMillis():0,online=d.online===true&&!!seen&&Date.now()-seen<45000,typing=!!d.typing&&(Date.now()-(typeof d.typingUpdatedAt?.toMillis==="function"?d.typingUpdatedAt.toMillis():0)<8000),status=box.querySelector("#oc-support-presence"),el=body.querySelector("#oc-typing");if(status){status.innerHTML='<span class="oc-presence-dot '+(online?'online':'')+'"></span><span>Support Team · '+(online?'Online':'Offline')+'</span>';status.style.color=online?'#45d483':'#91abc5';}if(el)el.innerHTML=typing?'<span class="oc-typing-dots"><i></i><i></i><i></i></span>Support is typing…':'';}function stopCustomerTyping(){clearTimeout(typingTimer);typingTimer=null;customerTyping(false);}
const answers=[
{keys:["welcome","hello","hi","hey","good morning","good afternoon","good evening"],title:"Welcome",answer:"Welcome to Onchain! 👋 I can help with deposits, withdrawals, KYC, your wallet, markets and trading. Ask me anything or choose Talk to an agent for personal help."},
{keys:["what is onchain","about onchain","platform","features","what can i do","system","how to use","guide"],title:"Onchain platform guide",answer:"Onchain brings market information and account tools together. Home gives you an overview and quick actions. Markets shows listed assets, prices and charts. Trade opens the trading screen. Onchain Explorer helps you search assets and view market charts. Wallet shows balances and available asset actions. History shows recorded activity and performance. Copy Trading lets you review strategies and their risk. Profile manages your details, Financial shows wallet activity, Notifications shows account updates, and Support connects you with our team."},
{keys:["home","dashboard","quick actions"],title:"Home",answer:"Open Home for your Onchain overview, market highlights, portfolio information and quick links to common actions such as Markets, Trade, Wallet, Deposit, Withdraw, Convert and History."},
{keys:["account","sign up","register","registration","sign in","login","password","forgot"],title:"Account access",answer:"Choose Register to create your account, then use Login with your registered details. Use the password-reset option if you cannot sign in. Keep your password and verification codes private."},
{keys:["bitcoin","btc"],title:"Bitcoin (BTC)",answer:"Bitcoin (BTC) is the first widely adopted decentralized cryptocurrency. It operates on its own blockchain and is commonly used as a peer-to-peer digital asset and store-of-value alternative. Open Markets to view its listed price and chart, or Trade to view the available BTC pair."},
{keys:["ethereum","ether","eth"],title:"Ethereum (ETH)",answer:"Ethereum (ETH) is the native asset of the Ethereum network, a blockchain that supports smart contracts and decentralized applications. ETH is used for network fees and other activity across its ecosystem. View its market pair and chart in Markets."},
{keys:["bnb","binance coin","binance"],title:"BNB",answer:"BNB is the native token of the BNB Chain ecosystem. It is used for network fees and applications across that ecosystem. Check Markets for the listed BNB pair and current chart."},
{keys:["xrp","ripple"],title:"XRP",answer:"XRP is the digital asset associated with the XRP Ledger, a network designed for fast value transfers. It is distinct from the Ripple company. Open Markets to view its listed price and chart."},
{keys:["usdt","tether","stablecoin"],title:"Tether (USDT)",answer:"USDT is a stablecoin issued by Tether and designed to track the value of the US dollar. Its market price is intended to stay close to 1 USDT per USD, but it is not a bank deposit and carries issuer, reserve, network and market risks. Always choose the correct network when transferring USDT."},
{keys:["solana","sol"],title:"Solana (SOL)",answer:"Solana (SOL) is the native asset of the Solana blockchain, a network built for fast, low-cost transactions and applications. SOL is used for network fees and staking. View its listed market pair and chart in Markets."},
{keys:["gold","xau","xau/usdt","xau usdt","trade gold"],title:"Gold (XAU/USDT)",answer:"Gold is a precious metal, not a cryptocurrency. XAU is the market symbol for one troy ounce of gold; XAU/USDT expresses the gold price quoted in USDT. Choose Trade Gold on Home or search XAU in Markets/Explorer to view the available gold market information and chart. Check the product details before trading."},
{keys:["stocks","stock market","equities"],title:"Market coverage",answer:"Onchain market tools focus on cryptocurrency and Gold market exposure such as XAU/USDT. Open Markets to see the assets and pairs currently listed on the platform."},
{keys:["market","price","chart","markets","listed assets"],title:"Markets",answer:"Open Markets to browse listed assets and pairs, check displayed prices and market changes, and open charts. Select an asset or pair to inspect its market information. Prices can change quickly."},
{keys:["how to start trade","start trading","start a trade","how do i trade","trade","buy","sell","quick trade","order","duration","expiry"],title:"Trading",answer:"Open Trade or choose an asset from Markets. Select the available pair and Buy or Sell direction, enter the amount and duration where offered, then review the entry price and all trade details before confirming. When a timed trade completes, review the result and profit or loss shown. Market movement can cause losses; no result is guaranteed."},
{keys:["browser","explorer","search asset","search coin","onchain explorer"],title:"Onchain Explorer",answer:"Open Onchain Explorer to search for Bitcoin, Ethereum, BNB, XRP, USDT, Solana or Gold. Use the results to view available market information and open an Onchain chart. The separate Google Search option searches the wider web."},
{keys:["deposit","fund","add money","add funds","deposit address","transaction hash","txid"],title:"Deposit",answer:"Open Wallet and choose Deposit. Select the asset and supported network, copy the displayed deposit address and send only that asset over the matching network. Check the address, network and any required memo/tag carefully before sending. Blockchain transfers are generally irreversible."},
{keys:["withdraw","cash out","payout","withdrawal"],title:"Withdraw",answer:"Open Wallet and choose Withdraw. Select the asset and network, enter the destination address and amount, then review the details and any displayed fee before submitting. Match the destination network exactly and check your withdrawal status in Wallet or Financial."},
{keys:["send","transfer","send coin","send usdt","internal transfer"],title:"Send and transfer",answer:"Use Send or Transfer where available to send supported assets to another Onchain user or destination shown by the platform. Confirm the recipient, asset and amount before sending. If the option asks for a network address, verify the network as well."},
{keys:["convert","swap","exchange assets","conversion"],title:"Convert",answer:"Open Wallet → Convert to select the From and To assets and enter an amount. The screen displays an estimated rate and a 0.1% conversion fee. Important: the current Convert screen states that it is a displayed balance view only and does not submit an exchange order. Review the on-screen notice before relying on a conversion."},
{keys:["how do i use my wallet","my wallet","wallet balance","view my balance","asset balance"],title:"Wallet",answer:"Open Wallet to view your total balance and coin holdings. Available actions include Deposit, Withdraw, Convert and Send. Before any transfer, verify the asset, destination and network. Never share your password, private key or recovery phrase."},
{keys:["history","transaction history","trade history","performance","7 day"],title:"History",answer:"Open History to review recorded activity and the available 7-day performance summary. Check the relevant transaction or trade details if you need to follow up on an action."},
{keys:["copy trade","copy trading","strategy","strategies"],title:"Copy Trading",answer:"Open Copy Trading to explore available strategy profiles, market focus, approach and stated risk information. Review the strategy, volatility, holding period and potential drawdowns carefully. Past performance or a strategy description does not guarantee future results."},
{keys:["profile","edit profile","avatar","picture","personal details"],title:"Profile",answer:"Open Profile to review and update your personal account details and profile picture. Keep your account information accurate and protect your sign-in credentials."},
{keys:["financial","financial page","wallet activity","transfers page"],title:"Financial",answer:"Open Financial to review wallet-related activity, transfers and transaction information available to your account."},
{keys:["notification","notifications","alert","admin reply","message alert"],title:"Notifications",answer:"Open Notifications to review account updates and alerts. When an agent replies to your support conversation, the reply is also shown in your Notifications and in the conversation."},
{keys:["kyc","verify identity","verification","identity","document"],title:"Identity verification",answer:"Open Identity Verification to follow the displayed steps and check your verification status. Submit only accurate information through the platform's secure verification flow."},
{keys:["settings","security","password change","preferences","2fa"],title:"Settings and security",answer:"Open Settings to review the account preferences and security options available to you. Use a strong, unique password and never share verification codes, private keys or recovery phrases."},
{keys:["wrong address","address wrong","wrong network","network mismatch","sent to wrong","sent on wrong","recover deposit","recover funds","lost funds"],title:"Address and network safety",answer:"Always match the asset, address and network exactly, and include any required memo or tag. If you sent funds incorrectly, choose Talk to an agent and provide the transaction hash, asset and network. Recovery is not guaranteed. Never share a password or recovery phrase."},
{keys:["network","trc20","erc20","bep20","polygon","bitcoin network","solana network"],title:"Networks",answer:"The supported networks are shown for each asset in Wallet. The sending and receiving networks must match exactly. A coin can exist on more than one network, so do not choose a network based only on the asset name."},
{keys:["fee","charge","commission","spread","minimum"],title:"Fees and limits",answer:"Review the fee, network cost, minimum and any other terms displayed on the relevant screen before confirming. If a fee or limit is unclear, choose Talk to an agent before proceeding."},
{keys:["support","agent","human","person","admin","help"],title:"Talk to an agent",answer:"For account-specific help, choose Talk to an agent and send a private message. Our support team can reply in your conversation; replies also appear in Notifications, with email alerts when available."}
];

function botAnswer(q){const s=String(q||"").trim().toLowerCase();if(/^(hi|hello|hey|good morning|good afternoon|good evening|greetings)[!.\s]*$/.test(s))return "Welcome to Onchain! 👋 I can help with deposits, withdrawals, KYC, your wallet, markets and trading. Ask me anything or choose Talk to an agent for personal help.";for(const item of answers){if(item.keys.some(k=>s.includes(k)))return item.answer}return "I can help with Onchain accounts, deposits, withdrawals, KYC, Wallet, Markets, crypto, Gold and trading. Try asking in your own words, or choose Talk to an agent for personal support."}


const SUPPORT_WALLET_API="https://onchainspro-wallet-api-v2.getachew21-inj-uni.workers.dev";
async function loadSupportAccountContext(signedIn,token,message){
 const topic=String(message||"").toLowerCase();
 const needsWallet=/wallet|balance|holding|deposit|withdraw|withdrawal|transaction|history|trade|trading|order|profit|loss|account status|funds|available amount/.test(topic);
 if(!needsWallet)return "";
 const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
 const snapshot={source:"authenticated OnChainSpro wallet API",scope:"Read-only snapshot for the currently signed-in user. This is not permission to change balances or submit financial actions."};
 try{
  const response=await fetch(SUPPORT_WALLET_API+"/v1/wallet",{method:"GET",headers,cache:"no-store"});
  if(response.ok){
   const payload=await response.json(),wallet=payload.wallet||{};
   const holdings=wallet.holdings&&typeof wallet.holdings==="object"&&!Array.isArray(wallet.holdings)?wallet.holdings:{};
   const safeNumber=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))?Number(value):null;
   snapshot.wallet={balanceUSDT:safeNumber(wallet.balance),holdings:Object.fromEntries(Object.entries(holdings).filter(([asset,value])=>/^[A-Z0-9]{2,12}$/.test(asset)&&safeNumber(value)!==null).slice(0,60).map(([asset,value])=>[asset,safeNumber(value)])),lastUpdated:payload.updateTime||null};
  }else snapshot.walletUnavailable=response.status===404?"No canonical wallet record was returned for this signed-in account.":"Wallet snapshot is temporarily unavailable (HTTP "+response.status+").";
 }catch(error){snapshot.walletUnavailable="Wallet snapshot could not be reached. Do not guess the user's balance.";}
 if(/trade|trading|order|profit|loss|history/.test(topic)){
  try{
   const response=await fetch(SUPPORT_WALLET_API+"/v1/trades",{method:"GET",headers,cache:"no-store"});
   if(response.ok){
    const payload=await response.json();
    const safeTrade=t=>{const safeNumber=value=>value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value))?Number(value):null;return {symbol:String(t.symbol||""),direction:String(t.direction||t.side||""),status:String(t.status||""),amountUSDT:safeNumber(t.amountUSDT),entryPrice:safeNumber(t.entryPrice),exitPrice:safeNumber(t.exitPrice),pnlUSDT:safeNumber(t.pnlUSDT),expiresAt:t.expiresAt||null,completedAt:t.completedAt||null};};
    snapshot.trades={active:(Array.isArray(payload.activeTrades)?payload.activeTrades:[]).slice(0,10).map(safeTrade),recent:(Array.isArray(payload.recentTrades)?payload.recentTrades:[]).slice(0,5).map(safeTrade)};
   }else snapshot.tradesUnavailable="Trade records are temporarily unavailable (HTTP "+response.status+").";
  }catch(error){snapshot.tradesUnavailable="Trade records could not be reached. Do not guess trade status or results.";}
 }
 snapshot.notAvailableThroughTheseEndpoints=["deposit request status","withdrawal request status","KYC review status","profile changes","submitting deposits or withdrawals","conversions or transfers"];
 return JSON.stringify(snapshot);
}

window.onchainAskSupport=async function(question){
 const message=String(question||"").trim();
 if(!message)return {reply:"Please type a question.",source:"local"};
 try{
  const signedIn=auth.currentUser;
  if(signedIn&&!signedIn.isAnonymous){
   const token=await signedIn.getIdToken();
   const accountSnapshot=await loadSupportAccountContext(signedIn,token,message);
   const supportInstructions="You are the OnChainSpro platform support assistant. Give practical, accurate step-by-step help about registration and login; profile and KYC identity verification; wallet balances and activity; crypto deposits and network/address/memo safety; withdrawals, fees and status; supported asset sending and internal transfers; conversion; buying and selling; trading tools and markets; notifications; account security; and contacting the admin support team. Explain where users should navigate in OnChainSpro. An authenticated, read-only account snapshot may be appended below: use it only for the currently signed-in user's wallet and trade facts, distinguish unavailable data from zero, and never reveal internal identifiers. The wallet API currently exposes wallet reads and trade records only; it does not expose deposit/withdrawal request status, KYC status, or permission to perform account actions. Do not claim to have submitted or completed a deposit, withdrawal, conversion, transfer, trade, balance change, or profile/KYC action. Do not invent enabled features, deposit addresses, supported networks, fees, transaction completion, account status, or admin actions. Direct users to the platform's existing authenticated screen for supported actions and require their review/confirmation there. Tell users to contact an agent for account-specific checks. Never request passwords, one-time codes, private keys or recovery phrases.";
   const response=await fetch(AI_SUPPORT_ENDPOINT,{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({platform:"onchainspro",message,history:aiHistory.slice(-8),context:supportInstructions+(accountSnapshot?"\\n\\nVerified read-only account snapshot (JSON): "+accountSnapshot:"")})});
   const payload=await response.json().catch(()=>({}));
   const replyText=String(payload.reply||payload.answer||payload.response||payload.choices?.[0]?.message?.content||"").trim();
   if(response.ok&&replyText){aiHistory.push({role:"user",content:message},{role:"assistant",content:replyText});return {reply:replyText,source:"ai"};}
   console.warn("OnChain AI support returned an unavailable response:",response.status);
  }
 }catch(error){console.warn("OnChain AI support request failed; using built-in help:",error);}
 return {reply:botAnswer(message),source:"help"};
};

function addBubble(text,who="bot"){const d=document.createElement("div");d.className="oc-msg"+(who==="user"?" mine":"");d.textContent=text;body.append(d);body.scrollTop=body.scrollHeight;return d}
function showHome(){
  markSupportMessagesRead();
  selectedSupportTopic="";
  stopCustomerTyping();stopPresence();offM?.();offTicket?.();offM=null;offTicket=null;
  const activeTickets=tickets.filter(t=>["open","in_progress"].includes(String(t.status||"open"))).sort((a,b)=>{
    const time=x=>typeof x.updatedAt?.toMillis==="function"?x.updatedAt.toMillis():Date.parse(x.updatedAt||x.createdAt||0)||0;
    return time(b)-time(a);
  });
  const latest=activeTickets[0]||tickets.slice().sort((a,b)=>{
    const time=x=>typeof x.updatedAt?.toMillis==="function"?x.updatedAt.toMillis():Date.parse(x.updatedAt||x.createdAt||0)||0;
    return time(b)-time(a);
  })[0];
  if(latest){openTicket(latest.id);return;}
  newTicket();
}
function renderQuickHelp(){
  const wrap=document.createElement("section");
  wrap.className="oc-common-help";
  wrap.innerHTML='<p style="color:#91abc5;margin:4px 0 7px;font-weight:750;font-size:13px">Support topics</p><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px"><button type="button" class="oc-ticket" data-topic="Deposit" data-q="How do I make a deposit?">↓ Deposit</button><button type="button" class="oc-ticket" data-topic="Withdrawal" data-q="How do I withdraw?">↑ Withdraw</button><button type="button" class="oc-ticket" data-topic="KYC / Identity verification" data-q="How do I complete KYC?">✓ KYC</button><button type="button" class="oc-ticket" data-topic="Registration" data-q="How do I register or sign in?">Registration</button></div>';
  wrap.querySelectorAll("[data-q]").forEach(button=>button.addEventListener("click",()=>{
    selectedSupportTopic=button.dataset.topic||"";
    const messages=body.querySelector("#oc-messages");
    if(!messages)return;
    const userBubble=document.createElement("div");userBubble.className="oc-msg mine";userBubble.textContent=button.dataset.q;
    const answerBubble=document.createElement("div");answerBubble.className="oc-msg";answerBubble.textContent=botAnswer(button.dataset.q);
    messages.append(userBubble,answerBubble);body.scrollTop=body.scrollHeight;
    const state=box.querySelector("#oc-state");if(state)state.textContent="Topic selected: "+selectedSupportTopic+". Ask an agent if you need account-specific help.";
  }));
  return wrap;
}
async function newTicket(){
  active=null;offM?.();offTicket?.();offM=null;offTicket=null;stopPresence();
  body.innerHTML='<div id="oc-messages"></div><div id="oc-typing" aria-live="polite" style="min-height:20px;color:#91abc5;font-size:12px"></div>';body.prepend(renderQuickHelp());
  compose.style.display="block";reply.value="";
  const agentButton=box.querySelector("#oc-talk-agent-send");
  if(agentButton){agentButton.disabled=!user||user.isAnonymous;agentButton.setAttribute("aria-pressed","false");}
  const state=box.querySelector("#oc-state");if(state)state.textContent=(!user||user.isAnonymous)?"Please sign in to send a private support message.":"";
  if(!user||user.isAnonymous)body.insertAdjacentHTML("beforeend",'<p style="color:#b2c5dc">Please sign in to start a private support conversation.</p>');
}
function openTicket(id){stopPresence();active=id;offM?.();offTicket?.();const t=tickets.find(x=>x.id===id);presenceTimer=setInterval(customerHeartbeat,20000);statusRefreshTimer=setInterval(refreshCustomerPresence,5000);customerHeartbeat();body.innerHTML='<div id="oc-messages">Loading…</div><div id="oc-typing" aria-live="polite" style="min-height:20px;color:#91abc5;font-size:12px"></div>';body.prepend(renderQuickHelp());compose.style.display="block";reply.value="";offM=onSnapshot(query(collection(db,"supportTickets",id,"messages"),orderBy("createdAt","asc"),limit(200)),s=>{const el=body.querySelector("#oc-messages");if(!el)return;el.innerHTML=s.docs.map(d=>{const m=d.data(),adminMessage=m.senderRole==="admin"||m.senderRole==="support"||m.source==="admin-support",directAdminMessage=adminMessage&&t?.source==="admin-direct",mine=m.senderUid===user.uid,sender=mine?"":adminMessage?"OnChainSpro Support":m.senderName||"Support";return '<div class="oc-msg '+(mine?"mine":"")+(adminMessage?" oc-admin-message":"")+'">'+(directAdminMessage?'<img class="oc-admin-message-logo" src="/icons/onchainspro-profile.svg" alt="OnChainSpro Support logo">':(adminMessage?'<span class="oc-message-avatar" aria-hidden="true">🤖</span>':""))+'<div class="oc-message-content" data-message-text="'+esc(m.text)+'">'+(sender?'<b>'+esc(sender)+'</b><br>':"")+esc(m.text)+(m.attachment?'<br><a href="#" data-support-attachment="'+esc(m.attachment.path)+'" data-support-name="'+esc(m.attachment.name||"attachment")+'">📎 '+esc(m.attachment.name||"Open attachment")+'</a>':"")+'<small class="oc-message-time" style="display:block;margin-top:5px;color:#91abc5;font-size:10px">'+esc(formatSupportTime(m.createdAt))+'</small>'+(m.editedAt?'<small style="display:block;color:#91abc5;font-size:10px">Edited</small>':'')+(mine?'<button type="button" data-edit-message="'+esc(d.id)+'" style="margin-top:6px;padding:3px 8px;border:1px solid #42647b;border-radius:7px;background:#0b1b30;color:#9ddfff;font-size:11px">Edit</button>':'')+'</div></div>'}).join("")||"No messages yet";el.querySelectorAll("[data-edit-message]").forEach(button=>button.addEventListener("click",()=>{const message=s.docs.find(item=>item.id===button.dataset.editMessage);if(message)void editCustomerMessage(message.id,message.data().text||"");}));},e=>{const el=body.querySelector("#oc-messages");if(el)el.textContent="Chat unavailable: "+e.message});offTicket=onSnapshot(doc(db,"supportPresence","admin"),snap=>{latestPresenceData=snap.data()||{};refreshCustomerPresence();});}
async function editCustomerMessage(messageId,oldText){const next=window.prompt("Edit your support message:",oldText);if(next===null)return;const text=String(next).trim(),state=box.querySelector("#oc-state");if(!text||text.length>3000){if(state)state.textContent="Message must contain 1–3000 characters.";return;}try{await updateDoc(doc(db,"supportTickets",active,"messages",messageId),{text,editedAt:serverTimestamp(),editedBy:user.uid});const ticket=tickets.find(t=>t.id===active);if(ticket?.lastMessage===oldText)await updateDoc(doc(db,"supportTickets",active),{lastMessage:text,updatedAt:serverTimestamp()});if(state)state.textContent="Message updated.";}catch(error){if(state)state.textContent="Message could not be edited: "+error.message;}}
function selectSupportAgent(){const b=box.querySelector("#oc-talk-agent-send"),state=box.querySelector("#oc-state");if(!user||user.isAnonymous){if(state)state.textContent="Please sign in to send a message.";return;}b.setAttribute("aria-pressed","true");if(state)state.textContent="";reply.focus();}box.querySelector("#oc-talk-agent-send").onclick=selectSupportAgent;
reply.addEventListener("input",()=>{customerTyping(!!reply.value.trim());clearTimeout(typingTimer);if(reply.value.trim())typingTimer=setTimeout(stopCustomerTyping,1800);});reply.addEventListener("blur",stopCustomerTyping);async function sendSupportMessage(rawMessage=reply.value){
 const message=String(rawMessage||"").trim(),state=box.querySelector("#oc-state"),sendButton=box.querySelector("#oc-send");
 if(!message||!user||user.isAnonymous){if(state)state.textContent="Please sign in to send a private support message.";return false;}
 if(sendButton.disabled)return false;
 reply.value=message;sendButton.disabled=true;let stage="checking sign-in",messageSaved=false;
 try{
  stopCustomerTyping();
  if(!active){stage="creating support conversation";const ticket=await addDoc(collection(db,"supportTickets"),{ownerUid:user.uid,customerEmail:user.email||"",customerName:user.displayName||"Customer",subject:selectedSupportTopic?"Support: "+selectedSupportTopic:"Support conversation",status:"open",createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:message,source:"website-chat"});active=ticket.id;}
  stage="saving customer message";await addDoc(collection(db,"supportTickets",active,"messages"),{senderUid:user.uid,senderRole:"customer",senderName:user.displayName||user.email||"Customer",text:message,createdAt:serverTimestamp()});messageSaved=true;await updateDoc(doc(db,"supportTickets",active),{lastCustomerMessageAt:serverTimestamp()}).catch(e=>console.warn("Support unread marker could not be updated:",e));reply.value="";
  stage="updating conversation preview";
  try{await updateDoc(doc(db,"supportTickets",active),{updatedAt:serverTimestamp(),lastMessage:message});}
  catch(previewError){console.warn("Support message saved, but conversation preview could not be updated:",previewError);}
  if(state)state.textContent="";
  if(!offM)openTicket(active);
  return true;
 }catch(e){
  if(state)state.textContent=messageSaved?"Message sent, but chat refresh failed.":"Message could not be sent: "+e.message;
  return messageSaved;
 }finally{sendButton.disabled=false;}
}
box.querySelector("#oc-send").onclick=()=>{void sendSupportMessage(reply.value)};
async function sendSupportAttachment(file){
 if(!file||!user||user.isAnonymous)return false;
 const allowed=["image/png","image/jpeg","image/webp","application/pdf"];
 if(!allowed.includes(file.type)||file.size<=0||file.size>5*1024*1024){const state=box.querySelector("#oc-state");if(state)state.textContent="Choose a PNG, JPG, WebP or PDF file up to 5 MB.";return false;}
 const state=box.querySelector("#oc-state");let ticketId=active;
 try{
  if(!ticketId){const ticket=await addDoc(collection(db,"supportTickets"),{ownerUid:user.uid,customerEmail:user.email||"",customerName:user.displayName||"Customer",subject:"Support conversation",status:"open",createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:"Attachment: "+file.name,source:"website-chat"});ticketId=ticket.id;active=ticketId;}
  const safeName=String(file.name||"attachment").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,100)||"attachment";
  const path="supportAttachments/"+user.uid+"/"+ticketId+"/"+Date.now()+"-"+safeName;
  const uploaded=await uploadBytes(storageRef(storage,path),file,{contentType:file.type,customMetadata:{uid:user.uid,ticketId}});
  await addDoc(collection(db,"supportTickets",ticketId,"messages"),{senderUid:user.uid,senderRole:"customer",senderName:user.displayName||user.email||"Customer",text:"Attachment: "+safeName,attachment:{name:safeName,contentType:file.type,size:file.size,path},createdAt:serverTimestamp()});
  await updateDoc(doc(db,"supportTickets",ticketId),{updatedAt:serverTimestamp(),lastMessage:"Attachment: "+safeName,lastCustomerMessageAt:serverTimestamp()});
  if(!offM)openTicket(ticketId);if(state)state.textContent="";return true;
 }catch(error){console.error("Support attachment upload failed:",error);if(state)state.textContent="Attachment upload failed: "+(error.code||error.message||"connection error");return false;}
}
window.onchainAgentBridge={
 open(){
  // Initialize/reuse the existing private support conversation without opening a second chat window.
  showHome();
  if(window.__onchainAgentMirror)return;
  const mirror=()=>{const rows=Array.from(body.querySelectorAll("#oc-messages .oc-msg")).map(node=>({text:node.querySelector(".oc-message-content")?.dataset.messageText||node.innerText||"",time:node.querySelector(".oc-message-time")?.textContent||"",mine:node.classList.contains("mine"),admin:node.classList.contains("oc-admin-message")}));window.dispatchEvent(new CustomEvent("onchain-agent-messages",{detail:rows}));};
  const observer=new MutationObserver(mirror);observer.observe(body,{childList:true,subtree:true,characterData:true});window.__onchainAgentMirror=observer;mirror();
 },
 send(message){const value=String(message||"").trim();if(!value||!user||user.isAnonymous)return Promise.resolve(false);return sendSupportMessage(value);},
 attach(file){return sendSupportAttachment(file);}
};
function isPageVisible(id){const page=document.getElementById(id);if(!page||page.classList.contains("hidden"))return false;const style=getComputedStyle(page);return style.display!=="none"&&style.visibility!=="hidden"}function isHomeSurfaceVisible(){const publicPage=document.getElementById("page-public-market");if(publicPage&&!publicPage.classList.contains("hidden")){const publicStyle=getComputedStyle(publicPage);if(publicStyle.display!=="none"&&publicStyle.visibility!=="hidden")return true}const activeUser=window.ocFirebaseAuth?.currentUser||window.onchaincryptoCurrentUser||user;if(!activeUser||activeUser.isAnonymous)return false;const page=document.getElementById("page-home");if(!page||page.classList.contains("hidden"))return false;const style=getComputedStyle(page);return style.display!=="none"&&style.visibility!=="hidden"}function isSupportPageVisible(){const activeUser=window.ocFirebaseAuth?.currentUser||window.onchaincryptoCurrentUser||user;return !!activeUser&&!activeUser.isAnonymous&&isPageVisible("page-support")}
function syncHomeVisibility(){const visible=isHomeSurfaceVisible();btn.style.setProperty("display",visible?"flex":"none","important");btn.setAttribute("aria-hidden",String(!visible));btn.tabIndex=visible?0:-1;if(!visible)box.classList.remove("open")}
const onlineCount=document.getElementById("oc-support-online-count");
let onlineSessionId="";
try{onlineSessionId=sessionStorage.getItem("oc_support_presence_session")||crypto.randomUUID();sessionStorage.setItem("oc_support_presence_session",onlineSessionId);}catch(_){onlineSessionId="tab-"+Math.random().toString(36).slice(2);}
let onlinePresenceStop=null,onlineHeartbeatTimer=null,onlineCountTimer=null,onlinePresenceRows=[];
function refreshOnlineCount(){const now=Date.now(),count=onlinePresenceRows.filter(d=>d.online===true&&supportTime(d.lastSeen)>0&&now-supportTime(d.lastSeen)<60000).length;if(onlineCount)onlineCount.textContent="● "+count+" user"+(count===1?"":"s")+" online";}
function publishOnlinePresence(){if(!user||user.isAnonymous||document.visibilityState!=="visible")return;setDoc(doc(db,"supportOnline",onlineSessionId),{online:true,lastSeen:serverTimestamp()},{merge:true}).catch(error=>console.warn("Support online presence update failed:",error));}
function startOnlinePresence(activeUser){
 clearInterval(onlineHeartbeatTimer);clearInterval(onlineCountTimer);onlinePresenceStop?.();onlinePresenceStop=null;onlinePresenceRows=[];
 if(!activeUser||activeUser.isAnonymous){if(onlineCount)onlineCount.textContent="● Sign in to view online users";return;}
 user=activeUser;publishOnlinePresence();onlineHeartbeatTimer=setInterval(publishOnlinePresence,25000);onlineCountTimer=setInterval(refreshOnlineCount,10000);
 onlinePresenceStop=onSnapshot(collection(db,"supportOnline"),snapshot=>{
  onlinePresenceRows=snapshot.docs.map(item=>item.data());refreshOnlineCount();
 },error=>{if(onlineCount)onlineCount.textContent="Online status unavailable";console.warn("Support online count unavailable:",error);});
}
onAuthStateChanged(auth,activeUser=>{user=activeUser||null;startOnlinePresence(user);});
window.addEventListener("beforeunload",()=>{clearInterval(onlineHeartbeatTimer);});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")publishOnlinePresence();});
const homeObserver=new MutationObserver(syncHomeVisibility);const mainSurface=document.querySelector("main");if(mainSurface)homeObserver.observe(mainSurface,{attributes:true,subtree:true,attributeFilter:["class","style","hidden"]});homeObserver.observe(document.body,{attributes:true,attributeFilter:["class"]});window.addEventListener("hashchange",syncHomeVisibility);window.addEventListener("popstate",syncHomeVisibility);syncHomeVisibility();
function openChat(){box.classList.add("open");markSupportMessagesRead();showHome()}
window.openOnchainSupport=openChat;const supportEntry=document.getElementById("oc-support-agent-entry");if(supportEntry)supportEntry.addEventListener("click",openChat);async function openSupportPage(){markSupportMessagesRead();stopCustomerTyping();stopPresence();box.classList.remove("open");try{if(window.ocAuthReady)await window.ocAuthReady;}catch(error){console.warn("Support launcher auth readiness:",error);}if(typeof window.__ocNavigatePage==="function"){window.__ocNavigatePage("support");return;}const supportPage=document.getElementById("page-support");if(supportPage){document.querySelectorAll("main > section[id^='page-']").forEach(page=>{page.classList.add("hidden");page.setAttribute("hidden","");});supportPage.classList.remove("hidden");supportPage.removeAttribute("hidden");window.scrollTo({top:0,behavior:"smooth"});}}// The static page installs the launcher route in capture phase; do not overwrite it here.box.querySelector("#oc-x").onclick=()=>{stopCustomerTyping();stopPresence();box.classList.remove("open")};document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&box.classList.contains("open"))customerHeartbeat();});
onAuthStateChanged(auth,u=>{user=u;tickets=[];offT?.();offT=null;syncHomeVisibility();if(u&&!u.isAnonymous)offT=onSnapshot(query(collection(db,"supportTickets"),where("ownerUid","==",u.uid),limit(100)),s=>{tickets=s.docs.map(d=>({id:d.id,...d.data()}));refreshSupportUnread();if(box.classList.contains("open")&&!active)showHome()},e=>{const l=body.querySelector("#oc-list");if(l)l.textContent="Support inbox unavailable: "+e.message});if(box.classList.contains("open")){stopCustomerTyping();stopPresence();box.classList.remove("open");}});
