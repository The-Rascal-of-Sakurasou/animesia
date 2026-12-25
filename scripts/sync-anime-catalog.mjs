import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const apiKey = secretKey || serviceRoleKey;
const maxRecords = Math.min(10000, Math.max(1, Number(process.env.MAX_RECORDS || 10000)));
if (!supabaseUrl || !apiKey) {
  throw new Error("SUPABASE_URL and either SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY must be configured in GitHub Actions secrets.");
}

const apiHeaders = {
  apikey: apiKey,
  "Content-Type": "application/json",
  Accept: "application/json",
};
// Modern sb_secret_* keys are not JWTs; only send them in the apikey header.
// Legacy service_role keys are JWTs and also require the Authorization header.
if (!secretKey) apiHeaders.Authorization = `Bearer ${serviceRoleKey}`;
const releaseResponse = await fetch("https://api.github.com/repos/ipkpjersi/anime-offline-database/releases/latest", {
  headers: { Accept: "application/vnd.github+json", "User-Agent": "Animesia-Catalog-Sync" },
});
if (!releaseResponse.ok) throw new Error(`Dataset release lookup failed: HTTP ${releaseResponse.status}`);
const release = await releaseResponse.json();
const asset = release.assets?.find((item) => item.name === "anime-offline-database-minified.json");
if (!asset?.browser_download_url) throw new Error("Latest dataset JSON asset was not found.");
const datasetResponse = await fetch(asset.browser_download_url, { headers: { "User-Agent": "Animesia-Catalog-Sync" } });
if (!datasetResponse.ok) throw new Error(`Dataset download failed: HTTP ${datasetResponse.status}`);
const dataset = await datasetResponse.json();
if (!Array.isArray(dataset.data) || !String(dataset.license?.name || "").includes("Open Database License (ODbL) v1.0")) {
  throw new Error("Unexpected dataset structure or license. Import stopped.");
}
if (!String(dataset.license?.name || "").includes("Database Contents License (DbCL) v1.0")) {
  throw new Error("Expected DbCL terms were not present. Import stopped.");
}

