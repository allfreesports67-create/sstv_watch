const MATCHES_URL = 'https://raw.githubusercontent.com/allfreesports67-create/sports_data/main/sports-data.json';
const CHANNELS_URL = 'https://tim-streams.com/api/channels';
const WATCH_BASE_URL = 'https://sstv-watch.sstv1.workers.dev';

function eventSlug(eventName) {
  return String(eventName ?? '').trim().replace(/\s+/g, '-');
}

function watchPageUrl(item, source) {
  const itemSlug = item.url || eventSlug(item.eventName || item.name);
  const sourceSlug = source?.name ? String(source.name).trim().replace(/\s+/g, '-') : '';
  const path = `/watch/${encodeURIComponent(itemSlug)}${sourceSlug ? `/${encodeURIComponent(sourceSlug)}` : ''}`;
  return `${WATCH_BASE_URL}${path}`;
}

function primaryStreamSource(item) {
  const sources = Array.isArray(item.streamSources) && item.streamSources.length
    ? item.streamSources
    : Array.isArray(item.dashSources) ? item.dashSources : [];
  return sources[0];
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

function matchId(record) {
  return String(record.url ?? record.id ?? record.match_id ?? [record.Category, record.event_name, record.eventInfo?.startTime].filter(Boolean).join('|'));
}

function normalizeStreams(streams) {
  const protectedField = name => /url|uri|link|manifest|drm|key|token|license|header/i.test(name);
  if (Array.isArray(streams)) {
    return streams.map((stream, index) => {
      const label = typeof stream === 'string'
        ? (/^https?:\/\//i.test(stream) ? '' : stream)
        : stream && typeof stream === 'object'
          ? stream.channel_name || stream.name || stream.provider || stream.title || stream.label || ''
          : '';
      return typeof label === 'string' && label && !/^https?:\/\//i.test(label) ? label : `Source ${index + 1}`;
    });
  }
  if (streams && typeof streams === 'object') {
    return Object.keys(streams).filter(name => !protectedField(name) && !/^https?:\/\//i.test(name));
  }
  return [];
}

function normalizeStreamSources(streams) {
  const candidates = Array.isArray(streams)
    ? streams.map((stream, index) => [
        stream && typeof stream === 'object'
          ? stream.name || stream.channel_name || stream.provider || stream.title || `Source ${index + 1}`
          : `Source ${index + 1}`,
        typeof stream === 'string'
          ? stream
          : stream && typeof stream === 'object'
            ? stream.stream_url || stream.url || stream.uri || stream.manifest || ''
            : '',
      ])
    : streams && typeof streams === 'object'
      ? Object.entries(streams).map(([name, stream]) => [
          name,
          typeof stream === 'string'
            ? stream
            : stream && typeof stream === 'object'
              ? stream.stream_url || stream.url || stream.uri || stream.manifest || ''
              : '',
        ])
      : [];

  return candidates.flatMap(([name, value]) => {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return [];
    try {
      const url = new URL(value);
      if (url.username || url.password) return [];
      return [{ name: String(name), url: url.href }];
    } catch {
      return [];
    }
  });
}

function normalizeDashSources(record) {
  if (record.drm_key || record.drmKey || record.drm || record.is_free === false) return [];
  const streams = record.streams || record.stream_url;
  const toCandidate = (name, value) => [
    name,
    typeof value === 'string'
      ? value
      : value && typeof value === 'object'
        ? value.stream_url || value.url || value.uri || value.manifest || ''
        : '',
    Boolean(value && typeof value === 'object' && (value.kid || value.key || value.drm_key || value.drm)),
  ];
  const candidates = Array.isArray(streams)
    ? streams.map((stream, index) => toCandidate(
        stream && typeof stream === 'object'
          ? stream.channel_name || stream.name || stream.provider || `Source ${index + 1}`
          : `Source ${index + 1}`,
        stream,
      ))
    : streams && typeof streams === 'object'
      ? Object.entries(streams).map(([name, value]) => toCandidate(name, value))
      : [];

  return candidates.flatMap(([name, value, isProtected]) => {
    if (isProtected || typeof value !== 'string' || !/^https?:\/\//i.test(value)) return [];
    try {
      const url = new URL(value);
      if (url.username || url.password || url.search || url.hash || !/\.mpd$/i.test(url.pathname)) return [];
      return [{ name: String(name), url: url.href }];
    } catch {
      return [];
    }
  });
}

function normalizeMatch(record) {
  const details = record.eventInfo && typeof record.eventInfo === 'object' ? record.eventInfo : {};
  const category = record.category || record.sport || (typeof record.Category === 'string' && record.Category.trim() ? record.Category : 'Others / Uncategorized');
  const title = record.name || record.event_name || details.eventName || 'Untitled match';
  const logos = [details.teamAFlag, details.teamBFlag, details.event_logo].filter(value => typeof value === 'string');
  const image = [record.logo, record.cover_image, record.poster, record.image, details.cover_image, details.poster, details.image]
    .find(value => typeof value === 'string' && /^https?:\/\//i.test(value)) || '';
  const description = [details.teamA && details.teamB ? `${details.teamA} vs ${details.teamB}` : '', record.time, details.eventName, details.startTime]
    .filter(Boolean).join(' · ');
  const status = typeof record.status === 'string' && record.status
    ? record.status
    : record.is_live === true || record.live === true ? 'LIVE' : 'Upcomming';

  return {
    id: matchId(record),
    url: typeof record.url === 'string' ? record.url : '',
    eventName: String(record.name || record.event_name || details.eventName || title),
    title,
    category: String(category),
    status,
    description,
    logos,
    image,
    streams: normalizeStreams(record.streams),
    streamSources: normalizeStreamSources(record.streams),
    dashSources: normalizeDashSources(record),
  };
}

async function loadMatchData() {
  const json = await fetchJson(MATCHES_URL);
  if (!Array.isArray(json.events)) throw new Error('Match feed has no events array');
  return json.events
    .filter(record => record && typeof record === 'object')
    .map(normalizeMatch);
}

async function loadChannelData() {
  const json = await fetchJson(CHANNELS_URL);
  if (!Array.isArray(json.channels)) throw new Error('Channel feed has no channels array');
  return json.channels
    .filter(channel => channel && typeof channel === 'object' && typeof channel.name === 'string' && channel.name.trim())
    .map(channel => ({
      url: typeof channel.url === 'string' ? channel.url.trim() : '',
      name: channel.name.trim(),
      logo: typeof channel.logo === 'string' && /^https?:\/\//i.test(channel.logo) ? channel.logo : '',
      streams: normalizeStreams(channel.streams),
      streamSources: normalizeStreamSources(channel.streams),
    }));
}
