import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://njertlohdpqdskhiftkw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_fG-Rdx5V5u601L3SRwlaCQ_fFYSCzSd";
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (selector) => document.querySelector(selector);
const drawOneButton = $("#draw-one");
const drawTenButton = $("#draw-ten");
const drawMessage = $("#draw-message");
const results = $("#results");
let currentUser = null;

const rarityNames = {
  common: "コモン",
  uncommon: "アンコモン",
  rare: "レア",
  super_rare: "スーパーレア",
  ultra_rare: "ウルトラレア",
  legendary_rare: "レジェンダリーレア",
  mythic_rare: "ミシックレア"
};

function setMessage(message, type = "") {
  drawMessage.textContent = message;
  drawMessage.className = type ? `notice ${type}` : "notice";
}

async function ensureUser() {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    currentUser = user;
    return user;
  }
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) {
    throw new Error("ゲストアカウントを作成できませんでした。Supabaseの匿名ログイン設定を確認してください。");
  }
  currentUser = data.user;
  return data.user;
}

async function loadCollection() {
  if (!currentUser) return;
  const { data, error } = await supabase
    .from("user_collections")
    .select("copies, anime_works(id,title_ja,image_url,rarity)")
    .order("last_obtained_at", { ascending: false });
  if (error) return;

  const grid = $("#collection-grid");
  grid.replaceChildren();
  const items = (data ?? [])
    .filter((row) => row.anime_works)
    .sort((a, b) => a.anime_works.title_ja.localeCompare(b.anime_works.title_ja, "ja"));
  $("#collection-count").textContent = `${items.length}作品`;

  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "ガチャで作品を引くと、ここにコレクションが表示されます。";
    grid.append(empty);
    return;
  }

  for (const row of items) {
    const work = row.anime_works;
    const card = document.createElement("article");
    card.className = "collection-card";

    const image = document.createElement("div");
    image.className = "collection-image";
    if (work.image_url) {
      const img = document.createElement("img");
      img.src = work.image_url;
      img.alt = work.title_ja;
      img.loading = "lazy";
      image.replaceChildren(img);
    } else {
      image.textContent = "A";
    }

    const info = document.createElement("div");
    info.className = "collection-info";
    const title = document.createElement("p");
    title.className = "collection-title";
    title.textContent = work.title_ja;
    const meta = document.createElement("div");
    meta.className = "collection-meta";
    meta.textContent = `${rarityNames[work.rarity] ?? work.rarity} · ${row.copies}枚`;
    info.append(title, meta);
    card.append(image, info);
    grid.append(card);
  }
}

async function updateAccount() {
  const { data: { user } } = await supabase.auth.getUser();
  currentUser = user;
  $("#account-status").textContent = user ? "ゲストプレイ中" : "ゲスト";
  $("#login-button").textContent = user ? "ゲスト" : "ゲストで開始";

  if (!user) {
    $("#points-balance").textContent = "0 pt";
    return;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("points")
    .eq("id", user.id)
    .maybeSingle();
  $("#points-balance").textContent = `${profile?.points ?? 0} pt`;
  await loadCollection();
}

async function showCatalogStatus() {
  const { count, error } = await supabase
    .from("anime_works")
    .select("*", { count: "exact", head: true })
    .eq("is_active", true);

  if (error) {
    setMessage("作品データを読み込めませんでした。Supabaseの設定を確認してください。", "error");
    return;
  }
  setMessage(`現在 ${count ?? 0}作品を登録済みです。無料・回数制限なしで引けます。`, "success");
}

function renderResult(item) {
  const card = document.createElement("article");
  card.className = "result-card";

  const image = document.createElement("div");
  image.className = "result-image";
  if (item.image_url) {
    const img = document.createElement("img");
    img.src = item.image_url;
    img.alt = item.title_ja;
    img.loading = "lazy";
    image.replaceChildren(img);
  } else {
    image.textContent = "A";
  }

  const info = document.createElement("div");
  info.className = "result-info";
  const title = document.createElement("p");
  title.className = "result-title";
  title.textContent = item.title_ja;
  const meta = document.createElement("div");
  meta.className = "result-meta";
  meta.textContent = `${rarityNames[item.rarity] ?? item.rarity}${item.is_duplicate ? " · 重複" : " · NEW"}`;
  info.append(title, meta);

  if (item.is_duplicate) {
    const points = document.createElement("div");
    points.className = "result-meta";
    points.textContent = `+${item.points_awarded} pt`;
    info.append(points);
  }

  card.append(image, info);
  results.prepend(card);
}

async function draw(count) {
  drawOneButton.disabled = true;
  drawTenButton.disabled = true;
  results.replaceChildren();
  setMessage("ガチャを準備しています…");

  try {
    await ensureUser();
    const pulled = [];

    for (let i = 0; i < count; i++) {
      const { data, error } = await supabase.rpc("draw_animesia_gacha");
      if (error) throw error;

      const item = Array.isArray(data) ? data[0] : data;
      if (!item) throw new Error("ガチャ結果を取得できませんでした。");

      pulled.push(item);
      renderResult(item);
    }

    const duplicates = pulled.filter((item) => item.is_duplicate).length;
    setMessage(`${pulled.length}回引きました。重複 ${duplicates}件`, "success");
    await updateAccount();
  } catch (error) {
    setMessage(error.message || "ガチャに失敗しました。時間をおいて再度お試しください。", "error");
  } finally {
    drawOneButton.disabled = false;
    drawTenButton.disabled = false;
  }
}

drawOneButton.addEventListener("click", () => draw(1));
drawTenButton.addEventListener("click", () => draw(10));

$("#login-button").addEventListener("click", async () => {
  try {
    await ensureUser();
    await updateAccount();
    setMessage("ゲストアカウントでプレイできます。", "success");
  } catch (error) {
    setMessage(error.message, "error");
  }
});

showCatalogStatus();
updateAccount();
