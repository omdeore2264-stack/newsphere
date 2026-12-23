(() => {
 const $=id=>document.getElementById(id);
 const host='http://127.0.0.1:8000';
 const token=localStorage.getItem('newsphere_token');
 const logout=()=>{localStorage.removeItem('newsphere_token');location.replace('login.html')};
 if(!token){logout();return}
 let user, temporary='', validFile=false;
 const name=$('readerName'),bio=$('readerBio'),dialog=$('pictureDialog'),file=$('file');
 const notify=(id,text='',error=false)=>{const node=$(id);node.textContent=text;node.dataset.error=String(error)};
 async function api(path,options={}){
   const response=await fetch(host+'/api/'+path,{...options,headers:{...options.headers,Authorization:'Bearer '+token}});
   if(response.status===401){logout();throw new Error('Please log in again.')}
   const result=await response.json().catch(()=>null);
   if(!response.ok||!result)throw new Error(typeof result?.detail==='string'?result.detail:'Unable to complete this request. Please try again.');
   return result;
 }
 function pictureURL(path){
   if(!path)return '';
   try{
     const url=new URL(path,host);
     if(url.origin!==host||url.username||url.password)return '';
     url.searchParams.set('v',String(Date.now()));
     return url.href;
   }catch{return ''}
 }
 function setPhoto(id,src){
   const img=$(id);img.hidden=true;
   img.onload=()=>{img.hidden=false};
   img.onerror=()=>{img.hidden=true};
   if(src)img.src=src;else img.removeAttribute('src');
 }
 function identity(){
   const n=user.full_name?.trim()||user.username;
   $('displayName').textContent=n;
   $('initials').textContent=n.split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase();
   $('handle').textContent='@'+user.username;
   $('email').textContent=user.email;
   const d=new Date(user.created_at);
   $('joined').textContent=isNaN(d)?'':'Joined '+d.toLocaleDateString('en-IN',{month:'short',year:'numeric'});
   $('publicView').href='public-profile.html?id='+encodeURIComponent(user.id);
 }
 function edited(){
   $('counter').textContent=bio.value.length+' / 500';
   $('discard').disabled=name.value===(user.full_name||'')&&bio.value===(user.bio||'');
   notify('notice');
 }
 function reset(){name.value=user.full_name||'';bio.value=user.bio||'';edited()}
 name.oninput=bio.oninput=edited;
 $('discard').onclick=reset;
 $('signOut').onclick=logout;
 $('detailsForm').onsubmit=async e=>{
   e.preventDefault();
   if($('save').disabled)return;
   if(name.value.trim()===(user.full_name||'')&&bio.value===(user.bio||'')){notify('notice','No changes to save.');return}
   $('save').disabled=name.disabled=bio.disabled=$('discard').disabled=true;
   notify('notice','Saving…');
   try{
     const result=await api('users/me',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({full_name:name.value.trim(),bio:bio.value})});
     user={...user,full_name:result.full_name,bio:result.bio};
     identity();reset();notify('notice','Changes saved.');
   }catch(err){$('discard').disabled=false;notify('notice',err.message,true)}
   finally{$('save').disabled=name.disabled=bio.disabled=false}
 };
 function clearPreview(){
   if(temporary)URL.revokeObjectURL(temporary);
   temporary='';validFile=false;$('upload').disabled=true;
   $('previewText').textContent=$('initials').textContent;
   setPhoto('preview',pictureURL(user.profile_picture));
 }
 $('editPhoto').onclick=()=>{file.value='';notify('photoStatus');clearPreview();dialog.showModal()};
 $('cancel').onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(file.disabled)e.preventDefault()};
 dialog.onclose=()=>{if(temporary)URL.revokeObjectURL(temporary);temporary=''};
 file.onchange=async()=>{
   const f=file.files[0];clearPreview();notify('photoStatus');
   if(!f)return;
   if(!['image/jpeg','image/png','image/webp'].includes(f.type)||!f.size||f.size>2097152){
      notify('photoStatus','Choose a JPEG, PNG or WebP file up to 2 MB.',true);return;
   }
   const url=temporary=URL.createObjectURL(f);
   try{
     const test=new Image();test.src=url;await test.decode();
     if(temporary!==url)return;
     if(test.naturalWidth*test.naturalHeight>16000000)throw Error();
     setPhoto('preview',url);validFile=true;$('upload').disabled=false;
   }catch{if(temporary===url)notify('photoStatus','Choose a readable image up to 16 megapixels.',true)}
 };
 $('upload').onclick=async()=>{
   if(!validFile||!file.files[0]||file.disabled)return;
   const data=new FormData();data.append('file',file.files[0]);
   $('upload').disabled=file.disabled=$('cancel').disabled=true;
   notify('photoStatus','Uploading…');
   try{
      const result=await api('profile/picture',{method:'POST',body:data});
      const src=pictureURL(result.profile_picture);
      if(!src)throw Error('Photo URL unavailable. Reload to check your profile.');
      user.profile_picture=result.profile_picture;setPhoto('avatar',src);
      const icon=new Image(22,22);icon.alt='';icon.style='border-radius:50%;object-fit:cover';
      icon.onload=()=>document.querySelector('.em-user')?.replaceChildren(icon);icon.src=src;
      dialog.close();
   }catch(err){notify('photoStatus',err.message,true)}
   finally{file.disabled=$('cancel').disabled=false;$('upload').disabled=!validFile}
 };
 async function load(){
   try{
    user=await api('users/me');
    identity();reset();setPhoto('avatar',pictureURL(user.profile_picture));
    $('readerStatus').hidden=true;$('readerBody').hidden=false;
    api('preferences/').then(data=>{
       const topics=$('topics');topics.replaceChildren();
       for(const topic of data.categories||[]){
         const pill=document.createElement('span');pill.textContent=topic;topics.append(pill);
       }
       if(!topics.children.length)topics.textContent='Choose your interests to personalise your feed.';
    }).catch(()=>{$('topics').textContent='Topics unavailable. Try Manage.'});
    api('bookmarks/').then(data=>{$('savedTotal').textContent=data.total??''}).catch(()=>{});
   }catch(err){
     notify('readerStatus','Could not load your profile. ',true);
     const retry=document.createElement('button');retry.className='outline';retry.textContent='Retry';retry.onclick=load;$('readerStatus').append(retry);
   }
 }
 load();
})();
