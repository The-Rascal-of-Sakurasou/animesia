import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL="https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const rarityNames={common:"コモン",uncommon:"アンコモン",rare:"レア",super_rare:"スーパーレア",ultra_rare:"ウルトラレア",legendary_rare:"レジェンダリー",mythic_rare:"ミシック"};
const packNames={all:"全作品パック","バトル・アクション":"バトルパック","ファンタジー":"ファンタジーパック","SF・ファンタジー":"SFパック","青春・ドラマ":"青春・ドラマパック","ファミリー・コメディ":"コメディパック","ミステリー・コメディ":"ミステリーパック"};
let currentUser=null,selectedPack="all",collectionRows=[],audioContext=null,busy=false;
const favoriteKey="animesia-favorites-v1",settingsKey="animesia-settings-v1";
let favorites=new Set(JSON.parse(localStorage.getItem(favoriteKey)||"[]"));
let settings={sound:true,fx:true,scroll:true,...JSON.parse(localStorage.getItem(settingsKey)||"{}")};
function saveSettings(){localStorage.setItem(settingsKey,JSON.stringify(settings))}
function setStatus(message,type=""){const el=$("#draw-message");el.textContent=message;el.className="status-line"+(type?" "+type:"")}
function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
function playTone(kind="tap"){
 if(!settings.sound)return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  audioContext ||= new C();if(audioContext.state==="suspended")audioContext.resume();
  const p={tap:[620,460,.055,"sine",.045],pack:[190,520,.28,"triangle",.075],reveal:[420,880,.22,"sine",.065],rare:[560,1320,.42,"triangle",.08],favorite:[700,980,.12,"sine",.05]}[kind]||[620,460,.055,"sine",.045];
  const now=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();
  o.connect(g);g.connect(audioContext.destination);o.type=p[3];o.frequency.setValueAtTime(p[0],now);o.frequency.exponentialRampToValueAtTime(p[1],now+p[2]);g.gain.setValueAtTime(p[4],now);g.gain.exponentialRampToValueAtTime(.001,now+p[2]);o.start(now);o.stop(now+p[2]);
 }catch(e){}
}
function renderCard(item,opts={}){
 const id=String(item.work_id??item.id),fav=favorites.has(id),card=document.createElement("article");card.className="anime-card rarity-"+item.rarity;card.dataset.workId=id;
 const art=document.createElement("div");art.className="card-art";
 if(item.image_url){const img=document.createElement("img");img.src=item.image_url;img.alt=item.title_ja;img.loading="lazy";img.onerror=()=>img.remove();art.append(img);art.classList.add("has-image")}
 else{const letter=document.createElement("span");letter.className="card-letter";letter.textContent=(item.title_ja||"A").slice(0,1);art.append(letter)}
 const rarity=document.createElement("span");rarity.className="card-rarity";rarity.textContent=rarityNames[item.rarity]||item.rarity;art.append(rarity);
 if(opts.isNew){const tag=document.createElement("span");tag.className="new-tag";tag.textContent="NEW";art.append(tag)}
 const info=document.createElement("div");info.className="card-info";const title=document.createElement("p");title.className="card-title";title.textContent=item.title_ja;
 const sub=document.createElement("div");sub.className="card-sub";sub.textContent=item.is_duplicate?"重複 · "+(item.copies||"")+"枚目":"コレクションカード";
 const actions=document.createElement("div");actions.className="card-actions";const label=document.createElement("span");label.className="card-sub";label.textContent=item.is_duplicate?"+"+(item.points_awarded||0)+" pt":"ANIMESIA CARD";actions.append(label);
 if(opts.showFavorite){const favBtn=document.createElement("button");favBtn.className="favorite-button"+(fav?" is-favorite":"");favBtn.textContent=fav?"♥":"♡";favBtn.setAttribute("aria-label","お気に入り");favBtn.addEventListener("click",e=>{e.stopPropagation();toggleFavorite(id);playTone("favorite");});actions.append(favBtn)}
 info.append(title,sub,actions);card.append(art,info);card.addEventListener("click",()=>openCard(item));return card;
}
function toggleFavorite(id){const key=String(id);favorites.has(key)?favorites.delete(key):favorites.add(key);localStorage.setItem(favoriteKey,JSON.stringify([...favorites]));renderShowcase();renderCollection()}
function openCard(item){const target=$("#card-dialog-content");target.replaceChildren(renderCard(item,{showFavorite:true}));const d=$("#card-dialog");if(!d.open)d.showModal()}
function setView(view){$$(".view").forEach(el=>el.classList.toggle("active-view",el.id==="view-"+view));$$(".nav-tab").forEach(el=>el.classList.toggle("active",el.dataset.view===view));if(view==="collection")renderCollection();if(view==="achievements")renderAchievements();window.scrollTo({top:0,behavior:settings.fx?"smooth":"auto"})}
$$(".nav-tab").forEach(btn=>btn.addEventListener("click",()=>{playTone("tap");setView(btn.dataset.view)}));
function setSelectedPack(pack){selectedPack=pack;$$(".pack-card").forEach(c=>c.classList.toggle("selected",c.dataset.pack===pack));$("#selected-pack-title").textContent=packNames[pack]||"全作品パック";$("#selected-pack-description").textContent=pack==="all"?"すべての登録作品からランダムに登場。":pack+"ジャンルの登録作品からランダムに登場。";playTone("tap");updateOdds()}
$$$(".pack-card").forEach(btn=>btn.addEventListener("click",()=>setSelectedPack(btn.dataset.pack)));
async function ensureUser(){const {data:{user}}=await supabase.auth.getUser();if(user){currentUser=user;return user}const {data,error}=await supabase.auth.signInAnonymously();if(error)throw new Error("ゲストデータを作成できません。Supabaseの匿名ログイン設定を確認してください。");currentUser=data.user;return data.user}
async function refreshProfile(){if(!currentUser)return;const {data}=await supabase.from("profiles").select("points").eq("id",currentUser.id).maybeSingle();$("#points-balance").textContent=data?.points??0}
async function refreshCatalogCount(){const {count,error}=await supabase.from("anime_works").select("*",{count:"exact",head:true}).eq("is_active",true);if(error){setStatus("作品データを読み込めません。設定を確認してください。","error");return}$("#catalog-count").textContent=count||0;setStatus((count||0).toLocaleString("ja-JP")+"作品を登録済み · 無料・回数制限なし","success")}
async function updateOdds(){
 const weights=[["common",30],["uncommon",25],["rare",20],["super_rare",13],["ultra_rare",8],["legendary_rare",3],["mythic_rare",1]];
 let query=supabase.from("anime_works").select("rarity").eq("is_active",true);
 if(selectedPack!=="all")query=query.eq("genre",selectedPack);
 const {data,error}=await query;
 const host=$(".odds-list");host.replaceChildren();
 if(error||!data?.length){host.innerHTML='<div class="empty-panel">このパックには作品がありません。</div>';return}
 const available=new Set(data.map(x=>x.rarity));
 const total=weights.filter(x=>available.has(x[0])).reduce((sum,x)=>sum+x[1],0);
 weights.filter(x=>available.has(x[0])).forEach(([rarity,weight])=>{
  const row=document.createElement("div"),dot=document.createElement("i"),label=document.createElement("span"),rate=document.createElement("b");
  dot.className="rarity-dot "+({common:"r-common",uncommon:"r-uncommon",rare:"r-rare",super_rare:"r-sr",ultra_rare:"r-ur",legendary_rare:"r-lr",mythic_rare:"r-mr"}[rarity]);
  label.textContent=rarityNames[rarity];rate.textContent=(weight/total*100).toFixed(1)+"%";row.append(dot,label,rate);host.append(row);
 });
 $(".odds-heading span").textContent=selectedPack==="all"?"全作品パックの排出率":"このパック内の排出率（対象レアリティで再配分）";
}
function playPackAnimation(){return new Promise(resolve=>{if(!settings.fx){resolve();return}const p=$("#pack-visual");p.classList.remove("opening");void p.offsetWidth;p.classList.add("opening");setTimeout(()=>{p.classList.remove("opening");resolve()},620)})}
async function draw(count){
 if(busy)return;busy=true;$("#draw-one").disabled=true;$("#draw-ten").disabled=true;$("#results").replaceChildren();playTone("pack");
 try{
  await ensureUser();setStatus("パックを開封しています…");await playPackAnimation();let dupes=0,earned=0;
  for(let i=0;i<count;i++){
   const params={p_genre:selectedPack==="all"?null:selectedPack};const {data,error}=await supabase.rpc("draw_animesia_gacha",params);if(error)throw error;
   const item=Array.isArray(data)?data[0]:data;if(!item)throw new Error("カードを取得できませんでした.");
   if(item.is_duplicate)dupes++;earned+=Number(item.points_awarded)||0;$("#results").append(renderCard(item,{isNew:!item.is_duplicate}));
   playTone(["ultra_rare","legendary_rare","mythic_rare"].includes(item.rarity)?"rare":"reveal");if(settings.fx)await wait(count===1?100:65);
  }
  setStatus(count+"回引きました · NEW "+(count-dupes)+"枚 · 重複 "+dupes+"枚 · +"+earned+" pt","success");await loadCollection();await refreshProfile();
  if(settings.scroll)$("#results").scrollIntoView({behavior:settings.fx?"smooth":"auto",block:"nearest"});
 }catch(error){setStatus(error.message||"ガチャに失敗しました。","error")}
 finally{busy=false;$("#draw-one").disabled=false;$("#draw-ten").disabled=false}
}
$("#draw-one").addEventListener("click",()=>draw(1));$("#draw-ten").addEventListener("click",()=>draw(10));
$("#clear-results").addEventListener("click",()=>{$("#results").innerHTML='<div class="empty-panel">ガチャを引くと、ここにカードが表示されます。</div>';playTone("tap")});
async function loadCollection(){
 if(!currentUser)return;const {data,error}=await supabase.from("user_collections").select("work_id,copies,first_obtained_at,last_obtained_at,anime_works(id,title_ja,title_en,image_url,rarity,genre)").order("last_obtained_at",{ascending:false});if(error){console.error(error);return}
 collectionRows=(data||[]).filter(r=>r.anime_works).map(r=>({...r.anime_works,work_id:r.work_id,copies:r.copies,last_obtained_at:r.last_obtained_at}));$("#collection-count").textContent=collectionRows.length;renderCollection();renderShowcase();
}
function renderShowcase(){const grid=$("#showcase-grid");grid.replaceChildren();const items=collectionRows.filter(x=>favorites.has(String(x.work_id))).slice(0,8);if(!items.length){grid.innerHTML='<div class="empty-panel">お気に入りにした作品がここに並びます。</div>';return}items.forEach(item=>grid.append(renderCard(item,{showFavorite:true})))}
function renderCollection(){
 const grid=$("#collection-grid");if(!grid)return;grid.replaceChildren();let items=[...collectionRows];const filter=$("#collection-filter").value,rarity=$("#rarity-filter").value;
 if(filter==="favorites")items=items.filter(x=>favorites.has(String(x.work_id)));
 if(filter==="new")items=items.filter(x=>Date.now()-new Date(x.last_obtained_at||0).getTime()<86400000);
 if(rarity!=="all")items=items.filter(x=>x.rarity===rarity);
 if(!items.length){grid.innerHTML='<div class="empty-panel">条件に合うカードはまだありません。</div>';return}items.forEach(item=>grid.append(renderCard(item,{showFavorite:true})));
}
$("#collection-filter").addEventListener("change",renderCollection);$("#rarity-filter").addEventListener("change",renderCollection);$("#collection-search").addEventListener("input",renderCollection);
async function renderAchievements(){
 const grid=$("#achievement-grid");grid.replaceChildren();const {count}=await supabase.from("gacha_history").select("*",{count:"exact",head:true});const pulls=count||0,unique=collectionRows.length;
 const list=[
  {name:"はじめての1枚",desc:"ガチャを1回引く",icon:"✦",done:pulls>=1,progress:pulls>=1?"達成":"未達成"},
  {name:"コレクター入門",desc:"5作品を集める",icon:"▣",done:unique>=5,progress:Math.min(unique,5)+"/5"},
  {name:"コレクター",desc:"10作品を集める",icon:"▤",done:unique>=10,progress:Math.min(unique,10)+"/10"},
  {name:"コレクション好き",desc:"25作品を集める",icon:"▦",done:unique>=25,progress:Math.min(unique,25)+"/25"},
  {name:"ガチャ好き",desc:"累計50回引く",icon:"↻",done:pulls>=50,progress:Math.min(pulls,50)+"/50"},
  {name:"ミシックとの出会い",desc:"ミシックレアを獲得する",icon:"✧",done:collectionRows.some(x=>x.rarity==="mythic_rare"),progress:collectionRows.some(x=>x.rarity==="mythic_rare")?"達成":"未達成"}
 ];
 const unlocked=list.filter(x=>x.done).length;$("#achievement-unlocked").textContent=unlocked;$("#achievement-total").textContent=list.length;
 list.forEach(a=>{const card=document.createElement("article");card.className="achievement-card"+(a.done?" unlocked":"");const icon=document.createElement("div");icon.className="achievement-icon";icon.textContent=a.icon;const text=document.createElement("div");const h=document.createElement("h3");h.textContent=a.name;const p=document.createElement("p");p.textContent=a.desc;text.append(h,p);const state=document.createElement("span");state.className="achievement-state";state.textContent=a.progress;card.append(icon,text,state);grid.append(card)});
}
$("#sound-quick-toggle").addEventListener("click",()=>{settings.sound=!settings.sound;saveSettings();$("#sound-toggle").checked=settings.sound;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";if(settings.sound)playTone("favorite")});
$("#settings-open").addEventListener("click",()=>{$("#sound-toggle").checked=settings.sound;$("#fx-toggle").checked=settings.fx;$("#scroll-toggle").checked=settings.scroll;$("#settings-dialog").showModal();playTone("tap")});
$("#sound-toggle").addEventListener("change",e=>{settings.sound=e.target.checked;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";saveSettings();if(settings.sound)playTone("favorite")});
$("#fx-toggle").addEventListener("change",e=>{settings.fx=e.target.checked;saveSettings()});
$("#scroll-toggle").addEventListener("change",e=>{settings.scroll=e.target.checked;saveSettings()});
$("#card-dialog-close").addEventListener("click",()=>$("#card-dialog").close());
$("#card-dialog").addEventListener("click",e=>{if(e.target===$("#card-dialog"))$("#card-dialog").close()});
async function init(){
 $("#sound-toggle").checked=settings.sound;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";$("#fx-toggle").checked=settings.fx;$("#scroll-toggle").checked=settings.scroll;await refreshCatalogCount();await updateOdds();
 try{await ensureUser();await loadCollection();await refreshProfile()}catch(error){setStatus(error.message,"error")}
}
init();