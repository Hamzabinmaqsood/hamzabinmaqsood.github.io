// Only an ephemeral token travels over the WebSocket.
async function token(key,signal){
 const after=ms=>new Date(Date.now()+ms).toISOString();
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
  method:'POST',signal,headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
  body:JSON.stringify({uses:1,expireTime:after(240000),newSessionExpireTime:after(60000)})
 });
 if(!response.ok)throw Error('Token rejected');
 const {name}=await response.json();
 if(!name)throw Error('Missing token');
 return name
}
async function gemini(call,stream,status,clock){
 const controller=new AbortController(),signal=controller.signal;
 let ws,ctx,source,node,next=0,ready=false;
 const playing=new Set();
 function interrupt(){
  for(const s of playing)s.stop();
  playing.clear();next=0
 }
 call.session={endSession(){
  controller.abort();ws?.close();stream.getTracks().forEach(t=>t.stop());
  node?.disconnect();source?.disconnect();interrupt();return ctx?.close()
 }};
 ctx=new AudioContext({sampleRate:16000});
 const key=$('key').value.trim();$('key').value='';
 const [auth,prompt]=await Promise.all([token(key,signal),
  fetch('prompt.txt?v=3',{signal}).then(r=>{if(!r.ok)throw Error();return r.text()}),
  ctx.resume(),ctx.audioWorklet.addModule('mic.js')]);
 if(signal.aborted)return;
 source=ctx.createMediaStreamSource(stream);
 node=new AudioWorkletNode(ctx,'capture');
 ws=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(auth));
 ws.binaryType='arraybuffer';
 const send=data=>ws.send(JSON.stringify(data));
 const fail=()=>finish(call,'Gemini disconnected. Check free quota, key permissions and network, or choose ElevenLabs.');
 ws.onerror=ws.onclose=fail;
 ws.onopen=()=>send({setup:{model:'models/gemini-4-live',generationConfig:{responseModalities:['AUDIO']},
  systemInstruction:{parts:[{text:prompt+'\n'+clock}]}}});
 node.port.onmessage=({data})=>{
  if(ready&&ws.readyState===1&&ws.bufferedAmount<64000)
   send({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:btoa(String.fromCharCode(...new Uint8Array(data.buffer)))}}})
 };
 ws.onmessage=({data})=>{
  if(signal.aborted)return;
  try{
   const msg=JSON.parse(typeof data==='string'?data:new TextDecoder().decode(data));
   if(msg.error)return fail();
   if(msg.setupComplete){
    ready=true;clearTimeout(call.timeout);
    call.timeout=setTimeout(()=>finish(call,'Two-minute demo complete.'),120000);
    send({realtimeInput:{text:'Start the practice call now. Introduce yourself as the AI host at Hamza Cloud Kitchen and ask how you can help.'}});
    source.connect(node).connect(ctx.destination);status('Connected · Listen for the greeting or say hello.');return
   }
   const content=msg.serverContent;
   if(content?.interrupted){interrupt();status('Listening · Speak now');return}
   for(const {inlineData:d} of content?.modelTurn?.parts||[]){
    if(!d?.mimeType?.startsWith('audio/pcm'))continue;
    const pcm=new Int16Array(Uint8Array.from(atob(d.data),c=>c.charCodeAt(0)).buffer);
    const buffer=ctx.createBuffer(1,pcm.length,Number(d.mimeType.match(/rate=(\d+)/)?.[1]||24000));
    buffer.copyToChannel(Float32Array.from(pcm,x=>x/32768),0);
    const s=ctx.createBufferSource();s.buffer=buffer;s.connect(ctx.destination);
    s.onended=()=>{playing.delete(s);if(!playing.size)status('Listening · Speak now')};
    playing.add(s);next=Math.max(ctx.currentTime,next);s.start(next);next+=buffer.duration;
    status('Host speaking…')
   }
  }catch{fail()}
 }
}
