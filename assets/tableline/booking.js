const endpoint='https://hamza-cloud-kitchen.vercel.app/api/kitchen';
const byId=id=>document.getElementById(id);
const dishes={'Chicken biryani':650,'Paneer wrap':500,'Grilled chicken':850,'Mint lemonade':200,'Beef kebab':750,'Dal makhani':450,'Garlic naan':120,'Kheer':250};
const menuText=Object.entries(dishes).map(([item,n])=>item+' '+n).join(', ');
async function kitchen(body,signal){
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:signal||AbortSignal.timeout(16000)});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'Could not save. Please try again.');
 return result
}
const toolDescription='JSON string with action review, save, load or cancel. Review requires kind table/delivery/pickup, guest, phone (digits), when YYYY-MM-DDTHH:mm Islamabad, optional notes, guests integer for tables, items object mapping exact dish names to quantities for orders, address for delivery. Load requires guest and id. Save and cancel take no additional fields.';
function voiceBooking(){
 let pending,loaded,busy=false,confirmed=false,receipt='',uncertain=false;
 const output=byId('result');
 function heard(text){
  if(!pending)return;
  const words=text.trim().toLowerCase().replace(/[.,!?]/g,'').replace(/\s+/g,' ');
  confirmed=/^(yes( please| confirm| thats correct| that's correct)?|i confirm|confirm|correct|go ahead|yes i confirm)$/.test(words);
  if(!confirmed)pending=null
 }
 function review(data){
  if(!['table','delivery','pickup'].includes(data.kind))return 'Ask which service.';
  const guest=String(data.guest||'').trim(),phone=String(data.phone||'').replace(/[ ()-]/g,'');
  if(guest.length<2||!/^\+?\d{10,15}$/.test(phone))return 'Ask for the fictional name and WhatsApp digits again.';
  const when=String(data.when||''),t=Date.parse(when+':00+05:00');
  if(!/^\d{4}-\d\d-\d\dT(1[2-9]:[0-5]\d|2[01]:[0-5]\d|22:00)$/.test(when)||!(t>Date.now())||t>Date.now()+31*86400000)return 'Ask for a valid future date and time during service.';
  const d={guest,phone,when,kind:data.kind,notes:String(data.notes||'').slice(0,180)};
  if(d.kind==='table'){
   d.guests=Number(data.guests);
   if(!Number.isInteger(d.guests)||d.guests<1||d.guests>8)return 'Ask for 1 to 8 guests.'
  }else{
   if(d.kind==='delivery'){
    d.address=String(data.address||'').trim();
    if(d.address.length<8)return 'Ask for a complete fictional delivery address.'
   }
   d.items={};let total=0;
   for(const [name,n] of Object.entries(data.items||{})){
    const dish=Object.keys(dishes).find(x=>x.toLowerCase()===name.toLowerCase());
    if(!dish||!Number.isInteger(n)||n<1||n>10)return 'Check menu spelling and integer quantities from 1 to 10.';
    d.items[dish]=n;total+=dishes[dish]*n
   }
   if(!total)return 'Ask for dishes and quantities.';
   d.total=total
  }
  pending={...d,...loaded,action:loaded?'update':'create'};
  return 'Not saved. Read back every detail, including phone digit by digit. Ask caller to say I confirm. '+JSON.stringify(d)
 }
 async function execute({payload}={}){
  if(busy||uncertain)return 'Do not retry. Save status unknown. Never claim success.';
  busy=true;
  try{
   const data=typeof payload==='string'?JSON.parse(payload):payload;
   if(data.action==='save'){
    if(!pending)return receipt||'No confirmed review. Review again and wait for I confirm.';
    if(!confirmed)return 'Wait for caller to say I confirm, then call save.';
    const request=pending;pending=null;confirmed=false;uncertain=true;
    const r=await kitchen(request);
    if(!r.id||r.id!==(request.id||r.id))throw Error();
    uncertain=false;
    const cancelled=request.action==='cancel';
    loaded=cancelled?null:{id:r.id,code:r.code||request.code,revision:r.revision};
    try{
     if(cancelled)localStorage.removeItem('tableline:'+r.id);
     else localStorage.setItem('tableline:'+r.id,loaded.code)
    }catch{}
    output.textContent=(cancelled?'Cancelled':'Saved')+' · ID '+r.id+(cancelled?'':' · Use this browser for changes.');
    receipt=(cancelled?'Cancelled':'Saved in demo database')+'. Tell caller the exact ID slowly, character by character: '+r.id.match(/.{1,4}/g).map(x=>x.split('').join(' ')).join(', ')+'. Offer to repeat.';
    return receipt
   }
   if(receipt&&data.action==='review')return receipt+' Start another call for a new request.';
   confirmed=false;pending=null;receipt='';
   if(data.action==='load'){
    loaded=null;
    const id=String(data.id).toLowerCase().replace(/[ -]/g,''),code=localStorage.getItem('tableline:'+id);
    if(!code)return 'Use the originating browser and check the ID. Do not ask for a private code.';
    const r=await kitchen({action:'load',guest:data.guest,id,code});
    loaded={id,code,guest:data.guest,revision:r.revision};
    return 'Loaded. Review changes before saving. '+JSON.stringify(r.details)
   }
   if(data.action==='cancel'&&loaded){
    pending={...loaded,action:'cancel'};
    return 'Read back cancellation and ask caller to say I confirm.'
   }
   if(data.action==='review')return review(data);
   return 'Load the original request first.'
  }catch{return uncertain?'Save not verified. Do not retry or announce a booking.':'No action taken. Check the fields and retry.'}
  finally{busy=false}
 }
 return {execute,heard}
}
byId('menu').textContent=menuText;
