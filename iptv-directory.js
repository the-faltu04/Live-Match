/*
 * THE VISIONARY — public IPTV directory
 * Reads the public M3U playlists published by iptv-org/iptv.
 * This file does not proxy, rehost, decrypt, or bypass provider restrictions.
 */
(() => {
  'use strict';

  const PLAYLISTS = {
    all: { label: 'All channels', file: 'index.m3u' },
    countries: { label: 'By country', file: 'index.country.m3u' },
    languages: { label: 'By language', file: 'index.language.m3u' },
    categories: { label: 'By category', file: 'index.category.m3u' }
  };
  const PLAYLIST_BASES = [
    'https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/',
    'https://iptv-org.github.io/iptv/'
  ];
  const PAGE_SIZE = 72;
  const CACHE = new Map();
  const BLOCKED_CONTENT = /\b(adult|xxx|porn|gambling|casino|betting|sportsbook|bet365)\b/i;

  const state = {
    mode: 'all',
    group: '',
    search: '',
    page: 1,
    channels: [],
    visible: [],
    activeId: '',
    loading: false,
    requestId: 0,
    hls: null,
    dash: null,
    retryCount: 0
  };

  const byId = (id) => document.getElementById(id);

  function createElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function makeSection() {
    if (byId('iptv-directory')) return byId('iptv-directory');

    const section = createElement('section', 'iptv-section section-wrap');
    section.id = 'iptv-directory';
    section.innerHTML = `
      <div class="iptv-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> PUBLIC CHANNEL DIRECTORY</div>
          <h2>Explore <span>Open Channels</span></h2>
          <p>Browse public playlist entries by country, language or category.</p>
        </div>
        <a class="iptv-source-link" href="https://github.com/iptv-org/iptv" target="_blank" rel="noopener noreferrer">Playlist source ↗</a>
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
          <input id="iptv-search" type="search" placeholder="Search by channel name or ID" autocomplete="off">
        </label>
        <label class="iptv-field"><span>FILTER GROUP</span>
          <select id="iptv-group" disabled><option value="">All groups</option></select>
        </label>
        <button class="iptv-refresh" id="iptv-refresh" type="button">↻ Refresh</button>
      </div>
      <div class="iptv-meta" aria-live="polite">
        <span id="iptv-status">Loading the public channel directory…</span>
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
          <div class="iptv-video-frame">
            <video id="iptv-video" controls playsinline preload="none" aria-label="Selected public channel"></video>
            <div class="iptv-video-empty" id="iptv-video-empty"><span>V</span><strong>Your stream appears here</strong><small>Select a browser-compatible channel to start</small></div>
          </div>
          <p class="iptv-player-message" id="iptv-player-message">Playback is provided directly by the original stream host. Availability, CORS, region and provider rules still apply.</p>
        </aside>
      </div>
      <p class="iptv-disclaimer">This directory displays community-submitted public stream URLs; it is not a licence or a guarantee that every broadcaster permits embedding. Use only streams you are authorized to watch and embed. Some entries may be offline, geo-restricted, require provider-specific headers, or be incompatible with browser playback. This player does not bypass sign-in, DRM or regional restrictions.</p>
      <div class="iptv-credit">Channel data: <a href="https://github.com/iptv-org/iptv" target="_blank" rel="noopener noreferrer">iptv-org/iptv</a> · <a href="https://github.com/iptv-org/iptv/blob/master/README.md#legal" target="_blank" rel="noopener noreferrer">Repository legal information</a></div>
    `;

    const watch = byId('watch');
    if (watch && watch.parentNode) watch.parentNode.insertBefore(section, watch);
    else document.querySelector('main')?.append(section);

    const navigation = document.querySelector('.main-nav');
    if (navigation && !navigation.querySelector('a[href="#iptv-directory"]')) {
      const link = createElement('a', '', 'Public TV');
      link.href = '#iptv-directory';
      navigation.append(link);
    }

    byId('iptv-mode').addEventListener('change', (event) => {
      state.mode = event.target.value;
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
    byId('iptv-load-more').addEventListener('click', () => {
      state.page += 1;
      renderChannels();
    });

    return section;
  }

  function parseAttributes(text) {
    const attributes = {};
    const pattern = /([\w-]+)="([^"]*)"/g;
    let match;
    while ((match = pattern.exec(text))) attributes[match[1].toLowerCase()] = match[2];
    return attributes;
  }

  function formatFor(url) {
    if (/\.m3u8(?:$|[?#])/i.test(url)) return 'HLS';
    if (/\.mpd(?:$|[?#])/i.test(url)) return 'DASH';
    if (/\.(mp4|m4v|webm)(?:$|[?#])/i.test(url)) return 'VIDEO';
    return 'STREAM';
  }

  function isBlockedByName(channel) {
    return BLOCKED_CONTENT.test(`${channel.name} ${channel.groups.join(' ')} ${channel.id}`);
  }

  function parseM3U(source) {
    const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
    const channels = [];
    let pending = null;
    let pendingOptions = [];
    const seen = new Set();

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        const comma = line.indexOf(',');
        const metadata = comma >= 0 ? line.slice(0, comma) : line;
        const name = comma >= 0 ? line.slice(comma + 1).trim() : 'Unnamed channel';
        const attrs = parseAttributes(metadata);
        const groups = String(attrs['group-title'] || '')
          .split(';').map((value) => value.trim()).filter(Boolean);
        pending = {
          id: String(attrs['tvg-id'] || `${name}-${channels.length}`).trim(),
          name: name || 'Unnamed channel',
          logo: String(attrs['tvg-logo'] || '').trim(),
          groups,
          url: '',
          format: '',
          requiresHeaders: false,
          drmMarked: false,
          blockedReason: ''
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
      if (!/^https?:\/\//i.test(url)) {
        pending = null;
        pendingOptions = [];
        continue;
      }

      const optionText = pendingOptions.join(' ');
      pending.requiresHeaders = hasInlineHeaders || /http-(?:user-agent|referrer|cookie)|header=/i.test(optionText);
      pending.drmMarked = /KODIPROP.*(?:license|drm)|license[_-]?(?:type|key|url)|inputstream\.adaptive/i.test(optionText);
      pending.url = url;
      pending.format = formatFor(url);

      if (pending.drmMarked) pending.blockedReason = 'DRM / licence-protected entry';
      else if (pending.requiresHeaders) pending.blockedReason = 'Requires special request headers';
      else if (window.location.protocol === 'https:' && /^http:/i.test(url)) pending.blockedReason = 'HTTP source blocked on secure websites';
      else if (/\[geo-blocked\]/i.test(pending.name)) pending.blockedReason = 'Listed as geo-restricted by the source';
      else if (isBlockedByName(pending)) pending.blockedReason = 'Excluded by the directory content filter';

      const uniqueKey = `${pending.id.toLowerCase()}|${pending.url}`;
      if (!seen.has(uniqueKey)) {
        seen.add(uniqueKey);
        channels.push(pending);
      }
      pending = null;
      pendingOptions = [];
    }

    return channels;
  }

  function setStatus(message, isError = false) {
    const node = byId('iptv-status');
    node.textContent = message;
    node.classList.toggle('is-error', isError);
  }

  async function fetchPlaylist(mode, requestId) {
    const file = PLAYLISTS[mode].file;
    let lastError = null;

    for (const base of PLAYLIST_BASES) {
      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 35000);
        let response;
        try {
          response = await fetch(`${base}${file}`, {
            method: 'GET',
            mode: 'cors',
            cache: 'no-cache',
            credentials: 'omit',
            signal: controller.signal,
            headers: { Accept: 'audio/x-mpegurl, application/vnd.apple.mpegurl, text/plain, */*' }
          });
        } finally {
          window.clearTimeout(timeout);
        }
        if (requestId !== state.requestId) return [];
        if (!response.ok) throw new Error(`Playlist host returned HTTP ${response.status}`);
        const text = await response.text();
        if (!text.startsWith('#EXTM3U') && !text.includes('#EXTINF:')) throw new Error('The response was not a readable M3U playlist.');
        return parseM3U(text);
      } catch (error) {
        lastError = error;
        if (requestId !== state.requestId) return [];
      }
    }

    throw lastError || new Error('Could not load the playlist.');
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
    byId('iptv-grid').replaceChildren(createElement('div', 'iptv-loading', 'Loading public channels…'));
    byId('iptv-count').textContent = '';
    byId('iptv-refresh').disabled = true;
    setStatus(`Fetching ${PLAYLISTS[state.mode].label.toLowerCase()}…`);

    try {
      let data = !forceRefresh ? CACHE.get(state.mode) : null;
      if (!data) {
        data = await fetchPlaylist(state.mode, requestId);
        if (requestId !== state.requestId) return;
        CACHE.set(state.mode, data);
      }
      state.channels = data;
      state.loading = false;
      populateGroupFilter();
      renderChannels();
      setStatus(`Loaded ${data.length.toLocaleString()} playlist entries. Playback is checked only when selected.`);
    } catch (error) {
      if (requestId !== state.requestId) return;
      state.loading = false;
      state.channels = [];
      byId('iptv-grid').replaceChildren(createElement('div', 'iptv-empty', 'Could not load the public playlist. Check your connection and reload. If the browser reports a CORS error, the playlist host is not allowing this page to read it.'));
      setStatus(`Directory load failed: ${error && error.message ? error.message : 'network error'}`, true);
    } finally {
      if (requestId === state.requestId) byId('iptv-refresh').disabled = false;
    }
  }

  function populateGroupFilter() {
    const select = byId('iptv-group');
    const groups = new Set();
    state.channels.forEach((channel) => channel.groups.forEach((group) => groups.add(group)));
    const sorted = [...groups].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option('All groups', ''));
    sorted.forEach((group) => select.add(new Option(group, group)));
    select.disabled = sorted.length === 0;
  }

  function filteredChannels() {
    return state.channels.filter((channel) => {
      if (state.group && !channel.groups.includes(state.group)) return false;
      if (!state.search) return true;
      const haystack = `${channel.name} ${channel.id} ${channel.groups.join(' ')}`.toLowerCase();
      return haystack.includes(state.search);
    });
  }

  function renderChannels() {
    const grid = byId('iptv-grid');
    const filtered = filteredChannels();
    state.visible = filtered;
    const limit = state.page * PAGE_SIZE;
    const fragment = document.createDocumentFragment();

    if (!filtered.length) {
      grid.replaceChildren(createElement('div', 'iptv-empty', state.channels.length ? 'No channels match your search or filter.' : 'No channel entries are available in this playlist.'));
      byId('iptv-load-more').hidden = true;
      byId('iptv-count').textContent = state.channels.length ? '0 matches' : '';
      return;
    }

    filtered.slice(0, limit).forEach((channel) => fragment.append(createChannelCard(channel)));
    grid.replaceChildren(fragment);
    byId('iptv-count').textContent = `${Math.min(limit, filtered.length).toLocaleString()} / ${filtered.length.toLocaleString()} channels`;
    byId('iptv-load-more').hidden = filtered.length <= limit;
  }

  function createChannelCard(channel) {
    const disabled = Boolean(channel.blockedReason);
    const button = createElement('button', `iptv-channel${disabled ? ' is-unavailable' : ''}${state.activeId === channel.url ? ' is-selected' : ''}`);
    button.type = 'button';
    button.disabled = disabled;
    button.title = disabled ? channel.blockedReason : `Play ${channel.name}`;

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
    content.append(createElement('small', '', channel.groups.slice(0, 2).join(' · ') || 'Public channel'));
    const meta = createElement('span', 'iptv-channel-meta');
    meta.append(createElement('span', `iptv-format iptv-format-${channel.format.toLowerCase()}`, channel.format));
    if (disabled) meta.append(createElement('span', 'iptv-unavailable-label', 'Unavailable in browser'));
    else meta.append(createElement('span', 'iptv-play-mark', '▶'));

    button.append(logoWrap, content, meta);
    if (!disabled) button.addEventListener('click', () => playChannel(channel));
    return button;
  }

  function destroyPlayer() {
    if (state.hls) {
      state.hls.destroy();
      state.hls = null;
    }
    if (state.dash) {
      try { state.dash.reset(); } catch (error) { console.warn('DASH player cleanup failed:', error); }
      state.dash = null;
    }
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
    byId('iptv-player-message').textContent = `${label} stream loaded. Press play if playback did not start automatically.`;
  }

  async function tryPlay() {
    const video = byId('iptv-video');
    try {
      await video.play();
      setPlayerState('PLAYING');
    } catch (_error) {
      setPlayerState('TAP TO PLAY');
      byId('iptv-player-message').textContent = 'The stream is loaded. Tap the play button on the video to begin.';
    }
  }

  function playChannel(channel) {
    if (!channel || channel.blockedReason) return;
    destroyPlayer();
    state.retryCount = 0;
    state.activeId = channel.url;
    const video = byId('iptv-video');
    byId('iptv-video-empty').hidden = true;
    byId('iptv-player-title').textContent = channel.name;
    byId('iptv-player-message').textContent = 'Connecting directly to the original stream host…';
    setPlayerState('CONNECTING');
    renderChannels();

    const url = channel.url;
    if (/\.m3u8(?:$|[?#])/i.test(url)) {
      if (window.Hls && window.Hls.isSupported()) {
        state.hls = new window.Hls({
          enableWorker: true,
          lowLatencyMode: true,
          capLevelToPlayerSize: true,
          maxBufferLength: 25,
          maxMaxBufferLength: 45,
          backBufferLength: 20
        });
        state.hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          onVideoReady('HLS');
          tryPlay();
        });
        state.hls.on(window.Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          const status = data.response && Number(data.response.code);
          if (status === 401 || status === 403) {
            showPlayerError('The provider denied this request (401/403). The stream may be expired, region-limited or require its official session/player.');
            destroyPlayer();
          } else if (status === 404) {
            showPlayerError('The provider no longer has this stream at the listed address (404).');
            destroyPlayer();
          } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && state.retryCount < 1) {
            state.retryCount += 1;
            state.hls.recoverMediaError();
          } else if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && state.retryCount < 1) {
            state.retryCount += 1;
            state.hls.startLoad();
          } else {
            showPlayerError('Browser playback failed. Common causes are provider-side CORS, an offline playlist/segment, geo-restriction or a required official player.');
            destroyPlayer();
          }
        });
        state.hls.loadSource(url);
        state.hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        video.load();
        onVideoReady('Native HLS');
        tryPlay();
      } else {
        showPlayerError('This browser does not support HLS playback. Try an up-to-date browser that supports Media Source Extensions.');
      }
    } else if (/\.mpd(?:$|[?#])/i.test(url)) {
      if (!window.dashjs || typeof window.dashjs.MediaPlayer !== 'function') {
        showPlayerError('The DASH playback library is unavailable. Refresh the page and try again.');
      } else {
        state.dash = window.dashjs.MediaPlayer().create();
        state.dash.on(window.dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
          onVideoReady('DASH');
          tryPlay();
        });
        state.dash.on(window.dashjs.MediaPlayer.events.ERROR, () => {
          showPlayerError('DASH playback failed. This page does not support DRM or protected licence workflows.');
        });
        state.dash.initialize(video, url, false);
      }
    } else {
      video.src = url;
      video.load();
      onVideoReady(channel.format);
      tryPlay();
    }

    byId('iptv-player-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function init() {
    makeSection();
    const video = byId('iptv-video');
    video.addEventListener('playing', () => setPlayerState('PLAYING'));
    video.addEventListener('waiting', () => setPlayerState('BUFFERING'));
    video.addEventListener('pause', () => {
      if (!video.ended && state.activeId) setPlayerState('PAUSED');
    });
    video.addEventListener('error', () => {
      if (video.currentSrc) showPlayerError('The browser could not load this media. It may be offline, blocked by CORS, or unavailable in your region.');
    });
    loadPlaylist(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
