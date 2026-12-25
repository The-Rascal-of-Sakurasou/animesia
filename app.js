const SUPABASE_URL="https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_KEY="sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const CACHE_KEY="animesia.catalog.v3";
const LIST_KEY="animesia.my-library.v1";
const PAGE_SIZE=18;
const STATUSES={planned:"見たい",watching:"視聴中",completed:"視聴済み",paused:"保留"};
const $=s=>document.querySelector(s);
let catalog=[],library={},activeTab="all",visibleCount=PAGE_SIZE,toastTimer;
function readJSON(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch{return fallback}}
function saveLibrary(){try{localStorage.setItem(LIST_KEY,JSON.stringify(library))}catch{showToast("保存できません。ブラウザの空き容量を確認してください。")}}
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
function placeholder(){const el=document.createElement("div");el.className="poster-placeholder";el.textContent="A";return el}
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
 const remove=document.createElement("button");remove.type="button";remove.className="remove-button";remove.textContent="リストから削除";remove.addEventListener("click",()=>{delete library[id];saveLibrary();renderAll();showToast("リストから削除しました。")});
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
async function init(){
 library=readJSON(LIST_KEY,{});
 for(const [id,entry] of Object.entries(library)){if(!entry||!STATUSES[entry.status])delete library[id]}
 try{await loadCatalog();setupFilters();renderAll()}
 catch(error){$("#catalog-total").textContent="読み込みエラー";$("#catalog-grid").innerHTML='<p class="empty-state">作品データを読み込めませんでした。時間をおいて再読み込みしてください。</p>';showToast("作品データの取得に失敗しました。")}
 renderStats();renderLibrary();
}
init();
