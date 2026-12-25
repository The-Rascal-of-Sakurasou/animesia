const routeNames = ["home", "works", "discover", "theories", "profile"];
const pageTitles = {
  home: "あなたの視聴位置から、話せる場所へ。",
  works: "作品ごとに、感想と会話をひとつの場所へ。",
  discover: "感性や解釈から、新しい作品と出会う。",
  theories: "気づきや仮説を、あとから読み返せる形に。",
  profile: "あなたの視聴と興味をまとめる場所。"
};

function normalizeRoute(value) {
  const route = String(value || "").replace(/^#\/?/, "").split(/[/?]/)[0];
  return routeNames.includes(route) ? route : "home";
}

function navigate(route) {
  const next = normalizeRoute(route);
  if (location.hash !== "#" + next) {
    history.pushState(null, "", "#" + next);
  }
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
  document.title = (current === "home" ? "つづき" :
    current === "works" ? "作品の部屋" :
    current === "discover" ? "発見" :
    current === "theories" ? "考察棚" : "マイページ") + " | Animesia";
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", (event) => {
  const routeControl = event.target.closest("[data-route-button]");
  if (routeControl) {
    navigate(routeControl.dataset.routeButton);
    return;
  }
  const routeLink = event.target.closest("[data-route]");
  if (routeLink) {
    event.preventDefault();
    navigate(routeLink.dataset.route);
  }
});

window.addEventListener("hashchange", () => renderRoute(location.hash));
window.addEventListener("popstate", () => renderRoute(location.hash));

const toast = document.querySelector("#toast");
let toastTimer;
function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

const workSearch = document.querySelector("#work-search");
workSearch?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && workSearch.value.trim()) {
    showToast("作品データの接続後に検索できるようになります。");
  }
});

const discoverSearch = document.querySelector("#discover-search");
document.querySelector("#discover-submit")?.addEventListener("click", () => {
  if (discoverSearch?.value.trim()) {
    showToast("検索機能はデータ接続後に利用できます。");
  } else {
    discoverSearch?.focus();
  }
});
discoverSearch?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") document.querySelector("#discover-submit")?.click();
});

document.querySelectorAll(".filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".filter-chip").forEach((item) => {
      item.classList.toggle("is-selected", item === chip);
      item.setAttribute("aria-pressed", String(item === chip));
    });
    showToast("作品データの接続後に絞り込みが利用できます。");
  });
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const typing = target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  if (event.key === "/" && !typing) {
    event.preventDefault();
    navigate("discover");
    window.setTimeout(() => discoverSearch?.focus(), 0);
  }
  if (event.key === "Escape" && target instanceof HTMLInputElement && target.type === "search") {
    target.value = "";
    target.blur();
  }
});

renderRoute(location.hash);
