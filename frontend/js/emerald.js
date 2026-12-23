// Shared shell is loaded before the page modules that bind to search inputs.
(() => {
 const page = document.body.dataset.page;
 const token = localStorage.getItem("newsphere_token");
 const routes = [
 ["index","Home","M3 10L12 3L21 10V21H15V14H9V21H3Z"],
 ["explore","Explore","M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M16 8l-3 5-5 3 3-5Z"],
 ["sources","Sources","M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5"],
 ["storyscope","StoryScope","M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"],
 ["time-machine","Time Machine","M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l4 2"],
 ["cricket","Cricket","M2 16L14 4l6 6L8 22ZM17 7l5-5M18 19a2 2 0 1 1 4 0a2 2 0 1 1-4 0"],
 ["community","Community","M9 3a4 4 0 1 0 .1 0M2 21v-2a7 6 0 0 1 14 0v2M16 4q8 3 0 7M18 14q5 2 4 7"],
 ["bookmarks","Saved","M5 3h14v18l-7-5-7 5Z"],
 ["profile","Profile","M12 3a4 4 0 1 0 .1 0M4 21a8 8 0 0 1 16 0"]
 ];
 const icon = d => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>';
 const link = ([id,name,d]) => '<a href="'+id+'.html?v=nslogo2" '+(page===id?'aria-current="page"':'')+'>'+icon(d)+name+'</a>';
 const search = ["index","explore"].includes(page);
 const ai = '<button class="em-ai">'+icon(routes[3][2])+'<span>Ask AI</span></button>';
 document.body.insertAdjacentHTML("afterbegin",`
 <header class="em-bar">
  <a class="em-logo ns-branded" href="index.html" aria-label="NewsSphere home"><img class="ns-masthead" src="assets/ns-brand/newsphere.png?v=nslogo2" width="2172" height="724" alt="NewsSphere" fetchpriority="high"></a>
  ${search ? '<label class="em-search">'+icon('M18 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M16 16l6 6')+'<input type="search" aria-label="Filter loaded stories" placeholder="Search these stories" id="'+(page==='index'?'searchInput':'exploreSearch')+'"></label>' : ''}
  ${ai}<button id="em-mode" aria-label="Toggle dark mode"></button>
  ${token?'<a href="profile.html" class="em-user" aria-label="My profile">'+icon(routes[8][2])+'</a><button id="em-out">Log out</button>':'<a href="login.html">Login</a><a class="em-join" href="signup.html">Sign up</a>'}
 </header>
 <nav class="em-rail" aria-label="Sections"><small class="ns-nav-heading"><img class="ns-nav-mark" src="assets/ns-brand/newsphere-icon.png?v=nslogo2" width="28" height="28" alt="">Browse</small>${routes.slice(0,5).map(link).join('')}<small>More</small>${routes.slice(5).map(link).join('')}</nav>
 <nav class="em-dock" aria-label="Quick links">${link(routes[0])+link(routes[1])+ai+link(routes[7])}<button id="em-menu">${icon("M3 6h18M3 12h18M3 18h18")}Menu</button></nav>
 <dialog id="em-sheet" aria-label="Sections"><form method="dialog" class="ns-nav-heading"><img class="ns-nav-mark" src="assets/ns-brand/newsphere-icon.png?v=nslogo2" width="28" height="28" alt=""><button>Close ×</button></form>${routes.map(link).join('')}</dialog>`);
 if(token){
   fetch("http://127.0.0.1:8000/api/users/me",{headers:{Authorization:"Bearer "+token}})
     .then(async res=>{
       if(res.status===401 && localStorage.getItem("newsphere_token")===token){
         localStorage.removeItem("newsphere_token");
         location.reload();
       }
       if(!res.ok) return;
       const user=await res.json();
       if(!user.profile_picture) return;
       const url=new URL(user.profile_picture,"http://127.0.0.1:8000");
       if(url.origin!=="http://127.0.0.1:8000")return;
       const photo=new Image(22,22);
       photo.style.borderRadius="50%";
       photo.onload=()=>document.querySelector(".em-user")?.replaceChildren(photo);
       photo.src=url.href;
     }).catch(()=>{});
 }
 const mode=document.querySelector('#em-mode');
 function theme(dark){
   document.documentElement.classList.toggle('night',dark);
   mode.innerHTML=icon(dark?'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0a5 5 0 0 1 10 0':'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z');
   mode.setAttribute("aria-pressed",dark);
 }
 theme(localStorage.getItem("theme")==="dark");
 mode.onclick=()=>{theme(!document.documentElement.classList.contains("night"));localStorage.setItem("theme",mode.getAttribute("aria-pressed")==="true"?"dark":"light")};
 document.querySelector("#em-menu").onclick=()=>document.querySelector("#em-sheet").showModal();
 document.querySelectorAll(".em-ai").forEach(b=>b.onclick=()=>document.querySelector("#ns-chatbot-button")?.click());
 document.querySelector("#em-out")?.addEventListener("click",()=>{localStorage.removeItem("newsphere_token");location.href="index.html"});
 document.addEventListener("DOMContentLoaded",()=>{
  const date=document.querySelector("#today");
  if(date) date.textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 });
})();
