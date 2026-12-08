// Bande-son originale synthétisée en Web Audio (aucun extrait du jeu d'origine).
let ctx=null, master=null, musicBus=null, fxBus=null, timer=null, step=0, muted=false;
const beat=60/142, lead=[659,784,988,784,587,698,880,698,523,659,784,659,587,698,880,1047], bass=[110,110,146.83,146.83,98,98,130.81,130.81];
function init(){if(!ctx){ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();musicBus=ctx.createGain();fxBus=ctx.createGain();musicBus.gain.value=.18;fxBus.gain.value=.35;musicBus.connect(master);fxBus.connect(master);master.connect(ctx.destination);}if(ctx.state==='suspended')ctx.resume();}
function note(f,d,w='triangle',v=.1,delay=0,bus=musicBus){if(!ctx||muted)return;let t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=w;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(bus);o.start(t);o.stop(t+d+.03);}
function hiss(d=.1,v=.1){if(!ctx||muted)return;let n=Math.floor(ctx.sampleRate*d),b=ctx.createBuffer(1,n,ctx.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);let s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=v;s.connect(g);g.connect(fxBus);s.start();}
function tick(){if(!ctx||muted)return;let i=step%16;note(lead[i],.16,'square',.055);if(i%2===0)note(bass[(i/2)%8|0],.22,'triangle',.13);if(i%4===0){note(65,.08,'sine',.09);hiss(.045,.035);}else if(i%4===2)hiss(.035,.025);step++;}
export function startAudio(){init();if(!timer){step=0;tick();timer=setInterval(tick,beat*250);}}
export function stopMusic(){if(timer){clearInterval(timer);timer=null;}}
export function toggleMute(){muted=!muted;if(master)master.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.04);return muted;}
export function isMuted(){return muted;}
export function sfx(k){init();if(muted)return;if(k==='jump'){note(440,.1,'triangle',.16,0,fxBus);note(660,.14,'triangle',.13,.07,fxBus);}else if(k==='catch'||k==='tame'){[523,659,784,1047].forEach((f,i)=>note(f,.2,'sine',.13,i*.065,fxBus));}else if(k==='hit'){note(130,.28,'sawtooth',.18,0,fxBus);hiss(.18,.12);}else if(k==='warning'){note(440,.08,'square',.09,0,fxBus);note(330,.12,'square',.08,.12,fxBus);}}
