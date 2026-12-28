const fs=require('node:fs'),assert=require('node:assert/strict');
const document={getElementById:()=>({})},localStorage=new Map();
localStorage.setItem=localStorage.set;localStorage.getItem=localStorage.get;
let writes=0;
const fetch=async(url,req)=>{const d=JSON.parse(req.body);writes++;return {ok:true,json:async()=>({id:'ab34cd56ab34cd56',revision:1,code:'private',details:{}})}};
const start=new Function('document','localStorage','fetch',fs.readFileSync(__dirname+'/../assets/tableline/booking.js','utf8')+';return voiceBooking')(document,localStorage,fetch);
(async()=>{
 const a=start(),ask=payload=>a.execute({payload:JSON.stringify(payload)});
 const review={action:'review',kind:'delivery',guest:'Demo Caller',phone:'03000000000',when:new Date(Date.now()+86400000).toISOString().slice(0,10)+'T19:00',items:{Kheer:2}};
 assert.match(await ask(review),/address/);
 review.address='Fictional street 20';
 assert.match(await ask(review),/500/);
 const save={action:'save'};
 await ask(save);a.heard('yes, but change it');await ask(save);assert.equal(writes,0);
 await ask(review);a.heard('I confirm.');assert.match(await ask(save),/a b 3 4/);await ask(save);assert.equal(writes,1);
 const b=start();assert.match(await b.execute({payload:{action:'load',id:'ab34cd56ab34cd56',guest:review.guest}}),/Loaded/);
 console.log('Passed review, correction, confirmation, duplicate and reload checks')
})()
