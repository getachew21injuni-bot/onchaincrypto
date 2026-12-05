const byId=id=>document.getElementById(id);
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
 const q=String(question||"").trim();if(!q||!log||!window.onchainAskSupport)return;
 addHelpBubble(q,"user");if(send)send.disabled=true;if(input)input.disabled=true;
 if(status)status.textContent="Preparing your answer…";
 try{
  const result=await window.onchainAskSupport(q);
  addHelpBubble(result.reply||"I could not prepare an answer. Please contact an agent.","assistant",result.source);
  if(status)status.textContent=result.source==="ai"?"AI assistant is available. For personal account help, talk to an agent.":"Instant help is available. Sign in to try the live AI assistant; contact an agent for account-specific help.";
 }catch(error){addHelpBubble("Sorry, I could not answer that right now. Please use Talk to an agent below.","assistant");if(status)status.textContent="The assistant is temporarily unavailable.";}
 finally{if(send)send.disabled=false;if(input){input.disabled=false;input.value="";input.focus();}}
}
form?.addEventListener("submit",event=>{event.preventDefault();askOnchain(input?.value);});
document.querySelectorAll("[data-help-question]").forEach(button=>button.addEventListener("click",()=>askOnchain(button.dataset.helpQuestion)));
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
})();
