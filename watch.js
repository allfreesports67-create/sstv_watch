'use strict';

const app = document.getElementById('watch-app');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const safeUrl = value => /^https?:\/\//i.test(value || '') ? value : '';
const safeStreamUrl = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
};
const sourceSlug = name => String(name ?? '').trim().replace(/\s+/g, '-');
const streamPath = (match, source) => `/watch/${encodeURIComponent(match.url || eventSlug(match.eventName))}/${encodeURIComponent(sourceSlug(source?.name))}`;

function liveMatchCard(match) {
  const logos = (match.logos || []).map(url => safeUrl(url)).filter(Boolean).slice(0, 2);
  const art = logos.length
    ? logos.map(url => `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">`).join('')
    : `<span>${esc(match.category || 'Sports')}</span>`;
  return `<a class="live-match" href="${streamPath(match, match.streamSources?.[0] || match.dashSources?.[0])}">
    <span class="live-match-art">${art}</span>
    <span class="live-match-info"><span class="live-badge">LIVE NOW</span><strong>${esc(match.title)}</strong><small>${esc(match.category || 'Sports')}</small></span>
  </a>`;
}

function posterArtwork(match) {
  const image = safeUrl(match.image);
  if (image) return `<img class="match-poster-image" src="${esc(image)}" alt="" onerror="this.remove()">`;
  const logos = (match.logos || []).map(url => safeUrl(url)).filter(Boolean).slice(0, 3);
  return `<div class="match-poster-logos">${logos.map((url, index) => `<img class="poster-logo poster-logo-${index + 1}" src="${esc(url)}" alt="" onerror="this.remove()">`).join('')}</div>`;
}

function renderMatch(match, matches, selectedSource) {
  const directSources = Array.isArray(match.streamSources) ? match.streamSources : [];
  const sources = directSources.length ? directSources : Array.isArray(match.dashSources) ? match.dashSources : [];
  const sourceNames = [...new Set([
    ...(Array.isArray(match.streams) ? match.streams : []),
    ...sources.map(source => source.name),
  ].filter(Boolean))];
  const liveMatches = matches.filter(item => item.status === 'LIVE' && item.id !== match.id);
  const firstSource = sources[0];
  const watchNowHref = firstSource ? streamPath(match, firstSource) : '#match-sources';
  const playerUrl = selectedSource ? safeStreamUrl(selectedSource.url) : '';
  const sourcesSection = `<section class="match-sources" id="match-sources" aria-labelledby="sources-heading"><div class="sources-heading"><h2 id="sources-heading">Match Sources <span aria-hidden="true">›</span></h2><span>${sourceNames.length} ${sourceNames.length === 1 ? 'source' : 'sources'}</span></div>
      ${sourceNames.length
        ? `<div class="source-pills">${sourceNames.map(name => {
            const source = sources.find(item => item.name === name);
            return source
              ? `<a class="source-pill" href="${streamPath(match, source)}"${selectedSource?.name === name ? ' aria-current="true"' : ''}><span aria-hidden="true"></span>${esc(name)}</a>`
              : `<span class="source-pill"><span aria-hidden="true"></span>${esc(name)}</span>`;
          }).join('')}</div>`
        : '<p class="muted">No live sources are listed for this match.</p>'}
    </section>`;

  if (playerUrl) {
    const logo = safeUrl(match.image) || safeUrl(match.logos?.[0]);
    app.innerHTML = `<section class="player-section selected-stream" aria-label="${esc(match.title)} live stream"><div class="player-frame"><iframe src="${esc(playerUrl)}" title="${esc(match.title)} live stream" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe></div></section>
      <section class="selected-match-summary" aria-label="Match details">${logo ? `<img src="${esc(logo)}" alt="" onerror="this.remove()">` : ''}<div><h1>${esc(match.title)}</h1><p><span>${esc(match.category || 'Sports')}</span><span>${esc(match.status === 'LIVE' ? 'LIVE NOW' : match.status || 'UPCOMING')}</span></p></div></section>
      ${sourcesSection}`;
    return;
  }

  app.innerHTML = `<section class="match-hero" aria-label="${esc(match.title)}">
      <div class="match-poster" aria-hidden="true">${posterArtwork(match)}<div class="match-poster-shade"></div></div>
      <div class="match-hero-copy"><div class="match-meta"><span class="match-status">${esc(match.status === 'LIVE' ? 'LIVE NOW' : match.status || 'UPCOMING')}</span><span class="match-category">${esc(match.category || 'Sports')}</span></div>
        <h1>${esc(match.title)}</h1><p>${esc(match.description || '')}</p>
        <a class="watch-now" href="${watchNowHref}"><span aria-hidden="true">▶</span> Watch Now</a>
      </div>
    </section>
    ${sourcesSection}
    ${playerUrl ? `<section class="player-section" aria-label="Live stream"><div class="player-frame"><iframe src="${esc(playerUrl)}" title="${esc(match.title)} live stream" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe></div></section>` : ''}
    <section class="live-now-section" aria-labelledby="live-now-heading"><div class="live-now-heading"><span class="live-badge">LIVE NOW</span><h2 id="live-now-heading">Live matches</h2></div>
      ${liveMatches.length ? `<div class="live-now-grid">${liveMatches.map(liveMatchCard).join('')}</div>` : '<p class="muted">There are no other live matches right now.</p>'}
    </section>`;

}

