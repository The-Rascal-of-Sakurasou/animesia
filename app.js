import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";

const SUPABASE_URL = "https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
});

const routeNames = ["home", "works", "discover", "theories", "profile"];
const pageTitles = {
  home: "ホーム",
  works: "作品の部屋",
  discover: "発見",
  theories: "考察棚",
  profile: "マイページ"
};
let session = null;
let currentUser = null;
let selectedWork = null;
let selectedWorkProgress = null;
let toastTimer = null;
let workSearchTimer = null;
let discoverySearchTimer = null;
let anilistSearchController = null;
let anilistSearchTimer = null;

function normalizeRoute(value) {
  const route = String(value || "").replace(/^#\/?/, "").split(/[/?]/)[0];
  return routeNames.includes(route) ? route : "home";
}
function navigate(route) {
  const next = normalizeRoute(route);
  if (location.hash !== "#" + next) history.pushState(null, "", "#" + next);
  renderRoute(next);
}
function renderRoute(route) {
  const current = normalizeRoute(route);
  document.querySelectorAll("[data-page]").forEach((page) => {
    const active = page.dataset.page === current;
    page.classList.toggle("is-visible", active);
    page.setAttribute("aria-hidden", String(!active));
  });
  document.querySelectorAll("[data-route]").forEach((link) => {
    const active = link.dataset.route === current;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-route-button]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.routeButton === current);
  });
  const context = document.querySelector("#topbar-context");
  if (context) context.textContent = pageTitles[current];
  document.title = ({home:"つづき",works:"作品の部屋",discover:"発見",theories:"考察棚",profile:"マイページ"})[current] + " | Animesia";
  window.scrollTo(0, 0);
  if (current === "home") { loadHomeFeed(); loadMyProgress(); }
  if (current === "works") loadWorks();
  if (current === "theories") loadTheoryFeed();
  if (current === "profile") refreshProfile();
}
document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-route-button]");
  if (control) { navigate(control.dataset.routeButton); return; }
  const link = event.target.closest("[data-route]");
  if (link) { event.preventDefault(); navigate(link.dataset.route); }
});
window.addEventListener("hashchange", () => renderRoute(location.hash));
window.addEventListener("popstate", () => renderRoute(location.hash));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function replace(node, children) {
  if (!node) return;
  node.replaceChildren(...children);
}
function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
}
function setAuthMessage(message, isError = false) {
  const node = document.querySelector("#auth-message");
  if (!node) return;
  node.textContent = message || "";
  node.classList.toggle("is-error", isError);
}
function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ja-JP", {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(value));
}
function unique(values) { return [...new Set(values.filter(Boolean))]; }

