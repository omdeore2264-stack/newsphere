(() => {
 const home=document.getElementById('categories');
 const area=home||document.getElementById('exploreCategories');
 if(!area)return;
 const labels={Maharashtra:'महाराष्ट्र',Nashik:'नाशिक',Malegaon:'मालेगाव',Mumbai:'मुंबई',Pune:'पुणे',Nagpur:'नागपूर',Agriculture:'शेती',Education:'शिक्षण',Entertainment:'मनोरंजन',Politics:'राजकारण'};
 const strip=document.createElement('div');
 strip.className='mh-strip';strip.setAttribute('role','group');strip.setAttribute('aria-label','Marathi news by region and topic');
 const tag=document.createElement('strong');tag.textContent='मराठी बातम्या';strip.append(tag);
 for(const [key,label] of Object.entries(labels)){
    const btn=document.createElement('button');
    btn.type='button';btn.dataset.category=key;btn.lang='mr';btn.textContent=label;
    btn.className=home?'category':'explore-category';
    strip.append(btn);
 }
 
 const style=document.createElement('style');
 style.textContent=`
 body[data-page] :is(#categories,#exploreCategories).mh-enabled{display:flex;flex-wrap:wrap;gap:7px;overflow:visible;align-items:center}
 .mh-strip{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:12px;border-radius:18px;background:linear-gradient(110deg,#e1f6e8,#f2f7e9);border:1px solid #cce6d2;margin-bottom:5px}
 .mh-strip strong{color:#07523d;font:700 15px/1.5 system-ui;padding:0 9px;border-left:3px solid #dc8028}
 body[data-page] :is(#categories,#exploreCategories) .mh-strip button{font:600 14px/1.4 system-ui;border-radius:22px;padding:9px 13px;white-space:nowrap;color:#094d38;background:white;border:1px solid #cce4da;box-shadow:none}
 body[data-page] :is(#categories,#exploreCategories) .mh-strip button:is(.active,:hover){background:#005943;color:#fff;border-color:#005943}
 body[data-page] button.mh-more{display:block;margin:20px auto;padding:11px 22px;border-radius:24px;border:none;background:#005943;color:white;font:600 14px system-ui}
 .mh-stamp{display:block;font:500 12px/1.55 system-ui;color:inherit;opacity:.88;margin:4px 0 7px}
 #newsGrid .news-card:first-child .mh-stamp{color:white;text-shadow:0 1px 4px #001e18;background:#003527;padding:3px 7px;border-radius:6px;width:fit-content;opacity:1}
 body[data-page] .news-card h3:lang(mr){line-height:1.46;letter-spacing:normal}
 @media(max-width:600px){.mh-strip{padding:9px;gap:6px}.mh-strip strong{width:100%}body[data-page] :is(#categories,#exploreCategories) .mh-strip button{padding:8px 11px;font-size:13px}}
 `;
 document.head.append(style);
 const fmt=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});
 window.mhStamp=(article,title)=>{
   const t=new Date(article.published_at);
   if(/[\u0900-\u097f]/.test(title.textContent))title.lang='mr';
   const stamp=document.createElement('time');stamp.className='mh-stamp';
   const parts=[labels[article.category]];
   if(article.published_at&&Number.isFinite(t.valueOf())){
      stamp.dateTime=t.toISOString();parts.push(fmt.format(t)+' IST');
   }
   stamp.textContent=parts.filter(Boolean).join(' · ');
   if(stamp.textContent)title.before(stamp);
 };
 window.mhPage=(grid,articles,append)=>{
   document.getElementById(grid.id+'More')?.remove();
   let cursor=0;
   const more=document.createElement('button');
   more.type='button';more.className='mh-more';more.id=grid.id+'More';
   const next=()=>{
     const page=articles.slice(cursor,cursor+24);
     cursor+=page.length;
     page.forEach(append);
     if(cursor<articles.length){
       more.textContent='Load more · '+(articles.length-cursor)+' left';
       if(!more.isConnected)grid.after(more);
     }else more.remove();
   };
   more.onclick=next;next();
 };
})();
