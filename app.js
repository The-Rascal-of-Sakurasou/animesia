const SUPABASE_URL="https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const rarityNames={common:"コモン",uncommon:"アンコモン",rare:"レア",super_rare:"スーパーレア",ultra_rare:"ウルトラレア",legendary_rare:"レジェンダリー",mythic_rare:"ミシック"};
const rarityWeights=[["common",30],["uncommon",25],["rare",20],["super_rare",13],["ultra_rare",8],["legendary_rare",3],["mythic_rare",1]];
const duplicateRewards={common:1,uncommon:2,rare:3,super_rare:5,ultra_rare:8,legendary_rare:13,mythic_rare:21};
const stateKey="animesia-local-save-v2",favoriteKey="animesia-favorites-v1",settingsKey="animesia-settings-v1",catalogCacheKey="animesia-catalog-cache-v1";
let catalog=[],collectionRows=[],audioContext=null,busy=false;
const artworkLookupCache=new Map();
let artworkLookupQueue=Promise.resolve();
function normalizeArtworkTitle(value){
 return String(value||"").normalize("NFKC").toLowerCase().replace(/[\\s　・･:：;；,，.。!！?？'’"“”「」『』()（）［］【】_‐‑–—-]/g,"");
}
async function findKitsuPoster(item){
 const cacheKey=String(item.id||item.title_ja);
 if(artworkLookupCache.has(cacheKey))return artworkLookupCache.get(cacheKey);
 const task=async()=>{
  const queries=[item.title_ja,item.title_en].filter(Boolean);
  for(const query of queries){
   try{
    const params=new URLSearchParams({"filter[text]":query,"page[limit]":"8"});
    const response=await fetch("https://kitsu.io/api/edge/anime?"+params.toString(),{headers:{Accept:"application/vnd.api+json"}});
    if(!response.ok)continue;
    const payload=await response.json();
    const wanted=new Set([normalizeArtworkTitle(item.title_ja),normalizeArtworkTitle(item.title_en)].filter(Boolean));
    const match=(payload.data||[]).find(entry=>{
     const a=entry.attributes||{},titles=a.titles||{};
     const candidates=[a.canonicalTitle,titles.ja_jp,titles.en,titles.en_jp,...(a.abbreviatedTitles||[])];
     return candidates.some(title=>wanted.has(normalizeArtworkTitle(title)));
    });
    if(match){
     const images=match.attributes?.posterImage||{};
     const url=images.original||images.large||images.medium||images.small;
     if(url&&/^https:\/\//i.test(url))return {url,source:"Kitsu",sourceUrl:"https://kitsu.io/anime/"+(match.attributes?.slug||match.id)};
    }
   }catch(error){console.warn("ANIMESIA artwork lookup:",error)}
  }
  return null;
 };
 const promise=artworkLookupQueue.then(task);
 artworkLookupQueue=promise.then(()=>wait(350)).catch(()=>{});
 artworkLookupCache.set(cacheKey,promise);
 return promise;
}
async function fillKeychainArtwork(item,keyArt){
 if(item.image_url)return;
 const status=keyArt.querySelector(".keychain-art-status");
 if(status)status.textContent="画像を取得中…";
 const found=await findKitsuPoster(item);
 if(!found){if(status)status.textContent="画像を確認できませんでした";return}
 const image=document.createElement("img");
 image.src=found.url;image.alt=item.title_ja+"の作品ビジュアル";image.loading="eager";
 image.onerror=()=>{image.remove();if(status)status.textContent="画像を表示できませんでした"};
 image.onload=()=>{keyArt.classList.remove("no-image");keyArt.classList.add("has-image");if(status)status.remove()};
 keyArt.prepend(image);

}

function safeJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}}
function readState(){const v=safeJSON(stateKey,{});return {points:Number(v.points)||0,pulls:Number(v.pulls)||0,secretMiniCount:Number(v.secretMiniCount)||0,collection:v.collection&&typeof v.collection==="object"?v.collection:{},history:Array.isArray(v.history)?v.history:[]}}
let game=readState();
let favorites=new Set(safeJSON(favoriteKey,[]));
let settings={sound:true,fx:true,scroll:true,machineMood:"normal",...safeJSON(settingsKey,{})};
const machineMoods=[
 {id:"normal",label:"通常",quotes:["「今日の私は、いつもより回転がいい気がする。」","「中のカプセル？ 全員、無口です。」","「店員は休憩中です。たぶん。」","「ハンドルを回す前に、心の準備を。」","「本日の目標：一度も詰まらない。」","「さっきの音？ 仕様です。」","「カプセル同士の仲は良好です。たぶん。」","「私はただの機械。期待しないでください。」","「そのボタン、押すんですか。本当に？」","「今日のラッキーアイテムは、予備のネジ。」","「ミシック？ 私も見たことありません。」","「10連のあと、少しだけ休ませてください。」","「カプセルの気持ちは、カプセルにしか分からない。」","「さっきから店員がこっちを見ています。」","「メンテナンス記録？ ここにはありません。」","「回転には自信があります。方向は知りません。」"]},
 {id:"salty",label:"塩対応",quotes:["「……何か用ですか。」","「回すんですね。止めませんけど。」","「期待値の話はやめましょう。」","「その顔、ミシック狙いですね。無理です。」","「私は機械です。察してください。」","「10連？ 欲張りですね。」","「はいはい、今日も営業中です。」","「カプセルにまで話しかけるんですか。」","「その運、どこで拾ったんです？」","「結果に文句？ 抽選担当にどうぞ。」","「休憩したいのは、こちらです。」","「……別に、喜んでません。」"]},
 {id:"hype",label:"ハイテンション",quotes:["「いらっしゃいませええ！ 回転準備よし！」","「今日もカプセルが主役だああ！」","「その指で！ 伝説を回せええ！」","「10連！？ 景気がいいですねえ！」","「店員さん！ 拍手の準備を！」","「カプセル発進！ 気持ちだけは宇宙へ！」","「回転数なら誰にも負けません！」","「ミシック来い来い来い！ ……あ、確率は別です。」","「本日のテンション、上限突破！」","「次の一回に、全力の期待を！」","「カプセルたちもウォーミングアップ完了！」","「うおおお！ ……すみません、音量を下げます。」"]}
];
function currentMachineMood(){return machineMoods.find(x=>x.id===settings.machineMood)||machineMoods[0]}
function refreshMachineMood(){const button=$("#machine-mood-toggle");if(button){button.textContent="性格："+currentMachineMood().label;button.setAttribute("aria-label","マシンの性格を変更。現在："+currentMachineMood().label)}}
function saveGame(){localStorage.setItem(stateKey,JSON.stringify(game));$("#points-balance").textContent=game.points}
function saveSettings(){localStorage.setItem(settingsKey,JSON.stringify(settings))}
function setStatus(message,type=""){const el=$("#draw-message");el.textContent=message;el.className="status-line"+(type?" "+type:"")}
function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
function playTone(kind="tap"){
 if(!settings.sound)return;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audioContext ||= new C();if(audioContext.state==="suspended")audioContext.resume();
 const p={tap:[620,460,.055,"sine",.045],pack:[190,520,.28,"triangle",.075],shake:[145,390,.19,"triangle",.07],drop:[260,110,.16,"square",.055],pop:[330,1050,.2,"sine",.075],reveal:[420,880,.22,"sine",.065],rare:[560,1320,.42,"triangle",.08],favorite:[700,980,.12,"sine",.05]}[kind]||[620,460,.055,"sine",.045];
 const now=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();o.connect(g);g.connect(audioContext.destination);o.type=p[3];o.frequency.setValueAtTime(p[0],now);o.frequency.exponentialRampToValueAtTime(p[1],now+p[2]);g.gain.setValueAtTime(p[4],now);g.gain.exponentialRampToValueAtTime(.001,now+p[2]);o.start(now);o.stop(now+p[2]);
 }catch(e){}
}
function playRaritySound(rarity){
 if(!settings.sound)return;
 const patterns={
  common:{notes:[440,554],wave:"sine",step:.105,duration:.13,volume:.035},
  uncommon:{notes:[523,659,784],wave:"sine",step:.09,duration:.15,volume:.038},
  rare:{notes:[392,523,659,784],wave:"triangle",step:.105,duration:.19,volume:.043},
  super_rare:{notes:[523,659,784,1047],wave:"triangle",step:.11,duration:.22,volume:.047},
  ultra_rare:{notes:[440,554,659,880,1109],wave:"sine",step:.105,duration:.24,volume:.05},
  legendary_rare:{notes:[523,659,784,988,1175,1568],wave:"triangle",step:.115,duration:.28,volume:.052},
  mythic_rare:{notes:[523,659,784,1047,1319,1568,2093],wave:"sine",step:.105,duration:.3,volume:.055}
 };
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  audioContext ||= new C();if(audioContext.state==="suspended")audioContext.resume();
  const p=patterns[rarity]||patterns.common,now=audioContext.currentTime;
  p.notes.forEach((hz,i)=>{
   const start=now+i*p.step,o=audioContext.createOscillator(),g=audioContext.createGain();
   o.type=p.wave;o.frequency.setValueAtTime(hz,start);
   g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(p.volume,start+.014);
   g.gain.exponentialRampToValueAtTime(.0001,start+p.duration);
   o.connect(g);g.connect(audioContext.destination);o.start(start);o.stop(start+p.duration+.01);
  });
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
 const genres=document.createElement("div");genres.className="card-genres";(Array.isArray(item.genres)&&item.genres.length?item.genres:[item.genre].filter(x=>x&&x!=="未分類")).slice(0,3).forEach(name=>{const chip=document.createElement("span");chip.textContent=name;genres.append(chip)});const meta=document.createElement("div");meta.className="card-meta";meta.textContent=[item.release_year,item.format==="MOVIE"?"劇場版":item.format==="TV"?"TV":item.format,item.studios?.length?item.studios.join("・"):null].filter(Boolean).join(" · ");
 const actions=document.createElement("div");actions.className="card-actions";const label=document.createElement("span");label.className="card-sub";label.textContent=item.is_duplicate?"+"+(item.points_awarded||0)+" pt":(item.rarity_review_status==="pending"?"レアリティ仮設定中":"ANIMESIA CARD");actions.append(label);
 if(opts.showFavorite){const favBtn=document.createElement("button");favBtn.className="favorite-button"+(fav?" is-favorite":"");favBtn.textContent=fav?"♥":"♡";favBtn.setAttribute("aria-label","お気に入り");favBtn.addEventListener("click",e=>{e.stopPropagation();toggleFavorite(id);playTone("favorite")});actions.append(favBtn)}
 info.append(title,genres,meta,sub,actions);card.append(art,info);card.addEventListener("click",()=>openCard(item));return card;
}
function toggleFavorite(id){const key=String(id);favorites.has(key)?favorites.delete(key):favorites.add(key);localStorage.setItem(favoriteKey,JSON.stringify([...favorites]));renderShowcase();renderCollection()}
function openCard(item){const target=$("#card-dialog-content");const card=renderCard(item,{showFavorite:true});const note=document.createElement("div");note.className="rarity-note";const score=document.createElement("b");score.textContent="ANIMESIA評価スコア："+(item.rarity_score??"未評価")+"/100";const reason=document.createElement("p");reason.textContent=item.rarity_reason||"評価理由は未登録です。";note.append(score,reason);const meta=document.createElement("div");meta.className="work-metadata";const rows=[["公開年",item.release_year?String(item.release_year)+"年":null],["形式",item.format==="TV"?"TVアニメ":item.format==="MOVIE"?"劇場版":item.format],["制作会社",Array.isArray(item.studios)&&item.studios.length?item.studios.join("・"):null],["ジャンル",Array.isArray(item.genres)&&item.genres.length?item.genres.join("・"):(item.genre&&item.genre!=="未分類"?item.genre:null)],["テーマ",Array.isArray(item.themes)&&item.themes.length?item.themes.join("・"):null],["属性",Array.isArray(item.attributes)&&item.attributes.length?item.attributes.join("・"):null],["対象層",Array.isArray(item.demographics)&&item.demographics.length?item.demographics.join("・"):null]];rows.filter(x=>x[1]).forEach(([k,v])=>{const line=document.createElement("p");const b=document.createElement("b");b.textContent=k+"：";line.append(b,document.createTextNode(v));meta.append(line)});if(item.official_url){const link=document.createElement("a");link.className="official-site-button";link.href=item.official_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="公式サイトを見る";meta.append(link)}else{const missing=document.createElement("span");missing.className="official-site-missing";missing.textContent="公式サイト未登録";meta.append(missing)}note.append(meta);target.replaceChildren(card,note);const d=$("#card-dialog");if(!d.open)d.showModal()}
function setView(view){$$(".view").forEach(el=>el.classList.toggle("active-view",el.id==="view-"+view));$$(".nav-tab").forEach(el=>el.classList.toggle("active",el.dataset.view===view));if(view==="collection")renderCollection();if(view==="achievements")renderAchievements();window.scrollTo({top:0,behavior:settings.fx?"smooth":"auto"})}
$$(".nav-tab").forEach(btn=>btn.addEventListener("click",()=>{playTone("tap");setView(btn.dataset.view)}));
function currentPool(){return catalog;}
function chooseWork(pool){
 const available=new Set(pool.map(x=>x.rarity)),weights=rarityWeights.filter(([r])=>available.has(r)),total=weights.reduce((s,x)=>s+x[1],0);
 if(!total)throw new Error("抽選対象のレアリティがありません。作品データを確認してください。");
 let roll=Math.random()*total,rarity=weights[weights.length-1][0];
 for(const [r,w] of weights){roll-=w;if(roll<0){rarity=r;break}}
 const tier=pool.filter(x=>x.rarity===rarity);return tier[Math.floor(Math.random()*tier.length)];
}
async function refreshCatalog(){
 const fields="id,title_ja,title_en,image_url,rarity,genre,genres,themes,attributes,demographics,genre_review_status,rarity_review_status,rarity_score,rarity_reason,release_year,format,studios,official_url,metadata_source";
 const endpoint=SUPABASE_URL+"/rest/v1/anime_works?select="+encodeURIComponent(fields)+"&is_active=eq.true&order=id.asc";
 try{
  const response=await fetch(endpoint,{method:"GET",headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+SUPABASE_PUBLISHABLE_KEY,Accept:"application/json"},cache:"no-store"});
  const payload=await response.json().catch(()=>null);
  if(!response.ok)throw new Error((payload&&payload.message)||("HTTP "+response.status+" "+response.statusText));
  if(!Array.isArray(payload)||!payload.length)throw new Error("有効な作品データがありません。");
  catalog=payload;localStorage.setItem(catalogCacheKey,JSON.stringify(catalog));
  $("#catalog-count").textContent=catalog.length;setStatus(catalog.length.toLocaleString("ja-JP")+"作品を読み込みました · 無料・回数制限なし","success");
 }catch(error){
  const cached=safeJSON(catalogCacheKey,[]);
  if(Array.isArray(cached)&&cached.length){catalog=cached;$("#catalog-count").textContent=catalog.length;setStatus("保存済みの作品データで起動しました。最新データの取得には失敗: "+(error?.message||String(error)),"");return}
  throw new Error("作品データを取得できません: "+(error?.message||String(error)));
 }
}
function updateOdds(){const host=$(".odds-list");if(host)host.querySelectorAll("div").forEach(row=>row.hidden=false)}
function animateMachine(kind="shake"){return new Promise(resolve=>{const machine=$(".gacha-machine");if(!machine){resolve();return}machine.classList.remove("machine-shaking","machine-turning");void machine.offsetWidth;if(!settings.fx){resolve();return}machine.classList.add(kind==="turn"?"machine-turning":"machine-shaking");setTimeout(()=>{machine.classList.remove("machine-shaking","machine-turning");resolve()},kind==="turn"?560:430)})}
async function revealCapsule(rarity){const capsule=$("#capsule-display");if(!capsule)return;capsule.className="capsule capsule-"+rarity+" capsule-revealing";capsule.querySelector(".capsule-inner").textContent="✦";playTone("drop");await wait(settings.fx?420:0);capsule.classList.remove("capsule-revealing");}
async function ejectCapsule(rarity){if(!settings.fx){playTone("drop");return}const machine=$(".gacha-machine");if(!machine)return;const display=$("#capsule-display");const flight=document.createElement("div");flight.className="capsule capsule-"+rarity+" capsule-flight";flight.setAttribute("aria-hidden","true");flight.innerHTML='<span class="capsule-top"></span><span class="capsule-bottom"></span><span class="capsule-seam"></span><span class="capsule-gloss"></span><span class="capsule-inner">✦</span>';if(display)display.style.opacity="0";machine.append(flight);playTone("drop");await wait(760);flight.remove();if(display){display.className="capsule capsule-idle";display.querySelector(".capsule-inner").textContent="?";display.style.opacity=""}}

