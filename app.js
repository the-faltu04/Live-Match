/* THE VISIONARY — main website and live-player controller.
   The public IPTV directory is loaded separately by iptv-directory.js. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const channels = Array.isArray(window.VISIONARY_CHANNELS) ? window.VISIONARY_CHANNELS : [];
  const grid = $('channel-grid');
  const video = $('video');
  const playerCard = $('player-card');
  const playerShell = $('player-shell');
  const placeholder = $('player-placeholder');
  const endedBanner = $('stream-ended');
  const errorBox = $('player-error');
  const playButton = $('play-button');
  const muteButton = $('mute-button');
  const volumeSlider = $('volume-slider');
  const qualitySelect = $('quality-select');
  const miniButton = $('mini-button');
  const fullscreenButton = $('fullscreen-button');
  const toast = $('toast');

  // Stop safely if the matching page markup was not loaded.
  const required = [grid, video, playerCard, playerShell, placeholder, endedBanner,
    errorBox, playButton, muteButton, volumeSlider, qualitySelect, miniButton,
    fullscreenButton, toast];
  if (required.some((element) => !element)) {
    console.error('THE VISIONARY: one or more required player elements are missing.');
    return;
  }

  let activeChannel = null;
  let hls = null;
  let dashPlayer = null;
  let toastTimer = null;
  let retryCount = 0;
  let selectionToken = 0;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2800);
  }

  function safeChannelId(channel) {
    return String(channel && channel.id || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, '-');
  }

  function channelFromUrl() {
    const queryId = new URLSearchParams(window.location.search).get('channel');
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    let pathId = '';
    if (pathParts.length === 1 && pathParts[0] !== 'index.html') {
      try { pathId = decodeURIComponent(pathParts[0]); }
      catch (_error) { pathId = ''; }
    }
    const requested = queryId || pathId;
    return channels.find((channel) => safeChannelId(channel) === requested) || channels[0] || null;
  }

  function setPlayerStatus(message, connected = false) {
    const status = $('player-status');
    if (!status) return;
    let dot = status.querySelector('.status-dot');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'status-dot';
      status.replaceChildren(dot);
    }
    // Use textContent so channel/source text can never become markup.
    status.replaceChildren(dot, document.createTextNode(` ${message}`));
    dot.style.background = connected ? '#38d69b' : '';
    dot.style.boxShadow = connected ? '0 0 10px rgba(56,214,155,.65)' : '';
  }

  function clearPlayers() {
    if (hls) {
      try { hls.destroy(); } catch (error) { console.warn('HLS cleanup:', error); }
      hls = null;
    }
    if (dashPlayer) {
      try { dashPlayer.reset(); } catch (error) { console.warn('DASH cleanup:', error); }
      dashPlayer = null;
    }
  }

  function setControlsEnabled(enabled) {
    [playButton, muteButton, volumeSlider, miniButton, fullscreenButton]
      .forEach((control) => { control.disabled = !enabled; });
    qualitySelect.disabled = !enabled || qualitySelect.options.length < 2;
  }

  function hideNotices() {
    endedBanner.hidden = true;
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  function resetPlayer() {
    selectionToken += 1;
    retryCount = 0;
    clearPlayers();
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.classList.remove('is-active');
    placeholder.hidden = false;
    hideNotices();
    playerShell.classList.remove('is-mini');
    miniButton.title = 'Minimize player';
    miniButton.setAttribute('aria-label', 'Minimize player');
    playButton.classList.remove('is-playing');
    playButton.setAttribute('aria-label', 'Play');
    qualitySelect.replaceChildren(new Option('Auto', '-1'));
    setControlsEnabled(false);
    const format = $('stream-format');
    if (format) format.textContent = 'HLS / MP4 / DASH READY';
  }

  function showPlayerError(message) {
    endedBanner.hidden = true;
    errorBox.textContent = message;
    errorBox.hidden = false;
    setPlayerStatus('PLAYBACK ISSUE');
    setControlsEnabled(false);
    showToast(message);
  }

  function enablePlayer() {
    placeholder.hidden = true;
    endedBanner.hidden = true;
    errorBox.hidden = true;
    video.classList.add('is-active');
    setControlsEnabled(true);
  }

  function showEndedBanner() {
    errorBox.hidden = true;
    endedBanner.hidden = false;
    setPlayerStatus('STREAM ENDED');
    playButton.classList.remove('is-playing');
    playButton.setAttribute('aria-label', 'Play');
  }

  function populateQualities(levels) {
    const previous = qualitySelect.value;
    qualitySelect.replaceChildren(new Option('Auto', '-1'));
    const addedHeights = new Set();
    (levels || [])
      .map((level, index) => ({ ...level, index }))
      .sort((a, b) => (Number(a.height) || 0) - (Number(b.height) || 0))
      .forEach((level) => {
        const height = Number(level.height) || 0;
        if (!height || addedHeights.has(height)) return;
        addedHeights.add(height);
        qualitySelect.add(new Option(`${height}p`, String(level.index)));
      });
    qualitySelect.value = [...qualitySelect.options].some((option) => option.value === previous)
      ? previous : '-1';
    qualitySelect.disabled = addedHeights.size === 0;
  }

  function configureHls(url, token) {
    if (window.Hls && window.Hls.isSupported()) {
      hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: true,
        capLevelToPlayerSize: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 30,
        liveSyncDurationCount: 3,
        maxLiveSyncPlaybackRate: 1.05
      });
      const player = hls;
      player.on(window.Hls.Events.MEDIA_ATTACHED, () => {
        if (token === selectionToken) player.loadSource(url);
      });
      player.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (token !== selectionToken) return;
        populateQualities(player.levels || []);
        setPlayerStatus('STREAM READY', true);
      });
      player.on(window.Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        if (token !== selectionToken) return;
        const level = player.levels[data.level];
        const format = $('stream-format');
        if (format && level && level.height) format.textContent = `${level.height}P HLS`;
      });
      player.on(window.Hls.Events.ERROR, (_event, data) => {
        if (token !== selectionToken || !data.fatal) return;
        const status = Number(data.response && data.response.code);
        if (status === 401 || status === 403) {
          showPlayerError('The stream provider denied this request (401/403). It may require its official app, an authorized session, or a different region.');
          clearPlayers();
        } else if (status === 404) {
          showPlayerError('This stream was not found (404). The provider may have removed or changed it.');
          clearPlayers();
        } else if (retryCount < 1 && data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          retryCount += 1;
          setPlayerStatus('RECONNECTING');
          player.startLoad();
        } else if (retryCount < 1 && data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          retryCount += 1;
          setPlayerStatus('RECOVERING');
          player.recoverMediaError();
        } else {
          showPlayerError('HLS playback failed. Check whether the playlist and media segments are online and whether the provider allows browser playback (CORS).');
          clearPlayers();
        }
      });
      player.attachMedia(video);
      const format = $('stream-format');
      if (format) format.textContent = 'HLS STREAM';
      return true;
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.load();
      const format = $('stream-format');
      if (format) format.textContent = 'HLS · NATIVE DEVICE PLAYBACK';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
      return true;
    }

    showPlayerError('This browser does not support HLS playback. Update your browser and try again.');
    return false;
  }

  function configureDash(url, token) {
    if (!window.dashjs || typeof window.dashjs.MediaPlayer !== 'function') {
      showPlayerError('The DASH player library could not be loaded. Refresh the page and try again.');
      return false;
    }

    try {
      dashPlayer = window.dashjs.MediaPlayer().create();
      const player = dashPlayer;
      const events = window.dashjs.MediaPlayer.events;
      player.on(events.STREAM_INITIALIZED, () => {
        if (token !== selectionToken) return;
        const reps = typeof player.getRepresentationsByType === 'function'
          ? player.getRepresentationsByType('video') || [] : [];
        qualitySelect.replaceChildren(new Option('Auto', '-1'));
        reps.forEach((rep, index) => {
          const height = Number(rep.height) || 0;
          const rate = Math.round((Number(rep.bandwidth) || 0) / 1000);
          qualitySelect.add(new Option(height ? `${height}p` : `${rate} kbps`, String(index)));
        });
        qualitySelect.disabled = reps.length < 2;
        setPlayerStatus('DASH STREAM READY', true);
      });
      player.on(events.ERROR, (event) => {
        if (token !== selectionToken) return;
        console.error('DASH playback error:', event);
        showPlayerError('DASH playback failed. The MPD, media segments, browser support, CORS or provider authorization may be unavailable.');
      });
      player.initialize(video, url, false);
      const format = $('stream-format');
      if (format) format.textContent = 'MPEG-DASH STREAM';
      return true;
    } catch (error) {
      console.error('DASH initialization failed:', error);
      showPlayerError('Could not initialize DASH playback.');
      clearPlayers();
      return false;
    }
  }

  function loadStream(channel) {
    const streamUrl = String(channel && channel.streamUrl || '').trim();
    if (!streamUrl) {
      setPlayerStatus('AWAITING STREAM SOURCE');
      const format = $('stream-format');
      if (format) format.textContent = 'SOURCE NEEDED';
      return;
    }

    let parsed;
    try { parsed = new URL(streamUrl, window.location.href); }
    catch (_error) {
      showPlayerError('The configured stream URL is not valid.');
      return;
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      showPlayerError('Only HTTP or HTTPS stream URLs are supported.');
      return;
    }

    // This browser player intentionally does not process DRM/licence-protected streams.
    if (/(?:widevine|playready|clearkey|drm|license|licence)/i.test(parsed.href)) {
      showPlayerError('This appears to be a DRM/licence-protected stream. Use the broadcaster’s official viewing option instead.');
      return;
    }

    enablePlayer();
    setPlayerStatus('CONNECTING');
    const token = selectionToken;
    const isHls = /\.m3u8(?:$|[?#])/i.test(parsed.href);
    const isDash = /\.mpd(?:$|[?#])/i.test(parsed.href);

    if (isHls) {
      configureHls(parsed.href, token);
    } else if (isDash) {
      configureDash(parsed.href, token);
    } else {
      video.src = parsed.href;
      video.load();
      const format = $('stream-format');
      if (format) format.textContent = /\.mp4(?:$|[?#])/i.test(parsed.href) ? 'MP4 VIDEO' : 'VIDEO SOURCE';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
    }
  }

  function renderChannels() {
    grid.replaceChildren();
    const count = $('channel-count');
    if (count) count.textContent = `${String(channels.length).padStart(2, '0')} CHANNEL${channels.length === 1 ? '' : 'S'}`;

    if (!channels.length) {
      const empty = document.createElement('p');
      empty.className = 'player-footnote';
      empty.textContent = 'No channels have been added yet. Add an authorized channel entry in channels.js.';
      grid.append(empty);
      return;
    }

    channels.forEach((channel, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'channel-card';
      button.dataset.channelId = safeChannelId(channel);
      button.setAttribute('aria-label', `Open ${channel.name || `Channel ${index + 1}`}`);
      button.setAttribute('aria-pressed', 'false');

      const icon = document.createElement('span');
      icon.className = 'channel-icon';
      icon.textContent = (String(channel.name || 'V').trim().charAt(0) || 'V').toUpperCase();

      const info = document.createElement('span');
      info.className = 'channel-info';
      const title = document.createElement('strong');
      title.textContent = channel.name || `Channel ${index + 1}`;
      const description = document.createElement('small');
      description.textContent = channel.description || channel.category || 'Live channel';
      info.append(title, description);

      const arrow = document.createElement('span');
      arrow.className = 'channel-arrow';
      arrow.textContent = '↗';
      button.append(icon, info, arrow);
      button.addEventListener('click', () => selectChannel(channel, true));
      grid.append(button);
    });
  }

  function setShareLinks() {
    const url = window.location.href;
    const message = 'Check out THE VISIONARY';
    const whatsapp = $('share-whatsapp');
    const telegram = $('share-telegram');
    const facebook = $('share-facebook');
    if (whatsapp) whatsapp.href = `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;
    if (telegram) telegram.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message)}`;
    if (facebook) facebook.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  }

  function selectChannel(channel, pushToHistory) {
    if (!channel) return;
    activeChannel = channel;
    resetPlayer();
    $('player-title').textContent = channel.name || 'Live Channel';
    document.title = `${channel.name || 'Live'} — THE VISIONARY`;

    const activeId = safeChannelId(channel);
    [...grid.querySelectorAll('.channel-card')].forEach((card) => {
      const selected = card.dataset.channelId === activeId;
      card.classList.toggle('active', selected);
      card.setAttribute('aria-pressed', String(selected));
    });

    const destination = `/${encodeURIComponent(activeId)}`;
    if (pushToHistory) window.history.pushState({}, '', destination);
    else window.history.replaceState({}, '', destination);

    loadStream(channel);
    setShareLinks();
  }

  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const temporary = document.createElement('textarea');
    temporary.value = value;
    temporary.setAttribute('readonly', '');
    temporary.style.position = 'fixed';
    temporary.style.opacity = '0';
    document.body.append(temporary);
    temporary.select();
    const copied = document.execCommand('copy');
    temporary.remove();
    return copied;
  }

  async function togglePlayback() {
    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
        endedBanner.hidden = true;
      }
      try { await video.play(); }
      catch (_error) { showToast('Playback could not start. Check the stream source and browser permission.'); }
    } else {
      video.pause();
    }
  }

  function updatePlayButton() {
    const playing = !video.paused && !video.ended;
    playButton.classList.toggle('is-playing', playing);
    playButton.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  function updateMuteButton() {
    const muted = video.muted || video.volume === 0;
    muteButton.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    volumeSlider.value = muted ? '0' : String(video.volume);
  }

  function toggleMiniPlayer() {
    const mini = playerShell.classList.toggle('is-mini');
    miniButton.title = mini ? 'Restore player' : 'Minimize player';
    miniButton.setAttribute('aria-label', mini ? 'Restore player' : 'Minimize player');
    if (mini) $('mini-placeholder')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function toggleFullscreen() {
    try {
      if (playerShell.classList.contains('is-mini')) toggleMiniPlayer();
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (playerCard.requestFullscreen) {
        await playerCard.requestFullscreen();
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      } else {
        showToast('Fullscreen is not supported by this browser.');
      }
    } catch (_error) {
      showToast('Could not enter fullscreen on this device.');
    }
  }

  playButton.addEventListener('click', togglePlayback);
  video.addEventListener('play', updatePlayButton);
  video.addEventListener('pause', updatePlayButton);
  video.addEventListener('ended', showEndedBanner);
  video.addEventListener('waiting', () => setPlayerStatus('BUFFERING'));
  video.addEventListener('playing', () => setPlayerStatus('PLAYING', true));
  video.addEventListener('error', () => {
    if (video.currentSrc && activeChannel) {
      showPlayerError('The media could not be loaded. Verify the source, browser compatibility, CORS permissions and provider availability.');
    }
  });

  muteButton.addEventListener('click', () => {
    video.muted = !video.muted;
    updateMuteButton();
  });
  volumeSlider.addEventListener('input', () => {
    video.volume = Number(volumeSlider.value);
    video.muted = video.volume === 0;
    updateMuteButton();
  });
  qualitySelect.addEventListener('change', () => {
    const index = Number(qualitySelect.value);
    if (hls) {
      hls.currentLevel = index;
    } else if (dashPlayer && typeof dashPlayer.setRepresentationForTypeByIndex === 'function') {
      dashPlayer.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: index < 0 } } } });
      if (index >= 0) dashPlayer.setRepresentationForTypeByIndex('video', index, true);
    }
  });
  miniButton.addEventListener('click', toggleMiniPlayer);
  fullscreenButton.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const fullscreen = Boolean(document.fullscreenElement);
    fullscreenButton.title = fullscreen ? 'Exit fullscreen' : 'Full screen';
    fullscreenButton.setAttribute('aria-label', fullscreen ? 'Exit fullscreen' : 'Full screen');
  });

  $('copy-link').addEventListener('click', async () => {
    try {
      await copyText(window.location.href);
      showToast('Website link copied.');
    } catch (_error) {
      showToast('Copy failed. Please copy the page address manually.');
    }
  });

  $('share-instagram').addEventListener('click', async () => {
    const shareData = {
      title: 'THE VISIONARY',
      text: 'Check out THE VISIONARY',
      url: window.location.href
    };
    if (navigator.share) {
      try { await navigator.share(shareData); }
      catch (error) {
        if (error && error.name !== 'AbortError') showToast('Could not open the share menu.');
      }
      return;
    }
    try {
      await copyText(window.location.href);
      window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
      showToast('Link copied. Paste it into your Instagram post or message.');
    } catch (_error) {
      showToast('Copy failed. Please copy the page address manually.');
    }
  });

  window.addEventListener('popstate', () => {
    const channel = channelFromUrl();
    if (channel) selectChannel(channel, false);
  });
  window.addEventListener('pagehide', clearPlayers);

  const year = $('year');
  if (year) year.textContent = String(new Date().getFullYear());
  renderChannels();
  const initialChannel = channelFromUrl();
  if (initialChannel) selectChannel(initialChannel, false);
  else setPlayerStatus('PLAYER READY');
  setShareLinks();
})();
