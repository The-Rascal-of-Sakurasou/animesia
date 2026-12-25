const SUPABASE_URL = "https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_KEY = "sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const CACHE_KEY = "animesia.discovery.catalog.v1";
const FIELDS = ["genre","genres","themes","attributes","demographics","format","studios"];
const WEIGHTS = {genre:3,genres:3,themes:3,attributes:2,demographics:1,format:1,studios:1};
const FIELD_LABELS = {genre:"ジャンル",genres:"ジャンル",themes:"テーマ",attributes:"属性",demographics:"対象層",format:"作品形式",studios:"制作会社"};
const $ = (s) => document.querySelector(s);
let catalog = [];
let selected = [];
let mode = "near";
let toastTimer;

function safeText(value){return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function asList(value){
  if(Array.isArray(value)) return value.map(x=>String(x).trim()).filter(Boolean);
  if(typeof value === "string" && value.trim()) return value.split(/[、,;；]/).map(x=>x.trim()).filter(Boolean);
  return [];
}
function workFeatures(work){
  const out = {};
  for(const field of FIELDS){
    let values = field === "genre" ? asList(work.genre) : asList(work[field]);
    values = [...new Set(values.map(x=>x.trim()).filter(Boolean))];
    if(values.length) out[field] = values;
  }
  return out;
}
function normalized(value){return String(value).trim().toLocaleLowerCase("ja");}
function allFeatureEntries(work){
  const entries=[];
  const features=workFeatures(work);
  for(const [field,values] of Object.entries(features)){
    for(const value of values) entries.push({field,value,key:field+":"+normalized(value),weight:WEIGHTS[field]||1});
  }
  return entries;
}
function cacheCatalog(rows){try{localStorage.setItem(CACHE_KEY,JSON.stringify(rows));}catch{}}
function readCache(){try{const value=JSON.parse(localStorage.getItem(CACHE_KEY)||"null");return Array.isArray(value)?value:[];}catch{return [];}}
function showToast(message){
  const el=$("#toast");el.textContent=message;el.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600);
}
async function loadCatalog(){
  const select="id,title_ja,title_en,image_url,genre,genres,themes,attributes,demographics,release_year,format,studios,official_url,metadata_source";
  const url=SUPABASE_URL+"/rest/v1/anime_works?select="+encodeURIComponent(select)+"&is_active=eq.true&order=title_ja.asc&limit=500";
  try{
    const response=await fetch(url,{headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,Accept:"application/json"},cache:"no-store"});
    const body=await response.json().catch(()=>null);
    if(!response.ok) throw new Error(body?.message||("HTTP "+response.status));
    if(!Array.isArray(body)||!body.length) throw new Error("有効な作品データがありません。");
    catalog=body.filter(x=>x&&x.id!=null&&x.title_ja);
    cacheCatalog(catalog);
  }catch(error){
    const cached=readCache();
    if(cached.length){catalog=cached;showToast("最新データを取得できないため、保存済みデータを表示しています。");}
    else throw error;
  }
}
function searchWorks(query){
  const q=normalized(query);
  if(!q) return catalog.slice(0,8);
  return catalog.filter(w=>normalized(w.title_ja||"").includes(q)||normalized(w.title_en||"").includes(q)).slice(0,12);
}
function renderSearch(){
  const host=$("#search-results");
  const results=searchWorks($("#work-search").value);
  host.replaceChildren();
  if(!results.length){const p=document.createElement("p");p.className="search-empty";p.textContent="該当する作品が見つかりません。";host.append(p);return;}
  for(const work of results){
    const button=document.createElement("button");button.type="button";button.className="search-result";button.dataset.add=String(work.id);
    const thumb=document.createElement("span");thumb.className="result-thumb";
    if(work.image_url){const img=document.createElement("img");img.loading="lazy";img.src=work.image_url;img.alt="";img.onerror=()=>{img.remove();thumb.textContent="A"};thumb.append(img);}else thumb.textContent="A";
    const main=document.createElement("span");main.className="result-main";
    const title=document.createElement("span");title.className="result-title";title.textContent=work.title_ja;
    const sub=document.createElement("span");sub.className="result-sub";sub.textContent=[work.title_en,work.release_year,work.format].filter(Boolean).join(" · ");
    main.append(title,sub);
    const add=document.createElement("span");add.className="result-add";add.textContent=selected.some(x=>String(x.id)===String(work.id))?"✓":"+";
    button.append(thumb,main,add);
    button.disabled=selected.some(x=>String(x.id)===String(work.id))||selected.length>=3;
    host.append(button);
  }
}
function renderSelected(){
  const host=$("#selected-works");host.replaceChildren();
  $("#selected-count").textContent=selected.length+" / 3";
  if(!selected.length){const p=document.createElement("p");p.className="empty-inline";p.textContent="検索結果から作品を追加してください。";host.append(p);}
  for(const work of selected){
    const chip=document.createElement("span");chip.className="selected-chip";
    const name=document.createElement("span");name.textContent=work.title_ja;
    const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label",work.title_ja+"を解除");remove.addEventListener("click",()=>{selected=selected.filter(x=>String(x.id)!==String(work.id));renderSelected();renderSearch();});
    chip.append(name,remove);host.append(chip);
  }
  $("#discover-button").disabled=selected.length===0;
}
function addWork(id){
  const work=catalog.find(x=>String(x.id)===String(id));
  if(!work||selected.some(x=>String(x.id)===String(id))) return;
  if(selected.length>=3){showToast("起点にできる作品は3つまでです。");return;}
  selected.push(work);renderSelected();renderSearch();
}
function buildSeedMap(){
  const map=new Map();
  for(const seed of selected){
    for(const entry of allFeatureEntries(seed)){
      if(!map.has(entry.key)) map.set(entry.key,{...entry,seeds:[]});
      const item=map.get(entry.key);if(!item.seeds.includes(seed.title_ja))item.seeds.push(seed.title_ja);
    }
  }
  return map;
}
function candidateData(work,seedMap){
  const entries=allFeatureEntries(work);
  const matches=entries.filter(entry=>seedMap.has(entry.key)).map(entry=>({...entry,seeds:seedMap.get(entry.key).seeds}));
  const differences=entries.filter(entry=>!seedMap.has(entry.key));
  const score=matches.reduce((sum,x)=>sum+x.weight,0);
  const metadataCount=entries.length;
  const comparableCount=seedMap.size;
  const coverage=metadataCount?Math.min(100,Math.round((entries.length/(FIELDS.length*2))*100)):0;
  return {work,matches,differences,score,metadataCount,comparableCount,coverage};
}
function renderCard(data){
  const {work,matches,differences,score,metadataCount}=data;
  const card=document.createElement("article");card.className="work-card";
  const top=document.createElement("div");top.className="work-card-top";
  const cover=document.createElement("div");cover.className="work-cover";
  if(work.image_url){const img=document.createElement("img");img.loading="lazy";img.src=work.image_url;img.alt=work.title_ja+"の画像";img.onerror=()=>{img.remove();cover.textContent="A"};cover.append(img);}else cover.textContent="A";
  const info=document.createElement("div");info.className="work-card-info";
  const title=document.createElement("h3");title.textContent=work.title_ja;
  const meta=document.createElement("p");meta.className="work-meta";meta.textContent=[work.release_year,work.format].filter(Boolean).join(" · ")||"登録情報を確認中";
  const scoreTag=document.createElement("span");scoreTag.className="match-score";scoreTag.textContent=matches.length+"項目が一致";
  info.append(title,meta,scoreTag);top.append(cover,info);card.append(top);
  const reasons=document.createElement("div");reasons.className="card-reasons";
  if(matches.length){
    const row=document.createElement("p");row.className="reason-row";
    const label=document.createElement("b");label.textContent="共通点：";
    row.append(label,document.createTextNode(matches.slice(0,4).map(x=>FIELD_LABELS[x.field]+"「"+x.value+"」").join("、")));
    reasons.append(row);
  }else{
    const row=document.createElement("p");row.className="reason-empty";row.textContent="登録情報に一致項目はありません。";reasons.append(row);
  }
  if(mode==="wide"&&differences.length){
    const row=document.createElement("p");row.className="reason-row";
    const label=document.createElement("b");label.textContent="異なる登録情報：";
    const uniqueFields=[...new Set(differences.map(x=>FIELD_LABELS[x.field]))];
    row.append(label,document.createTextNode(uniqueFields.slice(0,4).join("・")));
    reasons.append(row);
  }
  if(!metadataCount){const row=document.createElement("p");row.className="reason-empty";row.textContent="比較できるメタデータが不足しています。";reasons.append(row);}
  card.append(reasons);
  if(work.official_url){
    try{const u=new URL(work.official_url);if(u.protocol==="https:"||u.protocol==="http:"){const a=document.createElement("a");a.className="text-button";a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";a.textContent="公式情報 ↗";a.style.display="inline-block";a.style.marginTop="10px";card.append(a);}}catch{}
  }
  return card;
}
function discover(){
  if(!selected.length)return;
  const seedIds=new Set(selected.map(x=>String(x.id)));
  const seedMap=buildSeedMap();
  let results=catalog.filter(w=>!seedIds.has(String(w.id))).map(w=>candidateData(w,seedMap));
  results=results.filter(x=>x.metadataCount>0);
  if(mode==="near"){
    results.sort((a,b)=>b.score-a.score||b.matches.length-a.matches.length||a.work.title_ja.localeCompare(b.work.title_ja,"ja"));
    results=results.filter(x=>x.matches.length>0).slice(0,9);
    $("#discovery-description").textContent="選んだ作品に登録されているジャンル・テーマ・制作情報などから、一致する項目が多い作品を並べています。";
  }else{
    results=results.filter(x=>x.matches.length>0&&x.differences.length>0);
    results.sort((a,b)=>(b.differences.length-a.differences.length)||(a.score-b.score)||a.work.title_ja.localeCompare(b.work.title_ja,"ja"));
    results=results.slice(0,9);
    $("#discovery-description").textContent="共通する登録項目をひとつ以上持ちながら、別のジャンル・テーマ・制作情報なども登録されている作品を優先しています。";
  }
  const host=$("#discovery-results");host.replaceChildren();
  if(!results.length){const p=document.createElement("p");p.className="search-empty";p.textContent="現在の登録データでは比較できる作品が見つかりませんでした。別の作品を起点に選んでください。";host.append(p);}
  else results.forEach(item=>host.append(renderCard(item)));
  $("#discovery-section").hidden=false;
  $("#discovery-section").scrollIntoView({behavior:"smooth",block:"start"});
}
function setMode(next){
  mode=next;
  document.querySelectorAll(".mode-button").forEach(button=>button.classList.toggle("active",button.dataset.mode===mode));
}
$("#work-search").addEventListener("input",renderSearch);
$("#clear-search").addEventListener("click",()=>{$("#work-search").value="";renderSearch();$("#work-search").focus();});
$("#search-results").addEventListener("click",event=>{const button=event.target.closest("[data-add]");if(button&&!button.disabled)addWork(button.dataset.add);});
document.querySelectorAll(".mode-button").forEach(button=>button.addEventListener("click",()=>setMode(button.dataset.mode)));
$("#discover-button").addEventListener("click",discover);
$("#reset-button").addEventListener("click",()=>{$("#discovery-section").hidden=true;$("#work-search").focus();});
async function init(){
  try{
    await loadCatalog();
    renderSearch();
    $("#search-help").textContent="有効な作品データ "+catalog.length.toLocaleString("ja-JP")+"作品を読み込みました。日本語・英語タイトルで検索できます。";
  }catch(error){
    $("#search-results").innerHTML='<p class="search-empty">作品データを読み込めませんでした。時間をおいて再読み込みしてください。</p>';
    $("#search-help").textContent="データ取得エラー: "+(error?.message||String(error));
  }
}
init();