function renderPost(post, workTitle, profile, resonanceData = null) {
  const card = el("article", "post-card");
  card.dataset.postId = String(post.id);
  const top = el("div", "post-meta");
  const author = el("span", "post-author", profile?.display_name || profile?.username || "アニメファン");
  const handle = profile?.username ? el("span", "post-handle", "@" + profile.username) : null;
  const time = el("time", "post-time", formatDate(post.created_at));
  top.append(author);
  if (handle) top.append(handle);
  top.append(time);
  const labels = el("div", "post-labels");
  labels.append(el("span", "post-type", ({impression:"感想",discussion:"雑談",theory:"考察",question:"質問"})[post.post_type] || "投稿"));
  if (post.episode_number) {
    const anchorLabel = post.anchor_seconds !== null && post.anchor_seconds !== undefined
      ? "第" + post.episode_number + "話 " + Math.floor(post.anchor_seconds / 60) + ":" + String(post.anchor_seconds % 60).padStart(2,"0")
      : "第" + post.episode_number + "話に関連";
    labels.append(el("span", "post-episode", anchorLabel));
  }
  if (post.spoiler_episode) labels.append(el("span", "post-spoiler", "第" + post.spoiler_episode + "話までの内容"));
  const title = el("div", "post-work-title", workTitle || "作品未設定");
  const body = el("p", "post-body", post.body);
  let imageLink = null;
  if (post.image_url) {
    imageLink = el("a", "post-image-link");
    imageLink.href = post.image_url;
    imageLink.target = "_blank";
    imageLink.rel = "noopener noreferrer";
    imageLink.setAttribute("aria-label", "投稿画像を別タブで開く");
    const image = document.createElement("img");
    image.src = post.image_url;
    image.alt = workTitle ? workTitle + "に関する投稿画像" : "投稿画像";
    image.loading = "lazy";
    image.decoding = "async";
    imageLink.append(image);
  }
  const actions = el("div", "post-actions");
  const resonanceBar = el("div", "resonance-bar");
  const resonanceTypes = [
    ["same_feeling","同じ気持ち"],
    ["new_perspective","新しい視点"],
    ["moved","心に残った"],
    ["save","保存したい"],
    ["recommend","布教したい"]
  ];
  const resonance = resonanceData || {counts:{},mine:null};
  resonanceTypes.forEach(([type,label])=>{
    const button=el("button","resonance-button",label+" "+(resonance.counts[type]||0));
    button.type="button";
    button.dataset.reactionType=type;
    button.setAttribute("aria-pressed",String(resonance.mine===type));
    button.classList.toggle("is-selected",resonance.mine===type);
    button.addEventListener("click",()=>togglePostResonance(post.id,type,button));
    resonanceBar.append(button);
  });
  const commentsButton = el("button", "post-action", "コメント");
  commentsButton.type = "button";
  const comments = el("div", "post-comments");
  comments.hidden = true;
  commentsButton.addEventListener("click", async () => {
    comments.hidden = !comments.hidden;
    if (!comments.hidden && !comments.dataset.loaded) {
      comments.dataset.loaded = "true";
      await loadPostComments(post.id, comments);
    }
  });
  actions.append(resonanceBar, commentsButton);
  if (session?.user && session.user.id !== post.user_id) {
    const report = el("button", "post-action", "通報");
    report.type = "button";
    report.addEventListener("click", () => showPostReportForm(post, comments));
    const block = el("button", "post-action post-action-muted", "ブロック");
    block.type = "button";
    block.addEventListener("click", () => blockUser(post.user_id));
    actions.append(report, block);
  } else if (session?.user && session.user.id === post.user_id) {
    const remove = el("button", "post-action post-action-muted", "削除");
    remove.type = "button";
    remove.addEventListener("click", () => deleteOwnPost(post.id));
    actions.append(remove);
  }
  card.append(top, title, labels, body);
  if (imageLink) card.append(imageLink);
  card.append(actions, comments);
  return card;
}
function releasePostImageUrls(container) {
  if (!container) return;
  container.querySelectorAll(".post-image-link img").forEach((image) => {
    if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src);
  });
}
async function resolvePostImages(posts) {
  return Promise.all((posts || []).map(async (post) => {
    if (!post.image_path) return post;
    const { data, error } = await supabase.storage.from("post-images").download(post.image_path);
    if (error) console.warn("Post image access:", error.message);
    return { ...post, image_url: data ? URL.createObjectURL(data) : null };
  }));
}
function preparePostImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxSide = 1800;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) { reject(new Error("画像を処理できませんでした。")); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((webpBlob) => {
        if (webpBlob && webpBlob.type === "image/webp") {
          resolve({ blob: webpBlob, extension: "webp", contentType: "image/webp" });
          return;
        }
        canvas.toBlob((jpegBlob) => {
          if (!jpegBlob) { reject(new Error("画像を圧縮できませんでした。")); return; }
          resolve({ blob: jpegBlob, extension: "jpg", contentType: "image/jpeg" });
        }, "image/jpeg", 0.84);
      }, "image/webp", 0.82);
    };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("画像ファイルを読み込めませんでした。")); };
    image.src = objectUrl;
  });
}
async function fetchPostResonances(postIds) {
  const ids=unique((postIds||[]).map(String));
  if(!ids.length)return {};
  const {data,error}=await supabase.from("community_post_resonances")
    .select("post_id,user_id,reaction_type").in("post_id",ids);
  if(error){console.warn("Post resonances:",error.message);return {};}
  const result={};
  (data||[]).forEach(row=>{
    const id=String(row.post_id);
    if(!result[id])result[id]={counts:{},mine:null};
    result[id].counts[row.reaction_type]=(result[id].counts[row.reaction_type]||0)+1;
    if(session?.user && row.user_id===session.user.id)result[id].mine=row.reaction_type;
  });
  return result;
}
async function togglePostResonance(postId,type,button) {
  if(!session?.user){showToast("共鳴を返すにはログインが必要です。");return;}
  const card=button.closest(".post-card");
  const buttons=[...card.querySelectorAll(".resonance-button")];
  buttons.forEach(item=>item.disabled=true);
  const {data:existing,error:readError}=await supabase.from("community_post_resonances")
    .select("reaction_type").eq("post_id",postId).eq("user_id",session.user.id).maybeSingle();
  if(readError){buttons.forEach(item=>item.disabled=false);showToast("共鳴を確認できませんでした。");return;}
  let error=null;
  if(existing?.reaction_type===type){
    ({error}=await supabase.from("community_post_resonances").delete()
      .eq("post_id",postId).eq("user_id",session.user.id));
  }else{
    if(existing){
      const removed=await supabase.from("community_post_resonances").delete()
        .eq("post_id",postId).eq("user_id",session.user.id);
      error=removed.error;
    }
    if(!error){
      const inserted=await supabase.from("community_post_resonances")
        .insert({post_id:postId,user_id:session.user.id,reaction_type:type});
      error=inserted.error;
    }
  }
  if(error){console.error(error);showToast("共鳴を更新できませんでした。");}
  const map=await fetchPostResonances([postId]);
  const state=map[String(postId)]||{counts:{},mine:null};
  buttons.forEach(item=>{
    const selected=state.mine===item.dataset.reactionType;
    const label=({
      same_feeling:"同じ気持ち",new_perspective:"新しい視点",moved:"心に残った",
      save:"保存したい",recommend:"布教したい"
    })[item.dataset.reactionType];
    item.textContent=label+" "+(state.counts[item.dataset.reactionType]||0);
    item.classList.toggle("is-selected",selected);
    item.setAttribute("aria-pressed",String(selected));
    item.disabled=false;
  });
}
async function togglePostLike(postId, button) {
  if (!session?.user) { showToast("いいねにはログインが必要です。"); return; }
  button.disabled = true;
  const {data:existing,error:readError}=await supabase.from("community_likes")
    .select("post_id").eq("post_id",postId).eq("user_id",session.user.id).maybeSingle();
  if (readError) { button.disabled=false; showToast("リアクションを確認できませんでした。"); return; }
  let error;
  if (existing) ({error}=await supabase.from("community_likes").delete().eq("post_id",postId).eq("user_id",session.user.id));
  else ({error}=await supabase.from("community_likes").insert({post_id:postId,user_id:session.user.id}));
  if (error) { showToast("リアクションを更新できませんでした。"); console.error(error); }
  const count=await supabase.from("community_likes").select("post_id",{count:"exact",head:true}).eq("post_id",postId);
  const nowLiked=error?Boolean(existing):!existing;
  button.textContent="いいね"+(count.count!==null&&count.count!==undefined?" "+count.count:"");
  button.classList.toggle("is-selected",nowLiked);
  button.setAttribute("aria-pressed",String(nowLiked));
  button.disabled=false;
}
async function loadPostComments(postId, container) {
  container.replaceChildren(el("p","muted-copy","コメントを読み込んでいます。"));
  const {data,error}=await supabase.from("community_comments")
    .select("id,user_id,body,created_at").eq("post_id",postId)
    .is("deleted_at",null).order("created_at",{ascending:true}).limit(100);
  if(error){container.replaceChildren(el("p","muted-copy","コメントを読み込めませんでした。"));return;}
  const profiles=await fetchProfiles((data||[]).map(item=>item.user_id));
  const list=el("div","comment-list");
  (data||[]).forEach(comment=>{
    const item=el("article","comment-item");
    item.append(el("div","comment-author",profiles[comment.user_id]?.display_name||profiles[comment.user_id]?.username||"アニメファン"));
    item.append(el("p","comment-body",comment.body));
    item.append(el("time","comment-time",formatDate(comment.created_at)));
    list.append(item);
  });
  if(!data?.length)list.append(el("p","muted-copy","まだコメントはありません。"));
  container.replaceChildren(list);
  if(session?.user){
    const form=el("form","comment-form");
    const input=document.createElement("textarea");
    input.rows=2;input.maxLength=1000;input.required=true;input.placeholder="コメントを書く（1,000文字以内）";
    const submit=el("button","button button-secondary","送信");submit.type="submit";
    form.append(input,submit);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const body=input.value.trim();if(!body)return;
      submit.disabled=true;
      const {error:insertError}=await supabase.from("community_comments").insert({post_id:postId,user_id:session.user.id,body});
      submit.disabled=false;
      if(insertError){showToast("コメントを投稿できませんでした。");console.error(insertError);return;}
      await loadPostComments(postId,container);
      showToast("コメントを投稿しました。");
    });
    container.append(form);
  } else {
    container.append(el("p","muted-copy","コメントするにはログインしてください。"));
  }
}
function showPostReportForm(post, container) {
  const form=el("form","report-form");
  const reason=document.createElement("select");
  [["spoiler","ネタバレ"],["harassment","嫌がらせ"],["hate","差別・ヘイト"],["spam","スパム"],["personal_information","個人情報"],["copyright","権利侵害"],["other","その他"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;reason.append(option);});
  const details=document.createElement("textarea");details.rows=2;details.maxLength=1000;details.placeholder="補足（任意）";
  const submit=el("button","button button-secondary","通報を送信");submit.type="submit";
  const cancel=el("button","post-action","閉じる");cancel.type="button";cancel.addEventListener("click",()=>form.remove());
  form.append(reason,details,submit,cancel);
  form.addEventListener("submit",async event=>{
    event.preventDefault();submit.disabled=true;
    const {error}=await supabase.from("community_reports").insert({
      reporter_id:session.user.id,post_id:post.id,reason:reason.value,details:details.value.trim()
    });
    submit.disabled=false;
    if(error){showToast(error.code==="23505"?"この投稿はすでに通報済みです。":"通報を送信できませんでした。");console.error(error);return;}
    form.replaceChildren(el("p","muted-copy","通報を受け付けました。"));
    showToast("通報を受け付けました。");
  });
  container.replaceChildren(form);
  container.hidden=false;
}
async function blockUser(userId) {
  if(!session?.user||!userId||userId===session.user.id)return;
  if(!window.confirm("このアカウントをブロックしますか？相手の投稿とコメントはあなたに表示されなくなります。"))return;
  const {error}=await supabase.from("community_blocks").insert({blocker_id:session.user.id,blocked_id:userId});
  if(error&&error.code!=="23505"){showToast("ブロックできませんでした。");console.error(error);return;}
  showToast("アカウントをブロックしました。");
  loadHomeFeed();loadTheoryFeed();
  if(selectedWork)loadWorkPosts(selectedWork.id);
}
async function deleteOwnPost(postId) {
  if(!session?.user||!window.confirm("この投稿を削除しますか？"))return;
  const {data:post}=await supabase.from("community_posts").select("image_path")
    .eq("id",postId).eq("user_id",session.user.id).maybeSingle();
  const {error}=await supabase.from("community_posts").update({deleted_at:new Date().toISOString()})
    .eq("id",postId).eq("user_id",session.user.id);
  if(error){showToast("投稿を削除できませんでした。");console.error(error);return;}
  if(post?.image_path){
    const {error:storageError}=await supabase.storage.from("post-images").remove([post.image_path]);
    if(storageError) console.warn("Post image cleanup:",storageError.message);
  }
  showToast("投稿を削除しました。");
  loadHomeFeed();loadTheoryFeed();
  if(selectedWork)loadWorkPosts(selectedWork.id);
}
async function fetchProfiles(ids) {
  const clean = unique(ids);
  if (!clean.length) return {};
  const {data,error} = await supabase.from("community_profiles").select("id,username,display_name").in("id", clean);
  if (error) console.warn("Profile lookup:", error.message);
  return Object.fromEntries((data || []).map((item) => [item.id,item]));
}
async function fetchWorks(ids) {
  const clean = unique(ids.map(String));
  if (!clean.length) return {};
  const {data,error} = await supabase.from("anime_works").select("id,title_ja,image_url,image_rights_status,release_year,format,episode_count").in("id", clean);
  if (error) console.warn("Work lookup:", error.message);
  return Object.fromEntries((data || []).map((item) => [String(item.id),item]));
}
async function loadHomeFeed() {
  const target = document.querySelector("#home-feed");
  if (!target) return;
  releasePostImageUrls(target);
  const {data:posts,error} = await supabase.from("community_posts")
    .select("id,user_id,anime_work_id,body,created_at,episode_number,anchor_seconds,spoiler_episode,post_type,image_path")
    .order("created_at",{ascending:false}).limit(30);
  if (error) { replace(target,[el("div","empty-strip","投稿を取得できませんでした。時間をおいて再読み込みしてください。")]); return; }
  if (!posts?.length) {
    const empty = el("div","empty-panel");
    empty.append(el("span","empty-symbol","◌"),el("h3","","まだ投稿がありません"),el("p","","作品の部屋から感想や考察を投稿すると、ここに表示されます。"));
    replace(target,[empty]); return;
  }
  const postsWithImages = await resolvePostImages(posts);
  const [profiles,works,resonances] = await Promise.all([
    fetchProfiles(postsWithImages.map(p=>p.user_id)),
    fetchWorks(postsWithImages.map(p=>p.anime_work_id)),
    fetchPostResonances(postsWithImages.map(p=>p.id))
  ]);
  replace(target,postsWithImages.map(post=>renderPost(post,works[String(post.anime_work_id)]?.title_ja,profiles[post.user_id],resonances[String(post.id)])));
}
async function loadTheoryFeed() {
  const target = document.querySelector("#theory-feed");
  if (!target) return;
  releasePostImageUrls(target);
  const {data:posts,error} = await supabase.from("community_posts")
    .select("id,user_id,anime_work_id,body,created_at,episode_number,anchor_seconds,spoiler_episode,post_type,image_path")
    .eq("post_type","theory").order("created_at",{ascending:false}).limit(40);
  if (error) { replace(target,[el("div","empty-strip","考察を取得できませんでした。")]); return; }
  if (!posts?.length) {
    const empty=el("div","empty-panel roomy");
    empty.append(el("span","empty-symbol","◇"),el("h3","","考察はまだありません"),el("p","","作品の部屋で「考察」を選んで投稿すると、ここに蓄積されます。"));
    replace(target,[empty]); return;
  }
  const postsWithImages=await resolvePostImages(posts);
  const [profiles,works,resonances]=await Promise.all([
    fetchProfiles(postsWithImages.map(p=>p.user_id)),
    fetchWorks(postsWithImages.map(p=>p.anime_work_id)),
    fetchPostResonances(postsWithImages.map(p=>p.id))
  ]);
  replace(target,postsWithImages.map(post=>renderPost(post,works[String(post.anime_work_id)]?.title_ja,profiles[post.user_id],resonances[String(post.id)])));
}

