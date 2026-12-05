import{initializeApp,getApps}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import{getAuth,onAuthStateChanged}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import{getFirestore,collection,doc,writeBatch,serverTimestamp}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const cfg={apiKey:"AIzaSyD4Z3QwuXDmyxsuCLfBxLoISd1oIf0FR4M",authDomain:"onchaincrypto-d976b.firebaseapp.com",projectId:"onchaincrypto-d976b",storageBucket:"onchaincrypto-d976b.firebasestorage.app",messagingSenderId:"74771017244",appId:"1:74771017244:web:97e8b7d49d5b0e602d79d9"};
const app=getApps()[0]||initializeApp(cfg),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
let signedInUser=null,aiBusy=false;
const knowledge=[
 {keys:["deposit","add funds","receive","fund wallet"],answer:"To deposit, open Wallet → Deposit, choose the asset and a supported network, then copy the address shown in your account. Match the sending network exactly. Check the address, memo/tag and minimum before sending. A deposit is not complete until its status is updated in your account."},
 {keys:["withdraw","cash out"],answer:"Open Wallet → Withdraw if this option is available. Select the asset and network, enter the destination address and amount, then review the network fee and all details before submitting. Check the request status in your account."},
 {keys:["verify","verification","kyc","identity"],answer:"Open Profile or the account verification section and follow the instructions shown there. Submit documents only through the official OnChainSpro platform. You can contact an agent if your verification status needs review."},
 {keys:["trade","trading","buy","sell","order"],answer:"Open Trade, choose an available market and Buy or Sell, enter the amount, then review the displayed price, fees and order details before confirming. Market prices can change and trading involves risk."},
 {keys:["wallet","balance","holdings","transaction history"],answer:"Open Wallet to review your displayed balance, supported assets and transaction history. If a balance or transaction looks incorrect, contact an agent and include the asset and transaction reference. Never share passwords, private keys or recovery phrases."},
 {keys:["login","log in","sign in","password","register","registration","sign up"],answer:"Choose Sign Up to create an account or Login if you have already registered. If you cannot sign in, use the password-reset option. Never share your password or one-time verification code."},
 {keys:["fee","fees","network","erc20","trc20","bep20","memo","tag"],answer:"Available networks, fees, minimums and memo/tag requirements are shown in the relevant Wallet flow. The asset and network must match at both ends. If you are unsure, pause and ask support before sending."},
 {keys:["gold","xau"],answer:"Open Markets and search for Gold or XAU to view the market information available on OnChainSpro. Review the product details and displayed price before using any trading tool."},
 {keys:["bitcoin","btc","ethereum","eth","bnb","xrp","solana","crypto","market","markets","price","chart"],answer:"Open Markets to browse listed crypto assets and Gold market information. Search for an asset and select it to view the available price and chart."},
 {keys:["copy trading","copy trade"],answer:"Open Copy Trading to review the strategies and details available on your account. Review risks, fees and terms carefully. Past performance does not guarantee future results."},
 {keys:["support","agent","human","person","contact"],answer:"Choose Talk to an agent below to send a private support request. Sign in so your conversation and replies remain available in your OnChainSpro account."},
 {keys:["security","scam","private key","seed phrase","recovery phrase","verification code"],answer:"Keep your password, one-time codes, private keys and recovery phrases secret. Support will never ask you to disclose them. If you suspect account compromise, contact an agent immediately."}
];
function answerQuestion(question){const q=String(question||"").toLowerCase();if(/^(hi|hello|hey|good morning|good afternoon|good evening)[!.\\s]*$/.test(q))return"Hello! I can guide you through Markets, trading, Wallet, deposits, withdrawals, verification and account security. What would you like help with?";let best=null,bestScore=0;for(const item of knowledge)for(const key of item.keys){if(q.includes(key)){const score=key.length+(q===key?30:0);if(score>bestScore){best=item;bestScore=score}}}return best?.answer||" I don’t have a reliable answer for that question yet. Try asking about deposits, withdrawals, wallet balances, trading, markets, verification or account security—or choose Talk to an agent for personal help."}
function addBubble(text,who="assistant"){const host=$("ocSupportAiMessages");if(!host)return;const bubble=document.createElement("div");bubble.className="oc-support-ai-bubble"+(who==="user"?" is-user":"");bubble.textContent=text;host.append(bubble);host.scrollTop=host.scrollHeight}
async function askAssistant(question){const q=String(question||"").trim();if(!q||aiBusy)return;addBubble(q,"user");const form=$("ocSupportAiForm"),input=$("ocSupportAiInput"),send=$("ocSupportAiSend");aiBusy=true;if(send)send.disabled=true;try{const endpoint=document.querySelector('meta[name="onchain-ai-support-url"]')?.content?.trim();if(endpoint){const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:q,context:"OnChainSpro customer support"})});if(!response.ok)throw new Error("AI support service is temporarily unavailable");const payload=await response.json();const reply=String(payload.reply||payload.answer||"").trim();if(!reply)throw new Error("AI support returned an empty answer");addBubble(reply)}else addBubble(answerQuestion(q));}catch(error){addBubble(answerQuestion(q)+" If this does not solve the issue, choose Talk to an agent.");console.warn("OnChain AI support endpoint:",error)}finally{aiBusy=false;if(send)send.disabled=false;if(input){input.value="";input.focus()}}}
$("ocSupportAiForm")?.addEventListener("submit",event=>{event.preventDefault();askAssistant($("ocSupportAiInput")?.value)});
document.querySelectorAll("[data-oc-ai-prompt]").forEach(button=>button.addEventListener("click",()=>askAssistant(button.dataset.ocAiPrompt)));
function openAgentForm(){const form=$("support-ticket-section"),subject=$("supportSubject"),message=$("supportDetails");form?.scrollIntoView({behavior:"smooth",block:"start"});window.setTimeout(()=>{if(subject&&!subject.value)subject.value="Support request";message?.focus()},220)}
document.querySelectorAll("[data-oc-talk-agent]").forEach(button=>button.addEventListener("click",openAgentForm));
onAuthStateChanged(auth,user=>{signedInUser=user||null;const note=$("ocSupportAiNote");if(note)note.textContent=user?"Ask the assistant for quick guidance, or talk to an agent for account-specific help. Never share passwords, one-time codes or recovery phrases.":"You can browse quick answers without signing in. Sign in before sending a private support request to an agent."});
(function addMobileSupportStyles(){if($("oc-support-mobile-styles"))return;const style=document.createElement("style");style.id="oc-support-mobile-styles";style.textContent=`
#page-support{max-width:100%;min-width:0}
#page-support .oc-support-ai-card,#page-support .oc-support-faq-card{box-sizing:border-box;margin:14px 0 18px;padding:clamp(14px,3.5vw,22px);border:1px solid rgba(55,126,171,.55);border-radius:18px;background:linear-gradient(145deg,#0b2036 0%,#07182b 100%);box-shadow:0 10px 28px rgba(0,0,0,.16);min-width:0}
.oc-support-ai-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.oc-support-ai-head h2{margin:4px 0 5px;font-size:clamp(21px,5vw,27px);color:#f4f8ff}
.oc-support-ai-head p{margin:0;line-height:1.55}
.oc-support-eyebrow{font-size:11px;letter-spacing:.13em;font-weight:800;color:#59d8f2}
.oc-support-ai-mark{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:14px;background:#123b58;color:#ffe16b;font-size:24px}
.oc-support-ai-messages{display:flex;flex-direction:column;gap:9px;max-height:270px;overflow-y:auto;padding:12px;margin:15px 0;border:1px solid rgba(75,142,183,.3);border-radius:13px;background:rgba(2,13,26,.45);overscroll-behavior:contain}
.oc-support-ai-bubble{align-self:flex-start;max-width:92%;padding:11px 13px;border-radius:13px 13px 13px 4px;background:#132e48;color:#e9f3ff;line-height:1.5;overflow-wrap:anywhere;font-size:14px}
.oc-support-ai-bubble.is-user{align-self:flex-end;background:#164d68;border-radius:13px 13px 4px 13px}
.oc-support-prompts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}
.oc-support-prompts button{min-height:40px;border:1px solid #2d6688;border-radius:10px;background:#0d2a43;color:#dff7ff;font-weight:700;padding:8px 10px}
.oc-support-ai-compose{display:flex;gap:8px;align-items:stretch;margin-top:10px}
.oc-support-ai-compose input{flex:1;min-width:0;min-height:46px;box-sizing:border-box;border:1px solid #3d7292;border-radius:11px;background:#041426;color:#f5f8ff;padding:10px 12px;font-size:16px}
.oc-support-ai-compose button,.oc-support-agent-cta{min-height:46px;border:0;border-radius:11px;background:linear-gradient(110deg,#ffd33f,#ffb91f);color:#101a28;font-weight:800;padding:10px 18px}
.oc-support-ai-compose button:disabled{opacity:.55}
.oc-support-agent-cta{display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:12px;font-size:15px}
.oc-support-faq-list{display:grid;gap:8px}
.oc-support-faq-list details{border:1px solid rgba(64,123,160,.48);border-radius:11px;background:rgba(3,19,34,.55);overflow:hidden}
.oc-support-faq-list summary{cursor:pointer;list-style:none;padding:13px 14px;color:#edf5ff;font-weight:700;line-height:1.4}
.oc-support-faq-list summary::-webkit-details-marker{display:none}
.oc-support-faq-list summary:after{content:"＋";float:right;color:#ffda53;margin-left:8px}
.oc-support-faq-list details[open] summary:after{content:"−"}
.oc-support-faq-list details p{padding:0 14px 14px;margin:0;color:#c4d4e5;line-height:1.6;font-size:14px}
#page-support #support-ticket-section{scroll-margin-top:16px}
#page-support input,#page-support select,#page-support textarea,#page-support button{max-width:100%;box-sizing:border-box}
@media(max-width:600px){#page-support{padding-left:12px;padding-right:12px}#page-support .page-title{align-items:flex-start;gap:8px}#page-support .page-title h1{font-size:26px}.oc-support-ai-compose{gap:6px}.oc-support-ai-compose button{padding:9px 13px}.oc-support-ai-messages{max-height:240px}#page-support .content-grid{grid-template-columns:minmax(0,1fr)!important}#page-support .two-buttons{display:grid;grid-template-columns:1fr;gap:8px}#page-support .field{width:100%;min-height:46px;font-size:16px}}
`;document.head.append(style)})();
