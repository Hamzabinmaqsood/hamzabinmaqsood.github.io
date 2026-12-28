const endpoint='https://hamza-cloud-kitchen.vercel.app/api/kitchen';
const byId=id=>document.getElementById(id);
const dishes={'Chicken biryani':650,'Paneer wrap':500,'Grilled chicken':850,'Mint lemonade':200,'Beef kebab':750,'Dal makhani':450,'Garlic naan':120,'Kheer':250};
const menuText=Object.entries(dishes).map(([item,n])=>item+' '+n).join(', ');
const instructions='Current demo menu in PKR: '+menuText+'. Delivery and pickup are available for practice orders. Ask for quantities and service time. For any booking, ask the guest to enter their name and WhatsApp in the booking panel, never aloud. Delivery address goes there too. Read back the details, then direct them to review and save on screen. Only the panel can save, issue IDs, change or cancel. For changes first ask them to open Manage using name, ID and private code on screen. Never invent a booking ID or claim a save.';
async function kitchen(body,signal){
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:signal||AbortSignal.timeout(16000)});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'Could not save. Please try again.');
 return result
}
const panel=byId('booking'), fields=panel.elements, note=byId('result'), manage=byId('manage');
let loaded=null;
const quantities={};
for(const [dish,cost] of Object.entries(dishes)){
 const label=document.createElement('label'),q=document.createElement('input');
 q.type='number';q.min=0;q.max=10;q.value=0;q.setAttribute('aria-label',dish+' quantity');
 label.textContent=dish+' · Rs '+cost;label.append(q);byId('basket').append(label);quantities[dish]=q
}
function display(){
 const table=fields.kind.value==='table',delivery=fields.kind.value==='delivery';
 fields.guests.disabled=!table;fields.address.disabled=!delivery;
 fields.address.parentElement.hidden=!delivery;fields.guests.parentElement.hidden=!table;
 byId('basket').hidden=table;
 byId('sum').textContent=table?'': 'Order total · PKR '+Object.entries(quantities).reduce((n,[dish,q])=>n+dishes[dish]*Number(q.value),0);
 byId('remove').hidden=!loaded;byId('save').textContent=loaded?'Save changes':'Confirm and save';
 fields.guest.readOnly=!!loaded
}
function reset(){
 loaded=null;panel.reset();manage.reset();display()
}
byId('fresh').onclick=()=>{reset();note.textContent='Ready for a new request.'};
panel.oninput=display;
display();
function draft(message){
 if(!message||panel.matches(':focus-within')||panel.querySelector('button:disabled'))return;
 const t=message.toLowerCase().replace(/([ap])\.\s*m\./g,'$1m').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,w=>String('one two three four five six seven eight nine ten'.split(' ').indexOf(w)+1));
 const time=t.match(/\b(1[0-2]|[1-9])(?::(\d\d))?\s*pm\b/);
 const guests=t.match(/(?:table for|party of|for) (\d)\b(?!:|\s*pm)|\b(\d) (?:guests|people)/);
 const today=localNow(),date=bookingDay(t,today);
 let changed=false;
 if(date){fields.date.value=new Date(date+' UTC').toISOString().slice(0,10);changed=true}
 if(time){fields.time.value=(12+Number(time[1])%12)+':'+(time[2]||'00');changed=true}
 if(/\b(delivery|deliver|pickup|takeaway)\b/.test(t)){
  fields.kind.value=/deliver/.test(t)?'delivery':'pickup';changed=true
 }else if(/\b(table|reservation)\b/.test(t)){fields.kind.value='table';changed=true}
 if(guests&&fields.kind.value==='table'){fields.guests.value=guests[1]||guests[2];changed=true}
 for(const [dish,q] of Object.entries(quantities)){
  const n=t.match(new RegExp('\\\\b(10|[1-9]) '+dish.toLowerCase()));
  if(n){q.value=n[1];changed=true}
 }
 if(changed){display();byId('hint').textContent='Voice draft · Check every field and quantity before saving.'}
}
async function submit(action){
 const b=Object.fromEntries(new FormData(panel));
 b.action=action;b.when=b.date+'T'+b.time;b.guests=Number(b.guests);
 b.phone=b.phone.replace(/[ ()-]/g,'');
 b.items=Object.fromEntries(Object.entries(quantities).filter(([,q])=>+q.value).map(([dish,q])=>[dish,+q.value]));
 if(action==='load')Object.assign(b,Object.fromEntries(new FormData(manage)));
 else if(loaded)Object.assign(b,loaded);
 note.textContent='Working…';
 const buttons=document.querySelectorAll('#desk button');buttons.forEach(x=>x.disabled=true);
 try{
  const r=await kitchen(b);
  if(action==='cancel'){reset();note.textContent='Cancelled and removed.';return}
  if(action==='load'){
   reset();const d=r.details;
   for(const key of ['kind','phone','guests','address','notes'])fields[key].value=d[key]??'';
   fields.guest.value=b.guest;[fields.date.value,fields.time.value]=d.when.split('T');
   for(const [dish,q] of Object.entries(quantities))q.value=d.items?.[dish]||0;
   manage.parentElement.open=false
  }
  loaded={id:r.id,code:r.code||b.code,revision:r.revision};
  display();
  note.textContent=(action==='load'?'Loaded. Review below.':'Saved in the demo database.')+' ID '+r.id+' · Private code '+loaded.code+' · Keep both for changes.';
  if(current?.session?.sendContextualUpdate)current.session.sendContextualUpdate('The panel shows the demo request ID. Ask the guest to keep the receipt privately.');
 }catch(e){note.textContent=e.message}
 finally{buttons.forEach(x=>x.disabled=false);note.scrollIntoView({block:'nearest'})}
}
panel.onsubmit=e=>{e.preventDefault();submit(loaded?'update':'create')};
manage.onsubmit=e=>{e.preventDefault();submit('load')};
byId('remove').onclick=()=>{if(confirm('Cancel and remove this demo request?'))submit('cancel')};