async function maybeMachineGag(){
 const machine=$(".gacha-machine");if(!machine||!settings.fx||Math.random()>.12)return;
 const roll=Math.random(),gag=document.createElement("div");gag.className="machine-gag";
 const bits=[
  {limit:.012,cls:"gag-sneeze",title:"へくしっ！",line:"マシンがくしゃみをした",status:"マシンがくしゃみ！カプセルは無事でした。",wait:780},
  {limit:.024,cls:"gag-jam",title:"出口で会議中",line:"議題：誰が先に出るか",status:"カプセル渋滞発生。議長は一番奥のカプセルです。",wait:900},
  {limit:.036,cls:"gag-confetti",title:"超・大当たり！！",line:"……演出担当のフライングでした。",status:"派手な演出が先走りました。抽選結果は変わりません。",wait:850},
  {limit:.048,cls:"gag-audit",title:"抜き打ち検品",line:"カプセル「中身は秘密です」",status:"検品担当がカプセルに言い負かされました。",wait:820},
  {limit:.060,cls:"gag-meeting",title:"緊急スタッフ会議",line:"議題：今日も回される件について",status:"マシン内部で労使交渉が始まりました。",wait:1050},
  {limit:.072,cls:"gag-reverse",title:"逆回転！？",line:"マシン「今のはリハーサルです」",status:"ハンドルが一瞬だけ反省しました。抽選結果は通常どおりです。",wait:780},
  {limit:.084,cls:"gag-silence",title:"…………",line:"カプセルたちは目をそらしている",status:"マシンと気まずい沈黙が流れました。",wait:1000},
  {limit:.096,cls:"gag-inspection",title:"店員が確認中",line:"店員「その演出、昨日も見ました」",status:"店員から演出の使い回しを指摘されました。",wait:900},
  {limit:.108,cls:"gag-overtime",title:"残業のお知らせ",line:"マシン「定時とは……？」",status:"マシンが勤務時間について考え始めました。",wait:950},
  {limit:.12,cls:"gag-coupon",title:"謎のクーポン",line:"割引率：0%。いつも無料です。",status:"クーポンを発見。でも最初から無料でした。",wait:850}
 ];
 const data=bits.find(x=>roll<x.limit)||bits[bits.length-1];gag.classList.add(data.cls);
 const strong=document.createElement("strong"),span=document.createElement("span");strong.textContent=data.title;span.textContent=data.line;gag.append(strong,span);machine.append(gag);
 playTone(data.cls==="gag-confetti"?"rare":"tap");setStatus(data.status,"success");
 if(data.cls==="gag-sneeze")machine.classList.add("machine-sneeze");
 await wait(data.wait);machine.classList.remove("machine-sneeze");gag.remove();
}