async function loadWorks(query = "") {
  const target = document.querySelector("#works-results");
  if (!target) return;
  const search = query.trim();
  let request = supabase.from("anime_works")
    .select("id,title_ja,title_en,release_year,format,genres,episode_count,image_url,image_rights_status,catalog_key,official_url")
    .eq("is_active",true).order("title_ja",{ascending:true}).limit(60);
  if (search) request = request.ilike("title_ja","%" + search + "%");
  const {data,error}=await request;
  window.clearTimeout(anilistSearchTimer);
  if (search.length >= 2) anilistSearchTimer=window.setTimeout(()=>searchAniListWorks(search),500);
  else clearAniListResults();
  if (error) { replace(target,[el("div","empty-strip","作品データを読み込めませんでした。")]); return; }
  if (!data?.length) { replace(target,[el("div","empty-strip",search ? "Animesia内には該当作品がありません。AniList検索も確認してください。" : "作品データがありません。")]); return; }
  const cards=data.map(work=>{
    const button=el("button","work-result");
    button.type="button";
    button.addEventListener("click",()=>openWork(work));
    if(work.image_url && work.image_rights_status==="approved"){
      const visual=el("span","work-result-visual");
      const image=document.createElement("img");image.src=work.image_url;image.alt="";image.loading="lazy";image.decoding="async";
      visual.append(image);button.append(visual);
    }
    const copy=el("span","work-result-copy");
    const title=el("strong","work-result-title",work.title_ja);
    const meta=[work.release_year,work.format,work.episode_count ? work.episode_count+"話" : null].filter(Boolean).join(" ・ ");
    copy.append(title,el("span","work-result-meta",meta || "作品の部屋を開く"));
    button.append(copy,el("span","work-result-arrow","→"));
    return button;
  });
  replace(target,cards);
}
function clearAniListResults() {
  window.clearTimeout(anilistSearchTimer);
  if (anilistSearchController) anilistSearchController.abort();
  anilistSearchController = null;
  const target=document.querySelector("#anilist-results");
  if(target)replace(target,[]);
}

