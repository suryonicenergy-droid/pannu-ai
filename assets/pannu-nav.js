(()=>{
"use strict";
const links=[["Home","index.html"],["AI Assistant","assistant.html"],["Creative Studio","creative-studio.html"],["Website Builder","website-builder.html"],["Business Agent","business-agent.html"],["Find Work","opportunity-finder.html"],["Master Agent","master-agent.html"],["Code Builder","code-builder.html"],["Agent Center","agent-center.html"],["AI Control","agent-control.html"],["Admin Dashboard","admin.html"],["Customer Enquiries","admin-enquiries.html"],["Orders","admin-orders.html"],["Agent Tasks","admin-tasks.html"],["Privacy","privacy.html"],["Terms","terms.html"]];
const style=document.createElement("style");
style.textContent=[
".pn-nav{position:sticky;top:0;z-index:1000;background:rgba(8,13,25,.96);backdrop-filter:blur(18px);border-bottom:1px solid rgba(255,255,255,.1);color:#f6f8ff;font:14px system-ui,sans-serif}",
".pn-nav-in{width:min(1180px,calc(100% - 32px));min-height:68px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:16px}",
".pn-logo{font-weight:900;letter-spacing:1.3px;font-size:21px;color:#fff;text-decoration:none}.pn-logo span{color:#66e4df}",
".pn-controls{display:flex;align-items:center;gap:9px}.pn-menu-btn,.pn-bell-btn{border:1px solid #354966;background:#14213a;color:#fff;border-radius:12px;padding:10px 13px;font-weight:750;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:9px;min-height:42px}",
".pn-menu-btn i,.pn-menu-btn i:before,.pn-menu-btn i:after{display:block;width:18px;height:2px;background:#8ee9e2;content:'';position:relative;border-radius:3px}.pn-menu-btn i:before{position:absolute;top:-6px}.pn-menu-btn i:after{position:absolute;top:6px}",
".pn-bell-btn{position:relative;width:44px;padding:8px}.pn-bell-btn[hidden],.pn-bell-count[hidden]{display:none!important}.pn-bell-btn svg{width:19px;height:19px;stroke:#9cece5;fill:none;stroke-width:1.8}.pn-bell-count{position:absolute;right:-5px;top:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:#e65b68;color:white;font-size:10px;line-height:18px;text-align:center;font-weight:850;border:2px solid #0b1425}",
".pn-drawer{display:none;position:absolute;right:max(16px,calc((100vw - 1180px)/2));top:60px;width:min(340px,calc(100vw - 32px));padding:12px;background:#101b30;border:1px solid #344965;border-radius:18px;box-shadow:0 22px 70px #0009;grid-template-columns:1fr 1fr;gap:7px}",
".pn-drawer.open{display:grid}.pn-drawer a{padding:12px 11px;border-radius:10px;color:#dce6f8;text-decoration:none;background:#17243b;border:1px solid #ffffff0c;font-size:13px}.pn-drawer a:hover{background:#23395b;border-color:#5d8baf}.pn-drawer a.pn-current{border-color:#65e5dc;color:#8cece4;background:#15303a}",
".pn-notice{display:none;position:absolute;right:max(16px,calc((100vw - 1180px)/2));top:60px;width:min(390px,calc(100vw - 32px));max-height:min(70vh,560px);overflow:auto;padding:14px;background:#101b30;border:1px solid #344965;border-radius:17px;box-shadow:0 22px 70px #000b;color:#eef4ff}",
".pn-notice.open{display:block}.pn-notice-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 2px 10px;border-bottom:1px solid #304563}.pn-notice-head strong{font-size:15px}.pn-notice-refresh{border:1px solid #3a5274;background:#172943;color:#cce7f0;border-radius:8px;padding:6px 9px;font-size:12px;cursor:pointer}",
".pn-notice-item{padding:12px 3px;border-bottom:1px solid #263a56}.pn-notice-item:last-child{border-bottom:0}.pn-notice-item b{display:block;font-size:13px;color:#f1f6ff;overflow-wrap:anywhere}.pn-notice-item small{display:block;color:#a9bad2;font-size:11px;line-height:1.5;margin-top:4px}.pn-notice-empty{padding:18px 4px;color:#a9bad2;font-size:13px}.pn-notice-section{padding:11px 2px 3px;color:#83e4dd;text-transform:uppercase;font-size:10px;font-weight:850;letter-spacing:1px}",
".pn-menu-signout{grid-column:1/-1;width:100%;border:1px solid #ff9aaa;border-radius:12px;padding:13px 14px;text-align:left;color:#fff;font-weight:850;font-size:14px;background:linear-gradient(110deg,#ff617a,#ed4774,#8f3b9e,#ff617a);background-size:260% 100%;box-shadow:0 7px 20px #e94c7650;cursor:pointer;animation:pnButtonFlow 5s ease-in-out infinite;transition:transform .2s ease,box-shadow .2s ease}.pn-menu-signout:hover{transform:translateY(-2px);box-shadow:0 10px 26px #ee47777a}.pn-menu-signout[hidden]{display:none!important}@media(prefers-reduced-motion:reduce){.pn-menu-signout{animation:none!important;transition:none!important}}",
".pn-admin-logout{display:none;position:relative;isolation:isolate;overflow:hidden;z-index:900;width:min(1180px,calc(100% - 32px));margin:24px auto 18px;padding:19px 21px;border:1px solid transparent;border-radius:20px;background:linear-gradient(115deg,#111b3d,#172b52 34%,#34204f 68%,#123d4b);background-size:220% 220%;box-shadow:0 14px 38px #06122c66,0 0 24px #29d7df22;color:#f7fbff;align-items:center;justify-content:space-between;gap:14px;animation:pnFooterFlow 9s ease-in-out infinite,pnFooterRise .65s cubic-bezier(.2,.8,.2,1) both}.pn-admin-logout:before{content:"";position:absolute;z-index:-1;inset:-2px;border-radius:inherit;padding:1px;background:linear-gradient(100deg,#37e6d1,#6d8cff,#d36bff,#ff6b9d,#37e6d1);background-size:300% 100%;animation:pnBorderFlow 7s linear infinite;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}.pn-admin-logout:after{content:"";position:absolute;z-index:-1;width:180px;height:180px;right:18%;top:-130px;border-radius:50%;background:#39e7d5;filter:blur(48px);opacity:.22;animation:pnGlowDrift 5s ease-in-out infinite alternate;pointer-events:none}.pn-admin-logout.visible{display:flex}.pn-admin-logout strong{display:block;font-size:15px;letter-spacing:.25px}.pn-admin-logout small{display:block;margin-top:5px;color:#c3d5f4;font-size:12px;line-height:1.55}.pn-signout-btn{position:relative;overflow:hidden;border:1px solid #ffb5c0;background:linear-gradient(115deg,#ff657d,#ed4774,#a93675);background-size:200% 100%;color:#fff;border-radius:13px;padding:13px 21px;font-size:14px;font-weight:850;letter-spacing:.25px;box-shadow:0 7px 22px #ee47765c,0 0 0 3px #ff78951c;cursor:pointer;white-space:nowrap;transition:transform .2s ease,box-shadow .2s ease;animation:pnButtonFlow 5s ease-in-out infinite}.pn-signout-btn:before{content:"";position:absolute;top:-50%;left:-80%;width:42%;height:200%;transform:rotate(24deg);background:linear-gradient(90deg,transparent,#ffffff70,transparent);animation:pnButtonShine 3.8s ease-in-out infinite}.pn-signout-btn:hover{transform:translateY(-2px);box-shadow:0 10px 26px #ee47767a,0 0 0 4px #ff78952a}.pn-signout-btn:active{transform:scale(.98)}.pn-signout-btn:disabled{opacity:.65;cursor:wait;animation:none}@keyframes pnFooterFlow{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}@keyframes pnBorderFlow{to{background-position:300% 0}}@keyframes pnGlowDrift{from{transform:translateX(-20px);opacity:.15}to{transform:translateX(35px);opacity:.3}}@keyframes pnButtonFlow{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}@keyframes pnButtonShine{0%,55%{left:-80%}85%,100%{left:150%}}@keyframes pnFooterRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.pn-admin-logout,.pn-admin-logout:before,.pn-admin-logout:after,.pn-signout-btn,.pn-signout-btn:before{animation:none!important;transition:none!important}}@media(max-width:520px){.pn-admin-logout{width:calc(100% - 24px);margin:18px auto 14px;padding:16px;align-items:stretch;flex-direction:column}.pn-signout-btn{width:100%;min-height:48px}}",
"@media(max-width:520px){.pn-nav-in{min-height:60px;width:calc(100% - 24px)}.pn-logo{font-size:19px}.pn-drawer{right:12px;top:55px;grid-template-columns:1fr 1fr}.pn-notice{right:12px;top:55px}.pn-controls{gap:7px}.pn-menu-btn{padding:9px 11px}}"
].join("\n");
document.head.append(style);
const old=document.querySelector("header.top,body>.wrap>header.nav,body>header.nav");
if(old)old.style.display="none";
const nav=document.createElement("header");
nav.className="pn-nav";
nav.innerHTML='<div class="pn-nav-in"><a class="pn-logo" href="index.html">PANNU<span> AI</span></a><div class="pn-controls"><button class="pn-bell-btn" type="button" aria-label="Admin notifications" aria-expanded="false" title="Admin notifications" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span class="pn-bell-count" hidden>0</span></button><button class="pn-menu-btn" type="button" aria-expanded="false" aria-controls="pnDrawer"><i></i> MENU</button></div></div><nav class="pn-drawer" id="pnDrawer" aria-label="Main menu"></nav><section class="pn-notice" id="pnNotice" aria-label="Admin notifications" aria-live="polite"><div class="pn-notice-head"><strong>Latest admin updates</strong><button class="pn-notice-refresh" type="button">Refresh</button></div><div class="pn-notice-body"><div class="pn-notice-empty">Checking admin session…</div></div></section>';
document.body.prepend(nav);
document.getElementById("pn-static-menu-fallback")?.remove();
const drawer=nav.querySelector("#pnDrawer"),menuBtn=nav.querySelector(".pn-menu-btn"),bell=nav.querySelector(".pn-bell-btn"),notice=nav.querySelector("#pnNotice"),noticeBody=nav.querySelector(".pn-notice-body"),refreshBtn=nav.querySelector(".pn-notice-refresh"),count=nav.querySelector(".pn-bell-count");
const current=(location.pathname.split("/").pop()||"index.html").split("?")[0];
const logoutBar=document.createElement("section");logoutBar.className="pn-admin-logout";logoutBar.setAttribute("aria-label","Admin account controls");logoutBar.innerHTML='<div><strong>Admin session active</strong><small>Sign out securely from PANNU AI on this device.</small></div><button class="pn-signout-btn" type="button">↪ Sign out</button>';document.body.append(logoutBar);
const signOutButton=logoutBar.querySelector("button");
const menuSignOut=document.createElement("button");menuSignOut.type="button";menuSignOut.className="pn-menu-signout";menuSignOut.textContent="↪ Sign out";menuSignOut.hidden=true;drawer.append(menuSignOut);
async function performSignOut(){if(!supabase)return;signOutButton.disabled=true;menuSignOut.disabled=true;signOutButton.textContent="Signing out…";menuSignOut.textContent="Signing out…";try{const {error}=await supabase.auth.signOut();if(error)throw error;logoutBar.classList.remove("visible");menuSignOut.hidden=true;window.location.href="admin.html";}catch(error){signOutButton.disabled=false;menuSignOut.disabled=false;signOutButton.textContent="↪ Sign out";menuSignOut.textContent="↪ Sign out";alert("Sign out failed: "+(error.message||"Please try again."));}}signOutButton.addEventListener("click",performSignOut);menuSignOut.addEventListener("click",performSignOut);
links.forEach(([label,url])=>{const a=document.createElement("a");a.href=url;a.textContent=label;if(url.split("#")[0]===current)a.className="pn-current";drawer.append(a)});
function closePanels(){drawer.classList.remove("open");notice.classList.remove("open");menuBtn.setAttribute("aria-expanded","false");bell.setAttribute("aria-expanded","false")}
menuBtn.addEventListener("click",()=>{const open=!drawer.classList.contains("open");closePanels();if(open){drawer.classList.add("open");menuBtn.setAttribute("aria-expanded","true")}});
bell.addEventListener("click",()=>{const open=!notice.classList.contains("open");closePanels();if(open){notice.classList.add("open");bell.setAttribute("aria-expanded","true")}});
document.addEventListener("click",e=>{if(!nav.contains(e.target))closePanels()});
const SUPABASE_URL="https://gcbankbkopjonxajiedx.supabase.co";
const SUPABASE_PUBLIC_KEY="sb_publishable__kFnEVR5-qYvjirpH-HBOg_3pXVdxPn";
let supabase=null,adminUserId=null,loading=false;
function addItem(title,detail){const item=document.createElement("div");item.className="pn-notice-item";const b=document.createElement("b");b.textContent=title;const small=document.createElement("small");small.textContent=detail;item.append(b,small);noticeBody.append(item)}
function showMessage(message){noticeBody.replaceChildren();const empty=document.createElement("div");empty.className="pn-notice-empty";empty.textContent=message;noticeBody.append(empty)}
function updateCount(n){count.textContent=n>99?"99+":String(n);count.hidden=n===0}
async function refreshNotifications(){
 if(!supabase||!adminUserId||loading)return;
 loading=true;refreshBtn.disabled=true;refreshBtn.textContent="Loading…";
 try{
  const [activityQ,proposalQ]=await Promise.all([
   supabase.from("agent_activity").select("id,event_type,summary,result,created_at").order("created_at",{ascending:false}).limit(12),
   supabase.from("agent_proposals").select("id,title,status,created_at").eq("status","pending_approval").order("created_at",{ascending:false}).limit(8)
  ]);
  if(activityQ.error||proposalQ.error)throw new Error("Admin updates could not be loaded. Check database permissions.");
  const activities=activityQ.data||[],proposals=proposalQ.data||[];
  noticeBody.replaceChildren();
  if(proposals.length){const heading=document.createElement("div");heading.className="pn-notice-section";heading.textContent="Pending approvals ("+proposals.length+")";noticeBody.append(heading);proposals.forEach(p=>addItem("Approval required",p.title+" · "+new Date(p.created_at).toLocaleString()))}
  if(activities.length){const heading=document.createElement("div");heading.className="pn-notice-section";heading.textContent="Recent activity";noticeBody.append(heading);activities.forEach(a=>addItem(a.summary||a.event_type,(a.result?a.result+" · ":"")+new Date(a.created_at).toLocaleString()))}
  if(!activities.length&&!proposals.length)showMessage("No admin updates yet.");
  updateCount(activities.length+proposals.length);
 }catch(error){showMessage(error.message||"Could not load notifications.");updateCount(0)}
 finally{loading=false;refreshBtn.disabled=false;refreshBtn.textContent="Refresh"}
}
async function syncAdmin(session){
 const user=session?.user;
 if(!user){adminUserId=null;bell.hidden=true;logoutBar.classList.remove("visible");menuSignOut.hidden=true;notice.classList.remove("open");updateCount(0);return}
 try{
  const {data,error}=await supabase.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
  if(error||!data){adminUserId=null;bell.hidden=true;logoutBar.classList.remove("visible");notice.classList.remove("open");updateCount(0);return}
  adminUserId=user.id;bell.hidden=false;logoutBar.classList.add("visible");menuSignOut.hidden=false;await refreshNotifications();
 }catch{adminUserId=null;bell.hidden=true;logoutBar.classList.remove("visible");updateCount(0)}
}
(async()=>{
 try{
  const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2");
  supabase=createClient(SUPABASE_URL,SUPABASE_PUBLIC_KEY);
  const {data}=await supabase.auth.getSession();
  await syncAdmin(data.session);
  supabase.auth.onAuthStateChange((_event,session)=>{Promise.resolve().then(()=>syncAdmin(session))});
  refreshBtn.addEventListener("click",refreshNotifications);
 }catch{bell.hidden=true}
})();
})();