function renderChannel(channel, selectedSource) {
  const logo = safeUrl(channel.logo);
  const streams = [...new Set(Array.isArray(channel.streams) ? channel.streams : [])];
  const sources = Array.isArray(channel.streamSources) ? channel.streamSources : [];
  const playerUrl = selectedSource ? safeStreamUrl(selectedSource.url) : '';
  const sourcesSection = `<section class="match-sources" aria-labelledby="channel-sources-heading"><div class="sources-heading"><h2 id="channel-sources-heading">Available Streams <span aria-hidden="true">›</span></h2><span>${streams.length} ${streams.length === 1 ? 'source' : 'sources'}</span></div>
      ${streams.length
        ? `<div class="source-pills">${streams.map(name => {
            const source = sources.find(item => item.name === name);
            return source
              ? `<a class="source-pill" href="${streamPath(channel, source)}"${selectedSource?.name === name ? ' aria-current="true"' : ''}><span aria-hidden="true"></span>${esc(name)}</a>`
              : `<span class="source-pill"><span aria-hidden="true"></span>${esc(name)}</span>`;
          }).join('')}</div>`
        : '<p class="muted">No streams are listed for this channel.</p>'}
    </section>`;

  if (playerUrl) {
    app.innerHTML = `<section class="player-section selected-stream" aria-label="${esc(channel.name)} live stream"><div class="player-frame"><iframe src="${esc(playerUrl)}" title="${esc(channel.name)} live stream" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe></div></section>
      <section class="selected-match-summary" aria-label="Channel details">${logo ? `<img src="${esc(logo)}" alt="" onerror="this.remove()">` : ''}<div><h1>${esc(channel.name)}</h1><p><span>24/7 Channel</span><span>LIVE TV</span></p></div></section>
      ${sourcesSection}`;
    return;
  }

  app.innerHTML = `<section class="match-hero" aria-label="${esc(channel.name)}">
      <div class="match-poster" aria-hidden="true">${logo ? `<img class="match-poster-image" src="${esc(logo)}" alt="" onerror="this.remove()">` : ''}<div class="match-poster-shade"></div></div>
      <div class="match-hero-copy"><div class="match-meta"><span class="match-category">24/7 Channel</span></div>
        <h1>${esc(channel.name)}</h1><p>Live TV</p>
      </div>
    </section>
    ${sourcesSection}`;
}

async function loadWatchPage() {
  window.scrollTo(0, 0);
  try {
    const route = location.pathname.match(/^\/watch\/([^/]+)(?:\/([^/]+))?\/?$/);
    const eventNameSlug = decodeURIComponent(route?.[1] || '');
    const streamName = decodeURIComponent(route?.[2] || '');
    if (!eventNameSlug) throw new Error('Invalid match URL');
    const matches = await loadMatchData();
    const match = matches.find(item => item.url === eventNameSlug || eventSlug(item.eventName) === eventNameSlug);
    if (match) {
      const sources = match.streamSources?.length ? match.streamSources : match.dashSources || [];
      const selectedSource = streamName ? sources.find(source => sourceSlug(source.name) === streamName) : null;
      if (streamName && !selectedSource) throw new Error('Stream not found');
      renderMatch(match, matches, selectedSource);
      document.title = `${match.title} | SSTV`;
    } else {
      const channels = await loadChannelData();
      const channel = channels.find(item => item.url === eventNameSlug);
      if (!channel) throw new Error('Channel or match not found');
      const sources = Array.isArray(channel.streamSources) ? channel.streamSources : [];
      const selectedSource = streamName
        ? sources.find(source => sourceSlug(source.name) === streamName)
        : null;
      if (streamName && !selectedSource) throw new Error('Channel stream not found');
      renderChannel(channel, selectedSource);
      document.title = `${channel.name} | SSTV`;
    }
    app.setAttribute('aria-busy', 'false');
  } catch (error) {
    app.setAttribute('aria-busy', 'false');
    app.innerHTML = `<div class="page-state"><p>${esc(error.message || 'Could not load match data.')}</p><a class="back-link" href="/">Back to matches</a><br><button class="retry" type="button">Retry</button></div>`;
  }
}

app.addEventListener('click', event => {
  if (event.target.closest('.retry')) loadWatchPage();
});

loadWatchPage();