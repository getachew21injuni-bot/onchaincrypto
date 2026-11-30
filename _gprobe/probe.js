const admin=require('firebase-admin');
const clean=v=>{if(v&&typeof v.toDate==='function')return v.toDate().toISOString();if(v&&typeof v==='object'&&!Array.isArray(v))return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clean(x)]));if(Array.isArray(v))return v.map(clean);return v};
(async()=>{
 const raw=process.env.SA||''; console.log('SA_PRESENT',!!raw,'LEN',raw.length);
 if(!raw) process.exit(2);
 let sa; try{sa=JSON.parse(raw)}catch(e){console.log('JSON_ERR',String(e));process.exit(1)}
 console.log('SA',sa.project_id,sa.client_email,sa.private_key_id);
 admin.initializeApp({credential:admin.credential.cert(sa)});
 const db=admin.firestore();
 for(const [col,lim,keys] of [['users',40,['email','balance','accountStatus','depositEnabled','withdrawalEnabled','role','createdAt']],['walletAddresses',200,['userId','chain','asset','address','label','createdAt']],['withdrawals',50,['userId','amount','address','network','asset','status','txHash','createdAt','reviewedAt']],['deposits',50,['userId','amount','address','network','asset','status','txHash','createdAt']],['appsettings',20,null],['settings',20,null]]){
  try{
   const s=await db.collection(col).limit(lim).get();
   console.log('COL',col,'COUNT',s.size,'TOTAL',(await db.collection(col).count().get()).data().count);
   s.forEach(d=>{const o=d.data();const out={id:d.id};for(const k of (keys||Object.keys(o).slice(0,12))){if(k in o)out[k]=clean(o[k]);}if('privateKey' in o)out.key=!!o.privateKey;console.log('DOC',col,JSON.stringify(out).slice(0,900));});
  }catch(e){console.log('ERR',col,String(e).slice(0,300));}
 }
 try{const q=await db.collection('walletAddresses').where('chain','==','bsc').limit(1).get();console.log('QUERY_BSC',q.size,q.docs.map(d=>d.id));}catch(e){console.log('QUERY_ERR',String(e).slice(0,200));}
 process.exit(0);
})().catch(e=>{console.log('FATAL',String(e).slice(0,500));process.exit(1)});
