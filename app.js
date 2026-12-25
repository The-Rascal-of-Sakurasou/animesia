import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";
const SUPABASE_URL="https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_KEY="sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const CACHE_KEY="animesia.catalog.v3";
const LIST_KEY="animesia.my-library.v1";
const PAGE_SIZE=18;
const supabase=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let currentUser=null,currentProfile=null,feedPosts=[],feedLikes=[],following=new Set(),blocked=new Set(),feedLimit=20,librarySyncTimer;
const STATUSES={planned:"見たい",watching:"視聴中",completed:"視聴済み",paused:"保留"};
const $=s=>document.querySelector(s);
let catalog=[],library={},activeTab="all",visibleCount=PAGE_SIZE,toastTimer;
function readJSON(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch{return fallback}}
function saveLibrary(){try{localStorage.setItem(LIST_KEY,JSON.stringify(library));if(currentUser){clearTimeout(librarySyncTimer);librarySyncTimer=setTimeout(syncCloudLibrary,700)}}catch{showToast("保存できません。ブラウザの空き容量を確認してください。")}}
async function removeCloudLibraryEntry(id){if(!currentUser)return;const r=await supabase.from("community_library").delete().eq("user_id",currentUser.id).eq("work_id",Number(id));if(r.error)showToast("クラウド側の削除に失敗しました。")}
function showToast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400)}
function text(value){return String(value??"")}
function list(value){if(Array.isArray(value))return value.map(x=>text(x).trim()).filter(Boolean);if(typeof value==="string"&&value.trim())return value.split(/[、,;；]/).map(x=>x.trim()).filter(Boolean);return []}
function unique(values){return [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ja"))}
function normalize(value){return text(value).toLocaleLowerCase("ja").trim()}
function escapeHTML(value){return text(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadCatalog(){
 const fields="id,title_ja,title_en,title_original,synonyms,image_url,image_rights_status,genre,genres,themes,attributes,demographics,source_tags,release_year,format,studios,official_url,metadata_source,source_urls,episode_count,distribution_status,season";
 const url=SUPABASE_URL+"/rest/v1/anime_works?select="+encodeURIComponent(fields)+"&is_active=eq.true&order=title_ja.asc";
 try{
  const all=[];let offset=0;const pageSize=1000;let total=null;
  while(total===null||offset<total){
   const response=await fetch(url,{headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,Accept:"application/json","Range-Unit":"items","Range":offset+"-"+(offset+pageSize-1),"Prefer":"count=exact"},cache:"no-store"});
   const body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.message||("HTTP "+response.status));
   if(!Array.isArray(body))throw new Error("作品データの形式が正しくありません。");
   const range=response.headers.get("content-range");const match=range&&range.match(/\/(\d+)$/);if(match)total=Number(match[1]);
   all.push(...body);offset+=body.length;
   if(body.length<pageSize)break;
  }
  if(!all.length)throw new Error("有効な作品データがありません。");
  catalog=all.filter(x=>x&&x.id!=null&&x.title_ja);
  const serialized=JSON.stringify(catalog);
  if(serialized.length<3500000){try{localStorage.setItem(CACHE_KEY,serialized)}catch{}}
  else{try{localStorage.removeItem(CACHE_KEY)}catch{}}
 }catch(error){const cached=readJSON(CACHE_KEY,[]);if(Array.isArray(cached)&&cached.length){catalog=cached;showToast("最新データを取得できないため保存済みデータを表示しています。")}else throw error}
}
function setupFilters(){
 const genres=unique(catalog.flatMap(w=>[...list(w.genres),...list(w.genre)]));
 const formats=unique(catalog.map(w=>text(w.format).trim()));
 const years=unique(catalog.map(w=>w.release_year?String(w.release_year):"").filter(Boolean)).sort((a,b)=>Number(b)-Number(a));
 fillSelect($("#genre-filter"),genres);fillSelect($("#format-filter"),formats);fillSelect($("#year-filter"),years);
 $("#catalog-total").textContent=catalog.length+"作品";
}
function fillSelect(select,values){for(const value of values){const option=document.createElement("option");option.value=value;option.textContent=value;select.append(option)}}
function filteredCatalog(){
 const q=normalize($("#search-input").value),genre=$("#genre-filter").value,format=$("#format-filter").value,year=$("#year-filter").value,sort=$("#sort-filter").value;
 let rows=catalog.filter(w=>{
  const title=normalize(w.title_ja+" "+(w.title_en||"")+" "+(w.title_original||"")+" "+list(w.synonyms).join(" "));
  const genres=[...list(w.genres),...list(w.genre)];
  return (!q||title.includes(q))&&(!genre||genres.includes(genre))&&(!format||text(w.format)===format)&&(!year||String(w.release_year)===year);
 });
 if(sort==="newest")rows.sort((a,b)=>(Number(b.release_year)||0)-(Number(a.release_year)||0)||text(a.title_ja).localeCompare(text(b.title_ja),"ja"));
 else if(sort==="oldest")rows.sort((a,b)=>(Number(a.release_year)||9999)-(Number(b.release_year)||9999)||text(a.title_ja).localeCompare(text(b.title_ja),"ja"));
 else rows.sort((a,b)=>text(a.title_ja).localeCompare(text(b.title_ja),"ja"));
 return rows;
}
function placeholder(){const el=document.createElement("div");el.className="poster-placeholder";el.textContent="画像未確認";return el}
function posterFor(work){
 const raw=text(work?.image_url).trim();
 if(!raw||work?.image_rights_status!=="approved")return placeholder();
 try{const url=new URL(raw);if(url.protocol!=="https:"&&url.protocol!=="http:")return placeholder();
  const img=document.createElement("img");img.className="poster-image";img.src=url.href;img.alt=(work?.title_ja||"作品")+"のキービジュアル";img.loading="lazy";img.decoding="async";
  img.addEventListener("error",()=>img.replaceWith(placeholder()),{once:true});return img;
 }catch{return placeholder()}
}
function makeCatalogCard(work){
 const card=document.createElement("article");card.className="catalog-card";
 const poster=posterFor(work),info=document.createElement("div");info.className="catalog-info";
 const title=document.createElement("h3");title.textContent=work.title_ja;
 const meta=document.createElement("div");meta.className="catalog-meta";meta.textContent=[work.release_year,work.format].filter(Boolean).join(" · ")||"登録情報を確認中";
 const genres=list(work.genres).length?list(work.genres):list(work.genre);
 const genre=document.createElement("div");genre.className="catalog-genre";genre.textContent=genres.slice(0,3).join(" · ")||"ジャンル情報なし";
 info.append(title,meta,genre);
 const add=document.createElement("button");add.type="button";add.className="add-button";
 const entry=library[String(work.id)];
 add.textContent=entry?"登録済み":"＋ リストに追加";add.disabled=!!entry;
 add.addEventListener("click",()=>{library[String(work.id)]={status:"planned",note:"",updatedAt:Date.now()};saveLibrary();renderAll();showToast("「"+work.title_ja+"」を見たいリストに追加しました。")});
 card.append(poster,info,add);return card;
}
function renderCatalog(){
 const rows=filteredCatalog(),host=$("#catalog-grid");host.replaceChildren();
 $("#result-count").textContent=rows.length+"作品";
 const page=rows.slice(0,visibleCount);page.forEach(w=>host.append(makeCatalogCard(w)));
 if(!page.length){const p=document.createElement("p");p.className="empty-state";p.textContent="条件に一致する作品がありません。検索条件を変更してください。";host.append(p)}
 $("#load-more").hidden=rows.length<=visibleCount;
}
function renderStats(){
 const values=Object.values(library),count=status=>values.filter(x=>x.status===status).length;
 $("#stat-total").textContent=values.length;$("#stat-planned").textContent=count("planned");$("#stat-watching").textContent=count("watching");$("#stat-completed").textContent=count("completed");
 $("#tab-all").textContent=values.length;for(const status of Object.keys(STATUSES))$("#tab-"+status).textContent=count(status);
}
function makeLibraryItem(work,id,entry){
 const item=document.createElement("article");item.className="library-item";
 item.append(posterFor(work));
 const info=document.createElement("div");info.className="library-item-info";
 const title=document.createElement("h3");title.textContent=work?.title_ja||"カタログにない作品";
 const meta=document.createElement("p");meta.textContent=[work?.release_year,work?.format].filter(Boolean).join(" · ")||"作品データなし";
 info.append(title,meta);
 const actions=document.createElement("div");actions.className="library-actions";
 const select=document.createElement("select");select.className="status-select";select.setAttribute("aria-label",title.textContent+"の視聴状況");
 for(const [value,label] of Object.entries(STATUSES)){const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option)}
 select.value=entry.status;select.addEventListener("change",()=>{library[id].status=select.value;library[id].updatedAt=Date.now();saveLibrary();renderAll()});
 const remove=document.createElement("button");remove.type="button";remove.className="remove-button";remove.textContent="リストから削除";remove.addEventListener("click",()=>{delete library[id];saveLibrary();removeCloudLibraryEntry(id);renderAll();showToast("リストから削除しました。")});
 actions.append(select,remove);item.append(info,actions);return item;
}
function renderLibrary(){
 const host=$("#library-list");host.replaceChildren();
 const rows=Object.entries(library).filter(([,entry])=>activeTab==="all"||entry.status===activeTab).sort((a,b)=>(b[1].updatedAt||0)-(a[1].updatedAt||0));
 if(!rows.length){const p=document.createElement("p");p.className="empty-state";p.textContent=activeTab==="all"?"まだ作品が登録されていません。作品を探して追加してください。":"この区分に登録された作品はありません。";host.append(p);return}
 for(const [id,entry] of rows){const work=catalog.find(w=>String(w.id)===id);host.append(makeLibraryItem(work,id,entry))}
}
function renderAll(){renderStats();renderCatalog();renderLibrary()}
function setTab(status){activeTab=status;document.querySelectorAll(".library-tab").forEach(b=>b.classList.toggle("active",b.dataset.status===status));renderLibrary()}
async function importLibrary(file){
 if(!file)return;
 try{
  const payload=JSON.parse(await file.text());
  if(payload?.format!=="Animesia Library"||payload?.version!==1||!Array.isArray(payload.items))throw new Error("Animesiaのバックアップ形式ではありません。");
  let added=0,updated=0;
  for(const item of payload.items){
   const id=String(item?.id??"");
   if(!/^\d+$/.test(id)||!STATUSES[item?.status])continue;
   if(library[id])updated++;else added++;
   library[id]={status:item.status,note:"",updatedAt:Number(item.updatedAt)||Date.now()};
  }
  saveLibrary();renderAll();showToast(added+updated+"件を読み込みました。");
 }catch(error){showToast(error?.message||"ファイルを読み込めませんでした。")}
}
function exportLibrary(){
 const payload={format:"Animesia Library",version:1,exportedAt:new Date().toISOString(),items:Object.entries(library).map(([id,entry])=>({id,status:entry.status,updatedAt:entry.updatedAt}))};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="animesia-library.json";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);showToast("リストを書き出しました。");
}
$("#search-input").addEventListener("input",()=>{visibleCount=PAGE_SIZE;renderCatalog()});
["genre-filter","format-filter","year-filter","sort-filter"].forEach(id=>$("#"+id).addEventListener("change",()=>{visibleCount=PAGE_SIZE;renderCatalog()}));
$("#clear-search").addEventListener("click",()=>{$("#search-input").value="";visibleCount=PAGE_SIZE;renderCatalog();$("#search-input").focus()});
$("#reset-filters").addEventListener("click",()=>{$("#search-input").value="";$("#genre-filter").value="";$("#format-filter").value="";$("#year-filter").value="";$("#sort-filter").value="title";visibleCount=PAGE_SIZE;renderCatalog()});
$("#load-more").addEventListener("click",()=>{visibleCount+=PAGE_SIZE;renderCatalog()});
document.querySelectorAll(".library-tab").forEach(b=>b.addEventListener("click",()=>setTab(b.dataset.status)));
$("#export-list").addEventListener("click",exportLibrary);
$("#import-list").addEventListener("click",()=>$("#import-file").click());
$("#import-file").addEventListener("change",event=>{importLibrary(event.target.files?.[0]);event.target.value="";});