async function importAniListWork(mediaId, button) {
  if(!session?.user){
    navigate("profile");
    showToast("作品の追加にはログインが必要です。");
    return null;
  }
  try{
    const {data,error}=await supabase.functions.invoke("import-anilist-work",{body:{mediaId}});
    if(error){
      let detail=null;
      try{detail=await error.context?.json();}catch{}
      throw new Error(detail?.error || error.message || "作品を追加できませんでした。");
    }
    if(data?.error)throw new Error(data.error);
    if(!data?.work?.id)throw new Error("追加された作品を確認できませんでした。");
    showToast(data.alreadyExists ? "この作品は既に登録されています。" : "作品をAnimesiaに追加しました。");
    return data.work;
  }catch(error){
    console.error("AniList import:",error);
    showToast(error?.message || "作品を追加できませんでした。");
    return null;
  }
}
async function searchAniListWorks(term) {
  const target=document.querySelector("#anilist-results");
  if(!target)return;
  if(anilistSearchController)anilistSearchController.abort();
  const controller=new AbortController();
  anilistSearchController=controller;
  replace(target,[el("p","muted-copy","AniListから作品を検索しています…")]);
  const query=`query ($search: String) {
    Page(page: 1, perPage: 8) {
      media(type: ANIME, search: $search, isAdult: false, sort: SEARCH_MATCH) {
        id
        title { romaji english native }
        synonyms
        coverImage { extraLarge large }
        seasonYear
        format
        episodes
        siteUrl
      }
    }
  }`;
  try {
    const response=await fetch("https://graphql.anilist.co",{
      method:"POST",
      headers:{"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({query,variables:{search:term}}),
      signal:controller.signal
    });
    if(!response.ok)throw new Error("AniList API returned "+response.status);
    const payload=await response.json();
    if(payload.errors?.length)throw new Error(payload.errors[0].message || "AniList query failed");
    const media=payload.data?.Page?.media || [];
    if(controller.signal.aborted)return;
    const keys=media.map(item=>"anilist:"+item.id);
    let localByKey={};
    if(keys.length){
      const {data,error}=await supabase.from("anime_works")
        .select("id,title_ja,title_en,release_year,format,episode_count,image_url,image_rights_status,catalog_key")
        .eq("is_active",true).in("catalog_key",keys);
      if(!error)localByKey=Object.fromEntries((data||[]).map(item=>[item.catalog_key,item]));
    }
    const section=el("section","anilist-results-section");
    section.append(el("div","anilist-results-heading","AniListから見つかった作品"));
    if(!media.length){
      section.append(el("p","muted-copy","AniListでも該当作品が見つかりませんでした。"));
    }else{
      const list=el("div","anilist-results-list");
      media.forEach(item=>{
        const card=el("article","anilist-result-card");
        const cover=item.coverImage?.extraLarge || item.coverImage?.large;
        if(cover){
          const image=document.createElement("img");
          image.src=cover;image.alt="";image.loading="lazy";image.decoding="async";
          image.referrerPolicy="no-referrer";
          card.append(image);
        }
        const copy=el("div","anilist-result-copy");
        const title=item.title?.native || item.title?.romaji || item.title?.english || "名称未設定";
        copy.append(el("strong","",title));
        const meta=[item.seasonYear,item.format,item.episodes ? item.episodes+"話" : null].filter(Boolean).join(" ・ ");
        if(meta)copy.append(el("span","",meta));
        const actions=el("div","anilist-result-actions");
        const local=localByKey["anilist:"+item.id];
        if(local){
          const open=el("button","button button-primary","作品の部屋を開く");
          open.type="button";open.addEventListener("click",()=>openWork(local));actions.append(open);
        }else{
          const add=el("button",session?.user ? "button button-primary" : "button button-secondary",session?.user ? "Animesiaに追加" : "ログインして追加");
          add.type="button";
          add.addEventListener("click",async()=>{
            if(!session?.user){navigate("profile");showToast("作品の追加にはログインが必要です。");return;}
            add.disabled=true;
            add.textContent="追加しています…";
            const imported=await importAniListWork(item.id,add);
            if(imported){
              const open=el("button","button button-primary","作品の部屋を開く");
              open.type="button";
              open.addEventListener("click",()=>openWork(imported));
              add.replaceWith(open);
              actions.querySelector(".anilist-not-in-catalog")?.remove();
            }else{
              add.disabled=false;
              add.textContent="再試行";
            }
          });
          actions.append(add);
          actions.append(el("span","anilist-not-in-catalog","未登録作品"));
        }
        if(item.siteUrl){
          const external=el("a","anilist-external-link","AniListで詳細を見る");
          external.href=item.siteUrl;external.target="_blank";external.rel="noopener noreferrer";
          actions.append(external);
        }
        copy.append(actions);card.append(copy);list.append(card);
      });
      section.append(list);
    }
    section.append(el("p","anilist-attribution","作品情報・キービジュアル提供：AniList。検索時に取得し、Animesia側には検索結果を一括保存しません。"));
    if(!controller.signal.aborted)replace(target,[section]);
  }catch(error){
    if(error.name==="AbortError")return;
    console.warn("AniList search:",error);
    replace(target,[el("p","muted-copy","AniList検索に接続できませんでした。時間をおいて再試行してください。")]);
  }
}
async function openWork(work) {
  selectedWork=work;
  selectedWorkProgress=null;
  const room=document.querySelector("#work-room");
  room.hidden=false;
  const results=document.querySelector("#works-results");
  if (results) results.hidden=true;
  const anilistResults=document.querySelector("#anilist-results");
  if (anilistResults) anilistResults.hidden=true;
  const search=document.querySelector(".search-panel");
  if (search) search.hidden=true;
  room.replaceChildren(el("div","empty-strip","作品情報を読み込んでいます。"));
  await loadWorkProgress(work.id);
  await loadWorkPosts(work.id);
}
function closeWorkRoom() {
  selectedWork=null;
  const room=document.querySelector("#work-room");
  if (room) {room.hidden=true;room.replaceChildren();}
  const results=document.querySelector("#works-results");
  if (results) results.hidden=false;
  const anilistResults=document.querySelector("#anilist-results");
  if (anilistResults) anilistResults.hidden=false;
  const search=document.querySelector(".search-panel");
  if (search) search.hidden=false;
}
async function loadWorkProgress(workId) {
  selectedWorkProgress=null;
  if (session?.user) {
    const {data,error}=await supabase.from("community_work_progress")
      .select("current_episode,viewing_status,updated_at").eq("work_id",workId).maybeSingle();
    if (!error) selectedWorkProgress=data;
  }
  renderWorkRoom();
}
async function loadWorkPosts(workId) {
  const {data,error}=await supabase.from("community_posts")
    .select("id,user_id,anime_work_id,body,created_at,episode_number,anchor_seconds,spoiler_episode,post_type,image_path")
    .eq("anime_work_id",workId).order("created_at",{ascending:false}).limit(60);
  const target=document.querySelector("#work-posts");
  if (!target || !selectedWork || String(selectedWork.id)!==String(workId)) return;
  releasePostImageUrls(target);
  const sceneIndex=document.querySelector("#scene-index");
  if (error) {
    if(sceneIndex)replace(sceneIndex,[el("div","empty-strip","シーン別の会話を読み込めませんでした。")]);
    replace(target,[el("div","empty-strip","投稿を読み込めませんでした。")]);return;
  }
  if (!data?.length) {
    if(sceneIndex)replace(sceneIndex,[el("div","empty-strip","まだシーンに結び付いた投稿はありません。")]);
    replace(target,[el("div","empty-strip","この作品の投稿はまだありません。最初の感想を残せます。")]);return;
  }
  if(sceneIndex)renderSceneIndex(data,sceneIndex);
  const postsWithImages=await resolvePostImages(data);
  const [profiles,resonances]=await Promise.all([
    fetchProfiles(postsWithImages.map(p=>p.user_id)),
    fetchPostResonances(postsWithImages.map(p=>p.id))
  ]);
  if (!document.querySelector("#work-posts") || !selectedWork || String(selectedWork.id)!==String(workId)) return;
  replace(target,postsWithImages.map(post=>renderPost(post,selectedWork.title_ja,profiles[post.user_id],resonances[String(post.id)])));
}
function renderSceneIndex(posts,container) {
  const buckets=new Map();
  (posts||[]).forEach(post=>{
    if(!post.episode_number || post.anchor_seconds===null || post.anchor_seconds===undefined)return;
    const bucket=Math.floor(post.anchor_seconds/30);
    const key=post.episode_number+":"+bucket;
    if(!buckets.has(key))buckets.set(key,{episode:post.episode_number,bucket,posts:[]});
    buckets.get(key).posts.push(post);
  });
  const ranked=[...buckets.values()].sort((a,b)=>b.posts.length-a.posts.length||a.episode-b.episode||a.bucket-b.bucket).slice(0,8);
  if(!ranked.length){
    replace(container,[el("p","muted-copy","話数とシーン位置を付けた投稿が集まると、ここに会話の密度が表示されます。")]);
    return;
  }
  const list=el("div","scene-index-list");
  ranked.forEach(item=>{
    const start=item.bucket*30;
    const toTime=seconds=>Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    const button=el("button","scene-index-item");
    button.type="button";
    button.append(el("strong","", "第"+item.episode+"話"),el("span","",toTime(start)+"付近"),el("small","",item.posts.length+"件の会話"));
    button.addEventListener("click",()=>{
      const first=item.posts[0];
      const target=document.querySelector('[data-post-id="'+first.id+'"]');
      target?.scrollIntoView({behavior:"smooth",block:"center"});
      target?.classList.add("scene-index-highlight");
      window.setTimeout(()=>target?.classList.remove("scene-index-highlight"),1800);
    });
    list.append(button);
  });
  replace(container,[list]);
}
function renderWorkRoom() {
  const room=document.querySelector("#work-room");
  if (!room || !selectedWork) return;
  const header=el("div","work-room-heading");
  const back=el("button","inline-link","← 作品一覧へ");
  back.type="button"; back.addEventListener("click",closeWorkRoom);
  const title=el("h2","",selectedWork.title_ja);
  const meta=[selectedWork.release_year,selectedWork.format,selectedWork.episode_count ? selectedWork.episode_count+"話" : null].filter(Boolean).join(" ・ ");
  const headingCopy=el("div","work-room-heading-copy");
  headingCopy.append(el("p","eyebrow","作品の部屋"),title,el("p","work-room-meta",meta));
  if(selectedWork.image_url && selectedWork.image_rights_status==="approved"){
    const visual=el("div","work-key-visual");
    const image=document.createElement("img");image.src=selectedWork.image_url;image.alt=selectedWork.title_ja+"のキービジュアル";image.loading="eager";image.decoding="async";
    visual.append(image);header.append(back,visual,headingCopy);
  }else{
    header.append(back,headingCopy);
  }
  const progress=el("section","work-progress-card");
  progress.append(el("h3","","あなたの視聴位置"));
  if (!session?.user) {
    progress.append(el("p","muted-copy","ログインすると、視聴話数を保存してネタバレ範囲を制御できます。"));
    const login=el("button","button button-secondary","ログイン / 新規登録");login.type="button";login.addEventListener("click",()=>navigate("profile"));progress.append(login);
  } else {
    const form=el("form","progress-form");
    const episodeLabel=el("label","","現在見終わった話数");
    const episode=document.createElement("input");episode.type="number";episode.min="0";episode.max=String(selectedWork.episode_count || 999);episode.required=true;episode.value=String(selectedWorkProgress?.current_episode ?? 0);episodeLabel.append(episode);
    const statusLabel=el("label","","視聴状況");
    const status=document.createElement("select");
    [["watching","視聴中"],["completed","視聴完了"],["paused","一時停止"],["planned","視聴予定"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;status.append(option);});
    status.value=selectedWorkProgress?.viewing_status || "watching";statusLabel.append(status);
    const save=el("button","button button-primary","視聴位置を保存");save.type="submit";
    form.append(episodeLabel,statusLabel,save);
    form.addEventListener("submit",async(event)=>{
      event.preventDefault();
      const currentEpisode=Number(episode.value);
      if(!Number.isInteger(currentEpisode)||currentEpisode<0){showToast("話数を正しく入力してください。");return;}
      if(selectedWork.episode_count && currentEpisode>selectedWork.episode_count){showToast("作品の話数を超えています。");return;}
      save.disabled=true;
      const {error}=await supabase.from("community_work_progress").upsert({
        user_id:session.user.id,work_id:selectedWork.id,current_episode:currentEpisode,viewing_status:status.value,updated_at:new Date().toISOString()
      },{onConflict:"user_id,work_id"});
      save.disabled=false;
      if(error){showToast("視聴位置を保存できませんでした。");console.error(error);return;}
      selectedWorkProgress={current_episode:currentEpisode,viewing_status:status.value};
      showToast("視聴位置を保存しました。閲覧できる投稿が更新されます。");
      await loadWorkPosts(selectedWork.id);loadMyProgress();loadHomeFeed();
    });
    progress.append(form);
    progress.append(el("p","privacy-note","視聴位置は本人だけが閲覧できます。"));
  }
  const composer=el("section","composer-card");
  composer.append(el("h3","","この作品について投稿する"));
  if (!session?.user) {
    composer.append(el("p","muted-copy","投稿するにはログインが必要です。"));
  } else {
    const form=el("form","post-form");
    const typeLabel=el("label","","投稿の種類");
    const type=document.createElement("select");
    [["impression","感想"],["discussion","雑談"],["theory","考察"],["question","質問"]].forEach(([value,label])=>{const o=document.createElement("option");o.value=value;o.textContent=label;type.append(o);});
    typeLabel.append(type);
    const bodyLabel=el("label","","本文");
    const body=document.createElement("textarea");body.required=true;body.maxLength=2000;body.rows=4;body.placeholder="作品について感じたこと、気づいたことを書いてみましょう。";bodyLabel.append(body);
    const anchorLabel=el("label","","関連する話数（任意）");
    const anchor=document.createElement("input");anchor.type="number";anchor.min="1";anchor.max=String(selectedWork.episode_count || 999);anchor.placeholder="例：3";anchorLabel.append(anchor);
    const timestampLabel=el("label","anchor-time-field","シーン位置（任意）");
    const timestampInput=document.createElement("input");timestampInput.type="text";timestampInput.inputMode="numeric";timestampInput.placeholder="例：14:22";timestampInput.maxLength=6;timestampInput.pattern="[0-9]{1,3}:[0-5][0-9]";timestampLabel.append(timestampInput);
    const timestampHelp=el("span","image-upload-help","話数と組み合わせて、作品内の同じ瞬間に感想を集めます。");timestampLabel.append(timestampHelp);
    const spoilerRow=el("div","spoiler-row");
    const spoilerCheck=document.createElement("input");spoilerCheck.type="checkbox";spoilerCheck.id="post-spoiler-toggle";
    const spoilerText=el("label","","ネタバレを含む");spoilerText.htmlFor=spoilerCheck.id;
    spoilerRow.append(spoilerCheck,spoilerText);
    const imageField=el("label","image-upload-field","画像を添付（任意）");
    const imageInput=document.createElement("input");
    imageInput.type="file";imageInput.accept="image/jpeg,image/png,image/webp";
    const imageHelp=el("span","image-upload-help","JPEG・PNG・WebP／元画像10MBまで。投稿時に自動で縮小します。自分が撮影・制作した画像、または投稿する権利のある画像を使用してください。");
    imageField.append(imageInput,imageHelp);
    const imagePreview=el("div","image-preview");
    imagePreview.hidden=true;
    const previewImage=document.createElement("img");
    previewImage.alt="投稿画像のプレビュー";
    const removeImage=el("button","post-action","画像を外す");
    removeImage.type="button";
    let previewObjectUrl=null;
    imagePreview.append(previewImage,removeImage);
    imageInput.addEventListener("change",()=>{
      if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl=null;
      const file=imageInput.files?.[0];
      if(!file){imagePreview.hidden=true;return;}
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024){
        imageInput.value="";imagePreview.hidden=true;
        showToast("JPEG・PNG・WebP形式で、10MB以下の画像を選択してください。");
        return;
      }
      previewObjectUrl=URL.createObjectURL(file);
      previewImage.src=previewObjectUrl;
      imagePreview.hidden=false;
    });
    removeImage.addEventListener("click",()=>{
      imageInput.value="";imagePreview.hidden=true;
      if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl=null;
    });
    const spoilerLabel=el("label","spoiler-episode-field","どの話数まで見た人に公開するか");
    const spoilerEpisodeInput=document.createElement("input");spoilerEpisodeInput.type="number";spoilerEpisodeInput.min="1";spoilerEpisodeInput.max=String(selectedWork.episode_count || 999);spoilerEpisodeInput.placeholder="ネタバレの基準話数";spoilerLabel.append(spoilerEpisodeInput);
    spoilerLabel.hidden=true;
    spoilerCheck.addEventListener("change",()=>{spoilerLabel.hidden=!spoilerCheck.checked;spoilerEpisodeInput.required=spoilerCheck.checked;});
    const submit=el("button","button button-primary","投稿する");submit.type="submit";
    const hint=el("p","privacy-note","ネタバレ投稿は、設定した話数まで視聴済みの利用者にだけ表示されます。");
    form.append(typeLabel,bodyLabel,anchorLabel,timestampLabel,imageField,imagePreview,spoilerRow,spoilerLabel,submit,hint);
    form.addEventListener("submit",async(event)=>{
      event.preventDefault();
      const text=body.value.trim();
      if(!text){showToast("本文を入力してください。");return;}
      const episodeNumber=anchor.value ? Number(anchor.value) : null;
      const timestampText=timestampInput.value.trim();
      const timestampMatch=timestampText ? timestampText.match(/^([0-9]{1,3}):([0-5][0-9])$/) : null;
      const anchorSeconds=timestampText && timestampMatch ? Number(timestampMatch[1])*60+Number(timestampMatch[2]) : null;
      const spoilerEpisodeValue=spoilerCheck.checked ? Number(spoilerEpisodeInput.value) : null;
      if(episodeNumber!==null && (!Number.isInteger(episodeNumber)||episodeNumber<1)){showToast("関連する話数を確認してください。");return;}
      if(timestampText && (!timestampMatch || anchorSeconds>10800 || !episodeNumber)){showToast("シーン位置は話数を指定したうえで、14:22の形式で入力してください。");return;}
      if(spoilerCheck.checked && (!Number.isInteger(spoilerEpisodeValue)||spoilerEpisodeValue<1)){showToast("ネタバレの基準話数を入力してください。");return;}
      if(selectedWork.episode_count && ((episodeNumber && episodeNumber>selectedWork.episode_count)||(spoilerEpisodeValue && spoilerEpisodeValue>selectedWork.episode_count))){showToast("作品の話数を超えています。");return;}
      const imageFile=imageInput.files?.[0] || null;
      submit.disabled=true;
      const {data:createdPost,error}=await supabase.from("community_posts").insert({
        user_id:session.user.id,anime_work_id:selectedWork.id,body:text,post_type:type.value,
        episode_number:episodeNumber,anchor_seconds:anchorSeconds,spoiler_episode:spoilerEpisodeValue
      }).select("id").single();
      if(error){
        submit.disabled=false;showToast("投稿できませんでした。");console.error(error);return;
      }
      if(imageFile){
        try {
          const prepared=await preparePostImage(imageFile);
          if(prepared.blob.size>5*1024*1024) throw new Error("圧縮後の画像が5MBを超えています。別の画像を選択してください。");
          const path=createdPost.id+"/"+session.user.id+"/"+crypto.randomUUID()+"."+prepared.extension;
          const {error:uploadError}=await supabase.storage.from("post-images").upload(path,prepared.blob,{
            contentType:prepared.contentType,cacheControl:"3600",upsert:false
          });
          if(uploadError) throw uploadError;
          const {error:updateError}=await supabase.from("community_posts").update({image_path:path})
            .eq("id",createdPost.id).eq("user_id",session.user.id);
          if(updateError){
            await supabase.storage.from("post-images").remove([path]);
            throw updateError;
          }
        } catch(uploadError) {
          await supabase.from("community_posts").update({deleted_at:new Date().toISOString()})
            .eq("id",createdPost.id).eq("user_id",session.user.id);
          submit.disabled=false;
          imageInput.value="";imagePreview.hidden=true;
          if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
          previewObjectUrl=null;
          showToast("画像を添付できませんでした。投稿は公開していません。");
          console.error(uploadError);
          return;
        }
      }
      submit.disabled=false;
      body.value="";anchor.value="";timestampInput.value="";imageInput.value="";imagePreview.hidden=true;
      if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl=null;
      spoilerCheck.checked=false;spoilerLabel.hidden=true;spoilerEpisodeInput.value="";spoilerEpisodeInput.required=false;
      showToast("投稿しました。");
      await loadWorkPosts(selectedWork.id);loadHomeFeed();loadTheoryFeed();
    });
    composer.append(form);
  }
  const sceneSection=el("section","scene-index-section");
  sceneSection.append(el("div","section-heading-inline","シーンから会話を探す"));
  const sceneIndex=el("div","scene-index");sceneIndex.id="scene-index";
  sceneIndex.append(el("p","muted-copy","シーン別の会話を読み込んでいます。"));
  sceneSection.append(sceneIndex);
  const postsSection=el("section","work-posts-section");
  postsSection.append(el("div","section-heading-inline","この作品の会話"));
  const posts=el("div","post-feed");posts.id="work-posts";
  posts.append(el("div","empty-strip","投稿を読み込んでいます。"));
  postsSection.append(posts);
  room.replaceChildren(header,progress,composer,sceneSection,postsSection);
}
async function loadMyProgress() {
  const target=document.querySelector("#my-progress-list");
  if (!target) return;
  if (!session?.user) {replace(target,[]);return;}
  const {data,error}=await supabase.from("community_work_progress")
    .select("work_id,current_episode,viewing_status,updated_at").order("updated_at",{ascending:false}).limit(12);
  if(error){replace(target,[]);return;}
  if(!data?.length){replace(target,[]);return;}
  const works=await fetchWorks(data.map(item=>item.work_id));
  const wrap=el("div","progress-list-inner");
  wrap.append(el("p","eyebrow","視聴中"),el("h2","","視聴中の作品"));
  data.forEach(item=>{
    const work=works[String(item.work_id)];if(!work)return;
    const row=el("button","progress-list-item");row.type="button";
    row.append(el("strong","",work.title_ja),el("span","", "第"+item.current_episode+"話まで ・ "+({watching:"視聴中",completed:"視聴完了",paused:"一時停止",planned:"視聴予定"})[item.viewing_status]));
    row.addEventListener("click",()=>{navigate("works");openWork({id:item.work_id,title_ja:work.title_ja});});
    wrap.append(row);
  });
  replace(target,[wrap]);
}
async function loadBlockList() {
  const profileSections=document.querySelector(".profile-sections");
  if(!profileSections)return;
  let panel=document.querySelector("#block-list-panel");
  if(!panel){panel=el("section","block-list-panel");panel.id="block-list-panel";profileSections.insertAdjacentElement("afterend",panel);}
  if(!session?.user){panel.hidden=true;return;}
  panel.hidden=false;
  panel.replaceChildren(el("h2","","ブロック中のアカウント"));
  const {data,error}=await supabase.from("community_blocks").select("blocked_id").order("created_at",{ascending:false});
  if(error){panel.append(el("p","muted-copy","ブロック一覧を取得できませんでした。"));return;}
  if(!data?.length){panel.append(el("p","muted-copy","ブロック中のアカウントはありません。"));return;}
  const profiles=await fetchProfiles(data.map(row=>row.blocked_id));
  data.forEach(row=>{
    const userId=row.blocked_id;
    const item=el("div","block-list-item");
    item.append(el("span","",profiles[userId]?.display_name||profiles[userId]?.username||"ユーザー"));
    const unblock=el("button","post-action","ブロック解除");unblock.type="button";
    unblock.addEventListener("click",async()=>{
      unblock.disabled=true;
      const {error:removeError}=await supabase.from("community_blocks").delete().eq("blocked_id",userId);
      if(removeError){unblock.disabled=false;showToast("ブロックを解除できませんでした。");return;}
      showToast("ブロックを解除しました。");
      loadBlockList();loadHomeFeed();loadTheoryFeed();if(selectedWork)loadWorkPosts(selectedWork.id);
    });
    item.append(unblock);panel.append(item);
  });
}
async function refreshProfile() {
  const summary=document.querySelector("#profile-summary");
  const authPanel=document.querySelector("#auth-panel");
  const actions=document.querySelector("#profile-actions");
  const usernameField=document.querySelector("#username-field");
  if(!summary)return;
  if(!session?.user){
    summary.replaceChildren(el("div","profile-avatar","A"),Object.assign(el("div"),{innerHTML:"<h2>ゲスト</h2><p>閲覧モードで利用中です。</p>"}),el("span","guest-tag","GUEST"));
    if(authPanel)authPanel.hidden=false;if(actions)actions.hidden=true;if(usernameField)usernameField.hidden=false;
    document.querySelector("#profile-watching-count").textContent="—";
    document.querySelector("#profile-post-count").textContent="—";
    document.querySelector("#profile-theory-count").textContent="—";
    updateAccountBadge(null);
    loadBlockList();
    return;
  }
  const {data:profile,error}=await supabase.from("community_profiles")
    .select("id,username,display_name,bio").eq("id",session.user.id).maybeSingle();
  if(error)console.warn("Profile:",error.message);
  const name=profile?.display_name || profile?.username || "アニメファン";
  summary.replaceChildren(el("div","profile-avatar",name.slice(0,1)),Object.assign(el("div"),{innerHTML:"<h2></h2><p></p>"}),el("span","guest-tag","MEMBER"));
  summary.querySelector("h2").textContent=name;
  summary.querySelector("p").textContent="@"+(profile?.username || "user");
  if(authPanel)authPanel.hidden=true;if(actions)actions.hidden=false;
  updateAccountBadge(profile);
  const [progressCount,postCount,theoryCount]=await Promise.all([
    supabase.from("community_work_progress").select("work_id",{count:"exact",head:true}),
    supabase.from("community_posts").select("id",{count:"exact",head:true}).eq("user_id",session.user.id),
    supabase.from("community_posts").select("id",{count:"exact",head:true}).eq("user_id",session.user.id).eq("post_type","theory")
  ]);
  document.querySelector("#profile-watching-count").textContent=String(progressCount.count ?? 0);
  document.querySelector("#profile-post-count").textContent=String(postCount.count ?? 0);
  document.querySelector("#profile-theory-count").textContent=String(theoryCount.count ?? 0);
  loadBlockList();
}
function updateAccountBadge(profile) {
  const box=document.querySelector(".account-placeholder");
  if(!box)return;
  const name=profile?.display_name || profile?.username || "ゲスト";
  box.replaceChildren(el("span","avatar-placeholder",name.slice(0,1)),Object.assign(el("span"),{innerHTML:"<strong></strong><small></small>"}));
  box.querySelector("strong").textContent=name;
  box.querySelector("small").textContent=session?.user ? "@"+(profile?.username || "member") : "閲覧モード";
}
async function ensureProfile(user) {
  const {data:existing,error:readError}=await supabase.from("community_profiles")
    .select("id,username,display_name").eq("id",user.id).maybeSingle();
  if(readError)throw readError;
  const metadata=user.user_metadata || {};
  let username=String(metadata.username || "").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,24);
  if(username.length<3)username="user_"+user.id.replace(/-/g,"").slice(0,12);
  const displayName=String(metadata.display_name || username).slice(0,30);
  if(existing){
    if(existing.username!==username || existing.display_name!==displayName){
      const {data:updated,error:updateError}=await supabase.from("community_profiles")
        .update({username,display_name:displayName}).eq("id",user.id)
        .select("id,username,display_name").maybeSingle();
      if(!updateError && updated)return updated;
    }
    return existing;
  }
  const {data,error}=await supabase.from("community_profiles")
    .insert({id:user.id,username,display_name:displayName,bio:""}).select("id,username,display_name").single();
  if(error)throw error;
  return data;
}
async function handleAuthChange(nextSession) {
  session=nextSession;
  currentUser=nextSession?.user || null;
  if(currentUser){
    try{await ensureProfile(currentUser);}catch(error){console.error("Profile setup:",error);showToast("プロフィールを準備できませんでした。");}
  }
  updateAccountBadge(null);
  if(normalizeRoute(location.hash)==="profile")refreshProfile();
  loadHomeFeed();loadMyProgress();
  if(selectedWork){
    const work=selectedWork;
    await loadWorkProgress(work.id);
    await loadWorkPosts(work.id);
  }
}
document.querySelector("#auth-form")?.addEventListener("submit",async(event)=>{
  event.preventDefault();
  const mode=event.submitter?.dataset.authMode || "signin";
  const email=document.querySelector("#auth-email").value.trim();
  const password=document.querySelector("#auth-password").value;
  const username=document.querySelector("#auth-username").value.trim().toLowerCase();
  const submitters=[...document.querySelectorAll("#auth-form button")];
  submitters.forEach(button=>button.disabled=true);
  setAuthMessage("認証しています…");
  try{
    if(mode==="signup"){
      if(!/^[a-z0-9_]{3,24}$/.test(username))throw new Error("ユーザーIDは半角英小文字・数字・_ の3〜24文字で入力してください。");
      const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname,data:{username,display_name:username}}});
      if(error)throw error;
      if(data.session){
        await ensureProfile(data.user);
        setAuthMessage("登録しました。Animesiaを利用できます。");
      }else{
        setAuthMessage("確認メールを送信しました。メール内の案内から認証してからログインしてください。");
      }
    }else{
      const {data,error}=await supabase.auth.signInWithPassword({email,password});
      if(error)throw error;
      if(data.user)await ensureProfile(data.user);
      setAuthMessage("ログインしました。");
      showToast("ログインしました。");
    }
    await refreshProfile();loadHomeFeed();loadMyProgress();
  }catch(error){
    setAuthMessage(error.message || "認証に失敗しました。入力内容を確認してください。",true);
  }finally{submitters.forEach(button=>button.disabled=false);}
});
document.querySelector("#signout-button")?.addEventListener("click",async()=>{
  const {error}=await supabase.auth.signOut();
  if(error){showToast("ログアウトできませんでした。");return;}
  session=null;currentUser=null;selectedWorkProgress=null;
  await refreshProfile();loadHomeFeed();loadMyProgress();
  if(selectedWork){renderWorkRoom();loadWorkPosts(selectedWork.id);}
  showToast("ログアウトしました。");
});

