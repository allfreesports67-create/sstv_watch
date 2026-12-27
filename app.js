"use strict";
const app = document.getElementById("app");
let matches = [];
let channels = [];
let channelLoadError = null;
let slide = 0;
const MAX_HERO_SLIDES = 10;
const HERO_INTERVAL = 6000;

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const watchPath = (m) => `https://sstv-watch.sstv1.workers.dev/watch/${encodeURIComponent(m.url || eventSlug(m.eventName))}/`;

function imageMarkup(url, alt, className = "") {
  const safe = safeUrl(url);
  return safe
    ? `<img class="${className}" src="${esc(safe)}" alt="${esc(alt)}" loading="lazy" onerror="this.remove()">`
    : "";
}

function matchArt(match) {
  const logos = (match.logos || [])
    .map((url) => imageMarkup(url, "", "team-logo"))
    .join("");
  const image = imageMarkup(match.image, "", "match-image");
  return `<div class="art">${image || logos || `<span class="art-fallback">${esc(match.category)}</span>`}<span class="play" aria-hidden="true">▶</span></div>`;
}

function matchCard(match, isLinked = false) {
  const label = match.status === "LIVE" ? "Live" : "Upcoming";
  const metadata = match.status === "LIVE"
    ? esc(match.category)
    : `${esc(match.category)} <span aria-hidden="true">/</span> ${label}`;
  const content = `${matchArt(match)}<h3>${esc(match.title)}</h3><p>${metadata}</p>`;
  return isLinked
    ? `<a class="card" href="${watchPath(match)}" aria-label="Watch ${esc(match.title)}">${content}</a>`
    : `<article class="card">${content}</article>`;
}

function heroDestination(item) {
  return { href: watchPath(item), external: false };
}

function heroSlides() {
  const candidates = [
    ...matches.filter((item) => item.status === "LIVE"),
    ...matches.filter((item) => item.status !== "LIVE"),
  ];
  const seen = new Set();
  return candidates
    .filter((item) => {
      const keys = [
        item.id && `id:${item.id}`,
        item.title && `title:${item.title.trim().toLowerCase()}`,
      ].filter(Boolean);
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    })
    .slice(0, MAX_HERO_SLIDES);
}

function renderHero() {
  const slides = heroSlides();
  if (!slides.length)
    return '<section id="hero" class="hero-empty" aria-label="Featured">Featured sports</section>';
  slide = (slide + slides.length) % slides.length;
  const item = slides[slide];
  const destination = heroDestination(item);
  const linkAttrs = destination.external
    ? ' target="_blank" rel="noopener noreferrer"'
    : "";
  const image = item.image
    ? imageMarkup(item.image, item.title, "hero-image")
    : `<div class="hero-team-art">${(item.logos || [])
        .map((url) => imageMarkup(url, "", "team-logo"))
        .join("") || `<span class="art-fallback">${esc(item.category)}</span>`}</div>`;
  const count = String(slide + 1).padStart(2, "0");
  const total = String(slides.length).padStart(2, "0");
  const action = destination.href
    ? `<a class="btn" href="${esc(destination.href)}"${linkAttrs}>Watch Now <span aria-hidden="true">↗</span></a>`
    : '<span class="muted">Event page unavailable</span>';

  return `<section id="hero" class="hero-wrap" aria-label="Featured sports" aria-live="off">
    <div class="hero-copy"><span class="eyebrow">${esc(item.status || "Featured")}</span><h1>${esc(item.title)}</h1>
      <p class="muted">${esc(item.description)}</p>${action}</div>
    ${destination.href ? `<a class="hero-art" href="${esc(destination.href)}"${linkAttrs} aria-label="Open ${esc(item.title)}">${image}<span class="play" aria-hidden="true">▶</span></a>` : `<div class="hero-art">${image}</div>`}
    <span class="hero-count" aria-label="Slide ${slide + 1} of ${slides.length}"><strong>${count}</strong><span> / ${total}</span></span>
    <div class="controls" role="group" aria-label="Featured event slides">
      <button class="slide-arrow" type="button" data-slide="${slide - 1}" aria-label="Previous live event">‹</button>
      <div class="slide-dots">${slides.map((_, index) => `<button class="slide-dot" type="button" data-slide="${index}" aria-label="Show slide ${index + 1}" aria-current="${index === slide}"></button>`).join("")}</div>
      <button class="slide-arrow" type="button" data-slide="${slide + 1}" aria-label="Next live event">›</button>
    </div>
  </section>`;
}

function updateHero() {
  const currentHero = document.getElementById("hero");
  if (currentHero) currentHero.outerHTML = renderHero();
}