const resultQuips={
 fresh:["新品の輝き。まだ誰にも開封されていない。","コレクションに新しい住人が増えました。","ようこそ。ここが今日からあなたの棚です。","カード本人は、かなり得意げです。","マシン「ちゃんと仕事しました。」"],
 duplicate:["マシン「前にもお会いしましたね。」","重複ではありません。推しの分身です。","ポイントに変換。本人は納得している……はず。","カード「また来ました。帰りません。」","マシン「顔パスになりました。」"],
 rare:["おっ、マシンのランプがいつもより輝いている。","これはちょっと自慢していいやつ。","カプセル界隈がざわついています。","スタッフが二度見しました。"],
 mythic:["ミシック出現。マシンが一瞬、言葉を失いました。","店員「えっ、今の本当に出た？」","本日のマシン、ここで全力を使い切った模様。"]
};
function pickResultQuip(item){const pool=item.rarity==="mythic_rare"?resultQuips.mythic:item.is_duplicate?resultQuips.duplicate:item.rarity==="legendary_rare"||item.rarity==="ultra_rare"?resultQuips.rare:resultQuips.fresh;return pool[Math.floor(Math.random()*pool.length)]}
function setMachineVoice(message){const target=$("#machine-voice-text");if(target)target.textContent=message}
function updateMachineVoice(item,duplicate){
 const mood=settings.machineMood||"normal";let lines;
 if(mood==="salty")lines=duplicate?["「またですか。ポイントは渡しました。」","「顔なじみですね。喜ぶところですか？」","「カードの方が帰りたくなさそうです。」"]:item.rarity==="mythic_rare"?["「……えっ。今のは見なかったことにできません。」","「店長！ ちょっと来てください！ ……早く！」"]:["「出ました。以上です。」","「まあ、悪くないんじゃないですか。」","「次も回すんですね。止めませんけど。」"];
 else if(mood==="hype")lines=duplicate?["「再会だああ！ ポイントもプレゼント！」","「おかえりなさああい！ 常連さん！」"]:item.rarity==="mythic_rare"?["「ミシックだあああ！ 歴史的瞬間！」","「店長おお！ 今すぐ見に来てええ！」"]:["「新しい仲間が来たああ！」","「いい流れ！ 次も行きましょう！」","「カードもマシンも絶好調おお！」"];
 else lines=duplicate?["「あっ、さっきのカードですね。おかえりなさい。」","「重複ポイント、ちゃんとお渡ししました。」","「マシンは覚えています。あなたのことも。」"]:item.rarity==="mythic_rare"?["「……え？ ミシック？ ちょっと店長呼んできます。」","「本日の営業終了してもいいですか？」"]:item.rarity==="legendary_rare"||item.rarity==="ultra_rare"?["「今の、見ました？ 私も見ました。」","「店員が静かにガッツポーズしています。」"]:["「新しいカードが仲間入りしました。」","「いい仕事をした気がします。」","「次のカプセルも、たぶん大丈夫です。」"];
 setMachineVoice(lines[Math.floor(Math.random()*lines.length)]);
}
function openKeychainViewer(source,item){
 const overlay=document.createElement("div");overlay.className="keychain-viewer";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label",item.title_ja+" アクリルキーホルダー拡大表示");
 const panel=document.createElement("div");panel.className="keychain-viewer-panel";
 const head=document.createElement("div");head.className="keychain-viewer-head";
 const heading=document.createElement("div");const kicker=document.createElement("small");kicker.textContent="ANIMESIA ACRYLIC COLLECTION";const title=document.createElement("h2");title.textContent=item.title_ja;heading.append(kicker,title);
 const close=document.createElement("button");close.type="button";close.className="keychain-viewer-close";close.textContent="×";close.setAttribute("aria-label","閉じる");head.append(heading,close);
 const stage=document.createElement("div");stage.className="keychain-viewer-stage";
 const collectible=source.cloneNode(true);collectible.classList.add("keychain-viewer-item");collectible.classList.remove("is-dragging");collectible.setAttribute("aria-hidden","false");collectible.style.opacity="1";collectible.style.pointerEvents="auto";
 let ry=-18,rx=8,scale=1,dragged=false;
 const apply=()=>{collectible.style.setProperty("--keychain-rotate-y",ry+"deg");collectible.style.setProperty("--keychain-rotate-x",rx+"deg");collectible.style.setProperty("--keychain-zoom",String(scale))};
 const actions=document.createElement("div");actions.className="keychain-viewer-controls";
 const makeButton=(label,aria,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.setAttribute("aria-label",aria);b.addEventListener("click",fn);actions.append(b);return b};
 makeButton("↶","左に回転",()=>{ry-=25;apply()});makeButton("↷","右に回転",()=>{ry+=25;apply()});makeButton("＋","拡大",()=>{scale=Math.min(1.65,scale+.1);apply()});makeButton("−","縮小",()=>{scale=Math.max(.65,scale-.1);apply()});makeButton("リセット","角度と倍率をリセット",()=>{ry=-18;rx=8;scale=1;apply()});
 const hint=document.createElement("p");hint.className="keychain-viewer-hint";hint.textContent="ドラッグ：回転 ／ ホイール・＋−：拡大縮小";
 stage.append(collectible);panel.append(head,stage,actions,hint);overlay.append(panel);document.body.append(overlay);apply();
 const closeViewer=()=>{overlay.remove();document.removeEventListener("keydown",onKey);document.body.classList.remove("viewer-open")};
 const onKey=e=>{if(e.key==="Escape")closeViewer()};
 close.addEventListener("click",closeViewer);overlay.addEventListener("click",e=>{if(e.target===overlay)closeViewer()});
 document.addEventListener("keydown",onKey);document.body.classList.add("viewer-open");
 collectible.addEventListener("pointerdown",e=>{collectible.setPointerCapture(e.pointerId);collectible.dataset.x=e.clientX;collectible.dataset.y=e.clientY;dragged=false;e.preventDefault()});
 collectible.addEventListener("pointermove",e=>{if(!collectible.hasPointerCapture(e.pointerId))return;const dx=e.clientX-Number(collectible.dataset.x||e.clientX),dy=e.clientY-Number(collectible.dataset.y||e.clientY);if(Math.abs(dx)+Math.abs(dy)>2)dragged=true;ry+=dx*.75;rx=Math.max(-65,Math.min(65,rx-dy*.6));collectible.dataset.x=e.clientX;collectible.dataset.y=e.clientY;apply()});
 const end=e=>{if(collectible.hasPointerCapture(e.pointerId))collectible.releasePointerCapture(e.pointerId)};
 collectible.addEventListener("pointerup",end);collectible.addEventListener("pointercancel",end);
 collectible.addEventListener("wheel",e=>{e.preventDefault();scale=Math.max(.65,Math.min(1.65,scale+(e.deltaY<0?.07:-.07)));apply()},{passive:false});
 close.focus();
}
function renderCapsuleResult(item){
 const result=document.createElement("article");result.className="capsule-result rarity-"+item.rarity;result.classList.add("result-"+item.rarity);
 const scene=document.createElement("div");scene.className="capsule-result-scene";
 const capsuleButton=document.createElement("button");capsuleButton.type="button";capsuleButton.className="capsule-tap-target";capsuleButton.setAttribute("aria-label",item.title_ja+"のカプセルを開ける");
 const shell=document.createElement("div");shell.className="capsule-result-shell capsule-"+item.rarity;
 const art=document.createElement("div");art.className="capsule-result-art";
 if(item.image_url){const img=document.createElement("img");img.src=item.image_url;img.alt=item.title_ja+" キービジュアル";img.loading="lazy";img.onerror=()=>{img.remove();art.classList.add("no-image")};art.append(img)}
 else{art.classList.add("no-image");const placeholder=document.createElement("span");placeholder.textContent="ANIMESIA";art.append(placeholder)}
 const top=document.createElement("span");top.className="capsule-top";
 const bottom=document.createElement("span");bottom.className="capsule-bottom";
 const seam=document.createElement("span");seam.className="capsule-seam";
 const gloss=document.createElement("span");gloss.className="capsule-gloss";
 const mark=document.createElement("span");mark.className="capsule-inner";mark.textContent="✦";
 shell.append(art,top,bottom,seam,gloss,mark);capsuleButton.append(shell);
 const hint=document.createElement("span");hint.className="capsule-tap-hint";hint.textContent="TAP TO OPEN";capsuleButton.append(hint);scene.append(capsuleButton);
 const keychain=document.createElement("div");keychain.className="acrylic-keychain rarity-"+item.rarity;keychain.setAttribute("aria-hidden","true");
 const ring=document.createElement("span");ring.className="keychain-ring";ring.setAttribute("aria-hidden","true");
 const hole=document.createElement("span");hole.className="keychain-hole";hole.setAttribute("aria-hidden","true");
 const frame=document.createElement("div");frame.className="keychain-frame";
 const keyArt=document.createElement("div");keyArt.className="keychain-art";
 if(item.image_url){const image=document.createElement("img");image.src=item.image_url;image.alt=item.title_ja+"のキービジュアル";image.loading="lazy";image.onerror=()=>{image.remove();keyArt.classList.add("no-image")};keyArt.append(image)}
 else{keyArt.classList.add("no-image");const pending=document.createElement("span");pending.className="keychain-art-status";pending.textContent="KEY VISUAL";keyArt.append(pending)}
 const plate=document.createElement("span");plate.className="keychain-title";plate.textContent=item.title_ja;
 frame.append(keyArt,plate);keychain.append(ring,hole,frame);keychain.setAttribute("aria-label",item.title_ja+"のアクリルキーホルダー");
 const controls=document.createElement("div");controls.className="keychain-controls";controls.setAttribute("aria-label","キーホルダー操作");
 const rotateLeft=document.createElement("button");rotateLeft.type="button";rotateLeft.textContent="↶";rotateLeft.setAttribute("aria-label","左に回転");
 const rotateRight=document.createElement("button");rotateRight.type="button";rotateRight.textContent="↷";rotateRight.setAttribute("aria-label","右に回転");
 const resetView=document.createElement("button");resetView.type="button";resetView.textContent="リセット";
 controls.append(rotateLeft,rotateRight,resetView);
 let rotationY=-17,rotationX=8,zoom=1;
 const applyKeychainView=()=>{keychain.style.setProperty("--keychain-rotate-y",rotationY+"deg");keychain.style.setProperty("--keychain-rotate-x",rotationX+"deg");keychain.style.setProperty("--keychain-zoom",String(zoom))};
 const stopControlClick=fn=>event=>{event.stopPropagation();fn();applyKeychainView()};
 rotateLeft.addEventListener("click",stopControlClick(()=>rotationY-=25));
 rotateRight.addEventListener("click",stopControlClick(()=>rotationY+=25));
 resetView.addEventListener("click",stopControlClick(()=>{rotationY=-17;rotationX=8;zoom=1}));
 let keychainDragged=false;
 keychain.addEventListener("click",event=>{event.stopPropagation();if(keychainDragged){keychainDragged=false;return}if(result.classList.contains("keychain-revealed"))openKeychainViewer(keychain,item)});
 keychain.addEventListener("pointerdown",event=>{keychainDragged=false;
  if(!result.classList.contains("keychain-revealed"))return;
  keychain.setPointerCapture(event.pointerId);keychain.dataset.dragX=String(event.clientX);keychain.dataset.dragY=String(event.clientY);
  keychain.classList.add("is-dragging");event.preventDefault();event.stopPropagation();
 });
 keychain.addEventListener("pointermove",event=>{
  if(!keychain.hasPointerCapture(event.pointerId))return;
  const dx=event.clientX-Number(keychain.dataset.dragX||event.clientX),dy=event.clientY-Number(keychain.dataset.dragY||event.clientY);
  if(Math.abs(dx)+Math.abs(dy)>2)keychainDragged=true;
  rotationY+=dx*.8;rotationX=Math.max(-55,Math.min(55,rotationX-dy*.65));
  keychain.dataset.dragX=String(event.clientX);keychain.dataset.dragY=String(event.clientY);applyKeychainView();
 });
 const endDrag=event=>{if(keychain.hasPointerCapture(event.pointerId))keychain.releasePointerCapture(event.pointerId);keychain.classList.remove("is-dragging")};
 keychain.addEventListener("pointerup",endDrag);keychain.addEventListener("pointercancel",endDrag);
 keychain.addEventListener("wheel",event=>{if(!result.classList.contains("keychain-revealed"))return;event.preventDefault();event.stopPropagation();zoom=Math.max(.75,Math.min(1.45,zoom+(event.deltaY<0?.06:-.06)));applyKeychainView()},{passive:false});
 applyKeychainView();
 const info=document.createElement("div");info.className="capsule-result-info";
 const tier=document.createElement("span");tier.className="capsule-result-rarity";tier.textContent=rarityNames[item.rarity]||item.rarity;
 const title=document.createElement("h3");title.textContent=item.title_ja;
 const sub=document.createElement("p");sub.textContent=item.is_duplicate?"重複 · "+(item.copies||"")+"枚目 / +"+(item.points_awarded||0)+" pt":"NEW · コレクションに追加";
 info.append(tier,title,sub);const quip=document.createElement("p");quip.className="capsule-result-quip";quip.textContent=pickResultQuip(item);info.append(quip);
 const tapNote=document.createElement("p");tapNote.className="keychain-instruction";tapNote.textContent="カプセルをタップするとアクリルキーホルダーが出現";
 info.append(tapNote);
 info.append(controls);
 if(item.official_url){const link=document.createElement("a");link.className="official-site-button";link.href=item.official_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="公式サイトを見る";link.addEventListener("click",event=>event.stopPropagation());info.append(link)}
 else{const missing=document.createElement("span");missing.className="official-site-missing";missing.textContent="公式サイト未登録";info.append(missing)}
 scene.append(keychain);result.append(scene,info);
 capsuleButton.addEventListener("click",()=>{
  const opened=!result.classList.contains("keychain-revealed");
  result.classList.toggle("keychain-revealed",opened);
  result.classList.toggle("capsule-opened",opened);
  capsuleButton.setAttribute("aria-expanded",String(opened));
  keychain.setAttribute("aria-hidden",String(!opened));
  hint.textContent=opened?"KEYCHAIN UNLOCKED":"TAP TO OPEN";
  playTone(opened?"reveal":"tap");
  if(opened)fillKeychainArtwork(item,keyArt);
 });
 info.addEventListener("click",event=>{if(!event.target.closest("a,button"))openCard(item)});
 return result;
}
let shakeTimestamps=[],machineBroken=false,machineLocked=false,logoTapCount=0,alarmTapCount=0,secretMiniCount=game.secretMiniCount||0,machineTapCount=0;
function playSiren(kind="shake"){
 if(!settings.sound)return;
 try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  audioContext ||= new C();if(audioContext.state==="suspended")audioContext.resume();
  const now=audioContext.currentTime;
  const patterns={
   shake:{freq:[680,980,680,980],step:.2,type:"square",duration:.13,volume:.07},
   theft:{freq:[440,660,880,660,440],step:.16,type:"sawtooth",duration:.11,volume:.065},
   break:{freq:[300,240,180,240,300,180],step:.25,type:"triangle",duration:.19,volume:.085}
  };
  const p=patterns[kind]||patterns.shake;
  p.freq.forEach((hz,i)=>{const start=now+i*p.step,o=audioContext.createOscillator(),g=audioContext.createGain();o.type=p.type;o.frequency.setValueAtTime(hz,start);g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(p.volume,start+.018);g.gain.setValueAtTime(p.volume,start+p.duration*.55);g.gain.exponentialRampToValueAtTime(.0001,start+p.duration);o.connect(g);g.connect(audioContext.destination);o.start(start);o.stop(start+p.duration)});
 }catch(e){}
}
function lockMachineControls(locked){
 ["#draw-one","#draw-ten","#shake-machine","#machine-handle","#steal-capsule"].forEach(sel=>{const el=$(sel);if(el)el.disabled=locked||((sel==="#draw-one"||sel==="#draw-ten")&&!catalog.length)});
}
function showPoliceOverlay(machine,kind){
 const overlay=document.createElement("div");overlay.className="police-overlay police-"+kind;
 const labels={
  shake:["ピーポー！","振りすぎ注意！","マシンを揺らしすぎた容疑で事情聴取です。"],
  theft:["ウー！ウー！","窃盗未遂！","カプセルは返却。持ち出しは認められません。"],
  break:["ガオーン！","器物損壊発生！","マシン破壊の現場を確認しました。"]
 };
 const [siren,title,detail]=labels[kind]||labels.shake;
 overlay.innerHTML='<div class="police-lights"><i></i><i></i></div><strong>'+title+'</strong><b>'+siren+'</b><span>'+detail+'</span><small>ANIMESIA 警備隊</small>';
 machine.append(overlay);return overlay;
}
async function policeIntervention(kind,message){
 if(machineBroken||machineLocked)return;
 machineBroken=true;machineLocked=true;
 const machine=$(".gacha-machine");if(!machine)return;
 lockMachineControls(true);
 machine.classList.add("machine-caught","machine-event-"+kind);
 playSiren(kind);
 const overlay=showPoliceOverlay(machine,kind);
 setStatus(message,"error");
 await wait(kind==="break"?6200:kind==="theft"?5200:4700);
 overlay.remove();machine.classList.remove("machine-caught","machine-event-"+kind,"machine-broken","machine-shattered");
 machine.querySelectorAll(".scattered-capsule,.machine-crack-overlay").forEach(el=>el.remove());
 machineBroken=false;machineLocked=false;machineTapCount=0;
 lockMachineControls(false);
 setStatus("警察の確認が終了。マシンは修理され、通常営業に戻りました。","success");
}
async function breakMachine(){
 if(machineBroken||machineLocked)return;
 machineBroken=true;
 const machine=$(".gacha-machine");machine.classList.add("machine-broken");
 lockMachineControls(true);
 setStatus("ガガガガッ！ 振りすぎです。マシンが悲鳴を上げています。","error");
 await wait(450);
 machineBroken=false;
 await policeIntervention("shake","振りすぎ事件発生！ 専用サイレンが鳴り、警察が駆けつけました。");
}
function registerShake(){
 const now=Date.now();shakeTimestamps=shakeTimestamps.filter(t=>now-t<2800);shakeTimestamps.push(now);
 if(shakeTimestamps.length>=4){shakeTimestamps=[];void breakMachine();return true}
 return false;
}
async function tapMachineToCrack(){
 if(busy||machineBroken||machineLocked)return;
 machineTapCount=Math.min(machineTapCount+1,8);
 const machine=$(".gacha-machine");
 let cracks=machine.querySelector(".machine-crack-overlay");
 if(!cracks){cracks=document.createElement("div");cracks.className="machine-crack-overlay";cracks.setAttribute("aria-hidden","true");cracks.innerHTML='<svg viewBox="0 0 220 205" preserveAspectRatio="none"><path class="crack-line crack-a" d="M105 0 L96 34 112 53 91 77 111 98 88 121 102 144 82 170 91 205"/><path class="crack-line crack-b" d="M96 34 L62 45 47 70 20 79"/><path class="crack-line crack-c" d="M112 53 L145 45 165 65 199 72"/><path class="crack-line crack-d" d="M111 98 L143 113 154 139 188 155"/><path class="crack-line crack-e" d="M88 121 L57 135 43 163 15 176"/></svg>' ;machine.querySelector(".machine-globe").append(cracks)}
 cracks.dataset.level=String(machineTapCount);
 machine.classList.add("machine-being-tapped");
 playTone("tap");setStatus("マシンにヒビが入り始めた…… "+machineTapCount+"/8","error");
 await wait(80);machine.classList.remove("machine-being-tapped");
 if(machineTapCount<8)return;
 machine.classList.add("machine-shattered");
 machine.querySelectorAll(".capsule-mini").forEach(el=>el.style.opacity="0");
 for(let i=0;i<12;i++){const cap=document.createElement("span");cap.className="scattered-capsule";cap.textContent="●";cap.style.setProperty("--scatter-x",((Math.random()-.5)*250)+"px");cap.style.setProperty("--scatter-y",(Math.random()*190+40)+"px");cap.style.setProperty("--scatter-r",((Math.random()-.5)*540)+"deg");cap.style.setProperty("--scatter-delay",(Math.random()*.22)+"s");machine.append(cap)}
 setStatus("バリーン！！ カプセルが床一面に散乱！警察を呼んでいます……","error");
 await wait(520);
 await policeIntervention("break","マシンが完全に破壊されました！ 専用サイレンが鳴り、警察が到着しました。");
}
function playPackAnimation(){return animateMachine("turn")}
function syncCollection(){collectionRows=Object.entries(game.collection).map(([id,record])=>{const work=catalog.find(x=>String(x.id)===String(id));return work?{...work,work_id:work.id,copies:record.copies,last_obtained_at:record.last_obtained_at}:null}).filter(Boolean).sort((a,b)=>new Date(b.last_obtained_at||0)-new Date(a.last_obtained_at||0));$("#collection-count").textContent=collectionRows.length;$("#points-balance").textContent=game.points;renderCollection();renderShowcase()}
async function draw(count){
 if(busy||machineBroken||machineLocked)return;const pool=currentPool();if(!catalog.length){setStatus("作品データを読み込めていません。再読み込みしてください。","error");return}
 busy=true;$("#draw-one").disabled=true;$("#draw-ten").disabled=true;$("#results").replaceChildren();
 try{playTone("pack");setStatus("カプセルマシンが妙に張り切っています…");let dupes=0,earned=0;
  for(let i=0;i<count;i++){
   const work=chooseWork(pool);playTone("shake");await animateMachine("turn");await revealCapsule(work.rarity);await ejectCapsule(work.rarity);playRaritySound(work.rarity);await maybeMachineGag();
   const id=String(work.id),existing=game.collection[id],duplicate=!!existing,reward=duplicate?(duplicateRewards[work.rarity]||0):0;
   game.pulls++;if(duplicate){existing.copies++;existing.last_obtained_at=new Date().toISOString();dupes++}else{game.collection[id]={copies:1,first_obtained_at:new Date().toISOString(),last_obtained_at:new Date().toISOString()}}
   if(reward){game.points+=reward;earned+=reward}
   const resultItem={...work,work_id:work.id,is_duplicate:duplicate,copies:game.collection[id].copies,points_awarded:reward};updateMachineVoice(work,duplicate);
   game.history.unshift({work_id:work.id,rarity:work.rarity,is_duplicate:duplicate,points_awarded:reward,at:new Date().toISOString()});if(game.history.length>500)game.history.length=500;
   const capsuleResult=renderCapsuleResult(resultItem);$("#results").append(capsuleResult);
   if(settings.fx){await wait(160);capsuleResult.classList.add("result-arrive");await wait(260)}
   if(i<count-1)await wait(100);
  }
  saveGame();syncCollection();setStatus(count+"回排出 · NEW "+(count-dupes)+"作品 · 重複 "+dupes+"作品 · +"+earned+" pt","success");
  if(settings.scroll)$("#results").scrollIntoView({behavior:settings.fx?"smooth":"auto",block:"nearest"});
 }catch(error){console.error("ANIMESIA draw error:",error);setStatus("抽選エラー: "+(error?.message||String(error)),"error")}
 finally{busy=false;$("#draw-one").disabled=machineBroken||!catalog.length;$("#draw-ten").disabled=machineBroken||!catalog.length}
}
$("#machine-voice-next")?.addEventListener("click",()=>{const quotes=currentMachineMood().quotes,current=$("#machine-voice-text")?.textContent;let next=quotes[Math.floor(Math.random()*quotes.length)];if(next===current)next=quotes[(quotes.indexOf(next)+1)%quotes.length];setMachineVoice(next);playTone("tap")});
$("#machine-mood-toggle")?.addEventListener("click",()=>{const index=machineMoods.findIndex(x=>x.id===currentMachineMood().id);settings.machineMood=machineMoods[(index+1)%machineMoods.length].id;saveSettings();refreshMachineMood();setMachineVoice(currentMachineMood().quotes[0]);setStatus("マシンの性格を「"+currentMachineMood().label+"」に変更しました。抽選確率は変わりません。","success");playTone("tap")});
$("#draw-one").addEventListener("click",()=>draw(1));$("#draw-ten").addEventListener("click",()=>draw(10));
$("#machine-handle").addEventListener("click",()=>{if(!busy&&!machineBroken&&!machineLocked)void draw(1)});
$("#shake-machine").addEventListener("click",async()=>{if(busy||machineBroken||machineLocked)return;if(registerShake())return;playTone("shake");await animateMachine("shake");playTone("shake");setStatus(shakeTimestamps.length>=3?"あと1回振るとマシンが壊れるかもしれません。":"画面内でカプセルを振っています。振りすぎ注意。",shakeTimestamps.length>=3?"error":"")});