function openDialog(id){const d=document.getElementById(id);if(d&&!d.open)d.showModal()}
function closeDialog(id){const d=document.getElementById(id);if(d?.open)d.close()}
function updateAuthUI(){$("#auth-open").textContent=currentUser?(currentProfile?.display_name||"プロフィール"):"ログイン";$("#post-composer").hidden=!currentUser;$("#community-login-hint").hidden=!!currentUser}
async function ensureProfile(){if(!currentUser)return;let r=await supabase.from("community_profiles").select("*").eq("id",currentUser.id).maybeSingle();if(r.error)throw r.error;if(!r.data){const id=currentUser.id;r=await supabase.from("community_profiles").insert({id,username:"user_"+id.replaceAll("-","").slice(0,12),display_name:currentUser.user_metadata?.display_name||"アニメファン"}).select("*").single();if(r.error)throw r.error}currentProfile=r.data}
async function syncCloudLibrary(){if(!currentUser)return;const r=await supabase.from("community_library").select("work_id,status,note,updated_at").eq("user_id",currentUser.id);if(r.error)throw r.error;for(const x of r.data||[]){const id=String(x.work_id);if(!library[id]||(Date.parse(x.updated_at)||0)>(Number(library[id].updatedAt)||0))library[id]={status:x.status,note:x.note||"",updatedAt:Date.parse(x.updated_at)||Date.now()}};try{localStorage.setItem(LIST_KEY,JSON.stringify(library))}catch{}const rows=Object.entries(library).map(([id,x])=>({user_id:currentUser.id,work_id:Number(id),status:x.status,note:x.note||"",updated_at:new Date(x.updatedAt||Date.now()).toISOString()})).filter(x=>Number.isSafeInteger(x.work_id));if(rows.length){const w=await supabase.from("community_library").upsert(rows,{onConflict:"user_id,work_id"});if(w.error)throw w.error}}
async function loadFeed(){const host=$("#community-feed");const r=await supabase.from("community_posts").select("id,user_id,body,created_at,community_profiles!community_posts_user_id_fkey(username,display_name)").is("deleted_at",null).order("created_at",{ascending:false}).range(0,feedLimit-1);if(r.error){host.innerHTML='<p class="empty-state">投稿を読み込めませんでした。</p>';return}feedPosts=r.data||[];feedLikes=[];following=new Set();blocked=new Set();const ids=feedPosts.map(x=>x.id);if(ids.length){const l=await supabase.from("community_likes").select("post_id,user_id").in("post_id",ids);if(!l.error)feedLikes=l.data||[]}if(currentUser){const [f,b]=await Promise.all([supabase.from("community_follows").select("following_id").eq("follower_id",currentUser.id),supabase.from("community_blocks").select("blocked_id").eq("blocker_id",currentUser.id)]);if(!f.error)following=new Set((f.data||[]).map(x=>x.following_id));if(!b.error)blocked=new Set((b.data||[]).map(x=>x.blocked_id))}renderFeed()}
function renderFeed(){const host=$("#community-feed");host.replaceChildren();const posts=feedPosts.filter(x=>!blocked.has(x.user_id));if(!posts.length){const p=document.createElement("p");p.className="empty-state";p.textContent="まだ投稿がありません。最初の投稿をしてみましょう。";host.append(p)}for(const x of posts){const card=document.createElement("article");card.className="post-card";const head=document.createElement("div");head.className="post-head";const name=document.createElement("strong");name.textContent=x.community_profiles?.display_name||"アニメファン";const handle=document.createElement("span");handle.textContent="@"+(x.community_profiles?.username||"user");const date=document.createElement("time");date.textContent=new Date(x.created_at).toLocaleString("ja-JP",{dateStyle:"medium",timeStyle:"short"});head.append(name,handle,date);if(currentUser&&x.user_id!==currentUser.id){const f=document.createElement("button");f.className="text-action";f.textContent=following.has(x.user_id)?"フォロー中":"フォロー";f.onclick=()=>toggleFollow(x.user_id);head.append(f)}const body=document.createElement("p");body.className="post-body";body.textContent=x.body;const actions=document.createElement("div");actions.className="post-actions";const liked=feedLikes.some(l=>l.post_id===x.id&&l.user_id===currentUser?.id);const like=document.createElement("button");like.className="text-action";like.textContent=(liked?"♥":"♡")+" いいね "+feedLikes.filter(l=>l.post_id===x.id).length;like.onclick=()=>toggleLike(x.id);const comments=document.createElement("button");comments.className="text-action";comments.textContent="コメント";comments.onclick=()=>toggleComments(x.id,card);actions.append(like,comments);if(currentUser&&x.user_id!==currentUser.id){const report=document.createElement("button");report.className="text-action";report.textContent="通報";report.onclick=()=>reportPost(x.id);const block=document.createElement("button");block.className="text-action";block.textContent="ブロック";block.onclick=()=>blockUser(x.user_id);actions.append(report,block)}if(currentUser&&x.user_id===currentUser.id){const del=document.createElement("button");del.className="text-action";del.textContent="削除";del.onclick=()=>deletePost(x.id);actions.append(del)}card.append(head,body,actions);host.append(card)}$("#feed-more").hidden=feedPosts.length<feedLimit}
async function toggleLike(id){if(!currentUser){openDialog("auth-dialog");return}const old=feedLikes.some(x=>x.post_id===id&&x.user_id===currentUser.id);const r=old?await supabase.from("community_likes").delete().eq("post_id",id).eq("user_id",currentUser.id):await supabase.from("community_likes").insert({post_id:id,user_id:currentUser.id});if(r.error)showToast("いいねを更新できませんでした。");else await loadFeed()}
async function toggleFollow(id){if(!currentUser){openDialog("auth-dialog");return}const old=following.has(id);const r=old?await supabase.from("community_follows").delete().eq("follower_id",currentUser.id).eq("following_id",id):await supabase.from("community_follows").insert({follower_id:currentUser.id,following_id:id});if(r.error)showToast("フォローを更新できませんでした。");else await loadFeed()}
async function toggleComments(id,card){let panel=card.querySelector(".comments-panel");if(panel){panel.remove();return}panel=document.createElement("div");panel.className="comments-panel";card.append(panel);const r=await supabase.from("community_comments").select("id,user_id,body,created_at,community_profiles!community_comments_user_id_fkey(display_name)").eq("post_id",id).is("deleted_at",null).order("created_at").limit(80);panel.replaceChildren();if(r.error){panel.textContent="コメントを取得できませんでした。";return}for(const c of r.data||[]){const row=document.createElement("p");row.className="comment-row";const strong=document.createElement("strong");strong.textContent=(c.community_profiles?.display_name||"アニメファン")+" ";const span=document.createElement("span");span.textContent=c.body;row.append(strong,span);panel.append(row)}if(currentUser){const form=document.createElement("form");form.className="comment-form";const input=document.createElement("input");input.required=true;input.maxLength=1000;input.placeholder="コメントを書く";const send=document.createElement("button");send.textContent="送信";form.append(input,send);form.onsubmit=async e=>{e.preventDefault();send.disabled=true;const w=await supabase.from("community_comments").insert({post_id:id,user_id:currentUser.id,body:input.value.trim()});if(w.error)showToast("コメントできませんでした。");else{panel.remove();await toggleComments(id,card)}send.disabled=false};panel.append(form)}else{const p=document.createElement("p");p.textContent="コメントするにはログインしてください。";panel.append(p)}}
async function createPost(){if(!currentUser){openDialog("auth-dialog");return}const input=$("#post-body"),body=input.value.trim();if(!body)return;const b=$("#post-submit");b.disabled=true;const r=await supabase.from("community_posts").insert({user_id:currentUser.id,body});b.disabled=false;if(r.error){showToast("投稿できませんでした。");return}input.value="";$("#post-length").textContent="0 / 2000";feedLimit=20;await loadFeed();showToast("投稿しました。")}
async function deletePost(id){if(!confirm("この投稿を削除しますか？"))return;const r=await supabase.from("community_posts").update({deleted_at:new Date().toISOString()}).eq("id",id).eq("user_id",currentUser.id);if(r.error)showToast("削除できませんでした。");else await loadFeed()}
async function reportPost(id){const reason=prompt("通報理由を入力してください。");if(!reason?.trim())return;const r=await supabase.from("community_reports").insert({reporter_id:currentUser.id,post_id:id,reason:reason.trim().slice(0,80)});showToast(r.error?"通報できませんでした。":"通報を受け付けました。")}
async function blockUser(id){if(!confirm("このユーザーをブロックしますか？投稿がタイムラインから非表示になります。"))return;const r=await supabase.from("community_blocks").insert({blocker_id:currentUser.id,blocked_id:id});if(r.error)showToast("ブロックできませんでした。");else await loadFeed()}
async function loginLink(e){e.preventDefault();const b=$("#auth-submit"),m=$("#auth-message");b.disabled=true;const r=await supabase.auth.signInWithOtp({email:$("#auth-email").value.trim(),options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:true,data:{display_name:$("#auth-display-name").value.trim()||"アニメファン"}}});b.disabled=false;m.textContent=r.error?"送信できませんでした: "+r.error.message:"ログインリンクを送信しました。メールを確認してください。"}
async function openProfile(){if(!currentUser){openDialog("auth-dialog");return}try{await ensureProfile()}catch{showToast("プロフィールを取得できませんでした。");return}$("#profile-username").value=currentProfile.username;$("#profile-display-name").value=currentProfile.display_name;$("#profile-bio").value=currentProfile.bio||"";$("#profile-message").textContent="";openDialog("profile-dialog")}
async function saveProfile(e){e.preventDefault();const r=await supabase.from("community_profiles").update({username:$("#profile-username").value.trim().toLowerCase(),display_name:$("#profile-display-name").value.trim(),bio:$("#profile-bio").value.trim(),updated_at:new Date().toISOString()}).eq("id",currentUser.id).select("*").single();$("#profile-message").textContent=r.error?(r.error.code==="23505"?"このユーザー名は既に使われています。":"保存できませんでした。"): "保存しました。";if(!r.error){currentProfile=r.data;updateAuthUI();await loadFeed()}}
async function logout(){const r=await supabase.auth.signOut();if(r.error)showToast("ログアウトできませんでした。");else{currentUser=null;currentProfile=null;closeDialog("profile-dialog");updateAuthUI();await loadFeed()}}
function setupCommunity(){ $("#auth-open").onclick=()=>currentUser?openProfile():openDialog("auth-dialog");$("#auth-form").addEventListener("submit",loginLink);$("#profile-form").addEventListener("submit",saveProfile);$("#sign-out").onclick=logout;document.querySelectorAll("[data-close-dialog]").forEach(b=>b.onclick=()=>closeDialog(b.dataset.closeDialog));$("#post-submit").onclick=createPost;$("#post-body").oninput=()=>$("#post-length").textContent=$("#post-body").value.length+" / 2000";$("#feed-more").onclick=async()=>{feedLimit+=20;await loadFeed()};supabase.auth.onAuthStateChange((event,session)=>{currentUser=session?.user||null;updateAuthUI();if(event==="SIGNED_IN")Promise.resolve().then(async()=>{try{await ensureProfile();await syncCloudLibrary();await loadFeed();renderAll()}catch{showToast("アカウント情報を読み込めませんでした。")}});if(event==="SIGNED_OUT"){currentProfile=null;loadFeed()}});updateAuthUI()}

async function init(){
 library=readJSON(LIST_KEY,{});
 try{const r=await supabase.auth.getSession();currentUser=r.data.session?.user||null;if(currentUser)await ensureProfile()}catch{currentUser=null}
 for(const [id,entry] of Object.entries(library)){if(!entry||!STATUSES[entry.status])delete library[id]}
 try{await loadCatalog();if(currentUser)await syncCloudLibrary();setupFilters();renderAll();await loadFeed()}
 catch(error){$("#catalog-total").textContent="読み込みエラー";$("#catalog-grid").innerHTML='<p class="empty-state">作品データを読み込めませんでした。時間をおいて再読み込みしてください。</p>';showToast("作品データの取得に失敗しました。")}
 renderStats();renderLibrary();
}
setupCommunity();
init();
