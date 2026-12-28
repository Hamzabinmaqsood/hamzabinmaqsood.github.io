class Capture extends AudioWorkletProcessor {
 constructor(){super();this.frame=new Int16Array(1024);this.i=0}
 process(inputs){
  for(const sample of inputs[0][0]||[]){
   this.frame[this.i++]=Math.max(-32768,Math.min(32767,sample*32768));
   if(this.i===1024){this.port.postMessage(this.frame);this.i=0}
  }
  return true
 }
}
registerProcessor('capture',Capture);
