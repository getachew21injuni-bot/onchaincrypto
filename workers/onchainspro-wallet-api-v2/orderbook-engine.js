// Customer-to-customer limit order book for OnChainSpro.
// This module is intentionally gated by ORDER_BOOK_ENABLED at the Worker route.
// It uses Firestore optimistic preconditions so wallet, order and ledger writes settle atomically.
const ALLOWED_BASES = new Set([
  "BTC","ETH","BNB","SOL","XRP","USDC","DOGE","TRX","TON","ADA","AVAX","SHIB",
  "LINK","BCH","SUI","XLM","DOT","LTC","NEAR","UNI","ETC","ICP","APT","FIL",
  "HBAR","ARB","OP","RENDER","ATOM","VET","INJ","MKR","AAVE","GRT","ALGO",
  "THETA","MANA","SAND","AXS","EOS","ZEC","XMR","DASH","QNT","CAKE","FLOKI",
  "PEPE","BONK","FET","TAO","JUP","ONDO","SEI","KAS","STX","IMX","WLD","DAI",
  "FDUSD","PAXG","XAUT","XAU"
]);
const EPS = 1e-10;
const n = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = value => Math.round((value + Number.EPSILON) * 1e8) / 1e8;
const quantity = value => Math.round((value + Number.EPSILON) * 1e8) / 1e8;
const orderId = () => crypto.randomUUID().replace(/-/g, "");
const stamp = () => new Date().toISOString();

export function validateLimitOrder(input) {
  const side = String(input?.side || "").toLowerCase();
  const base = String(input?.baseAsset || "").toUpperCase();
  const quote = String(input?.quoteAsset || "USDT").toUpperCase();
  const price = Number(input?.limitPrice);
  const amount = Number(input?.quantity);
  if (!["buy","sell"].includes(side)) throw new Error("Choose buy or sell.");
  if (!ALLOWED_BASES.has(base) || base === "USDT" || quote !== "USDT") throw new Error("This trading pair is not enabled for the order book.");
  if (!Number.isFinite(price) || price <= 0 || price > 1e12) throw new Error("Enter a valid limit price.");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) throw new Error("Enter a valid order quantity.");
  const notional = money(price * amount);
  if (!Number.isFinite(notional) || notional <= 0 || notional > 1e12) throw new Error("The order value is outside the supported range.");
  return { side, baseAsset: base, quoteAsset: quote, limitPrice: price, quantity: amount, notional };
}