const workSearch=document.querySelector("#work-search");
workSearch?.addEventListener("input",()=>{
  window.clearTimeout(workSearchTimer);
  workSearchTimer=window.setTimeout(()=>loadWorks(workSearch.value),220);
});
const discoverSearch=document.querySelector("#discover-search");
async function runDiscovery(query) {
  const target=document.querySelector("#discover-results");
  if(!target)return;
  const term=query.trim();
  if(!term){replace(target,[]);return;}
  const [workResult,postResult]=await Promise.all([
    supabase.from("anime_works").select("id,title_ja,release_year,format,image_url,image_rights_status").eq("is_active",true).ilike("title_ja","%"+term+"%").limit(12),
    supabase.from("community_posts").select("id,user_id,anime_work_id,body,created_at,episode_number,anchor_seconds,spoiler_episode,post_type,image_path").ilike("body","%"+term+"%").order("created_at",{ascending:false}).limit(12)
  ]);
  const wrap=el("div","discovery-results-wrap");
  wrap.append(el("h2","","作品"));
  (workResult.data||[]).forEach(work=>{
    const button=el("button","work-result");button.type="button";
    if(work.image_url && work.image_rights_status==="approved"){
      const visual=el("span","work-result-visual");const image=document.createElement("img");image.src=work.image_url;image.alt="";image.loading="lazy";image.decoding="async";visual.append(image);button.append(visual);
    }
    const copy=el("span","work-result-copy");
    copy.append(el("strong","work-result-title",work.title_ja),el("span","work-result-meta",[work.release_year,work.format].filter(Boolean).join(" ・ ")||"作品の部屋を開く"));
    button.append(copy);
    button.addEventListener("click",()=>{navigate("works");openWork(work);});
    wrap.append(button);
  });
  wrap.append(el("h2","","投稿"));
  if(postResult.data?.length){
    const postsWithImages=await resolvePostImages(postResult.data);
    const [profiles,works,resonances]=await Promise.all([
      fetchProfiles(postsWithImages.map(p=>p.user_id)),
      fetchWorks(postsWithImages.map(p=>p.anime_work_id)),
      fetchPostResonances(postsWithImages.map(p=>p.id))
    ]);
    postsWithImages.forEach(post=>wrap.append(renderPost(post,works[String(post.anime_work_id)]?.title_ja,profiles[post.user_id],resonances[String(post.id)])));
  }else{wrap.append(el("p","muted-copy","閲覧できる投稿は見つかりませんでした。"));}
  replace(target,[wrap]);
}
document.querySelector("#discover-submit")?.addEventListener("click",()=>runDiscovery(discoverSearch?.value||""));
discoverSearch?.addEventListener("keydown",(event)=>{if(event.key==="Enter")runDiscovery(discoverSearch.value);});
discoverSearch?.addEventListener("input",()=>{
  window.clearTimeout(discoverySearchTimer);
  discoverySearchTimer=window.setTimeout(()=>{if(discoverSearch.value.trim())runDiscovery(discoverSearch.value);},350);
});
document.addEventListener("keydown",(event)=>{
  const target=event.target;
  const typing=target instanceof HTMLElement&&(target.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(target.tagName));
  if(event.key==="/"&&!typing){event.preventDefault();navigate("discover");window.setTimeout(()=>discoverSearch?.focus(),0);}
  if(event.key==="Escape"&&target instanceof HTMLInputElement&&target.type==="search"){target.value="";target.blur();}
});

supabase.auth.getSession().then(({data})=>handleAuthChange(data.session)).catch(error=>{console.error(error);showToast("接続を確認できませんでした。");});
supabase.auth.onAuthStateChange((_event,nextSession)=>{window.setTimeout(()=>handleAuthChange(nextSession),0);});
renderRoute(location.hash);
