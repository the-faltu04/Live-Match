(() => {
  'use strict';

  const channels = Array.isArray(window.VISIONARY_CHANNELS) ? window.VISIONARY_CHANNELS : [];
  const $ = (id) => document.getElementById(id);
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

  let activeChannel = null;
  let hls = null;
  let dashPlayer = null;
  let toastTimer = null;
  let activeChannelId = '';

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function safeChannelId(channel) {
    return String(channel.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '-');
  }

  function channelFromUrl() {
    const queryId = new URLSearchParams(window.location.search).get('channel');
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const pathId = pathParts.length === 1 && pathParts[0] !== 'index.html' ? decodeURIComponent(pathParts[0]) : '';
    const requested = queryId || pathId;
    return channels.find((channel) => safeChannelId(channel) === requested) || channels[0] || null;
  }

  function updateAddress(channel) {
    if (channel) window.history.replaceState({}, '', `/${encodeURIComponent(safeChannelId(channel))}`);
  }

  function renderChannels() {
    grid.replaceChildren();
    $('channel-count').textContent = `${String(channels.length).padStart(2, '0')} CHANNEL${channels.length === 1 ? '' : 'S'}`;

    if (!channels.length) {
      const empty = document.createElement('p');
      empty.className = 'player-footnote';
      empty.textContent = 'No channels have been added yet. Add one in channels.js.';
      grid.append(empty);
      return;
    }

    channels.forEach((channel, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'channel-card';
      button.dataset.channelId = safeChannelId(channel);
      button.setAttribute('aria-label', `Open ${channel.name || `Channel ${index + 1}`}`);

      const icon = document.createElement('span');
      icon.className = 'channel-icon';
      icon.textContent = (channel.name || 'V').trim().charAt(0).toUpperCase();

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

  function setControlsEnabled(enabled) {
    [playButton, muteButton, volumeSlider, miniButton, fullscreenButton].forEach((control) => {
      control.disabled = !enabled;
    });
    qualitySelect.disabled = !enabled || qualitySelect.options.length < 2;
  }

  function setPlayerStatus(message, connected = false) {
    const status = $('player-status');
    status.innerHTML = `<span class="status-dot"></span> ${message}`;
    const dot = status.querySelector('.status-dot');
    if (dot && connected) {
      dot.style.background = '#38d69b';
      dot.style.boxShadow = '0 0 10px rgba(56,214,155,.65)';
    }
  }

  function clearPlayers() {
    if (hls) {
      hls.destroy();
      hls = null;
    }
    if (dashPlayer) {
      try { dashPlayer.reset(); } catch (error) { console.warn('DASH cleanup:', error); }
      dashPlayer = null;
    }
  }

  function hideNotices() {
    endedBanner.hidden = true;
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  function showEndedBanner() {
    errorBox.hidden = true;
    endedBanner.hidden = false;
    setPlayerStatus('STREAM ENDED');
    playButton.classList.remove('is-playing');
    playButton.setAttribute('aria-label', 'Play');
  }

  function resetPlayer() {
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
    qualitySelect.disabled = true;
    setControlsEnabled(false);
    $('stream-format').textContent = 'HLS / MP4 / DASH READY';
  }

  function showPlayerError(message) {
    endedBanner.hidden = true;
    errorBox.textContent = message;
    errorBox.hidden = false;
    setPlayerStatus('PLAYBACK ERROR');
    showToast(message);
  }

  function enablePlayer() {
    placeholder.hidden = true;
    endedBanner.hidden = true;
    errorBox.hidden = true;
    video.classList.add('is-active');
    setControlsEnabled(true);
  }

  function populateQualities(levels) {
    const selected = qualitySelect.value;
    qualitySelect.replaceChildren(new Option('Auto', '-1'));
    const unique = new Set();
    levels
      .map((level, index) => ({ ...level, index }))
      .sort((a, b) => (a.height || 0) - (b.height || 0))
      .forEach((level) => {
        const height = Number(level.height) || 0;
        if (!height || unique.has(height)) return;
        unique.add(height);
        qualitySelect.add(new Option(`${height}p`, String(level.index)));
      });
    qualitySelect.value = [...qualitySelect.options].some((option) => option.value === selected) ? selected : '-1';
    qualitySelect.disabled = unique.size === 0;
  }

  function configureHls(url) {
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
      hls.on(window.Hls.Events.MEDIA_ATTACHED, () => hls.loadSource(url));
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        populateQualities(hls.levels || []);
        setPlayerStatus('STREAM READY', true);
      });
      hls.on(window.Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const level = hls.levels[data.level];
        if (level && level.height) $('stream-format').textContent = `${level.height}P HLS`;
      });
      hls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          setPlayerStatus('RECONNECTING');
          hls.startLoad();
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          setPlayerStatus('RECOVERING');
          hls.recoverMediaError();
        } else {
          showPlayerError('HLS playback failed. Check the manifest, media segments, CORS permissions and stream availability.');
          clearPlayers();
        }
      });
      hls.attachMedia(video);
      $('stream-format').textContent = 'HLS STREAM';
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      $('stream-format').textContent = 'HLS · NATIVE DEVICE PLAYBACK';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
      video.load();
    } else {
      showPlayerError('This browser does not support HLS playback.');
      return false;
    }
    return true;
  }

  function populateDashQualities() {
    if (!dashPlayer || typeof dashPlayer.getRepresentationsByType !== 'function') return;
    const representations = dashPlayer.getRepresentationsByType('video') || [];
    qualitySelect.replaceChildren(new Option('Auto', '-1'));
    representations.forEach((representation, index) => {
      const height = Number(representation.height) || 0;
      const bandwidth = Math.round((Number(representation.bandwidth) || 0) / 1000);
      const label = height ? `${height}p` : `${bandwidth} kbps`;
      qualitySelect.add(new Option(label, String(index)));
    });
    qualitySelect.disabled = representations.length < 2;
  }

  function configureDash(url) {
    if (!window.dashjs || typeof window.dashjs.MediaPlayer !== 'function') {
      showPlayerError('The DASH player library could not be loaded. Refresh the page and try again.');
      return false;
    }

    try {
      dashPlayer = window.dashjs.MediaPlayer().create();
      const events = window.dashjs.MediaPlayer.events;
      dashPlayer.on(events.STREAM_INITIALIZED, () => {
        populateDashQualities();
        setPlayerStatus('DASH STREAM READY', true);
      });
      dashPlayer.on(events.ERROR, (event) => {
        console.error('DASH playback error:', event);
        showPlayerError('DASH playback failed. The MPD, media segments, browser support, CORS or provider authorization may be unavailable.');
      });
      dashPlayer.initialize(video, url, false);
      $('stream-format').textContent = 'MPEG-DASH STREAM';
      return true;
    } catch (error) {
      console.error('DASH initialization failed:', error);
      showPlayerError('Could not initialize DASH playback.');
      clearPlayers();
      return false;
    }
  }

  function loadStream(channel) {
    const streamUrl = String(channel.streamUrl || '').trim();
    if (!streamUrl) {
      setPlayerStatus('AWAITING STREAM SOURCE');
      $('stream-format').textContent = 'SOURCE NEEDED';
      return;
    }

    let parsed;
    try {
      parsed = new URL(streamUrl, window.location.href);
    } catch (_error) {
      showPlayerError('The configured stream URL is not valid.');
      return;
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      showPlayerError('Only HTTP or HTTPS stream URLs are supported.');
      return;
    }

    enablePlayer();
    setPlayerStatus('CONNECTING');
    const isHls = /\.m3u8($|[?#])/i.test(parsed.href);
    const isDash = /\.mpd$/i.test(parsed.pathname);
    if (isHls) {
      if (!configureHls(parsed.href)) return;
    } else if (isDash) {
      if (!configureDash(parsed.href)) return;
    } else {
      video.src = parsed.href;
      $('stream-format').textContent = /\.mp4($|[?#])/i.test(parsed.href) ? 'MP4 VIDEO' : 'VIDEO SOURCE';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
      video.load();
    }
  }

  function selectChannel(channel, pushToHistory) {
    if (!channel) return;
    activeChannel = channel;
    activeChannelId = safeChannelId(channel);
    resetPlayer();
    $('player-title').textContent = channel.name || 'Live Channel';
    document.title = `${channel.name || 'Live'} — THE VISIONARY`;
    [...grid.querySelectorAll('.channel-card')].forEach((card) => {
      const isActive = card.dataset.channelId === activeChannelId;
      card.classList.toggle('active', isActive);
      card.setAttribute('aria-pressed', String(isActive));
    });
    if (pushToHistory) window.history.pushState({}, '', `/${encodeURIComponent(activeChannelId)}`);
    else updateAddress(channel);
    loadStream(channel);
    setShareLinks();
  }

  async function togglePlayback() {
    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
        endedBanner.hidden = true;
      }
      try {
        await video.play();
      } catch (_error) {
        showToast('Playback could not start. Check the stream source and browser permission.');
      }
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

  async function toggleFullscreen() {
    try {
      if (playerShell.classList.contains('is-mini')) toggleMiniPlayer();
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (playerCard.requestFullscreen) await playerCard.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else showToast('Fullscreen is not supported by this browser.');
    } catch (_error) {
      showToast('Could not enter fullscreen on this device.');
    }
  }

  function toggleMiniPlayer() {
    const isMini = playerShell.classList.toggle('is-mini');
    miniButton.title = isMini ? 'Restore player' : 'Minimize player';
    miniButton.setAttribute('aria-label', isMini ? 'Restore player' : 'Minimize player');
    if (isMini) $('mini-placeholder').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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

  function setShareLinks() {
    const url = window.location.href;
    const text = 'Check out THE VISIONARY';
    $('share-whatsapp').href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
    $('share-telegram').href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    $('share-facebook').href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  }

  playButton.addEventListener('click', togglePlayback);
  video.addEventListener('play', updatePlayButton);
  video.addEventListener('pause', updatePlayButton);
  video.addEventListener('ended', showEndedBanner);
  video.addEventListener('waiting', () => setPlayerStatus('BUFFERING'));
  video.addEventListener('playing', () => setPlayerStatus('PLAYING', true));
  video.addEventListener('error', () => {
    if (video.currentSrc) showPlayerError('The media could not be loaded. Verify the stream URL, CORS permissions and stream availability.');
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
      return;
    }
    if (dashPlayer && typeof dashPlayer.setRepresentationForTypeByIndex === 'function') {
      dashPlayer.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: index < 0 } } } });
      if (index >= 0) dashPlayer.setRepresentationForTypeByIndex('video', index, true);
    }
  });
  miniButton.addEventListener('click', toggleMiniPlayer);
  fullscreenButton.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const inFullscreen = Boolean(document.fullscreenElement);
    fullscreenButton.title = inFullscreen ? 'Exit fullscreen' : 'Full screen';
    fullscreenButton.setAttribute('aria-label', inFullscreen ? 'Exit fullscreen' : 'Full screen');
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
    const shareData = { title: 'THE VISIONARY', text: 'Check out THE VISIONARY', url: window.location.href };
    if (navigator.share) {
      try { await navigator.share(shareData); }
      catch (error) { if (error && error.name !== 'AbortError') showToast('Could not open the share menu.'); }
      return;
    }
    const instagramTab = window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    try {
      await copyText(window.location.href);
      showToast(instagramTab ? 'Link copied. Paste it into Instagram.' : 'Link copied. Open Instagram and paste it.');
    } catch (_error) {
      showToast('Copy failed. Please copy the page address manually.');
    }
  });

  window.addEventListener('popstate', () => {
    const channel = channelFromUrl();
    if (channel) selectChannel(channel, false);
  });
  window.addEventListener('pagehide', clearPlayers);

  $('year').textContent = String(new Date().getFullYear());
  renderChannels();
  const initialChannel = channelFromUrl();
  if (initialChannel) selectChannel(initialChannel, false);
  setShareLinks();
})();