export function selectCrossingOrders(incoming, candidates) {
  return candidates
    .filter(x => x.status === "open" && x.side !== incoming.side &&
      x.baseAsset === incoming.baseAsset && x.quoteAsset === incoming.quoteAsset &&
      x.uid !== incoming.uid && n(x.remainingQuantity) > EPS &&
      (incoming.side === "buy" ? n(x.limitPrice) <= incoming.limitPrice : n(x.limitPrice) >= incoming.limitPrice))
    .sort((a,b) => incoming.side === "buy"
      ? n(a.limitPrice) - n(b.limitPrice) || Date.parse(a.createdAt) - Date.parse(b.createdAt)
      : n(b.limitPrice) - n(a.limitPrice) || Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

export function createOrderBookEngine({ ROOT, serviceToken, toFirestore, fieldsFromFirestore }) {
  const resource = (collection,id) => ROOT.replace(/^https:\/\/firestore.googleapis.com\/v1\//,"") + "/" + collection + "/" + encodeURIComponent(id);
  const url = (collection,id) => ROOT + "/" + collection + "/" + encodeURIComponent(id);
  const encodeDoc = (name,data,precondition) => ({
    update: { name, fields: Object.fromEntries(Object.entries(data).map(([k,v]) => [k, toFirestore(v)])) },
    currentDocument: precondition
  });
  async function read(access,collection,id) {
    const response = await fetch(url(collection,id),{headers:{authorization:"Bearer "+access}});
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("Could not read " + collection + " record.");
    const raw = await response.json();
    return { id, data: fieldsFromFirestore(raw.fields), updateTime: raw.updateTime };
  }
  async function query(access,side,baseAsset) {
    const response = await fetch(ROOT + ":runQuery",{
      method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},
      body:JSON.stringify({structuredQuery:{
        from:[{collectionId:"exchangeOrders"}],
        where:{compositeFilter:{op:"AND",filters:[
          {fieldFilter:{field:{fieldPath:"status"},op:"EQUAL",value:{stringValue:"open"}}},
          {fieldFilter:{field:{fieldPath:"side"},op:"EQUAL",value:{stringValue:side}}}
        ]}},
        limit:1000
      }})
    });
    if (!response.ok) throw new Error("The order book could not be loaded.");
    const rows=await response.json();
    return (Array.isArray(rows)?rows:[]).filter(x=>x.document).map(x=>({
      id:x.document.name.split("/").pop(),data:fieldsFromFirestore(x.document.fields),updateTime:x.document.updateTime
    })).filter(x=>x.data.baseAsset===baseAsset);
  }
  async function commit(access,writes) {
    const response=await fetch(ROOT+":commit",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({writes})});
    if (response.status===409||response.status===412) throw new Error("ORDER_CONFLICT");
    if (!response.ok) throw new Error("The order book transaction was not committed.");
    return response.json();
  }
  async function walletFor(access,uid) {
    const wallet=await read(access,"userTradeState",uid);
    if (!wallet?.updateTime) throw new Error("Your existing trading wallet is unavailable.");
    const guard=await read(access,"activeTradeGuards",uid);
    return {wallet,guard};
  }
  function walletData(wallet,patch) {
    return {uid:wallet.data.uid || wallet.id,balance:n(wallet.data.balance),
      holdings:wallet.data.holdings && typeof wallet.data.holdings==="object" ? {...wallet.data.holdings} : {},
      history:Array.isArray(wallet.data.history)?wallet.data.history:[],...patch,updatedAt:stamp()};
  }
  function ledgerWrite(id,data) {
    return encodeDoc(resource("walletLedger",id),data,{exists:false});
  }
  async function place(uid,input) {
    if (!uid) throw new Error("Sign in before placing an order.");
    const spec=validateLimitOrder(input), access=await serviceToken();
    const [account,accountWallet]=await Promise.all([read(access,"users",uid),walletFor(access,uid)]);
    const {wallet,guard}=accountWallet;
    if(account?.data?.tradingEnabled===false||account?.data?.accountStatus==="suspended") {
      throw new Error("Trading is disabled for this account.");
    }
    const accountLimit=n(account?.data?.maxTradeAmountUSDT);
    if(accountLimit>0&&spec.notional>accountLimit) {
      throw new Error("This order exceeds your account's maximum trade amount.");
    }
    const balance=n(wallet.data.balance), holdings={...(wallet.data.holdings||{})};
    const quickReserved=n(guard?.data?.reservedUSDT);
    if (spec.side==="buy" && balance-quickReserved+EPS < spec.notional) throw new Error("Insufficient available USDT after active Quick Trade reservations.");
    if (spec.side==="sell" && n(holdings[spec.baseAsset])+EPS < spec.quantity) throw new Error("Insufficient available "+spec.baseAsset+" balance.");
    const id=orderId(),now=stamp();
    const order={uid,side:spec.side,baseAsset:spec.baseAsset,quoteAsset:"USDT",limitPrice:spec.limitPrice,
      originalQuantity:spec.quantity,remainingQuantity:spec.quantity,filledQuantity:0,
      reservedAmount:spec.side==="buy"?spec.notional:spec.quantity,status:"open",
      createdAt:now,updatedAt:now,orderType:"limit",exchange:"customer-to-customer"};
    const nextWallet=spec.side==="buy"
      ? walletData(wallet,{balance:money(balance-spec.notional),holdings})
      : walletData(wallet,{balance,holdings:{...holdings,[spec.baseAsset]:quantity(n(holdings[spec.baseAsset])-spec.quantity)}});
    const writes=[
      encodeDoc(resource("userTradeState",uid),nextWallet,{updateTime:wallet.updateTime}),
      encodeDoc(resource("exchangeOrders",id),{...order,orderId:id},{exists:false}),
      ledgerWrite("order_reserve_"+id,{uid,type:"exchange_order_reserve",asset:spec.side==="buy"?"USDT":spec.baseAsset,
        amount:spec.side==="buy"?spec.notional:spec.quantity,orderId:id,side:spec.side,createdAt:now})
    ];
    if (guard) writes.push(encodeDoc(resource("activeTradeGuards",uid),guard.data,{updateTime:guard.updateTime}));
    try { await commit(access,writes); }
    catch(error) { if(error.message==="ORDER_CONFLICT") throw new Error("Your wallet changed while the order was being placed. Refresh and try again."); throw error; }
    // Matching is a separate idempotent pass. A newly accepted order remains safely reserved if a fill conflicts.
    await matchOrder(access,{id,data:order,updateTime:null}).catch(error=>console.error("Order matching deferred",id,error?.message||error));
    return {orderId:id,order:{...order,orderId:id},executionEnabled:false};
  }
  async function applyFill(access,buy,sell,buyWallet,sellWallet,executionPrice) {
    const price=Number(executionPrice), amount=quantity(Math.min(n(buy.data.remainingQuantity),n(sell.data.remainingQuantity)));
    if (!(price>0&&amount>0)) return false;
    const value=money(price*amount), buyerLimit=n(buy.data.limitPrice);
    const buyerRefund=money(Math.max(0,(buyerLimit-price)*amount));
    const buyerHoldings={...(buyWallet.data.holdings||{})};
    const sellerHoldings={...(sellWallet.data.holdings||{})};
    const buyBalance=money(n(buyWallet.data.balance)+buyerRefund);
    const sellBalance=money(n(sellWallet.data.balance)+value);
    const now=stamp(),fillId=orderId();
    const buyRemaining=quantity(n(buy.data.remainingQuantity)-amount),sellRemaining=quantity(n(sell.data.remainingQuantity)-amount);
    const nextBuy={...buy.data,remainingQuantity:buyRemaining,filledQuantity:quantity(n(buy.data.filledQuantity)+amount),
      reservedAmount:money(buyRemaining*buyerLimit),status:buyRemaining<=EPS?"filled":"open",updatedAt:now};
    const nextSell={...sell.data,remainingQuantity:sellRemaining,filledQuantity:quantity(n(sell.data.filledQuantity)+amount),
      reservedAmount:sellRemaining,status:sellRemaining<=EPS?"filled":"open",updatedAt:now};
    const buyer=walletData(buyWallet,{balance:buyBalance,holdings:{...buyerHoldings,[buy.data.baseAsset]:quantity(n(buyerHoldings[buy.data.baseAsset])+amount)}});
    const seller=walletData(sellWallet,{balance:sellBalance,holdings:sellerHoldings});
    await commit(access,[
      encodeDoc(resource("userTradeState",buy.data.uid),buyer,{updateTime:buyWallet.updateTime}),
      encodeDoc(resource("userTradeState",sell.data.uid),seller,{updateTime:sellWallet.updateTime}),
      encodeDoc(resource("exchangeOrders",buy.id),nextBuy,{updateTime:buy.updateTime}),
      encodeDoc(resource("exchangeOrders",sell.id),nextSell,{updateTime:sell.updateTime}),
      ledgerWrite("exchange_fill_"+fillId,{type:"exchange_fill",fillId,buyOrderId:buy.id,sellOrderId:sell.id,
        buyerUid:buy.data.uid,sellerUid:sell.data.uid,baseAsset:buy.data.baseAsset,quoteAsset:"USDT",
        price,quantity:amount,valueUSDT:value,buyerRefundUSDT:buyerRefund,createdAt:now}),
      ledgerWrite("exchange_buyer_"+fillId,{uid:buy.data.uid,type:"exchange_buy_fill",asset:buy.data.baseAsset,
        amount,price,valueUSDT:value,orderId:buy.id,fillId,createdAt:now}),
      ledgerWrite("exchange_seller_"+fillId,{uid:sell.data.uid,type:"exchange_sell_fill",asset:"USDT",
        amount:value,price,baseQuantity:amount,orderId:sell.id,fillId,createdAt:now})
    ]);
    return true;
  }
  async function matchOrder(access,incoming) {
    // This method is invoked after placement and can be retried by the scheduled sweep.
    const data=incoming.data,opposite=data.side==="buy"?"sell":"buy";
    const candidates=selectCrossingOrders({...data,uid:data.uid},(await query(access,opposite,data.baseAsset)).map(x=>({id:x.id,...x.data,updateTime:x.updateTime})));
    let filled=0;
    for(const candidate of candidates) {
      if(n((await read(access,"exchangeOrders",incoming.id))?.data?.remainingQuantity)<=EPS) break;
      const buyId=data.side==="buy"?incoming.id:candidate.id,sellId=data.side==="sell"?incoming.id:candidate.id;
      for(let attempt=0;attempt<3;attempt++) {
        const [buy,sell]=await Promise.all([read(access,"exchangeOrders",buyId),read(access,"exchangeOrders",sellId)]);
        if(!buy||!sell||buy.data.status!=="open"||sell.data.status!=="open") break;
        const [buyerAccount,sellerAccount,buyer,seller]=await Promise.all([
          read(access,"users",buy.data.uid),read(access,"users",sell.data.uid),
          walletFor(access,buy.data.uid),walletFor(access,sell.data.uid)
        ]);
        if(buyerAccount?.data?.tradingEnabled===false||buyerAccount?.data?.accountStatus==="suspended"||
           sellerAccount?.data?.tradingEnabled===false||sellerAccount?.data?.accountStatus==="suspended") break;
        try {
          const incomingIsMaker=Date.parse(data.createdAt||0)<=Date.parse(candidate.createdAt||0);
          const makerPrice=incomingIsMaker?data.limitPrice:candidate.limitPrice;
          if(await applyFill(access,{...buy,id:buyId},{...sell,id:sellId},buyer.wallet,seller.wallet,makerPrice)) filled++;
          break;
        } catch(error) { if(error.message!=="ORDER_CONFLICT"||attempt===2) break; }
      }
    }
    return {fills:filled};
  }
  async function cancel(uid,id) {
    const access=await serviceToken();
    for(let attempt=0;attempt<3;attempt++) {
      const order=await read(access,"exchangeOrders",id);
      if(!order||order.data.uid!==uid) throw new Error("Order not found.");
      if(order.data.status!=="open") throw new Error("Only open orders can be cancelled.");
      const {wallet}=await walletFor(access,uid),data=order.data;
      const holdings={...(wallet.data.holdings||{})};
      const balance=n(wallet.data.balance);
      if(data.side==="buy" && Number(data.reservedAmount)>0) {
        // Reserved USDT was removed from the wallet at order acceptance.
      } else if(data.side==="sell") {
        holdings[data.baseAsset]=quantity(n(holdings[data.baseAsset])+n(data.remainingQuantity));
      }
      const refund=data.side==="buy"?money(n(data.remainingQuantity)*n(data.limitPrice)):0;
      const nextOrder={...data,status:"cancelled",reservedAmount:0,updatedAt:stamp(),cancelledAt:stamp()};
      try {
        await commit(access,[
          encodeDoc(resource("userTradeState",uid),walletData(wallet,{balance:money(balance+refund),holdings}),{updateTime:wallet.updateTime}),
          encodeDoc(resource("exchangeOrders",id),nextOrder,{updateTime:order.updateTime}),
          ledgerWrite("order_cancel_"+id,{uid,type:"exchange_order_cancel_release",asset:data.side==="buy"?"USDT":data.baseAsset,
            amount:data.side==="buy"?refund:n(data.remainingQuantity),orderId:id,createdAt:stamp()})
        ]);
        return {ok:true,orderId:id,status:"cancelled",releasedAmount:data.side==="buy"?refund:n(data.remainingQuantity)};
      } catch(error) { if(error.message!=="ORDER_CONFLICT"||attempt===2) throw error; }
    }
    throw new Error("The order changed repeatedly. Refresh and try again.");
  }
  async function list(uid) {
    const access=await serviceToken();
    // Private account history is queried separately to avoid exposing customer identities.
    const response=await fetch(ROOT+":runQuery",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},
      body:JSON.stringify({structuredQuery:{from:[{collectionId:"exchangeOrders"}],
        where:{fieldFilter:{field:{fieldPath:"uid"},op:"EQUAL",value:{stringValue:uid}}},
        limit:100}})});
    if(!response.ok) throw new Error("Your exchange orders could not be loaded.");
    const rows=await response.json();
    const orders=(Array.isArray(rows)?rows:[]).filter(x=>x.document).map(x=>({id:x.document.name.split("/").pop(),...fieldsFromFirestore(x.document.fields)})).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
    return {orders,openOrders:orders.filter(x=>x.status==="open"),asOf:stamp()};
  }
  async function adminList() {
    const access=await serviceToken();
    const response=await fetch(ROOT+":runQuery",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},
      body:JSON.stringify({structuredQuery:{from:[{collectionId:"exchangeOrders"}],
        limit:500}})});
    if(!response.ok) throw new Error("Exchange orders could not be loaded for administration.");
    const rows=await response.json();
    return (Array.isArray(rows)?rows:[]).filter(x=>x.document).map(x=>({id:x.document.name.split("/").pop(),...fieldsFromFirestore(x.document.fields)})).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  }
  async function sweep() {
    const access=await serviceToken();
    const response=await fetch(ROOT+":runQuery",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},
      body:JSON.stringify({structuredQuery:{from:[{collectionId:"exchangeOrders"}],
        where:{fieldFilter:{field:{fieldPath:"status"},op:"EQUAL",value:{stringValue:"open"}}},
        limit:1000}})});
    if(!response.ok) throw new Error("Open exchange orders could not be scanned.");
    const rows=await response.json(),items=(Array.isArray(rows)?rows:[]).filter(x=>x.document);
    let fills=0;
    for(const row of items) {
      const item={id:row.document.name.split("/").pop(),data:fieldsFromFirestore(row.document.fields)};
      try { fills+=(await matchOrder(access,item)).fills; } catch(error) { console.error("Exchange matching retry required",item.id,error?.message||error); }
    }
    return {scanned:items.length,fills};
  }
  return {place,cancel,list,adminList,sweep};
}
