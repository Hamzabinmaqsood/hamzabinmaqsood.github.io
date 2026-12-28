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
 $('call').textContent=idle?'Call restaurant':'End call';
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
 state='ringing';$('log').replaceChildren();$('time').textContent='00:00';$('msg').value='';size=slot='';controls();$('status').textContent='Ringing…';
 timer=setTimeout(()=>{
  state='active';controls();start=Date.now();$('status').textContent='Connected';
  timer=setInterval(()=>{$('time').textContent=new Date(Date.now()-start).toISOString().slice(14,19)},1000);
  line('Welcome to Juniper Kitchen. How many guests, and what time tonight?');$('msg').focus()
 },650)
};
function reply(input){
 if(state!=='active'||!input.trim())return;
 rec?.abort();line(input,true);$('msg').value='';
 const t=input.toLowerCase().replace(/([ap])\.\s*m\./g,'$1m').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,w=>String('one two three four five six seven eight nine ten'.split(' ').indexOf(w)+1));
 if(/\b(staff|human|manager|person)\b/.test(t)){line('Staff handoff requested. This simulation ends here.');return stop('Handoff requested')}
 if(/\bcancel\b/.test(t)){line('Request cancelled.');return stop('Cancelled')}
 const h=t.match(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b/);
 const n=t.match(/(?:\bfor |party of |^)(\d+)\b(?!:|\s*[ap]m)|\b(\d+)\s*(?:guests|people)/);
 if(n){size=n[1]||n[2];if(+size<1||+size>8){size='';return line('Choose one to eight guests or ask for staff.')}}
 if(h){slot='';if(h[3]!=='pm'||+h[1]<5||+h[1]>9||+h[2]>59||(+h[1]===9&&+h[2]))return line('Please choose a time from 5 pm to 9 pm.');slot=h[0]}
 if(!size)return line('How many guests?');
 if(!slot)return line('What time tonight? Try 7 pm.');
 if(!n&&!h&&/^(yes|confirm|correct)[.! ]*$/.test(t)){line('Confirmed for '+size+' at '+slot+'. This was a practice booking.');return stop('Demo confirmed')}
 if(!n&&!h&&/^no\b/.test(t)){size=slot='';return line('Let’s start again. How many guests and what time?')}
 line('Table for '+size+' at '+slot+' tonight. Say yes to confirm or give a correction.')
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();reply($('msg').value)};
for(const id of ['staff','sample']) $(id).onclick=()=>reply($(id).textContent);
$('sound').onchange=()=>speech?.cancel();
$('mic').onclick=()=>{
 if(rec)return rec.stop();
 speech?.cancel();const r=rec=new Recognition();r.lang='en-US';$('mic').textContent='Listening…';
 r.onresult=e=>{if(rec===r)reply(e.results[0][0].transcript)};
 r.onerror=e=>{if(e.error!=='aborted')$('note').textContent='Speech unavailable. Type your reply instead.'};
 r.onend=()=>{if(rec===r){rec=null;$('mic').textContent='Speak'}};r.start()
};
$('connect').onclick=()=>{
 const id=$('agent').value.trim();
 if(!/^agent_[a-zA-Z0-9_-]{8,100}$/.test(id))return $('info').textContent='Enter a public agent ID starting with agent_.';
 const widget=document.createElement('elevenlabs-convai');widget.setAttribute('agent-id',id);
 const script=document.createElement('script');script.src='https://unpkg.com/@elevenlabs/convai-widget-embed';
 script.onerror=()=>{$('info').textContent='Widget unavailable. Reload to retry.'};
 document.body.append(widget,script);$('connect').disabled=true;$('info').textContent='Use the ElevenLabs widget to start a separate test call.'
};
