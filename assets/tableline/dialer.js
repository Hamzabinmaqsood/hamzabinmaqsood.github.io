"use strict";
const $=id=>document.getElementById(id), speech=window.speechSynthesis, Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let state='idle',size='',slot='',start,timer,rec;
function line(text,user=false){
 const item=document.createElement('div');
 item.textContent=text; item.className=user?'user':'';
 $('log').append(item);$('log').scrollTop=$('log').scrollHeight;
 if(!user && speech && $('sound').checked){speech.cancel();speech.speak(new SpeechSynthesisUtterance(text))}
}
function controls(){
 const idle=state==='idle';
 for(const id of ['msg','send','sample','staff','mic']) $(id).disabled=state!=='active';
 $('mic').disabled ||= !Recognition;
 $('number').disabled=$('back').disabled=!idle;
 $('call').textContent=idle?'Simulate call':'End call';
}
function stop(result){
 clearInterval(timer);state='idle'; rec?.abort();rec=null; $('mic').textContent='Speak';
 $('status').textContent=result;controls();
}
for(const key of '123456789*0#'){
 const b=document.createElement('button');b.textContent=key;
 b.onclick=()=>{if(state==='idle' && $('number').value.length<4)$('number').value+=key};
 $('keys').append(b)
}
$('back').onclick=()=>$('number').value=$('number').value.slice(0,-1);
$('call').onclick=()=>{
 speech?.cancel();
 if(state!=='idle')return stop('Ended');
 if($('number').value!=='101')return stop('Use extension 101');
 state='ringing';$('log').replaceChildren();$('time').textContent='00:00';$('msg').value='';size=slot=day='';controls();$('status').textContent='Ringing…';
 timer=setTimeout(()=>{
  state='active';controls();start=Date.now();$('status').textContent='Connected';
  timer=setInterval(()=>{$('time').textContent=new Date(Date.now()-start).toISOString().slice(14,19)},1000);
  line('Welcome to Hamza Cloud Kitchen. What day, time and party size would you like?');$('msg').focus()
 },650)
};
let day='';
const localNow=()=>new Date(Date.now()+5*3600000);
const dateLabel=d=>d.toLocaleDateString('en-GB',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'});
function bookingDay(t,now){
 const match=t.match(/\b(day after tomorrow|tomorrow|today|tonight|yesterday|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{4}-\d\d-\d\d)\b/);
 if(!match)return null;
 const key=match[0],date=new Date(now);
 date.setUTCHours(0,0,0,0);
 const offset={'day after tomorrow':2,tomorrow:1,today:0,tonight:0,yesterday:-1}[key];
 if(offset!==undefined)date.setUTCDate(date.getUTCDate()+offset);
 else if(key.includes('-')){
  const d=new Date(key);
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==key||d<date||d-date>30*86400000)return false;
  return dateLabel(d)
 }else{
  const weekday='sunday monday tuesday wednesday thursday friday saturday'.split(' ').indexOf(key);
  date.setUTCDate(date.getUTCDate()+((weekday-date.getUTCDay()+7)%7||7))
 }
 return offset===-1?false:dateLabel(date)
}
function reply(input){
 if(state!=='active'||!input.trim())return;
 rec?.abort();line(input,true);$('msg').value='';
 const t=input.toLowerCase().replace(/([ap])\.\s*m\./g,'$1m').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,w=>String('one two three four five six seven eight nine ten'.split(' ').indexOf(w)+1));
 if(/\b(staff|human|manager|person)\b/.test(t)){line('Staff handoff requested. This simulation ends here.');return stop('Handoff requested')}
 if(/\bcancel\b/.test(t)){line('Request cancelled.');return stop('Cancelled')}
 const now=localNow(),chosen=bookingDay(t,now);
 if(chosen===false){day='';return line('Choose today or a date within the next 30 days.')}
 if(chosen)day=chosen;
 if(/menu|dishes/.test(t))return line(menuText+" PKR. Start a voice call to order.");
 const h=t.match(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b/);
 const n=t.replace(/\d{4}-\d\d-\d\d/g,'').match(/(?:\bfor |party of |^)(\d+)\b(?!:|\s*[ap]m)|\b(\d+)\s*(?:guests|people)/);
 if(n){size=n[1]||n[2];if(+size<1||+size>8){size='';return line('Choose one to eight guests or ask for staff.')}}
 if(h){slot='';if(h[3]!=='pm'||(+h[1]<1||+h[1]===11||+h[1]>12)||+h[2]>59||(+h[1]===10&&+h[2]))return line('Please choose a time from noon to 10 pm.');slot=h[0]}
 if(!size)return line('How many guests?');
 if(!day)return line('Which day? Try tomorrow, Friday or YYYY-MM-DD.');
 if(!slot)return line('What time? Try 7 pm.');
 const parts=slot.match(/(\d+)(?::(\d\d))?/);
 if(day===dateLabel(now)&&((+parts[1]%12+12)*60+Number(parts[2]||0)<=now.getUTCHours()*60+now.getUTCMinutes())){
  day='';return line('That time has passed in Islamabad. Would tomorrow work?')
 }
 if(!chosen&&!n&&!h&&/^(yes|confirm|correct)[.! ]*$/.test(t)){line('Confirmed for '+size+' at '+slot+' on '+day+'. This was a practice booking.');return stop('Demo confirmed')}
 if(!chosen&&!n&&!h&&/^no\b/.test(t)){size=slot=day='';return line('Let’s start again. How many guests and what time?')}
 line('Table for '+size+' at '+slot+' on '+day+'. Say yes to confirm or give a correction.')
}
$('msg').form.onsubmit=e=>{e.preventDefault();reply($('msg').value)};
for(const id of ['staff','sample']) $(id).onclick=()=>reply($(id).textContent);
$('sound').onchange=()=>speech?.cancel();
$('mic').onclick=()=>{
 if(rec)return rec.stop();
 speech?.cancel();const r=rec=new Recognition();r.lang='en-US';$('mic').textContent='Listening…';
 r.onresult=e=>{if(rec===r)reply(e.results[0][0].transcript)};
 r.onerror=e=>{if(e.error!=='aborted')$('note').textContent='Speech unavailable. Type your reply instead.'};
 r.onend=()=>{if(rec===r){rec=null;$('mic').textContent='Speak'}};r.start()
};
const provider=$('provider');
provider.value='eleven';
provider.onchange=()=>{
 const google=provider.value==='google';
 $('info').textContent='';
 $('privacy').textContent=(google?'Google may use free-tier audio to improve its products.':'Audio goes to ElevenLabs and may be recorded.')+' Use fictional details only. Calls last up to three minutes.'
};
let current;
const button=$('connect'), info=$('info');
async function finish(call,message){
 if(current!==call)return;
 current=null;provider.disabled=false;
 clearTimeout(call.timeout);
 button.textContent='Start voice call';
 $('call').disabled=false;
 info.textContent=message;
 try{await call.session?.endSession()}catch{}
}
button.onclick=async()=>{
 if(current)return finish(current,'Call ended.');
 if(state!=='idle')stop('Ended');
 speech?.cancel();
 const google=provider.value==='google';
 provider.disabled=true;
 const call=current={booking:voiceBooking()};
 $('result').textContent='Waiting for a confirmed request…';
 button.textContent='End voice call';
 $('call').disabled=true;
 const status=text=>{if(current===call)info.textContent=text};
 status('Allow microphone access to start the call…');
 call.timeout=setTimeout(()=>finish(call,'Connection timed out. Check your microphone and retry.'),30000);
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  const now=localNow(),clock='Current Islamabad time: '+dateLabel(now)+' '+now.toISOString().slice(11,16)+' PKT. Tomorrow is '+dateLabel(new Date(+now+86400000))+'.';
  if(google&&current===call){status('Connecting to Gemini…');await gemini(call,stream,status,clock);return}
  stream.getTracks().forEach(track=>track.stop());
  if(current!==call)return;
  status('Connecting to Hamza Cloud Kitchen…');
  const {VoiceConversation}=await import('https://cdn.jsdelivr.net/npm/@elevenlabs/client@1.45.0/+esm');
  if(current!==call)return;
  const session=await VoiceConversation.startSession({
   agentId:'agent_6401maygra7me7r9ar3hafx4d8ad',connectionType:'webrtc',
   clientTools:{kitchen_request:args=>current===call?call.booking.execute(args):'Call ended'},
   onMessage:({message,source})=>{if(source==='user'&&current===call)call.booking.heard(message)},
   onModeChange:({mode})=>status(mode==='speaking'?'Host speaking…':'Listening · Speak now'),
   onDisconnect:()=>finish(call,'Disconnected. Start another call to retry.'),
   onError:()=>finish(call,'Voice unavailable. Check your connection or try the simulation below.')
  });
  if(current!==call)return session.endSession();
  call.session=session;session.sendContextualUpdate?.(clock);
  clearTimeout(call.timeout);
  call.timeout=setTimeout(()=>finish(call,'Three-minute demo complete.'),180000);
  if(info.textContent.startsWith('Connecting'))status('Connected · Listen for the greeting.');
 }catch(e){
  finish(call,['NotAllowedError','NotFoundError','NotReadableError'].includes(e.name)?
   'Allow microphone access in browser settings and check your input device.':
   google?'Gemini unavailable. Try later, or choose ElevenLabs.':'Could not connect to ElevenLabs. Retry in Chrome or use the simulation below.');
 }
};
window.addEventListener('pagehide',()=>{if(current)finish(current,'Call ended.')});