async function attemptCapsuleTheft(){
 if(busy||machineBroken||machineLocked)return;
 const machine=$(".gacha-machine");machineLocked=true;lockMachineControls(true);
 const prop=document.createElement("div");prop.className="theft-capsule-prop";prop.setAttribute("aria-hidden","true");prop.textContent="●";machine.append(prop);
 machine.classList.add("machine-theft-shake");playTone("tap");setStatus("そっとカプセルを持ち出そうとした……！","error");
 await wait(420);prop.remove();machine.classList.remove("machine-theft-shake");machineLocked=false;
 await policeIntervention("theft","窃盗未遂！ 盗難専用サイレンが鳴り、警察に見つかりました。カプセルは没収です。");
}
$("#steal-capsule").addEventListener("click",attemptCapsuleTheft);
$(".gacha-machine")?.addEventListener("click",event=>{
 if(event.target.closest("button,.machine-alarm,.capsule-mini,.police-overlay"))return;
 void tapMachineToCrack();
});
const machineLogo=$(".machine-top span");
machineLogo?.addEventListener("click",()=>{
 logoTapCount++;
 if(logoTapCount>=7){logoTapCount=0;playTone("rare");setStatus("隠しイベント：店員さんがずっと見ていました。目が合った！","success");$(".machine-top")?.classList.add("staff-watching");setTimeout(()=>$(".machine-top")?.classList.remove("staff-watching"),1800)}
});
$(".machine-alarm")?.addEventListener("click",()=>{
 alarmTapCount++;
 if(alarmTapCount>=5){alarmTapCount=0;playTone("pop");setStatus("警報テスト完了。店員さん『本番では押さないでね』","success");$(".machine-alarm")?.classList.add("alarm-tested");setTimeout(()=>$(".machine-alarm")?.classList.remove("alarm-tested"),1500)}
});
$(".machine-globe")?.addEventListener("click",event=>{
 if(!event.target.closest(".capsule-mini"))return;
 secretMiniCount++;game.secretMiniCount=secretMiniCount;saveGame();
 playTone("tap");
 const messages=["ミニカプセルを発見！中身は……小さなカプセル。","カプセルの中にカプセル。無限ループ？","これは展示用サンプルです。たぶん。","カプセル「見なかったことにしてください。」","ミニカプセル「ここは関係者以外立入禁止です。」"];
 if(secretMiniCount%7===0){playTone("rare");setStatus("隠しイベント：ミニカプセル会議が開かれました。議題は「なぜ私たちは小さいのか」。","success");const globe=$(".machine-globe");globe?.classList.add("mini-meeting");setTimeout(()=>globe?.classList.remove("mini-meeting"),1800)}else setStatus(messages[(secretMiniCount-1)%messages.length],"success");
 if($("#view-achievements")?.classList.contains("active-view"))renderAchievements();
});

