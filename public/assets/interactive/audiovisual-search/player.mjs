const video=document.querySelector('#video'),button=document.querySelector('#search'),status=document.querySelector('#result');let hit=null,stopAt=null;
try{
 const response=await fetch('./search-results.json');if(!response.ok)throw Error('no se pudo cargar el informe');
 const report=await response.json();hit=report.results[0]||null;
 if(hit){status.textContent=`Escena ${hit.scene}: intervalo ${hit.start.toFixed(2)}–${hit.end.toFixed(2)} s; puntuación visual relativa ${hit.visualScore.toFixed(3)}.`;button.disabled=false;}
 else status.textContent='La consulta no devolvió coincidencias.';
}catch(error){status.textContent=`Error: ${error.message}`;}
button.addEventListener('click',async()=>{if(!hit)return;stopAt=hit.end;video.currentTime=hit.start;try{await video.play();}catch{status.textContent='No se pudo iniciar el vídeo; usa sus controles.';}});
video.addEventListener('timeupdate',()=>{if(stopAt!==null&&video.currentTime>=stopAt){video.pause();stopAt=null;}});
