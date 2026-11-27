const startButton=document.querySelector('#start');
const interruptButton=document.querySelector('#interrupt');
const status=document.querySelector('#status');
const events=document.querySelector('#events');
let active=null;
let nextId=0;

function log(turn,event,detail='') {
 const item=document.createElement('li');
 item.dataset.turn=String(turn.id);item.dataset.event=event;
 item.textContent=`Turno ${turn.id} · ${(performance.now()-turn.start).toFixed(0)} ms · ${event}${detail ? ` · ${detail}` : ''}`;
 events.append(item);
}
function setStatus(value){status.textContent=value;status.dataset.state=value;interruptButton.disabled=!active;}
function wait(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(new DOMException('Cancelado','AbortError'));return;}
  const done=()=>{signal.removeEventListener('abort',cancel);resolve();};
  const id=setTimeout(done,ms);
  const cancel=()=>{clearTimeout(id);signal.removeEventListener('abort',cancel);reject(new DOMException('Cancelado','AbortError'));};
  signal.addEventListener('abort',cancel,{once:true});
 });
}
function interrupt(reason='interrupción'){
 const turn=active;if(!turn)return;
 log(turn,'interrupción',reason);active=null;turn.controller.abort();
 turn.audio.pause();if(turn.audio.readyState>0)turn.audio.currentTime=0;
 log(turn,'pausa solicitada');setStatus('Interrumpida');
}
async function start(){
 if(active)interrupt('nuevo turno');
 const turn={id:++nextId,start:performance.now(),controller:new AbortController(),audio:new Audio('./reply.wav')};
 active=turn;setStatus('Preparando');log(turn,'inicio');
 turn.audio.addEventListener('ended',()=>{
  if(active!==turn)return;log(turn,'reproducción terminada');active=null;setStatus('Terminada');
 },{once:true});
 try{
  await wait(1200,turn.controller.signal);
  if(active!==turn||turn.controller.signal.aborted)return;
  log(turn,'respuesta preparada');setStatus('Iniciando audio');
  await turn.audio.play();
  if(active!==turn||turn.controller.signal.aborted){turn.audio.pause();return;}
  log(turn,'play resuelto');setStatus('Reproduciendo');
 }catch(error){
  if(error.name==='AbortError')return;
  if(active===turn){log(turn,'error',error.message);active=null;setStatus('Error de reproducción');}
 }
}
startButton.addEventListener('click',start);
interruptButton.addEventListener('click',()=>interrupt());