function renderChannels() {
  const content = channelLoadError
    ? '<p class="state">Could not load 24/7 channels.</p>'
    : channels.length
      ? `<div class="channel-slider">
          <div class="channel-track" id="channel-track" tabindex="0" aria-label="24/7 channels">
            ${channels.map((channel) => {
              const content = `<div class="channel-art">${channel.logo ? imageMarkup(channel.logo, channel.name, "channel-logo") : `<span class="channel-fallback">${esc(channel.name.charAt(0))}</span>`}</div>
                <h3>${esc(channel.name)}</h3><p>Live TV</p>`;
              return channel.url
                ? `<a class="channel-card" href="/watch/${encodeURIComponent(channel.url)}" aria-label="Watch ${esc(channel.name)}">${content}</a>`
                : `<article class="channel-card">${content}</article>`;
            }).join("")}
          </div>
        </div>`
      : '<p class="state">Loading 24/7 channels...</p>';
  return `<section class="content-section channel-section"><div class="section-heading"><h2>24/7 Channels <button class="channel-next" type="button" data-channel-next aria-label="Next channels">›</button></h2>${channels.length ? '<button class="channel-view-all" type="button" data-channel-expand aria-expanded="false">View All</button>' : ""}</div>${content}</section>`;
}

function renderHome() {
  const live = heroSlides();
  const groupedMatches = matches.filter(
    (match) => match.status === "LIVE" || match.status === "Upcomming",
  );
  const groups = new Map();
  groupedMatches.forEach((match) => {
    const category = match.category || "Others";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(match);
  });
  const categorySections = Array.from(groups, ([category, items]) => {
    const isLinked = ["american football", "basketball"].includes(category.trim().toLowerCase());
    return `<section class="content-section"><div class="section-heading"><span class="eyebrow"></span><h2>${esc(category)}</h2></div><div class="grid">${items.map(match => matchCard(match, isLinked)).join("")}</div></section>`;
  });

  app.innerHTML = `${renderHero()}
    <section id="live" class="content-section"><div class="section-heading"><h2>Live matches</h2></div>
      ${live.length ? `<div class="grid live-grid">${live.map(match => matchCard(match, true)).join("")}</div>` : '<p class="state">No live matches right now.</p>'}</section>
    <div id="categories">${categorySections.join("")}
      ${groupedMatches.length ? "" : '<p class="state">No live or upcoming matches are listed.</p>'}</div>
    ${renderChannels()}`;
}

function route() {
  renderHome();
  const section = location.hash && document.querySelector(location.hash);
  if (section) requestAnimationFrame(() => section.scrollIntoView());
}

async function load() {
  const isInitialLoad = matches.length === 0;
  if (isInitialLoad) {
    app.setAttribute("aria-busy", "true");
    app.innerHTML = '<p class="state">Loading matches...</p>';
  }
  try {
    const [matchResult, channelResult] = await Promise.allSettled([loadMatchData(), loadChannelData()]);
    if (matchResult.status === "rejected") throw matchResult.reason;
    matches = matchResult.value;
    if (channelResult.status === "fulfilled") {
      channels = channelResult.value;
      channelLoadError = null;
    } else {
      channels = [];
      channelLoadError = channelResult.reason;
      console.error(channelLoadError);
    }
    app.setAttribute("aria-busy", "false");
    route();
  } catch (err) {
    console.error(err);
    app.setAttribute("aria-busy", "false");
    app.innerHTML =
      '<div class="state"><p>Could not load match data.</p><button type="button" data-retry>Retry</button></div>';
  }
}

document.addEventListener("click", (event) => {
  const channelNext = event.target.closest("[data-channel-next]");
  if (channelNext) {
    const track = document.getElementById("channel-track");
    if (track && !track.classList.contains("is-expanded")) {
      const maxScroll = track.scrollWidth - track.clientWidth;
      const left = track.scrollLeft >= maxScroll - 4 ? 0 : track.scrollLeft + track.clientWidth * 0.8;
      track.scrollTo({
        left,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
  }
  const channelExpand = event.target.closest("[data-channel-expand]");
  if (channelExpand) {
    const track = document.getElementById("channel-track");
    if (track) {
      const expanded = channelExpand.getAttribute("aria-expanded") !== "true";
      channelExpand.setAttribute("aria-expanded", String(expanded));
      channelExpand.textContent = expanded ? "Show Less" : "View All";
      track.classList.toggle("is-expanded", expanded);
      document.querySelector("[data-channel-next]").hidden = expanded;
    }
  }
  const control = event.target.closest("[data-slide]");
  if (control) {
    const count = heroSlides().length;
    if (count) {
      slide = (Number(control.dataset.slide) + count) % count;
      updateHero();
    }
  }
  if (event.target.closest("[data-retry]")) load();
});

setInterval(() => {
  const hero = document.getElementById("hero");
  if (
    !hero ||
    heroSlides().length < 2 ||
    document.hidden ||
    hero.matches(":hover, :focus-within")
  )
    return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  slide = (slide + 1) % heroSlides().length;
  updateHero();
}, HERO_INTERVAL);

addEventListener("popstate", route);
addEventListener("hashchange", route);
load();
setInterval(load, 60000);
