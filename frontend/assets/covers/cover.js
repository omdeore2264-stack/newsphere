(() => {
 const mine=document.body.dataset.page==='profile', root=document.querySelector(mine?'#reader .landscape':'#profileCard .profile-cover');
 const owner=mine?'me':new URLSearchParams(location.search).get('id');
 const token=localStorage.getItem('newsphere_token');
 if(!root||!token||(!mine&&!/^\d+$/.test(owner)))return;
 const endpoint='http://127.0.0.1:8000/api/profile/cover/';
 const base='assets/covers/', original='assets/reader/sahyadri.png';
 let saved='',action,notice;
 root.removeAttribute('role');root.removeAttribute('aria-label');
 async function request(path,body){
   const res=await fetch(endpoint+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token},body,cache:'no-store'});
   if(!res.ok){
     const result=await res.json().catch(()=>null);
     throw Error(res.status===401?'Please sign in again.':res.status===404?'Cover API unavailable. Restart the Emerald backend.':typeof result?.detail==='string'?result.detail:'Could not update your cover.');
   }
   return res;
 }
 function display(blob){
   if(saved)URL.revokeObjectURL(saved);
   saved=blob?URL.createObjectURL(blob):'';
   root.style.backgroundImage=saved?'url("'+saved+'")':'';
 }
 async function read(){
   try{
     const res=await request(owner);
     display(res.status===204?null:await res.blob());
   }catch(err){if(mine)notice.textContent=err.message}
   finally{if(action)action.disabled=false}
 }
 if(!mine){read();return}
 root.insertAdjacentHTML('beforeend','<button id="coverButton" type="button" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l5-1L21 7l-4-4L5 15Z"/></svg>Edit cover</button>');
 root.parentElement.insertAdjacentHTML('beforeend','<div id="coverNotice" role="status"></div>');
 const $=id=>document.getElementById(id);
 action=$('coverButton');notice=$('coverNotice');
 const dialog=document.createElement('dialog');
 dialog.id='coverEditor';dialog.setAttribute('aria-labelledby','ceHeading');
 dialog.innerHTML=`
 <div class="ce-head"><h2 id="ceHeading">Edit cover</h2>
 <button type="button" id="ceChoose" class="outline">Upload photo</button>
 <input id="ceFile" hidden type="file" accept="image/jpeg,image/png,image/webp"></div>
 <canvas width="1920" height="600" id="cePreview" tabindex="0" aria-label="Cover preview. Drag or use arrow keys to reposition."></canvas>
 <small>Drag to reposition · 1920 × 600 · JPEG, PNG or WebP up to 10 MB</small>
 <div class="ce-tools"><label>Zoom <input id="ceZoom" type="range" min="1" max="4" step=".01" value="1"></label>
 <output id="ceScale" for="ceZoom">1.0×</output><button class="ce-plain" id="ceCenter" type="button">Recenter</button></div>
 <div class="ce-label">Cover gallery</div><div class="ce-gallery"></div>
 <div id="ceMessage" role="status"></div>
 <div class="ce-actions"><button type="button" class="ce-plain" id="ceReset">Reset to default</button><button type="button" class="outline" id="ceCancel">Cancel</button><button type="button" class="primary" id="ceSave">Save cover</button></div>`;
 $('reader').append(dialog);
 const cv=$('cePreview'),ctx=cv.getContext('2d'),zoom=$('ceZoom'),save=$('ceSave'),file=$('ceFile');
 const gallery=dialog.querySelector('.ce-gallery');
 let img,x=0,y=0,drag=null,seq=0,busy=false,selected=-1,dirty=false;
 const names=['Sahyadri Fort','Interstellar Space','Mumbai Skyline','Himalayan Mountains','Emerald Abstract','Minimal Black'];
 function design(dark){
   const c=document.createElement('canvas');c.width=1920;c.height=600;
   const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,1920,600);
   grad.addColorStop(0,dark?'#090909':'#00322f');grad.addColorStop(1,dark?'#292929':'#028361');
   g.fillStyle=grad;g.fillRect(0,0,1920,600);
   for(let i=0;i<64;i++){
     g.strokeStyle=dark?'#ffffff25':'#93ffcc65';g.lineWidth=2;
     g.beginPath();g.ellipse(1310,425,240+i*18,100+i*6,i*.015,0,Math.PI*2);g.stroke();
   }
   return c.toDataURL('image/png');
 }
 const sources=[original,base+'space.png',base+'mumbai.png',base+'himalayas.png'];
 function message(t,error=false){$('ceMessage').textContent=t;$('ceMessage').dataset.error=String(error)}
 function draw(){
   if(!img)return;
   const scale=Math.max(1920/img.naturalWidth,600/img.naturalHeight)*Number(zoom.value);
   const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
   const clamp=(v,m)=>Math.min(m,Math.max(-m,v));
   x=clamp(x,Math.max(0,(w-1920)/2));y=clamp(y,Math.max(0,(h-600)/2));
   ctx.fillStyle='#073a31';ctx.fillRect(0,0,1920,600);
   ctx.drawImage(img,(1920-w)/2+x,(600-h)/2+y,w,h);
   $('ceScale').value=Number(zoom.value).toFixed(1)+'×';
 }
 function changed(){
   dirty=true;save.disabled=!img||busy;
   message(selected===0&&+zoom.value===1&&!x&&!y?'Save to restore the default cover.':'Your cover will appear on your public profile.');
 }
 async function pick(src,index,initial=false){
   const ticket=++seq;img=null;save.disabled=true;drag=null;
   message('Preparing preview…');
   ctx.clearRect(0,0,1920,600);
   const photo=new Image();photo.src=src;
   try{
     await photo.decode();if(ticket!==seq)return;
     if(photo.naturalHeight*photo.naturalWidth>32000000)throw Error();
     selected=index;img=photo;x=y=0;zoom.value='1';draw();
     Array.from(gallery.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
     dirty=!initial;
     if(initial)message('Your cover is visible on your public profile.');else changed();
   }catch{if(ticket===seq)message('Unable to open this image. Select a readable photo under 32 megapixels.',true)}
 }
 function buildGallery(){
   if(gallery.children.length)return;
   sources.push(design(false),design(true));
   names.forEach((name,i)=>{
     const button=document.createElement('button'),thumb=document.createElement('span');
     button.type='button';button.className='ce-option';thumb.style.backgroundImage='url("'+sources[i]+'")';
     button.append(thumb,name);button.onclick=()=>pick(sources[i],i);gallery.append(button);
   });
 }
 action.onclick=()=>{buildGallery();notice.textContent='';dialog.showModal();pick(saved||original,saved?-1:0,true)};
 $('ceChoose').onclick=()=>{file.value='';file.click()};
 file.onchange=async()=>{
   const f=file.files[0];if(!f)return;
   if(!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>10485760){
     save.disabled=true;seq++;img=null;ctx.clearRect(0,0,1920,600);
     message('Choose a JPEG, PNG or WebP file up to 10 MB.',true);return
   }
   const src=URL.createObjectURL(f);try{await pick(src,-1)}finally{URL.revokeObjectURL(src)}
 };
 zoom.oninput=()=>{draw();changed()};
 $('ceCenter').onclick=()=>{x=y=0;draw();changed()};
 cv.onpointerdown=e=>{
   if(!img||busy)return;cv.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:x,oy:y};
 };
 cv.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id||busy)return;
   x=drag.ox+(e.clientX-drag.x)*1920/cv.clientWidth;
   y=drag.oy+(e.clientY-drag.y)*600/cv.clientHeight;draw();changed();
 };
 cv.onpointerup=cv.onlostpointercapture=cv.onpointercancel=()=>drag=null;
 cv.onkeydown=e=>{
   if(busy||!img||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();x+=e.key==='ArrowLeft'?-15:e.key==='ArrowRight'?15:0;
   y+=e.key==='ArrowUp'?-15:e.key==='ArrowDown'?15:0;draw();changed();
 };
 $('ceReset').onclick=()=>pick(original,0);
 $('ceCancel').onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=()=>{seq++;img=null;file.value='';drag=null};
 save.onclick=async()=>{
   if(!img||busy||!dirty)return;
   busy=true;drag=null;
   const controls=dialog.querySelectorAll('button,input');controls.forEach(c=>c.disabled=true);
   message('Saving cover…');
   try{
     const reset=selected===0&&+zoom.value===1&&!x&&!y;
     let blob=null;
     if(reset){await request('reset',new FormData())}
     else{
       blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.94));
       if(!blob)throw Error('Could not prepare the crop.');
       const data=new FormData();data.append('file',blob,'cover.jpg');
       await request('me',data);
     }
     display(blob);dialog.close();notice.textContent=reset?'Default cover restored.':'Cover saved.';
   }catch(err){message(err.message,true)}
   finally{busy=false;controls.forEach(c=>c.disabled=false)}
 };
 read();
})();
