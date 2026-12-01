// OnChainSpro customer-to-customer limit order interface.
// The Worker is authoritative for authentication, reservations, matching and settlement.
(function(){
  "use strict";
  const API="https://onchainspro-wallet-api-v2.getachew21.inj-uni.workers.dev";
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=value=>Number(value||0).toLocaleString(undefined,{maximumFractionDigits:8});
  const user=()=>window.ocFirebaseAuth?.currentUser||window.onchaincryptoCurrentUser||null;
  let busy=false;
  async function request(path,options={}){
    const current=user();
    if(!current?.uid)throw new Error("Sign in to use customer limit orders.");
    const token=await current.getIdToken();
    const response=await fetch(API+path,{method:options.method||"GET",cache:"no-store",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:options.body?JSON.stringify(options.body):undefined});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Customer exchange service is unavailable.");
    return data;
  }
  function message(value,error=false){
    const node=$("customerOrderMessage");
    if(node){node.textContent=value;node.className="muted tiny "+(error?"red":"green");}
  }
  function updateValue(){
    const value=Number($("customerOrderPrice")?.value)*Number($("customerOrderQuantity")?.value);
    if($("customerOrderValue"))$("customerOrderValue").textContent=Number.isFinite(value)&&value>0?fmt(value)+" USDT":"— USDT";
  }
  async function refresh(){
    if(!user()?.uid)return;
    try{
      const data=await request("/v1/exchange/orders");
      if($("customerExchangeStatus"))$("customerExchangeStatus").textContent="CONNECTED";
      const rows=data.orders||[];
      $("customerOrderRows").innerHTML=rows.length?rows.map(o=>'<tr><td>'+esc(String(o.side||"").toUpperCase())+'</td><td>'+esc(o.baseAsset)+"/USDT"+'</td><td>'+fmt(o.limitPrice)+'</td><td>'+fmt(o.originalQuantity)+'</td><td>'+fmt(o.filledQuantity)+'</td><td>'+fmt(o.remainingQuantity)+'</td><td>'+esc(o.status)+'</td><td>'+(o.status==="open"?'<button type="button" class="icon-btn" data-cancel-order="'+esc(o.id)+'">Cancel</button>':"—")+'</td></tr>').join(""):'<tr><td colspan="8" class="empty">You have no customer exchange orders yet.</td></tr>';
    }catch(error){
      if($("customerExchangeStatus"))$("customerExchangeStatus").textContent=error.message.includes("not enabled")?"NOT ENABLED":"OFFLINE";
      if($("customerOrderRows"))$("customerOrderRows").innerHTML='<tr><td colspan="8" class="empty">'+esc(error.message)+'</td></tr>';
      message(error.message,true);
    }
  }
  async function place(){
    if(busy)return;
    const side=$("customerOrderSide")?.value,baseAsset=$("customerOrderAsset")?.value;
    const limitPrice=Number($("customerOrderPrice")?.value),quantity=Number($("customerOrderQuantity")?.value);
    if(!Number.isFinite(limitPrice)||limitPrice<=0||!Number.isFinite(quantity)||quantity<=0){message("Enter a valid limit price and quantity.",true);return;}
    busy=true;const button=$("customerOrderSubmit");if(button){button.disabled=true;button.textContent="Submitting…";}
    try{
      const result=await request("/v1/exchange/orders",{method:"POST",body:{side,baseAsset,quoteAsset:"USDT",limitPrice,quantity}});
      message("Order "+result.orderId+" accepted and reserved securely.");
      if($("customerOrderPrice"))$("customerOrderPrice").value="";
      if($("customerOrderQuantity"))$("customerOrderQuantity").value="";
      updateValue();await refresh();
    }catch(error){message(error.message,true);}
    finally{busy=false;if(button){button.disabled=false;button.textContent="Place limit order";}}
  }
  async function cancel(id,button){
    if(!id||busy)return;
    busy=true;if(button)button.disabled=true;
    try{const result=await request("/v1/exchange/orders/"+encodeURIComponent(id)+"/cancel",{method:"POST",body:{}});message("Order cancelled. Released "+fmt(result.releasedAmount)+" "+(result.status==="cancelled"?"to your wallet.":""));await refresh();}
    catch(error){message(error.message,true);if(button)button.disabled=false;}
    finally{busy=false;}
  }
  document.addEventListener("input",event=>{if(event.target?.id==="customerOrderPrice"||event.target?.id==="customerOrderQuantity")updateValue();});
  document.addEventListener("click",event=>{
    if(event.target?.id==="customerOrderSubmit"){event.preventDefault();void place();}
    const cancelButton=event.target?.closest?.("[data-cancel-order]");
    if(cancelButton){event.preventDefault();void cancel(cancelButton.dataset.cancelOrder,cancelButton);}
  });
  window.addEventListener("focus",()=>void refresh());
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh();});
  const init=()=>{updateValue();void refresh();setInterval(()=>{if(!document.hidden&&user()?.uid)void refresh();},15000);};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
