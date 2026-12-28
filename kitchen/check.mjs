import assert from 'node:assert/strict';
import handler from './api/kitchen.js';
assert.equal(new URL(process.env.DATABASE_URL).hostname,'127.0.0.1');
async function run(body,status=200){
 let result;
 await handler({method:'POST',headers:{origin:'https://hamzabinmaqsood.github.io','content-type':'application/json'},body},
 {setHeader(){},status(n){this.n=n;return this},json(d){result={n:this.n,d}}});
 assert.equal(result.n,status,JSON.stringify(result));return result.d
}
const base={guest:'Demo Guest',phone:'03000000000',when:new Date(Date.now()+86400000).toISOString().slice(0,10)+'T19:30',guests:4,kind:'table',action:'create'};
const a=await run(base,201);
const auth={...base,...a,action:'load'};
await run({...auth,code:'wrong'},404);await run({...auth,guest:'other'},404);
assert.equal((await run(auth)).id,a.id);
const edited=await run({...auth,guests:6,action:'update'});
assert.equal(edited.details.guests,6);assert.equal(edited.id,a.id);
await run({...auth,action:'update'},404);
await run({...auth,action:'cancel',revision:edited.revision});await run(auth,404);
const order={...base,kind:'delivery',items:{'Chicken biryani':2,'Kheer':1}};
await run(order,400);
assert.equal((await run({...order,address:'Test address'},201)).total,1550);
await run({...order,address:'Test address',items:{fake:1}},400);
console.log('PostgreSQL checks passed')