$("#clear-results").addEventListener("click",()=>{$("#results").innerHTML='<div class="empty-panel">ガチャを引くと、ここにカードが表示されます。</div>';playTone("tap")});
function renderCollectionKeychain(item){
 const id=String(item.work_id??item.id),fav=favorites.has(id);
 const wrap=document.createElement("article");wrap.className="collection-keychain-item";wrap.dataset.workId=id;
 const keychain=document.createElement("div");keychain.className="acrylic-keychain collection-acrylic-keychain rarity-"+item.rarity;
 keychain.setAttribute("role","button");keychain.tabIndex=0;keychain.setAttribute("aria-label",item.title_ja+"のアクリルキーホルダーを拡大表示");
 const ring=document.createElement("span");ring.className="keychain-ring";ring.setAttribute("aria-hidden","true");
 const hole=document.createElement("span");hole.className="keychain-hole";hole.setAttribute("aria-hidden","true");
 const frame=document.createElement("div");frame.className="keychain-frame";
 const art=document.createElement("div");art.className="keychain-art";
 if(item.image_url){const img=document.createElement("img");img.src=item.image_url;img.alt=item.title_ja+"のキービジュアル";img.loading="lazy";img.onerror=()=>{img.remove();art.classList.add("no-image")};art.append(img)}
 else{art.classList.add("no-image");const status=document.createElement("span");status.className="keychain-art-status";status.textContent="画像を取得中…";art.append(status)}
 const title=document.createElement("span");title.className="keychain-title";title.textContent=item.title_ja;
 frame.append(art,title);keychain.append(ring,hole,frame);
 const favorite=document.createElement("button");favorite.type="button";favorite.className="collection-keychain-favorite"+(fav?" is-favorite":"");favorite.textContent=fav?"♥":"♡";favorite.setAttribute("aria-label",fav?"お気に入りを解除":"お気に入りに登録");
 favorite.addEventListener("click",e=>{e.stopPropagation();toggleFavorite(id);playTone("favorite")});
 const open=()=>openKeychainViewer(keychain,item);
 keychain.addEventListener("click",open);keychain.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}});
 wrap.append(keychain,favorite);
 if(!item.image_url)fillKeychainArtwork(item,art);
 return wrap;
}
function renderShowcase(){const grid=$("#showcase-grid");grid.replaceChildren();const items=collectionRows.filter(x=>favorites.has(String(x.work_id))).slice(0,8);if(!items.length){grid.innerHTML='<div class="empty-panel">お気に入りにした作品がここに並びます。</div>';return}items.forEach(item=>grid.append(renderCollectionKeychain(item)))}
function renderCollection(){
 const grid=$("#collection-grid");if(!grid)return;grid.replaceChildren();let items=[...collectionRows];const filter=$("#collection-filter").value,rarity=$("#rarity-filter").value,term=$("#collection-search").value.trim().toLocaleLowerCase();
 if(filter==="favorites")items=items.filter(x=>favorites.has(String(x.work_id)));if(filter==="new")items=items.filter(x=>Date.now()-new Date(x.last_obtained_at||0).getTime()<86400000);if(rarity!=="all")items=items.filter(x=>x.rarity===rarity);if(term)items=items.filter(x=>(x.title_ja||"").toLocaleLowerCase().includes(term)||(x.title_en||"").toLocaleLowerCase().includes(term));
 if(!items.length){grid.innerHTML='<div class="empty-panel">条件に合うキーホルダーはまだありません。</div>';return}items.forEach(item=>grid.append(renderCollectionKeychain(item)));
}
$("#collection-filter").addEventListener("change",renderCollection);$("#rarity-filter").addEventListener("change",renderCollection);$("#collection-search").addEventListener("input",renderCollection);
function renderAchievements(){
 const grid=$("#achievement-grid");grid.replaceChildren();
 const pulls=game.pulls,unique=collectionRows.length,rarities=new Set(collectionRows.map(x=>x.rarity));
 const duplicates=Object.values(game.collection).reduce((sum,x)=>sum+Math.max(0,(Number(x.copies)||1)-1),0);
 const favCount=collectionRows.filter(x=>favorites.has(String(x.work_id))).length,half=Math.max(1,Math.ceil(catalog.length/2));
 const list=[
  {name:"はじめての1枚",desc:"ガチャを1回引く",icon:"✦",goal:1,value:pulls,done:pulls>=1},
  {name:"コレクター入門",desc:"5作品を集める",icon:"▣",goal:5,value:unique,done:unique>=5},
  {name:"コレクター",desc:"10作品を集める",icon:"▤",goal:10,value:unique,done:unique>=10},
  {name:"図鑑の半分",desc:"現在の登録作品の半分を集める",icon:"◈",goal:half,value:unique,done:unique>=half},
  {name:"ガチャ常連",desc:"累計50回まわす",icon:"↻",goal:50,value:pulls,done:pulls>=50},
  {name:"マシンと顔なじみ",desc:"累計100回まわす",icon:"⚙",goal:100,value:pulls,done:pulls>=100},
  {name:"重複も立派な収穫",desc:"重複カードを10回ポイントに変える",icon:"＋",goal:10,value:duplicates,done:duplicates>=10},
  {name:"推し棚づくり",desc:"お気に入りを3作品登録する",icon:"♥",goal:3,value:favCount,done:favCount>=3},
  {name:"七色コレクター",desc:"7種類すべてのレアリティを集める",icon:"★",goal:7,value:rarities.size,done:rarities.size===7},
  {name:"ミシックとの出会い",desc:"ミシックレアを獲得する",icon:"✧",goal:1,value:rarities.has("mythic_rare")?1:0,done:rarities.has("mythic_rare")},
  {name:"マシンの理解者",desc:"ミニカプセルを7回タップする",icon:"◎",goal:7,value:secretMiniCount%7,done:secretMiniCount>=7}
 ];
 const unlocked=list.filter(x=>x.done).length;$("#achievement-unlocked").textContent=unlocked;$("#achievement-total").textContent=list.length;
 list.forEach(a=>{const card=document.createElement("article");card.className="achievement-card"+(a.done?" unlocked":"");const icon=document.createElement("div");icon.className="achievement-icon";icon.textContent=a.icon;const text=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p");h.textContent=a.name;p.textContent=a.desc;text.append(h,p);const state=document.createElement("span");state.className="achievement-state";state.textContent=a.done?"達成":Math.min(a.value,a.goal)+"/"+a.goal;card.append(icon,text,state);grid.append(card)});
}
function exportSave(){const payload={format:"ANIMESIA_SAVE",version:2,exported_at:new Date().toISOString(),game,favorites:[...favorites],settings};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="animesia-save.json";a.click();URL.revokeObjectURL(url);setStatus("バックアップファイルを作成しました。","success")}
function importSave(file){const reader=new FileReader();reader.onload=()=>{try{const payload=JSON.parse(reader.result);if(payload.format!=="ANIMESIA_SAVE"||!payload.game||!payload.game.collection)throw new Error("ANIMESIAのバックアップファイルではありません。");if(!confirm("現在の図鑑・ポイントをバックアップの内容に置き換えます。よろしいですか？"))return;game={points:Number(payload.game.points)||0,pulls:Number(payload.game.pulls)||0,secretMiniCount:Number(payload.game.secretMiniCount)||0,collection:payload.game.collection,history:Array.isArray(payload.game.history)?payload.game.history:[]};secretMiniCount=game.secretMiniCount;favorites=new Set(Array.isArray(payload.favorites)?payload.favorites:[]);settings={sound:true,fx:true,scroll:true,...(payload.settings||{})};saveGame();localStorage.setItem(favoriteKey,JSON.stringify([...favorites]));saveSettings();syncCollection();$("#sound-toggle").checked=settings.sound;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";$("#fx-toggle").checked=settings.fx;$("#scroll-toggle").checked=settings.scroll;refreshMachineMood();setStatus("バックアップを読み込みました。","success")}catch(e){setStatus(e.message||"バックアップを読み込めませんでした。","error")}};reader.readAsText(file)}
$("#export-save").addEventListener("click",exportSave);$("#import-save").addEventListener("click",()=>$("#import-file").click());$("#import-file").addEventListener("change",e=>{if(e.target.files?.[0])importSave(e.target.files[0]);e.target.value=""});
$("#sound-quick-toggle").addEventListener("click",()=>{settings.sound=!settings.sound;saveSettings();$("#sound-toggle").checked=settings.sound;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";if(settings.sound)playTone("favorite")});
$("#settings-open").addEventListener("click",()=>{$("#sound-toggle").checked=settings.sound;$("#fx-toggle").checked=settings.fx;$("#scroll-toggle").checked=settings.scroll;$("#settings-dialog").showModal();playTone("tap")});
$("#sound-toggle").addEventListener("change",e=>{settings.sound=e.target.checked;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";saveSettings();if(settings.sound)playTone("favorite")});
$("#fx-toggle").addEventListener("change",e=>{settings.fx=e.target.checked;saveSettings()});$("#scroll-toggle").addEventListener("change",e=>{settings.scroll=e.target.checked;saveSettings()});
$("#card-dialog-close").addEventListener("click",()=>$("#card-dialog").close());$("#card-dialog").addEventListener("click",e=>{if(e.target===$("#card-dialog"))$("#card-dialog").close()});
async function init(){
 $("#draw-one").disabled=true;$("#draw-ten").disabled=true;
 $("#sound-toggle").checked=settings.sound;$("#sound-quick-toggle").textContent=settings.sound?"🔊":"🔇";$("#fx-toggle").checked=settings.fx;$("#scroll-toggle").checked=settings.scroll;$("#points-balance").textContent=game.points;
 try{await refreshCatalog();syncCollection();updateOdds();$("#draw-one").disabled=false;$("#draw-ten").disabled=false}catch(error){console.error("ANIMESIA catalog error:",error);setStatus("作品データの読み込み失敗: "+(error?.message||String(error)),"error");$("#draw-one").disabled=true;$("#draw-ten").disabled=true}
}
init();
