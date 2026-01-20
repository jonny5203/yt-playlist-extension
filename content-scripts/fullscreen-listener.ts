(function () {
  if (!chrome?.runtime?.id) {
    return;
  }

  if (!location.hostname.includes('youtube.com')) {
    return;
  }

  const log = (...args: unknown[]) => console.log('[YTPPM-CS]', ...args);

  const getPlayer = (): HTMLElement | null => document.querySelector('.html5-video-player');

  type FullscreenState = 'idle' | 'entering' | 'entered' | 'leaving';
  let tabId: number | null = null;
  let state: FullscreenState = 'idle';
  let pendingEnable = false;
  let player: HTMLElement | null = null;
  let classMutationObserver: MutationObserver | null = null;
  let finderObserver: MutationObserver | null = null;

  const fetchTabContext = () => {
    log('Fetching tab context');
    chrome.runtime.sendMessage({ type: 'GET_TAB_CONTEXT' }, (response) => {
      if (chrome.runtime.lastError) {
        log('Tab context fetch failed', chrome.runtime.lastError);
        return;
      }
      if (response && typeof response.tabId === 'number') {
        tabId = response.tabId;
        log('Tab context resolved', response);
      }
    });
  };

  fetchTabContext();

  const notifyBackground = (isFullscreen: boolean) => {
    log('notifyBackground', { isFullscreen, state });
    chrome.runtime.sendMessage({ type: 'YOUTUBE_FULLSCREEN_CHANGE', isFullscreen }, (response) => {
      if (chrome.runtime.lastError) {
        log('notifyBackground error', chrome.runtime.lastError);
        return;
      }
      log('notifyBackground response', response);
      if (!isFullscreen && response?.tabId) {
        tabId = response.tabId;
      }
    });
  };

  const tryEnablePanel = (stage: string) => {
    if (!tabId) {
      log('tryEnablePanel aborted: no tabId', { stage });
      fetchTabContext();
      return;
    }
    log('Enabling panel', { tabId, stage });
    try {
      const result = chrome.sidePanel.open({ tabId });
      if (result?.then) {
        result
          .then(() => {
            log('sidePanel.open resolved', { stage });
          })
          .catch((error) => {
            log('sidePanel.open rejected', { stage, error });
          });
      } else {
        log('sidePanel.open invoked (no promise)', { stage });
      }
    } catch (error) {
      log('sidePanel.open threw', { stage, error });
    }
  };

  const handleFullscreenChange = () => {
    if (!player) return;
    const isFullscreen = player.classList.contains('ytp-fullscreen');
    log('handleFullscreenChange', { isFullscreen, state, pendingEnable });

    if (isFullscreen) {
      state = 'entered';
      pendingEnable = false;
      notifyBackground(true);
    } else {
      if (state === 'entered' || state === 'leaving') {
        notifyBackground(false);
        if (pendingEnable) {
          tryEnablePanel('mutation-exit');
          pendingEnable = false;
        }
      }
      state = 'idle';
    }
  };

  const scheduleRestore = (reason: string) => {
    if (state === 'entering' || state === 'entered') {
      log('scheduleRestore ignored, still fullscreen', { state, reason });
      return;
    }

    pendingEnable = true;
    log('scheduleRestore pending enable', { reason, tabId });

    chrome.runtime.sendMessage({ type: 'ENABLE_SIDE_PANEL', reason }, (response) => {
      if (chrome.runtime.lastError) {
        log('ENABLE_SIDE_PANEL message failed', chrome.runtime.lastError);
        return;
      }

      if (typeof response?.tabId === 'number') {
        tabId = response.tabId;
      }

      if (!player?.classList.contains('ytp-fullscreen') && pendingEnable) {
        log('ENABLE_SIDE_PANEL callback opening panel');
        tryEnablePanel(`${reason}-callback`);
        pendingEnable = false;
      }
    });
  };

  const openPanelFromShortcut = (reason: string) => {
    if (player?.classList.contains('ytp-fullscreen')) {
      log('openPanelFromShortcut deferred, player fullscreen', { reason });
      state = 'leaving';
      scheduleRestore(`${reason}-fullscreen`);
      return;
    }

    pendingEnable = false;
    chrome.runtime.sendMessage({ type: 'ENABLE_SIDE_PANEL', reason }, (response) => {
      if (chrome.runtime.lastError) {
        log('ENABLE_SIDE_PANEL shortcut message failed', chrome.runtime.lastError);
        return;
      }

      if (typeof response?.tabId === 'number') {
        tabId = response.tabId;
      }

      if (response?.deferred) {
        log('ENABLE_SIDE_PANEL shortcut deferred by background', { reason });
        pendingEnable = true;
        return;
      }

      tryEnablePanel(`${reason}-shortcut`);
    });
  };

  const pointerListener = (event: Event) => {
    if (!player) return;
    const toggleButton = (event.target as HTMLElement | null)?.closest('.ytp-fullscreen-button, .ytp-size-button');
    if (toggleButton && player.classList.contains('ytp-fullscreen')) {
      log('Pointer exit gesture detected');
      state = 'leaving';
      scheduleRestore('pointer');
    }
  };

  const keyListener = (event: KeyboardEvent) => {
    if (!player) return;
    const target = event.target as HTMLElement | null;
    const isEditableTarget = Boolean(target?.closest('input, textarea, [contenteditable="true"]')) || Boolean(target?.isContentEditable);
    const key = event.key?.toLowerCase();
    if (key === 'escape' || key === 'esc') {
      if (player.classList.contains('ytp-fullscreen')) {
        log('Keyboard exit gesture detected', { key, fullscreen: true });
        state = 'leaving';
        scheduleRestore('keyboard');
      } else {
        log('Keyboard shortcut to open panel (Escape)');
        pendingEnable = false;
        tryEnablePanel('keyboard-escape');
      }
    } else if (key === 'f' && player.classList.contains('ytp-fullscreen')) {
      log('Keyboard exit gesture detected', { key, fullscreen: true });
      state = 'leaving';
      scheduleRestore('keyboard-f');
    } else if (key === 'delete') {
      if (isEditableTarget) {
        log('Keyboard delete ignored on editable element');
        return;
      }

      log('Keyboard shortcut to open panel (Delete)');
      openPanelFromShortcut('keyboard-delete');
    }
  };

  const dblClickListener = () => {
    if (!player || !player.classList.contains('ytp-fullscreen')) {
      return;
    }
    log('Double-click exit gesture detected');
    state = 'leaving';
    scheduleRestore('dblclick');
  };

  const attachListeners = (target: HTMLElement) => {
    target.addEventListener('pointerdown', pointerListener, true);
    window.addEventListener('keydown', keyListener, true);
    target.addEventListener('dblclick', dblClickListener, true);
  };

  const detachListeners = (target: HTMLElement) => {
    target.removeEventListener('pointerdown', pointerListener, true);
    window.removeEventListener('keydown', keyListener, true);
    target.removeEventListener('dblclick', dblClickListener, true);
  };

  const observePlayer = (target: HTMLElement) => {
    if (player === target) {
      return;
    }
    if (player) {
      detachListeners(player);
    }

    player = target;
    state = player.classList.contains('ytp-fullscreen') ? 'entered' : 'idle';
    pendingEnable = false;

    attachListeners(player);

    if (classMutationObserver) {
      classMutationObserver.disconnect();
    }

    classMutationObserver = new MutationObserver(handleFullscreenChange);
    classMutationObserver.observe(player, { attributes: true, attributeFilter: ['class'] });

    log('Player observer attached', { state });
  };

  const watchForPlayer = () => {
    const existing = getPlayer();
    if (existing) {
      observePlayer(existing);
      return;
    }

    if (finderObserver) {
      finderObserver.disconnect();
    }

    finderObserver = new MutationObserver(() => {
      const nextPlayer = getPlayer();
      if (nextPlayer) {
        finderObserver?.disconnect();
        observePlayer(nextPlayer as HTMLElement);
      }
    });

    finderObserver.observe(document.documentElement, { childList: true, subtree: true });
  };

  document.addEventListener('yt-navigate-start', () => {
    log('yt-navigate-start');
    pendingEnable = false;
    state = 'idle';
  });

  document.addEventListener('yt-navigate-finish', () => {
    log('yt-navigate-finish');
    watchForPlayer();
  });

  document.addEventListener('fullscreenchange', () => {
    const isFull = Boolean(document.fullscreenElement);
    log('document fullscreenchange', { isFull, pendingEnable, state });
    if (!isFull && pendingEnable) {
      tryEnablePanel('doc-fullscreenchange');
      pendingEnable = false;
    }
  });

  watchForPlayer();
})();
