(() => {
  'use strict';

  const channels = Array.isArray(window.VISIONARY_CHANNELS) ? window.VISIONARY_CHANNELS : [];
  const $ = (id) => document.getElementById(id);
  const grid = $('channel-grid');
  const video = $('video');
  const playerCard = $('player-card');
  const playerShell = $('player-shell');
  const placeholder = $('player-placeholder');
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
  let toastTimer = null;
  let activeChannelId = '';

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function safeChannelId(channel) {
    return String(channel.id || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');
  }

  function channelFromUrl() {
    const queryId = new URLSearchParams(window.location.search).get('channel');
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const pathId = pathParts.length === 1 && pathParts[0] !== 'index.html' ? decodeURIComponent(pathParts[0]) : '';
    const requested = queryId || pathId;
    return channels.find((channel) => safeChannelId(channel) === requested) || channels[0] || null;
  }

  function updateAddress(channel) {
    if (!channel) return;
    window.history.replaceState({}, '', `/${encodeURIComponent(safeChannelId(channel))}`);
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

  function clearHls() {
    if (hls) {
      hls.destroy();
      hls = null;
    }
  }

  function resetPlayer() {
    clearHls();
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.classList.remove('is-active');
    placeholder.hidden = false;
    errorBox.hidden = true;
    playerShell.classList.remove('is-mini');
    miniButton.title = 'Minimize player';
    miniButton.setAttribute('aria-label', 'Minimize player');
    playButton.classList.remove('is-playing');
    playButton.setAttribute('aria-label', 'Play');
    qualitySelect.replaceChildren(new Option('Auto', '-1'));
    qualitySelect.disabled = true;
    setControlsEnabled(false);
    $('stream-format').textContent = 'HLS / MP4 READY';
  }

  function showPlayerError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    setPlayerStatus('STREAM ERROR');
    showToast(message);
  }

  function enablePlayer() {
    placeholder.hidden = true;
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
        const option = new Option(`${height}p`, String(level.index));
        qualitySelect.add(option);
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
        maxBufferLength: 30
      });
      hls.on(window.Hls.Events.MEDIA_ATTACHED, () => hls.loadSource(url));
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        populateQualities(hls.levels || []);
        setPlayerStatus('STREAM READY', true);
      });
      hls.on(window.Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const level = hls.levels[data.level];
        if (level && level.height) $('stream-format').textContent = `${level.height}P STREAM`;
      });
      hls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          showPlayerError('The stream could not be played. Check the stream URL and provider permissions.');
          clearHls();
        }
      });
      hls.attachMedia(video);
      $('stream-format').textContent = 'HLS STREAM';
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      $('stream-format').textContent = 'HLS · DEVICE PLAYBACK';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
      video.addEventListener('loadedmetadata', () => setPlayerStatus('STREAM READY', true), { once: true });
      video.load();
    } else {
      showPlayerError('This browser cannot play HLS directly. Try a supported browser or an official embed player.');
      return false;
    }
    return true;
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
    if (isHls) {
      if (!configureHls(parsed.href)) return;
    } else {
      video.src = parsed.href;
      $('stream-format').textContent = /\.mp4($|[?#])/i.test(parsed.href) ? 'MP4 VIDEO' : 'VIDEO STREAM';
      qualitySelect.replaceChildren(new Option('Auto', '-1'));
      qualitySelect.disabled = true;
      video.addEventListener('loadedmetadata', () => setPlayerStatus('STREAM READY', true), { once: true });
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
    if (pushToHistory) {
      window.history.pushState({}, '', `/${encodeURIComponent(activeChannelId)}`);
    } else {
      updateAddress(channel);
    }
    loadStream(channel);
    setShareLinks();
  }

  async function togglePlayback() {
    if (video.paused) {
      try {
        await video.play();
      } catch (_error) {
        showToast('Playback could not start. Check the stream source.');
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
      if (playerCard.requestFullscreen) {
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

  function toggleMiniPlayer() {
    const isMini = playerShell.classList.toggle('is-mini');
    miniButton.title = isMini ? 'Restore player' : 'Minimize player';
    miniButton.setAttribute('aria-label', isMini ? 'Restore player' : 'Minimize player');
    if (isMini) {
      $('mini-placeholder').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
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
  video.addEventListener('ended', updatePlayButton);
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
    if (hls) hls.currentLevel = Number(qualitySelect.value);
  });
  miniButton.addEventListener('click', toggleMiniPlayer);
  fullscreenButton.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const inFullscreen = Boolean(document.fullscreenElement);
    fullscreenButton.title = inFullscreen ? 'Exit fullscreen' : 'Full screen';
    fullscreenButton.setAttribute('aria-label', inFullscreen ? 'Exit fullscreen' : 'Full screen');
  });
  video.addEventListener('error', () => {
    if (video.currentSrc) showPlayerError('The media could not be loaded. Verify the URL, CORS settings and stream availability.');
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
      try {
        await navigator.share(shareData);
      } catch (error) {
        if (error && error.name !== 'AbortError') showToast('Could not open the share menu.');
      }
      return;
    }
    const instagramTab = window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
    try {
      await copyText(window.location.href);
      if (!instagramTab) showToast('Link copied. Open Instagram and paste it.');
      else showToast('Link copied. Paste it into Instagram.');
    } catch (_error) {
      showToast('Copy failed. Please copy the page address manually.');
    }
  });

  window.addEventListener('popstate', () => {
    const channel = channelFromUrl();
    if (channel) selectChannel(channel, false);
  });
  window.addEventListener('pagehide', clearHls);

  $('year').textContent = String(new Date().getFullYear());
  renderChannels();
  const initialChannel = channelFromUrl();
  if (initialChannel) selectChannel(initialChannel, false);
  setShareLinks();
})();