const adultPattern = /hentai|pornograph|erotic|adult|18[+]|nsfw|explicit sex/i;
const japanesePattern = /[ぁ-んァ-ヶ一-龠々ー]/;
const genreMap = new Map([
  ["action","アクション"],["adventure","冒険"],["comedy","コメディ"],["drama","ドラマ"],
  ["fantasy","ファンタジー"],["horror","ホラー"],["mahou shoujo","魔法少女"],["magical girl","魔法少女"],
  ["mecha","メカ・ロボット"],["music","音楽"],["mystery","ミステリー"],["psychological","心理劇"],
  ["romance","恋愛"],["sci-fi","SF"],["science fiction","SF"],["slice of life","日常"],
  ["sports","スポーツ"],["supernatural","超常"],["thriller","サスペンス"],["suspense","サスペンス"],
]);
const providerPriority = ["myanimelist.net","kitsu.app","anidb.net","anime-planet.com","anisearch.com","simkl.com","animenewsnetwork.com","animecountdown.com","livechart.me","themoviedb.org","thetvdb.com"];
const normalize = (value) => String(value || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
const safeUrl = (value) => { try { const u = new URL(value); return ["http:","https:"].includes(u.protocol) ? u.href : null; } catch { return null; } };
function sourceKey(url) {
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace(/^www[.]/, "");
  const parts = u.pathname.split("/").filter(Boolean).map(x => x.toLowerCase());
  let path = u.pathname.replace(/\/+$/, "").toLowerCase();
  if (["myanimelist.net","kitsu.app","anidb.net","anisearch.com"].includes(host) && parts.length >= 2) path = `/${parts[0]}/${parts[1]}`;
  return `${host}:${path}`;
}
function getPrimarySource(sources) {
  const all = (sources || []).map(safeUrl).filter(Boolean);
  if (all.some((u) => new URL(u).hostname.toLowerCase().replace(/^www[.]/, "").endsWith("anilist.co"))) return { urls: [], primary: null };
  const valid = all;
  valid.sort((a,b) => {
    const ah = new URL(a).hostname.replace(/^www[.]/,""), bh = new URL(b).hostname.replace(/^www[.]/,"");
    const ai = providerPriority.indexOf(ah), bi = providerPriority.indexOf(bh);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.localeCompare(b);
  });
  return { urls: valid, primary: valid[0] || null };
}
function mapRecord(item, updatedAt) {
  const { urls, primary } = getPrimarySource(item.sources);
  if (!primary) return null;
  const tags = (item.tags || []).map(x => String(x).trim()).filter(Boolean);
  if (tags.some(tag => adultPattern.test(tag))) return null;
  const synonyms = [...new Set((item.synonyms || []).map(x => String(x).trim()).filter(Boolean))];
  const title = String(item.title || "").trim();
  const ja = [title, ...synonyms].find(x => japanesePattern.test(x)) || title;
  const en = [title, ...synonyms].find(x => /[a-z]/i.test(x) && !japanesePattern.test(x)) || null;
  const formatMap = { TV:"TV", MOVIE:"映画", OVA:"OVA", ONA:"ONA", SPECIAL:"スペシャル", UNKNOWN:"その他" };
  const genres = [...new Set(tags.map(tag => genreMap.get(tag.toLowerCase())).filter(Boolean))];
  const year = Number(item.animeSeason?.year) || null;
  const type = String(item.type || "UNKNOWN");
  const key = sourceKey(primary);
  const stableKey = key || "aod:" + createHash("sha256").update([normalize(title),year,type].join("|")).digest("hex");
  return {
    catalog_key: stableKey,
    title_ja: ja,
    title_en: en,
    title_original: title,
    synonyms,
    source_tags: tags,
    source_urls: urls,
    release_year: year && year >= 1900 && year <= 2200 ? year : null,
    format: formatMap[type] || "その他",
    genre: genres[0] || "その他",
    genres,
    studios: [...new Set((item.studios || []).map(x => String(x).trim()).filter(Boolean))],
    producers: [...new Set((item.producers || []).map(x => String(x).trim()).filter(Boolean))],
    episode_count: Number.isInteger(item.episodes) && item.episodes >= 0 ? item.episodes : null,
    distribution_status: String(item.status || "UNKNOWN"),
    season: String(item.animeSeason?.season || "UNDEFINED"),
    duration_seconds: Number.isInteger(item.duration?.value) ? item.duration.value : null,
    aggregated_score: Number.isFinite(item.score?.arithmeticMean) ? item.score.arithmeticMean : null,
    image_candidate_url: safeUrl(item.picture),
    metadata_source: "anime-offline-database",
    source_dataset: `ipkpjersi/anime-offline-database@${release.tag_name}`,
    source_license: "ODbL-1.0 + DbCL-1.0",
    source_updated_at: updatedAt || null,
    is_active: true,
    rarity: "pending",
    genre_review_status: "pending",
    rarity_review_status: "pending",
  };
}
const records = dataset.data.map(item => mapRecord(item, dataset.lastUpdate)).filter(Boolean);
records.sort((a,b) => normalize(a.title_ja).localeCompare(normalize(b.title_ja)) || (a.release_year || 0) - (b.release_year || 0));
const existing = [];
let existingOffset = 0;
const existingPageSize = 1000;
while (true) {
  const existingResponse = await fetch(
    `${supabaseUrl}/rest/v1/anime_works?select=title_ja,title_en,synonyms,release_year,format&order=id.asc`,
    { headers: { ...apiHeaders, "Range-Unit": "items", Range: `${existingOffset}-${existingOffset + existingPageSize - 1}` } },
  );
  if (!existingResponse.ok) throw new Error(`Existing catalog lookup failed: HTTP ${existingResponse.status}`);
  const page = await existingResponse.json();
  if (!Array.isArray(page)) throw new Error("Existing catalog response was not an array.");
  existing.push(...page);
  existingOffset += page.length;
  if (page.length < existingPageSize) break;
}
const existingKeys = new Set(existing.flatMap(row => [row.title_ja,row.title_en,...(row.synonyms || [])].filter(Boolean).map(title => [normalize(title),row.release_year || "",row.format || ""].join("|"))));
const chosen = [];
const seen = new Set();
for (const row of records) {
  if (chosen.length >= maxRecords) break;
  const keys = [row.title_ja,row.title_original,...row.synonyms].map(t => [normalize(t),row.release_year || "",row.format || ""].join("|"));
  if (keys.some(k => existingKeys.has(k)) || seen.has(row.catalog_key)) continue;
  seen.add(row.catalog_key);
  chosen.push(row);
}
let upserted = 0;
for (let i=0; i<chosen.length; i+=100) {
  const batch = chosen.slice(i,i+100);
  const response = await fetch(`${supabaseUrl}/rest/v1/anime_works?on_conflict=catalog_key`, {
    method: "POST",
    headers: { ...apiHeaders, Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(batch),
  });
  if (!response.ok) throw new Error(`Catalog upsert failed at batch ${Math.floor(i/100)+1}: HTTP ${response.status} ${(await response.text()).slice(0,500)}`);
  const inserted = await response.json();
  upserted += Array.isArray(inserted) ? inserted.length : 0;
}
const summary = {
  datasetRelease: release.tag_name,
  datasetLastUpdated: dataset.lastUpdate,
  datasetRows: dataset.data.length,
  excludedRowsWithAniListSourcesAdultTagsOrNoProviderSources: dataset.data.length - records.length,
  eligibleRowsWithoutAniListSource: records.length,
  insertedOrUpdated: upserted,
  maxRecords,
  imageCandidatesStored: chosen.filter(row => row.image_candidate_url).length,
  imageUrlsApproved: 0,
  note: "Picture URLs are stored as unverified candidates only. They are not rendered until image rights are confirmed.",
};
console.log(JSON.stringify(summary, null, 2));
await writeFile("catalog-sync-summary.json", JSON.stringify(summary, null, 2));
