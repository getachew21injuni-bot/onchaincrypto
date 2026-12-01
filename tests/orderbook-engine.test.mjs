import test from "node:test";
import assert from "node:assert/strict";
import { validateLimitOrder, selectCrossingOrders } from "../workers/onchainspro-wallet-api-v2/orderbook-engine.js";

test("validates and normalizes a customer limit order", () => {
  assert.deepEqual(validateLimitOrder({side:"BUY",baseAsset:"btc",limitPrice:"60000",quantity:"0.01"}), {
    side:"buy",baseAsset:"BTC",quoteAsset:"USDT",limitPrice:60000,quantity:0.01,notional:600
  });
});

test("rejects invalid side, pair, price and quantity", () => {
  for (const input of [
    {side:"hold",baseAsset:"BTC",limitPrice:1,quantity:1},
    {side:"buy",baseAsset:"USDT",limitPrice:1,quantity:1},
    {side:"buy",baseAsset:"BTC",limitPrice:0,quantity:1},
    {side:"sell",baseAsset:"BTC",limitPrice:1,quantity:0},
    {side:"buy",baseAsset:"BTC",quoteAsset:"ETH",limitPrice:1,quantity:1}
  ]) assert.throws(() => validateLimitOrder(input));
});

test("buy orders match lowest ask first, then FIFO at the same price", () => {
  const incoming={uid:"buyer",side:"buy",baseAsset:"BTC",quoteAsset:"USDT",limitPrice:105};
  const rows=[
    {id:"later",uid:"s2",side:"sell",baseAsset:"BTC",quoteAsset:"USDT",limitPrice:100,remainingQuantity:1,status:"open",createdAt:"2026-01-02"},
    {id:"high",uid:"s3",side:"sell",baseAsset:"BTC",quoteAsset:"USDT",limitPrice:106,remainingQuantity:1,status:"open",createdAt:"2026-01-01"},
    {id:"first",uid:"s1",side:"sell",baseAsset:"BTC",quoteAsset:"USDT",limitPrice:100,remainingQuantity:1,status:"open",createdAt:"2026-01-01"}
  ];
  assert.deepEqual(selectCrossingOrders(incoming,rows).map(x=>x.id),["first","later"]);
});

test("sell orders match highest bid first and never self-match", () => {
  const incoming={uid:"seller",side:"sell",baseAsset:"ETH",quoteAsset:"USDT",limitPrice:2000};
  const rows=[
    {id:"low",uid:"b1",side:"buy",baseAsset:"ETH",quoteAsset:"USDT",limitPrice:1999,remainingQuantity:1,status:"open",createdAt:"2026-01-01"},
    {id:"high",uid:"b2",side:"buy",baseAsset:"ETH",quoteAsset:"USDT",limitPrice:2050,remainingQuantity:1,status:"open",createdAt:"2026-01-02"},
    {id:"self",uid:"seller",side:"buy",baseAsset:"ETH",quoteAsset:"USDT",limitPrice:2100,remainingQuantity:1,status:"open",createdAt:"2026-01-01"}
  ];
  assert.deepEqual(selectCrossingOrders(incoming,rows).map(x=>x.id),["high"]);
});
