/*
 * THE VISIONARY — multi-source public channel directory
 * Aggregates public M3U catalogues while preserving source attribution.
 * Does not proxy, rehost, decrypt, bypass sign-in, or defeat geo-restrictions.
 */
(() => {
  'use strict';

  const PLAYLISTS = {
    all: { label: 'All channels', file: 'index.m3u' },
    countries: { label: 'By country', file: 'index.country.m3u' },
    languages: { label: 'By language', file: 'index.language.m3u' },
    categories: { label: 'By category', file: 'index.category.m3u' }
  };

  // The first source supplies the full global country/language/category catalogues.
  // Supplemental sources are intentionally restricted to the global directory mode.
  const SOURCES = [
    {
      id: 'iptv-org', name: 'iptv-org', kind: 'catalogue',
      url: (mode) => `https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/${PLAYLISTS[mode].file}`,
      fallback: (mode) => `https://iptv-org.github.io/iptv/${PLAYLISTS[mode].file}`,
      repo: 'https://github.com/iptv-org/iptv'
    },
    {
      id: 'searlsco', name: 'Curated publisher feeds', kind: 'supplement',
      url: () => 'https://raw.githubusercontent.com/searlsco/iptv/main/channels.m3u',
      repo: 'https://github.com/searlsco/iptv'
    },
    {
      id: 'nexonic-india', name: 'India curated list', kind: 'india',
      url: () => 'https://raw.githubusercontent.com/nexonic-technologies/nexonic-iptv/main/playlists/countries/in.m3u',
      fallback: () => 'https://nexonic-technologies.github.io/nexonic-iptv/playlists/countries/in.m3u',
      repo: 'https://github.com/nexonic-technologies/nexonic-iptv'
    }
  ];

  const PAGE_SIZE = 72;
  const CACHE = new Map();
  const BLOCKED_CONTENT = /\b(adult|xxx|porn|pornography|erotic|gambling|casino|betting|sportsbook|bet365)\b/i;
  const state = {
    mode: 'all', source: 'all', group: '', search: '', page: 1,
    channels: [], visible: [], activeKey: '', activeChannel: null,
    loading: false, requestId: 0, hls: null, dash: null, retryCount: 0
  };

  const byId = (id) => document.getElementById(id);

  function createElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addResponsiveStyles() {
    if (byId('iptv-multi-source-style')) return;
    const style = createElement('style');
    style.id = 'iptv-multi-source-style';
    style.textContent = `
      .iptv-tools { grid-template-columns: minmax(135px,.7fr) minmax(190px,1.25fr) minmax(145px,.8fr) minmax(145px,.8fr) auto; }
      .iptv-source-select-wrap { min-width:0; display:grid; gap:6px; color:var(--muted-2,#8f8498); font:800 8px Manrope,system-ui,sans-serif; letter-spacing:.13em; }
      .iptv-source-select-wrap select,.iptv-player-source-select { width:100%; min-width:0; min-height:42px; padding:9px 11px; color:#f4edf6; border:1px solid rgba(255,255,255,.1); border-radius:9px; outline:none; background:#120d19; font:500 11px "DM Sans",system-ui,sans-serif; letter-spacing:0; }
      .iptv-feed-badge { display:inline-flex; align-items:center; gap:4px; color:#cdb58f; font-size:8px; white-space:nowrap; }
      .iptv-channel-copy small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .iptv-player-source-wrap { display:grid; gap:6px; padding:0 13px 12px; color:#a89bad; font:800 8px Manrope,system-ui,sans-serif; letter-spacing:.1em; }
      .iptv-player-source-wrap[hidden] { display:none !important; }
      .iptv-source-note { color:#8d8295; font-size:8px; line-height:1.6; }
      @media(max-width:980px) { .iptv-tools { grid-template-columns:repeat(2,minmax(0,1fr)); } .iptv-search-field { grid-column:1/-1; grid-row:1; } }
      @media(max-width:520px) { .iptv-tools { grid-template-columns:1fr; } .iptv-search-field { grid-column:auto; } }
    `;
    document.head.append(style);
  }

  function makeSection() {
    if (byId('iptv-directory')) return byId('iptv-directory');
    addResponsiveStyles();

    const section = createElement('section', 'iptv-section section-wrap');
    section.id = 'iptv-directory';
    section.innerHTML = `
      <div class="iptv-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> MULTI-SOURCE PUBLIC DIRECTORY</div>
          <h2>Explore <span>Open Channels</span></h2>
          <p>One searchable directory combining several public M3U catalogues, with source labels and duplicate-feed grouping.</p>
        </div>
        <a class="iptv-source-link" href="https://github.com/iptv-org/iptv" target="_blank" rel="noopener noreferrer">Primary playlist ↗</a>
      </div>
      <div class="iptv-tools">
        <label class="iptv-field"><span>DIRECTORY</span>
          <select id="iptv-mode">
            <option value="all">All channels</option>
            <option value="countries">Countries</option>
            <option value="languages">Languages</option>
            <option value="categories">Categories</option>
          </select>
        </label>
        <label class="iptv-field iptv-search-field"><span>SEARCH CHANNELS</span>
          <input id="iptv-search" type="search" placeholder="Search name, ID, country or source" autocomplete="off">
        </label>
        <label class="iptv-field"><span>FILTER GROUP</span>
          <select id="iptv-group" disabled><option value="">All groups</option></select>
        </label>
        <label class="iptv-source-select-wrap"><span>FEED SOURCE</span>
          <select id="iptv-source">
            <option value="all">All integrated sources</option>
            <option value="iptv-org">iptv-org</option>
            <option value="searlsco">Curated publisher feeds</option>
            <option value="nexonic-india">India curated list</option>
          </select>
        </label>
        <button class="iptv-refresh" id="iptv-refresh" type="button">↻ Refresh</button>
      </div>
      <div class="iptv-meta" aria-live="polite">
        <span id="iptv-status">Loading public channel catalogues…</span>
        <span id="iptv-count"></span>
      </div>
      <div class="iptv-layout">
        <div class="iptv-results">
          <div class="iptv-grid" id="iptv-grid" aria-live="polite"></div>
          <button class="iptv-load-more" id="iptv-load-more" type="button" hidden>Load more channels</button>
        </div>
        <aside class="iptv-player-card" id="iptv-player-card">
          <div class="iptv-player-top">
            <div><span class="iptv-player-kicker">DIRECTORY PLAYER</span><h3 id="iptv-player-title">Choose a channel</h3></div>
            <span class="iptv-player-state" id="iptv-player-state">READY</span>
          </div>
          <label class="iptv-player-source-wrap" id="iptv-player-source-wrap" hidden>ALTERNATE PUBLIC FEEDS
            <select class="iptv-player-source-select" id="iptv-player-source"></select>
          </label>
          <div class="iptv-video-frame">
            <video id="iptv-video" controls playsinline preload="none" aria-label="Selected public channel"></video>
            <div class="iptv-video-empty" id="iptv-video-empty"><span>V</span><strong>Your stream appears here</strong><small>Select a browser-compatible channel to start</small></div>
          </div>
          <p class="iptv-player-message" id="iptv-player-message">Playback is provided directly by the original stream host. Availability, CORS, region and provider rules still apply.</p>
        </aside>
      </div>
      <p class="iptv-disclaimer">This directory combines third-party public playlist catalogues; inclusion is not proof of broadcast rights, uptime or permission to re-embed. Repository maintainers make their own source claims. Check the broadcaster's terms and use only feeds you are authorized to watch and embed. Entries explicitly marked community/unverified, adult, header-dependent, DRM-protected, geo-restricted or insecure on this HTTPS site are excluded or disabled. This player does not bypass sign-in, DRM, cookies, request headers or regional restrictions.</p>
      <p class="iptv-source-note">Supplemental feeds are sourced from their original repositories. Their labels remain visible so visitors can trace each listing back to its publisher. Country/language/category views use the primary iptv-org catalogue; the combined view includes the curated supplemental lists.</p>
      <div class="iptv-credit">Data sources: <a href="https://github.com/iptv-org/iptv" target="_blank" rel="noopener noreferrer">iptv-org/iptv</a> · <a href="https://github.com/searlsco/iptv" target="_blank" rel="noopener noreferrer">searlsco/iptv</a> · <a href="https://github.com/nexonic-technologies/nexonic-iptv" target="_blank" rel="noopener noreferrer">nexonic-technologies/nexonic-iptv</a> · <a href="https://github.com/iptv-org/iptv/blob/master/README.md#legal" target="_blank" rel="noopener noreferrer">Primary source legal information</a></div>
    `;

    const watch = byId('watch');
    if (watch && watch.parentNode) watch.parentNode.insertBefore(section, watch);
    else document.querySelector('main')?.append(section);

    const nav = document.querySelector('.main-nav');
    if (nav && !nav.querySelector('a[href="#iptv-directory"]')) {
      const link = createElement('a', '', 'Public TV');
      link.href = '#iptv-directory';
      nav.append(link);
    }

    byId('iptv-mode').addEventListener('change', (event) => {
      state.mode = event.target.value;
      state.group = '';
      if (state.mode !== 'all' && state.source !== 'all' && state.source !== 'iptv-org') {
        state.source = 'iptv-org';
        byId('iptv-source').value = 'iptv-org';
      } else if (state.mode === 'all' && state.source === 'iptv-org') {
        state.source = 'all';
        byId('iptv-source').value = 'all';
      }
      state.page = 1;
      loadPlaylist(false);
    });
    byId('iptv-source').addEventListener('change', (event) => {
      state.source = event.target.value;
      state.group = '';
      state.page = 1;
      loadPlaylist(false);
    });
    byId('iptv-search').addEventListener('input', (event) => {
      state.search = event.target.value.trim().toLowerCase();
      state.page = 1;
      renderChannels();
    });
    byId('iptv-group').addEventListener('change', (event) => {
      state.group = event.target.value;
      state.page = 1;
      renderChannels();
    });
    byId('iptv-refresh').addEventListener('click', () => loadPlaylist(true));
    byId('iptv-load-more').addEventListener('click', () => { state.page += 1; renderChannels(); });
    byId('iptv-player-source').addEventListener('change', (event) => {
      const channel = state.activeChannel;
      if (!channel) return;
      const stream = channel.streams.find((item) => item.url === event.target.value);
      if (stream) playChannel(channel, stream);
    });
    return section;
  }

  function parseAttributes(text) {
    const attributes = {};
    const pattern = /([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^,\s]+))/g;
    let match;
    while ((match = pattern.exec(text))) attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
    return attributes;
  }

  function formatFor(url) {
    if (/\.m3u8(?:$|[?#])/i.test(url)) return 'HLS';
    if (/\.mpd(?:$|[?#])/i.test(url)) return 'DASH';
    if (/\.(mp4|m4v|webm)(?:$|[?#])/i.test(url)) return 'VIDEO';
    return 'STREAM';
  }

  function normalize(value) {
    return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function countryFrom(attrs, id) {
    const direct = String(attrs['tvg-country'] || attrs['country'] || '').trim();
    if (direct) return direct.toLowerCase();
    const match = String(id || '').toLowerCase().match(/[._-]([a-z]{2})$/);
    return match ? match[1] : '';
  }

  function isBlockedByName(channel) {
    return BLOCKED_CONTENT.test(`${channel.name} ${channel.groups.join(' ')} ${channel.id}`);
  }

  function parseM3U(source, sourceInfo) {
    const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
    const channels = [];
    let pending = null;
    let pendingOptions = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        const comma = line.indexOf(',');
        const metadata = comma >= 0 ? line.slice(0, comma) : line;
        const name = comma >= 0 ? line.slice(comma + 1).trim() : 'Unnamed channel';
        const attrs = parseAttributes(metadata);
        const groups = String(attrs['group-title'] || '').split(';').map((v) => v.trim()).filter(Boolean);
        pending = {
          id: String(attrs['tvg-id'] || '').trim(),
          hasTvgId: Boolean(attrs['tvg-id']),
          name: name || 'Unnamed channel',
          logo: String(attrs['tvg-logo'] || '').trim(),
          groups,
          country: countryFrom(attrs, attrs['tvg-id']),
          sourceId: sourceInfo.id,
          sourceName: sourceInfo.name,
          url: '', format: '', requiresHeaders: false, drmMarked: false,
          blockedReason: '', tier: String(attrs['x-tier'] || '').toLowerCase(),
          status: String(attrs['x-status'] || '').toLowerCase()
        };
        pendingOptions = [];
        continue;
      }

      if (!pending) continue;
      if (line.startsWith('#')) {
        if (/^#(EXTVLCOPT|KODIPROP|EXTHTTP)/i.test(line)) pendingOptions.push(line);
        continue;
      }

      const rawUrl = line;
      const hasInlineHeaders = rawUrl.includes('|');
      const url = rawUrl.split('|')[0].trim();
      if (!/^https?:\/\//i.test(url)) { pending = null; pendingOptions = []; continue; }

      const optionText = pendingOptions.join(' ');
      pending.requiresHeaders = hasInlineHeaders || /http-(?:user-agent|referrer|cookie)|header=/i.test(optionText);
      pending.drmMarked = /KODIPROP.*(?:license|drm)|license[_-]?(?:type|key|url)|inputstream\.adaptive/i.test(optionText);
      pending.url = url;
      pending.format = formatFor(url);
      if (pending.drmMarked) pending.blockedReason = 'DRM / licence-protected entry';
      else if (pending.requiresHeaders) pending.blockedReason = 'Requires special request headers';
      else if (window.location.protocol === 'https:' && /^http:/i.test(url)) pending.blockedReason = 'HTTP source blocked on secure websites';
      else if (/\[geo-blocked\]|geo.?restricted/i.test(pending.name)) pending.blockedReason = 'Listed as geo-restricted by the source';
      else if (isBlockedByName(pending)) pending.blockedReason = 'Excluded by the directory content filter';

      // The India supplemental feed contains separate community/unverified additions.
      // Only its core non-community, non-unverified entries are eligible for display.
      if (!(sourceInfo.id === 'nexonic-india' && (/community|unverified|untrusted/.test(`${pending.tier} ${pending.status}`)))) {
        channels.push(pending);
      }
      pending = null;
      pendingOptions = [];
    }
    return channels;
  }

  function mergeChannels(records) {
    const merged = [];
    const byId = new Map();
    const byNameCountry = new Map();
    for (const item of records) {
      const idKey = item.hasTvgId ? normalize(item.id) : '';
      const fallbackKey = `${normalize(item.name)}|${item.country || ''}`;
      let target = idKey ? byId.get(idKey) : null;
      if (!target) target = byNameCountry.get(fallbackKey) || null;
      if (!target) {
        target = {
          key: `${idKey || fallbackKey}::${merged.length}`,
          id: item.id || item.name,
          name: item.name,
          logo: item.logo,
          groups: [...item.groups],
          country: item.country,
          streams: []
        };
        merged.push(target);
      }
      if (idKey) byId.set(idKey, target);
      byNameCountry.set(fallbackKey, target);
      item.groups.forEach((group) => { if (!target.groups.includes(group)) target.groups.push(group); });
      if (!target.logo && item.logo) target.logo = item.logo;
      const exists = target.streams.some((stream) => stream.url === item.url && stream.sourceId === item.sourceId);
      if (!exists) target.streams.push(item);
    }
    // Prefer the main public catalogue, then independently curated feeds.
    const priority = { 'iptv-org': 0, searlsco: 1, 'nexonic-india': 2 };
    merged.forEach((channel) => channel.streams.sort((a, b) => (priority[a.sourceId] ?? 9) - (priority[b.sourceId] ?? 9)));
    return merged;
  }

  function setStatus(message, isError = false) {
    const node = byId('iptv-status');
    node.textContent = message;
    node.classList.toggle('is-error', isError);
  }

  async function fetchText(url, requestId) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch(url, {
        method: 'GET', mode: 'cors', cache: 'no-cache', credentials: 'omit',
        signal: controller.signal,
        headers: { Accept: 'audio/x-mpegurl, application/vnd.apple.mpegurl, text/plain, */*' }
      });
      if (requestId !== state.requestId) return '';
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.text();
      if (!body.startsWith('#EXTM3U') && !body.includes('#EXTINF:')) throw new Error('Response was not a readable M3U playlist.');
      return body;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function fetchSource(sourceInfo, mode, requestId) {
    const urls = [sourceInfo.url(mode)];
    if (sourceInfo.fallback) urls.push(sourceInfo.fallback(mode));
    let lastError = null;
    for (const url of urls) {
      try {
        const text = await fetchText(url, requestId);
        if (requestId !== state.requestId) return [];
        return parseM3U(text, sourceInfo);
      } catch (error) {
        lastError = error;
        if (requestId !== state.requestId) return [];
      }
    }
    throw lastError || new Error(`${sourceInfo.name} could not be loaded.`);
  }

  async function loadPlaylist(forceRefresh) {
    state.requestId += 1;
    const requestId = state.requestId;
    state.loading = true;
    state.channels = [];
    state.page = 1;
    state.group = '';
    byId('iptv-group').replaceChildren(new Option('All groups', ''));
    byId('iptv-group').disabled = true;
    byId('iptv-grid').replaceChildren(createElement('div', 'iptv-loading', 'Loading the integrated public catalogues…'));
    byId('iptv-count').textContent = '';
    byId('iptv-refresh').disabled = true;
    const activeSources = state.mode === 'all' ? SOURCES : [SOURCES[0]];
    const selectedSources = state.source === 'all' ? activeSources : activeSources.filter((source) => source.id === state.source);
    const sourcesToLoad = selectedSources.length ? selectedSources : [SOURCES[0]];
    setStatus(`Fetching ${PLAYLISTS[state.mode].label.toLowerCase()} from ${sourcesToLoad.length} source${sourcesToLoad.length === 1 ? '' : 's'}…`);

    try {
      const cacheKey = `${state.mode}|${sourcesToLoad.map((s) => s.id).join(',')}`;
      let records = !forceRefresh ? CACHE.get(cacheKey) : null;
      let failedSources = [];
      if (!records) {
        const results = await Promise.allSettled(sourcesToLoad.map((source) => fetchSource(source, state.mode, requestId)));
        if (requestId !== state.requestId) return;
        records = [];
        results.forEach((result, index) => {
          if (result.status === 'fulfilled') records.push(...result.value);
          else failedSources.push(`${sourcesToLoad[index].name}: ${result.reason?.message || 'load failed'}`);
        });
        CACHE.set(cacheKey, records);
      }
      if (requestId !== state.requestId) return;
      state.channels = mergeChannels(records);
      state.loading = false;
      populateGroupFilter();
      renderChannels();
      const sourceSummary = sourcesToLoad.map((source) => source.name).join(', ');
      const warning = failedSources.length ? ` Some feeds failed: ${failedSources.join('; ')}.` : '';
      setStatus(`Loaded ${state.channels.length.toLocaleString()} unique channels from ${sourceSummary}. Alternative feed URLs are grouped where channel IDs/names match.${warning}`, failedSources.length > 0 && state.channels.length === 0);
    } catch (error) {
      if (requestId !== state.requestId) return;
      state.loading = false;
      state.channels = [];
      byId('iptv-grid').replaceChildren(createElement('div', 'iptv-empty', 'Could not load the public catalogues. Check your connection and try Refresh. If the browser reports a CORS error, the playlist host is not allowing this page to read the file.'));
      setStatus(`Directory load failed: ${error?.message || 'network error'}`, true);
    } finally {
      if (requestId === state.requestId) byId('iptv-refresh').disabled = false;
    }
  }

  function channelStreams(channel) {
    return channel.streams.filter((stream) => state.source === 'all' || stream.sourceId === state.source);
  }

  function populateGroupFilter() {
    const select = byId('iptv-group');
    const groups = new Set();
    state.channels.forEach((channel) => {
      if (!channelStreams(channel).length) return;
      channel.groups.forEach((group) => groups.add(group));
    });
    const sorted = [...groups].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option('All groups', ''));
    sorted.forEach((group) => select.add(new Option(group, group)));
    select.disabled = sorted.length === 0;
  }

  function updateGroupFilter() {
    const current = state.group;
    populateGroupFilter();
    if ([...byId('iptv-group').options].some((option) => option.value === current)) byId('iptv-group').value = current;
    else state.group = '';
  }

  function filteredChannels() {
    return state.channels.filter((channel) => {
      const streams = channelStreams(channel);
      if (!streams.length) return false;
      if (state.group && !channel.groups.includes(state.group)) return false;
      if (!state.search) return true;
      const haystack = `${channel.name} ${channel.id} ${channel.groups.join(' ')} ${channel.country} ${streams.map((s) => `${s.sourceName} ${s.url}`).join(' ')}`.toLowerCase();
      return haystack.includes(state.search);
    });
  }

  function chooseStream(channel, preferredUrl) {
    const visibleStreams = channelStreams(channel);
    if (preferredUrl) {
      const preferred = channel.streams.find((stream) => stream.url === preferredUrl);
      if (preferred) return preferred;
    }
    return visibleStreams.find((stream) => !stream.blockedReason) || visibleStreams[0] || null;
  }

  function channelBlockedReason(channel) {
    const streams = channelStreams(channel);
    return streams.length && streams.every((stream) => stream.blockedReason)
      ? streams[0].blockedReason : '';
  }

  function renderChannels() {
    const grid = byId('iptv-grid');
    const filtered = filteredChannels();
    state.visible = filtered;
    const limit = state.page * PAGE_SIZE;
    const fragment = document.createDocumentFragment();
    if (!filtered.length) {
      grid.replaceChildren(createElement('div', 'iptv-empty', state.channels.length ? 'No channels match this source, search or group filter.' : 'No channel entries are available in this playlist.'));
      byId('iptv-load-more').hidden = true;
      byId('iptv-count').textContent = state.channels.length ? '0 matches' : '';
      return;
    }
    filtered.slice(0, limit).forEach((channel) => fragment.append(createChannelCard(channel)));
    grid.replaceChildren(fragment);
    byId('iptv-count').textContent = `${Math.min(limit, filtered.length).toLocaleString()} / ${filtered.length.toLocaleString()} unique channels`;
    byId('iptv-load-more').hidden = filtered.length <= limit;
  }

  function createChannelCard(channel) {
    const reason = channelBlockedReason(channel);
    const streams = channelStreams(channel);
    const selected = chooseStream(channel);
    const button = createElement('button', `iptv-channel${reason ? ' is-unavailable' : ''}${state.activeKey === channel.key ? ' is-selected' : ''}`);
    button.type = 'button';
    button.disabled = Boolean(reason);
    button.title = reason || `Play ${channel.name}`;

    const logoWrap = createElement('span', 'iptv-logo-wrap');
    const fallback = createElement('span', 'iptv-logo-fallback', (channel.name || 'TV').slice(0, 1).toUpperCase());
    logoWrap.append(fallback);
    if (channel.logo && /^https:\/\//i.test(channel.logo)) {
      const image = document.createElement('img');
      image.src = channel.logo;
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('load', () => { fallback.hidden = true; });
      image.addEventListener('error', () => image.remove());
      logoWrap.append(image);
    }
    const content = createElement('span', 'iptv-channel-copy');
    content.append(createElement('strong', '', channel.name));
    const groupText = channel.groups.slice(0, 2).join(' · ') || (channel.country ? channel.country.toUpperCase() : 'Public channel');
    content.append(createElement('small', '', `${groupText} · ${[...new Set(streams.map((s) => s.sourceName))].join(' + ')}`));
    const meta = createElement('span', 'iptv-channel-meta');
    meta.append(createElement('span', `iptv-format iptv-format-${(selected?.format || 'STREAM').toLowerCase()}`, selected?.format || 'STREAM'));
    if (streams.length > 1) meta.append(createElement('span', 'iptv-feed-badge', `${streams.length} feeds`));
    if (reason) meta.append(createElement('span', 'iptv-unavailable-label', 'Unavailable'));
    else meta.append(createElement('span', 'iptv-play-mark', '▶'));
    button.append(logoWrap, content, meta);
    if (!reason) button.addEventListener('click', () => playChannel(channel, chooseStream(channel)));
    return button;
  }

  function destroyPlayer() {
    if (state.hls) { try { state.hls.destroy(); } catch (_error) {} state.hls = null; }
    if (state.dash) { try { state.dash.reset(); } catch (_error) {} state.dash = null; }
    const video = byId('iptv-video');
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  function setPlayerState(message, error = false) {
    const node = byId('iptv-player-state');
    node.textContent = message;
    node.classList.toggle('is-error', error);
  }

  function showPlayerError(message) {
    setPlayerState('PLAYBACK ISSUE', true);
    byId('iptv-player-message').textContent = message;
  }

  function onVideoReady(label) {
    setPlayerState('READY');
    byId('iptv-player-message').textContent = `${label} feed loaded. Press play if playback did not start automatically.`;
  }

  async function tryPlay() {
    const video = byId('iptv-video');
    try { await video.play(); setPlayerState('PLAYING'); }
    catch (_error) {
      setPlayerState('TAP TO PLAY');
      byId('iptv-player-message').textContent = 'The feed is loaded. Tap the play button on the video to begin.';
    }
  }

  function updatePlayerAlternates(channel, currentStream) {
    const wrap = byId('iptv-player-source-wrap');
    const select = byId('iptv-player-source');
    select.replaceChildren();
    const unique = channel.streams.filter((stream, index, list) => list.findIndex((item) => item.url === stream.url) === index);
    unique.forEach((stream) => {
      const label = `${stream.sourceName} · ${stream.format}${stream.blockedReason ? ' · unavailable' : ''}`;
      const option = new Option(label, stream.url);
      option.disabled = Boolean(stream.blockedReason);
      select.add(option);
    });
    select.value = currentStream.url;
    wrap.hidden = unique.length < 2;
  }

  function playChannel(channel, stream) {
    if (!channel || !stream || stream.blockedReason) return;
    destroyPlayer();
    state.retryCount = 0;
    state.activeKey = channel.key;
    state.activeChannel = channel;
    const video = byId('iptv-video');
    byId('iptv-video-empty').hidden = true;
    byId('iptv-player-title').textContent = channel.name;
    byId('iptv-player-message').textContent = `Connecting directly to ${stream.sourceName}…`;
    setPlayerState('CONNECTING');
    updatePlayerAlternates(channel, stream);
    renderChannels();

    const url = stream.url;
    if (/\.m3u8(?:$|[?#])/i.test(url)) {
      if (window.Hls && window.Hls.isSupported()) {
        state.hls = new window.Hls({ enableWorker: true, lowLatencyMode: true, capLevelToPlayerSize: true, maxBufferLength: 25, maxMaxBufferLength: 45, backBufferLength: 20 });
        state.hls.on(window.Hls.Events.MANIFEST_PARSED, () => { onVideoReady('HLS'); tryPlay(); });
        state.hls.on(window.Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          const status = data.response && Number(data.response.code);
          if (status === 401 || status === 403) {
            showPlayerError('The provider denied this request (401/403). The feed may be expired, region-limited or require its official session/player.');
            destroyPlayer();
          } else if (status === 404) {
            showPlayerError('The provider no longer has this feed at the listed address (404).');
            destroyPlayer();
          } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && state.retryCount < 1) {
            state.retryCount += 1; state.hls.recoverMediaError();
          } else if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && state.retryCount < 1) {
            state.retryCount += 1; state.hls.startLoad();
          } else {
            showPlayerError('Browser playback failed. Common causes are provider-side CORS, offline media, geo-restriction or a required official player.');
            destroyPlayer();
          }
        });
        state.hls.loadSource(url);
        state.hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url; video.load(); onVideoReady('Native HLS'); tryPlay();
      } else showPlayerError('This browser does not support HLS playback. Try an up-to-date browser with Media Source Extensions.');
    } else if (/\.mpd(?:$|[?#])/i.test(url)) {
      if (!window.dashjs || typeof window.dashjs.MediaPlayer !== 'function') showPlayerError('The DASH playback library is unavailable. Refresh and try again.');
      else {
        state.dash = window.dashjs.MediaPlayer().create();
        state.dash.on(window.dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => { onVideoReady('DASH'); tryPlay(); });
        state.dash.on(window.dashjs.MediaPlayer.events.ERROR, () => showPlayerError('DASH playback failed. This player does not support DRM or protected licence workflows.'));
        state.dash.initialize(video, url, false);
      }
    } else {
      video.src = url; video.load(); onVideoReady(stream.format); tryPlay();
    }
    byId('iptv-player-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function init() {
    makeSection();
    const video = byId('iptv-video');
    video.addEventListener('playing', () => setPlayerState('PLAYING'));
    video.addEventListener('waiting', () => setPlayerState('BUFFERING'));
    video.addEventListener('pause', () => { if (!video.ended && state.activeKey) setPlayerState('PAUSED'); });
    video.addEventListener('error', () => {
      if (video.currentSrc) showPlayerError('The browser could not load this media. It may be offline, blocked by CORS or unavailable in your region.');
    });
    loadPlaylist(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
