const byId=id=>document.getElementById(id);
let supportMode="ai",agentWelcomeShown=false;
const log=byId("oc-help-ai-log"),form=byId("oc-help-ai-form"),input=byId("oc-help-ai-input"),send=byId("oc-help-ai-send"),status=byId("oc-help-ai-status");
function addHelpBubble(text,kind="assistant",source=""){
 if(!log)return;
 const bubble=document.createElement("div");
 bubble.className="oc-help-ai-bubble"+(kind==="user"?" is-user":"");
 bubble.textContent=text;
 if(source){const label=document.createElement("span");label.className="oc-help-source";label.textContent=source==="ai"?"AI assistant":"Instant help";bubble.append(document.createElement("br"),label);}
 log.append(bubble);log.scrollTop=log.scrollHeight;
}
async function askOnchain(question){
 const q=String(question||"").trim();if(!q||!log)return;
 if(typeof window.onchainAskSupport!=="function"){
  if(status)status.textContent="Connecting to AI support…";
  for(let attempt=0;attempt<80&&typeof window.onchainAskSupport!=="function";attempt++){
   await new Promise(resolve=>setTimeout(resolve,100));
  }
 }
 if(typeof window.onchainAskSupport!=="function"){
  addHelpBubble("The support assistant did not finish loading. Please refresh the page and try again, or choose Talk to an agent.","assistant");
  if(status)status.textContent="AI support could not load. Please refresh the page.";
  return;
 }
 addHelpBubble(q,"user");if(send)send.disabled=true;if(input)input.disabled=true;
 if(status)status.textContent="Preparing your answer…";
 try{
  const result=await window.onchainAskSupport(q);
  addHelpBubble(result.reply||"I could not prepare an answer. Please contact an agent.","assistant",result.source);
  if(status)status.textContent=result.source==="ai"?"AI assistant is available. For personal account help, talk to an agent.":"Instant help is available. Sign in to try the live AI assistant; contact an agent for account-specific help.";
 }catch(error){addHelpBubble("Sorry, I could not answer that right now. Please use Talk to an agent below.","assistant");if(status)status.textContent="The assistant is temporarily unavailable.";}
 finally{if(send)send.disabled=false;if(input){input.disabled=false;input.value="";input.focus();}}
}
let lastAgentMirrorFingerprint="";
window.addEventListener("onchain-agent-messages",event=>{
 if(supportMode!=="agent"||!log)return;
 const messages=Array.isArray(event.detail)?event.detail:[];
 const fingerprint=JSON.stringify(messages.map(message=>[message.text||"",!!message.mine,!!message.admin]));
 if(fingerprint===lastAgentMirrorFingerprint)return;
 lastAgentMirrorFingerprint=fingerprint;
 const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<48;
 const fragment=document.createDocumentFragment();
 if(!messages.length){const bubble=document.createElement("div");bubble.className="oc-help-ai-bubble";bubble.textContent="Your conversation with OnChainSpro support will appear here.";fragment.append(bubble);}
 else for(const message of messages){const bubble=document.createElement("div");bubble.className="oc-help-ai-bubble"+(message.mine?" is-user":"");bubble.textContent=message.admin?"OnChainSpro Support: "+(message.text||""):(message.text||"");fragment.append(bubble);}
 log.replaceChildren(fragment);
 if(nearBottom)log.scrollTop=log.scrollHeight;
});
input?.removeAttribute("required");
form?.addEventListener("submit",event=>{
 event.preventDefault();
 const question=String(input?.value||"").trim();
 if(!question){if(status)status.textContent="Type a question or choose one of the topics above.";input?.focus();return;}
 if(supportMode==="agent"){
  if(typeof window.onchainAgentBridge?.send!=="function"){if(status)status.textContent="Live support is still loading. Please try again.";return;}
  const sent=window.onchainAgentBridge.send(question);
  if(sent){input.value="";if(status)status.textContent="Message sent to support. Waiting for a reply…";}
  else if(status)status.textContent="Please sign in to message the support team.";
  return;
 }
 askOnchain(question);
});
// Quick-topic clicks are delegated so they keep working after page rerenders.
document.addEventListener("click",event=>{
 const button=event.target.closest("#page-support [data-help-question]");
 if(button){event.preventDefault();event.stopPropagation();askOnchain(button.dataset.helpQuestion);return;}
});
(function installSupportMobileStyles(){
 if(byId("oc-support-page-mobile-styles"))return;
 const style=document.createElement("style");style.id="oc-support-page-mobile-styles";
 style.textContent=`
 #page-support .oc-help-ai,#page-support .oc-help-faq{box-sizing:border-box;margin:14px 0 18px;padding:clamp(14px,3.5vw,22px);border:1px solid rgba(55,126,171,.55);border-radius:18px;background:linear-gradient(145deg,#0b2036,#07182b);min-width:0}
 .oc-help-ai-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.oc-help-ai-heading h2{margin:4px 0 5px;font-size:clamp(21px,5vw,27px);color:#f4f8ff}.oc-help-ai-heading p{margin:0;line-height:1.55}.oc-help-kicker{font-size:11px;letter-spacing:.13em;font-weight:800;color:#59d8f2}.oc-help-spark{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:14px;background:#123b58;color:#ffe16b;font-size:24px}
 .oc-help-ai-log{display:flex;flex-direction:column;gap:9px;max-height:270px;overflow-y:auto;padding:12px;margin:15px 0;border:1px solid rgba(75,142,183,.3);border-radius:13px;background:rgba(2,13,26,.45);overscroll-behavior:contain}.oc-help-ai-bubble{align-self:flex-start;max-width:92%;padding:11px 13px;border-radius:13px 13px 13px 4px;background:#132e48;color:#e9f3ff;line-height:1.5;overflow-wrap:anywhere;font-size:14px}.oc-help-ai-bubble.is-user{align-self:flex-end;background:#164d68;border-radius:13px 13px 4px 13px}.oc-help-source{font-size:10px;font-weight:800;letter-spacing:.06em;color:#8edcf1;text-transform:uppercase}
 .oc-help-prompts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}.oc-help-prompts button{min-height:42px;border:1px solid #2d6688;border-radius:10px;background:#0d2a43;color:#dff7ff;font-weight:700;padding:8px 10px}
 .oc-help-ai-form{display:flex;gap:8px;align-items:stretch;margin-top:10px}.oc-help-ai-form input{flex:1;min-width:0;min-height:46px;box-sizing:border-box;border:1px solid #3d7292;border-radius:11px;background:#041426;color:#f5f8ff;padding:10px 12px;font-size:16px}.oc-help-ai-form button{min-height:46px;border:0;border-radius:11px;background:linear-gradient(110deg,#ffd33f,#ffb91f);color:#101a28;font-weight:800;padding:10px 18px}.oc-help-ai-form button:disabled{opacity:.55}
 .oc-help-faq-list{display:grid;gap:8px}.oc-help-faq-list details{border:1px solid rgba(64,123,160,.48);border-radius:11px;background:rgba(3,19,34,.55);overflow:hidden}.oc-help-faq-list summary{cursor:pointer;list-style:none;padding:13px 14px;color:#edf5ff;font-weight:700;line-height:1.4}.oc-help-faq-list summary::-webkit-details-marker{display:none}.oc-help-faq-list summary:after{content:"＋";float:right;color:#ffda53;margin-left:8px}.oc-help-faq-list details[open] summary:after{content:"−"}.oc-help-faq-list details p{padding:0 14px 14px;margin:0;color:#c4d4e5;line-height:1.6;font-size:14px}
 #page-support #support-ticket-section{scroll-margin-top:16px}
 @media(max-width:600px){#page-support{padding-left:12px;padding-right:12px}#page-support .page-title{align-items:flex-start;gap:8px}#page-support .page-title h1{font-size:26px}.oc-help-ai-form{gap:6px}.oc-help-ai-form button{padding:9px 13px}.oc-help-ai-log{max-height:240px}}
 `;
 document.head.append(style);

 const modalStyle=document.createElement("style");
 modalStyle.id="oc-support-modal-styles";
 modalStyle.textContent=`
 #page-support:not(.hidden){position:fixed!important;inset:0!important;z-index:2147483000!important;display:grid!important;place-items:center!important;box-sizing:border-box!important;width:100vw!important;height:100dvh!important;max-width:none!important;margin:0!important;padding:14px!important;background:rgba(2,8,18,.78)!important;backdrop-filter:blur(5px);overflow:hidden!important}
 #page-support:not(.hidden)>.oc-support-dialog{display:block!important;position:relative;box-sizing:border-box;width:min(660px,calc(100vw - 28px));max-height:min(86dvh,820px);overflow-y:auto;overscroll-behavior:contain;border:1px solid rgba(65,137,181,.65);border-radius:19px;background:linear-gradient(155deg,#0b1b2d,#061221 72%);box-shadow:0 24px 80px rgba(0,0,0,.62);padding:0 16px 18px;scrollbar-width:thin;scrollbar-color:#31516b transparent}
 #oc-support-dialog>.page-title{display:none!important}
 .oc-support-dialog-top{position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:14px;margin:0 -16px 12px;padding:14px 16px 12px;border-bottom:1px solid rgba(65,137,181,.35);background:#0b1b2d;border-radius:19px 19px 0 0}
 .oc-support-dialog-top h1{margin:2px 0 1px;font-size:22px;line-height:1.2;color:#f4f8ff}.oc-support-dialog-top p{margin:0;color:#a9bfd2;font-size:12px}.oc-support-dialog-kicker{font-size:9px;letter-spacing:.14em;font-weight:850;color:#59d8f2}
 .oc-support-dialog-close{flex:0 0 38px;width:38px;height:38px;display:grid;place-items:center;border:1px solid #355571;border-radius:50%;background:#102941;color:#fff;font-size:27px;line-height:1;cursor:pointer}
 #page-support .oc-help-ai,#page-support .oc-help-faq{margin:10px 0 12px;padding:13px;border-radius:14px}
 #page-support .oc-help-ai-heading h2{font-size:19px}
 #page-support .oc-help-ai-log{max-height:125px;margin:9px 0;padding:9px}
 #page-support .oc-help-prompts{gap:6px;margin:7px 0}
 #page-support .oc-help-prompts button{min-height:35px;padding:6px 8px;font-size:12px}
 #page-support .oc-help-ai-form input,#page-support .oc-help-ai-form button{min-height:42px}
 #page-support .oc-help-ai-status{font-size:11px;margin:8px 0 0}
 #page-support #support-ticket-section{padding:13px!important;margin:10px 0!important}
 #page-support #support-ticket-section h2{font-size:17px}
 body:has(#page-support:not(.hidden)){overflow:hidden!important}
 @media(max-width:600px){
 #page-support:not(.hidden){padding:9px!important}
 #page-support:not(.hidden)>.oc-support-dialog{width:calc(100vw - 18px);max-height:calc(100dvh - 18px - env(safe-area-inset-bottom));padding:0 11px 13px;border-radius:16px}
 .oc-support-dialog-top{margin:0 -11px 9px;padding:11px 12px 10px;border-radius:16px 16px 0 0}
 .oc-support-dialog-top h1{font-size:20px}.oc-support-dialog-close{width:36px;height:36px;flex-basis:36px}
 #page-support .oc-help-ai,#page-support .oc-help-faq{padding:10px;margin:8px 0}
 #page-support .oc-help-ai-log{max-height:105px;margin:7px 0;padding:8px}
 #page-support .oc-help-prompts button{min-height:34px;font-size:11px}
 #page-support .oc-help-ai-form{gap:6px}
 #page-support .oc-help-ai-form input{font-size:16px;min-width:0}
 #page-support .oc-help-ai-form button{padding:8px 12px}
 }`;
 modalStyle.textContent+=`
 .oc-support-intro{padding:2px 3px 8px}.oc-support-eyebrow{font-size:10px;letter-spacing:.16em;font-weight:850;color:#59d8f2}.oc-support-intro h2{margin:4px 0;font-size:23px;color:#f4f8ff}.oc-support-intro p{margin:0;color:#a9bfd2;font-size:13px;line-height:1.5;max-width:580px}
 #page-support .oc-help-ai{margin:8px 0 12px;padding:14px;border-radius:15px}#page-support .oc-help-ai-heading h2{font-size:20px}#page-support .oc-help-ai-heading p{font-size:12px;line-height:1.45}#page-support .oc-help-ai-log{max-height:112px;margin:9px 0;padding:9px}
 #page-support .oc-help-prompts{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:8px 0}#page-support .oc-help-prompts button{min-height:33px;padding:6px;font-size:11px}
 #page-support .oc-support-contact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}#page-support .oc-support-contact-card{display:flex;flex-direction:column;align-items:flex-start;gap:9px;padding:13px;margin:0;border:1px solid rgba(65,137,181,.38);background:linear-gradient(145deg,#0d2136,#081727)}
 #page-support .oc-support-contact-card h2{font-size:16px;margin:0 0 4px;color:#f4f8ff}#page-support .oc-support-contact-card p{font-size:12px;line-height:1.45;margin:0}#page-support .oc-support-contact-card button{width:100%;min-height:39px;margin-top:auto}
 #page-support .oc-support-card-icon{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#143451;color:#f2ce7b;font-size:20px}
 #page-support .oc-support-services{padding:13px;margin:10px 0}#page-support .oc-support-services h2{font-size:17px;margin:0}#page-support .oc-support-service-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
 #page-support .oc-support-service-grid button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;min-height:78px;padding:9px;border:1px solid #29445e;border-radius:11px;background:#0b1b2d;color:#eaf4ff;text-align:left;cursor:pointer}
 #page-support .oc-support-service-grid button>span{font-size:17px;color:#f0c65c}#page-support .oc-support-service-grid button b{font-size:11px}#page-support .oc-support-service-grid button small{font-size:9px;line-height:1.3;color:#9db2c7}
 #page-support .oc-support-service-grid button:focus-visible,#page-support .oc-support-service-grid button:hover{border-color:#f0c65c;outline:none}
 #page-support #support-ticket-section{padding:14px!important;margin:10px 0!important}#page-support #support-ticket-section h2{font-size:17px}
 #page-support .oc-support-history{margin-top:14px;border-top:1px solid rgba(65,137,181,.3);padding-top:11px}#page-support .oc-support-history>summary{display:flex;flex-direction:column;gap:3px;padding:9px 10px;border:1px solid #29445e;border-radius:10px;background:#0b1b2d;cursor:pointer;list-style:none}
 #page-support .oc-support-history>summary::-webkit-details-marker{display:none}#page-support .oc-support-history>summary span{font-size:13px;font-weight:800;color:#eaf4ff}#page-support .oc-support-history>summary small{font-size:10px;color:#9db2c7}#page-support .oc-support-history[open]>summary{border-color:#a98742}#page-support #ocMySupportTickets{padding-top:10px}
 @media(max-width:600px){#page-support .oc-support-intro h2{font-size:20px}#page-support .oc-help-prompts{grid-template-columns:repeat(2,minmax(0,1fr))}#page-support .oc-support-contact-grid{grid-template-columns:1fr}#page-support .oc-support-contact-card{display:grid;grid-template-columns:34px minmax(0,1fr);align-items:center}#page-support .oc-support-contact-card button{grid-column:1/-1}#page-support .oc-support-service-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#page-support .oc-support-service-grid button{min-height:72px}}

 .oc-support-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;margin:0 0 10px;border:1px solid #29445e;border-radius:12px;background:#07182a}
 .oc-support-tabs button{min-height:39px;border:1px solid transparent;border-radius:9px;background:transparent;color:#b8cadd;font-size:13px;font-weight:800;cursor:pointer}
 .oc-support-tabs button.active{background:#173650;border-color:#42799b;color:#fff}
 #page-support .oc-support-mini{margin:0;padding:0;border:1px solid rgba(65,137,181,.42);border-radius:14px;background:linear-gradient(155deg,#0b1b2d,#061221);overflow:hidden}
 #page-support .oc-support-topics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:10px;border-bottom:1px solid #203c55}
 #page-support .oc-support-topics button{min-width:0;min-height:35px;padding:6px 4px;border:1px solid #355875;border-radius:9px;background:#102941;color:#e7f3ff;font-size:12px;font-weight:750;cursor:pointer}
 #page-support .oc-support-topics button:focus-visible,#page-support .oc-support-topics button:hover{border-color:#e0bd65;outline:none}
 #page-support .oc-help-ai-log{display:flex;flex-direction:column;gap:9px;max-height:310px;min-height:145px;overflow-y:auto;padding:12px;background:rgba(2,13,26,.28);overscroll-behavior:contain}
 #page-support .oc-help-ai-bubble{align-self:flex-start;max-width:94%;padding:10px 12px;border:1px solid #29445e;border-radius:12px 12px 12px 4px;background:#132e48;color:#e9f3ff;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
 #page-support .oc-help-ai-bubble.is-user{align-self:flex-end;border-color:#28617b;border-radius:12px 12px 4px 12px;background:#164d68}
 #page-support .oc-help-ai-form{display:flex;gap:7px;align-items:center;margin:0;padding:10px;border-top:1px solid #203c55;background:#091a2b}
 #page-support .oc-help-ai-form input{flex:1;min-width:0;min-height:43px;border:1px solid #3d7292;border-radius:22px;background:#041426;color:#f5f8ff;padding:9px 14px;font-size:16px}
 #page-support .oc-help-ai-form button{width:42px;height:42px;flex:0 0 42px;border:0;border-radius:50%;background:#e8bd4e;color:#101a28;font-size:24px;font-weight:900;cursor:pointer}
 #page-support .oc-help-ai-form button:disabled{opacity:.55}
 #page-support .oc-support-safety{margin:0;padding:0 12px 10px;color:#91a8bd;font-size:10px;line-height:1.4}
 @media(max-width:600px){#page-support:not(.hidden)>.oc-support-dialog{max-height:calc(100dvh - 18px - env(safe-area-inset-bottom))}#page-support .oc-help-ai-log{min-height:120px;max-height:36dvh;padding:9px}#page-support .oc-support-topics{gap:5px;padding:8px}#page-support .oc-support-topics button{font-size:11px;min-height:34px}#page-support .oc-support-tabs button{font-size:12px}}
 `;
document.head.append(modalStyle);

 // Final docked-widget overrides: keep the support panel attached to its floating launcher.
 const dockStyle=document.createElement("style");
 dockStyle.id="oc-support-docked-active";
 dockStyle.textContent=`
 #page-support:not(.hidden){
   display:block!important;position:fixed!important;inset:0!important;
   width:100vw!important;height:100dvh!important;max-width:none!important;
   margin:0!important;padding:0!important;overflow:visible!important;
   background:transparent!important;backdrop-filter:none!important;
   pointer-events:none!important;z-index:2147483646!important;
 }
 #page-support:not(.hidden)>#oc-support-dialog{
   display:flex!important;flex-direction:column!important;position:fixed!important;
   right:18px!important;left:auto!important;top:auto!important;
   bottom:calc(154px + env(safe-area-inset-bottom))!important;
   box-sizing:border-box!important;width:min(440px,calc(100vw - 36px))!important;
   max-width:calc(100vw - 36px)!important;
   max-height:min(680px,calc(100dvh - 174px - env(safe-area-inset-bottom)))!important;
   margin:0!important;padding:0!important;overflow:hidden!important;
   pointer-events:auto!important;border:1px solid #cbd5e1!important;
   border-radius:18px!important;background:#f8fafc!important;color:#172033!important;
   box-shadow:0 16px 42px rgba(15,23,42,.24)!important;color-scheme:light!important;
 }
 #page-support .oc-support-dialog-top{
   flex:0 0 auto!important;background:linear-gradient(135deg,#fff,#edf5fb)!important;
   border-bottom:1px solid #dbe4ee!important;color:#172033!important;
 }
 #page-support .oc-support-dialog-top h1{color:#142238!important}
 #page-support .oc-support-dialog-top p{color:#526176!important}
 #page-support .oc-support-tabs{flex:0 0 auto!important;margin:10px 12px!important;background:#eaf0f6!important;border-color:#d7e0ea!important}
 #page-support .oc-support-tabs button{color:#425168!important;cursor:pointer!important}
 #page-support .oc-support-tabs button.active{background:#fff!important;color:#075985!important;border-color:#c6d8e8!important}
 #page-support .oc-support-mini{display:flex!important;flex:1 1 auto!important;flex-direction:column!important;min-height:0!important;margin:0 12px 10px!important;background:#fff!important;border-color:#d7e0ea!important}
 #page-support .oc-support-topics{flex:0 0 auto!important;background:#f5f8fc!important;border-color:#e2e8f0!important}
 #page-support .oc-support-topics button{background:#fff!important;color:#26364b!important;border-color:#cbd8e6!important;cursor:pointer!important}
 #page-support .oc-help-ai-log{flex:1 1 auto!important;min-height:105px!important;max-height:none!important;background:#fff!important;color:#172033!important}
 #page-support .oc-help-ai-bubble{background:#edf5fb!important;color:#172033!important;border-color:#d8e4ef!important}
 #page-support .oc-help-ai-bubble.is-user{background:#e0f2fe!important;border-color:#9acbe7!important}
 #page-support .oc-help-ai-form{flex:0 0 auto!important;background:#f8fafc!important;border-color:#e2e8f0!important}
 #page-support .oc-help-ai-form input{background:#fff!important;color:#172033!important;border-color:#cbd5e1!important}
 #page-support .oc-help-ai-form input::placeholder{color:#64748b!important;opacity:1!important}
 #page-support .oc-support-safety{flex:0 0 auto!important;color:#526176!important;background:#f8fafc!important}
 #page-support .oc-support-dialog-close{background:#fff!important;color:#243247!important;border-color:#cbd5e1!important;cursor:pointer!important}
 #page-support button:focus-visible,#page-support input:focus-visible{outline:3px solid rgba(8,145,178,.35)!important;outline-offset:2px!important}
 @media(max-width:600px){
   #page-support:not(.hidden)>#oc-support-dialog{
     right:12px!important;bottom:calc(154px + env(safe-area-inset-bottom))!important;
     width:calc(100vw - 24px)!important;max-width:calc(100vw - 24px)!important;
     max-height:calc(100dvh - 166px - env(safe-area-inset-bottom))!important;
     border-radius:16px!important;
   }
   #page-support .oc-support-dialog-top{padding:12px 13px 10px!important}
   #page-support .oc-support-tabs{margin:8px 9px!important}
   #page-support .oc-support-mini{margin:0 9px 9px!important}
   #page-support .oc-help-ai-log{min-height:90px!important}
 }
 `;
 dockStyle.textContent+=`\n #page-support:not(.hidden)>#oc-support-dialog{width:min(390px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;max-height:min(560px,calc(100dvh - 118px - env(safe-area-inset-bottom)))!important}\n #page-support .oc-help-ai-log{min-height:85px!important}\n @media(max-width:600px){#page-support:not(.hidden)>#oc-support-dialog{width:calc(100vw - 24px)!important;max-width:calc(100vw - 24px)!important;max-height:calc(100dvh - 108px - env(safe-area-inset-bottom))!important;right:12px!important}}\n `;
 document.head.append(dockStyle);

 const section=byId("page-support"),close=byId("oc-support-dialog-close");
 const closeSupport=()=>{
  const destination=window.__ocSupportReturnPage||"home";
  if(typeof window.__ocNavigatePage==="function")window.__ocNavigatePage(destination,{noStack:true});
  else if(typeof window.showPage==="function")window.showPage(destination);
 };
 close?.addEventListener("click",closeSupport);
 const agentTab=byId("oc-support-agent-tab"),aiTab=byId("oc-support-ai-tab");
 // Keep the popup attached to the floating headphone launcher at every viewport size.
 const dialog=byId("oc-support-dialog"),launcher=byId("oc-support-button");
 const positionSupport=()=>{
  if(!dialog||!launcher)return;
  const r=launcher.getBoundingClientRect();
  dialog.style.setProperty("right",Math.max(12,window.innerWidth-r.right)+"px","important");
  dialog.style.setProperty("bottom",Math.max(92,window.innerHeight-r.top-38)+"px","important");
 };
 positionSupport();
 window.addEventListener("resize",positionSupport,{passive:true});
 window.addEventListener("orientationchange",positionSupport,{passive:true});
 document.addEventListener("click",event=>{
  const tab=event.target.closest("#page-support #oc-support-agent-tab, #page-support #oc-support-ai-tab");
  if(!tab)return;
  event.preventDefault();
  const agent=tab.id==="oc-support-agent-tab";
  supportMode=agent?"agent":"ai";
  agentTab?.classList.toggle("active",agent);agentTab?.setAttribute("aria-selected",String(agent));
  aiTab?.classList.toggle("active",!agent);aiTab?.setAttribute("aria-selected",String(!agent));
  if(input){input.placeholder=agent?"Message support team…":"Type your message…";input.setAttribute("aria-label",agent?"Message support team":"Type your message");input.focus();}
  if(agent){
   if(typeof window.onchainAgentBridge?.open!=="function"){if(status)status.textContent="Live support is still loading. Please try again.";return;}
   if(!agentWelcomeShown){log?.replaceChildren();addHelpBubble("You are now connected to OnChainSpro support. Send your message to the admin team here.","assistant");agentWelcomeShown=true;}
   window.onchainAgentBridge.open();
   if(status)status.textContent="Messages are sent directly to the support team.";
  }else if(status)status.textContent="AI assistant is selected.";
 });
 section?.addEventListener("click",event=>{if(event.target===section)closeSupport();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&section&&!section.classList.contains("hidden"))closeSupport();});
})();
