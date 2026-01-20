const log = (...args) => console.log('[YTPPM-BG]', ...args);

const tabPanelState = new Map();

const getTabPanelState = (tabId) => {
  if (tabPanelState.has(tabId)) {
    return tabPanelState.get(tabId);
  }
  const initialState = { isFullscreen: false, pendingEnable: false };
  tabPanelState.set(tabId, initialState);
  return initialState;
};

chrome.runtime.onInstalled.addListener(() => {
  log('Extension installed');
});

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (!tab.url || !tab.url.includes('youtube.com')) {
    return;
  }

  try {
    log('Setting side panel options for tab', tabId, tab.url);
    await chrome.sidePanel.setOptions({
      tabId,
      path: 'sidepanel.html',
      enabled: true,
    });
  } catch (error) {
    console.error('[YTPPM-BG] Error setting panel options:', error);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabPanelState.delete(tabId);
});

let syncInterval = null;
let lastActiveTabUrl = null;

chrome.runtime.onStartup.addListener(startYouTubeSync);
chrome.runtime.onInstalled.addListener(startYouTubeSync);

function startYouTubeSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
  }
  syncInterval = setInterval(checkActiveYouTubeTab, 2000);
}

function stopYouTubeSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

async function checkActiveYouTubeTab() {
  try {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!activeTab?.url) return;

    if (activeTab.url.includes('youtube.com/watch')) {
      const urlChanged = activeTab.url !== lastActiveTabUrl;
      lastActiveTabUrl = activeTab.url;

      if (urlChanged) {
        const syncData = parseYouTubeUrl(activeTab.url);
        if (syncData) {
          chrome.runtime.sendMessage({ type: 'YOUTUBE_SYNC_UPDATE', data: syncData }).catch(() => {});
        }
      }
    } else if (lastActiveTabUrl) {
      lastActiveTabUrl = null;
      chrome.runtime.sendMessage({ type: 'YOUTUBE_SYNC_CLEAR' }).catch(() => {});
    }
  } catch (error) {
    console.error('[YTPPM-BG] Error checking active YouTube tab:', error);
  }
}

function parseYouTubeUrl(url) {
  try {
    const urlObj = new URL(url);
    const videoId = urlObj.searchParams.get('v');
    const playlistId = urlObj.searchParams.get('list');
    const index = urlObj.searchParams.get('index');

    if (videoId) {
      return {
        videoId,
        playlistId,
        index: index ? parseInt(index, 10) : null,
        timestamp: Date.now(),
      };
    }
  } catch (error) {
    console.error('[YTPPM-BG] Error parsing YouTube URL:', error);
  }
  return null;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_ACCESS_TOKEN') {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) {
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ token });
      }
    });
    return true;
  }

  if (request.type === 'GET_TAB_CONTEXT') {
    const tabId = sender?.tab?.id ?? null;
    const windowId = sender?.tab?.windowId ?? null;
    log('Providing tab context', { tabId, windowId });
    sendResponse({ tabId, windowId });
    return;
  }

  if (request.type === 'ENABLE_SIDE_PANEL') {
    const tabId = sender?.tab?.id ?? null;
    if (tabId == null) {
      sendResponse({ success: false, reason: 'NO_TAB' });
      return;
    }

    log('ENABLE_SIDE_PANEL request', { tabId, reason: request.reason });
    const state = getTabPanelState(tabId);

    if (state.isFullscreen) {
      state.pendingEnable = true;
      log('ENABLE_SIDE_PANEL deferred (tab fullscreen)', { tabId, reason: request.reason });
      sendResponse({ success: true, tabId, deferred: true });
      return;
    }

    state.pendingEnable = false;
    chrome.sidePanel
      .setOptions({ tabId, enabled: true, path: 'sidepanel.html' })
      .then(() => {
        log('ENABLE_SIDE_PANEL success', { tabId });
        sendResponse({ success: true, tabId });
      })
      .catch((error) => {
        console.error('[YTPPM-BG] ENABLE_SIDE_PANEL failed', { tabId, error });
        sendResponse({ success: false, tabId, error: error?.message });
      });

    return true;
  }

  if (request.type === 'START_YOUTUBE_SYNC') {
    startYouTubeSync();
    sendResponse({ success: true });
    return;
  }

  if (request.type === 'STOP_YOUTUBE_SYNC') {
    stopYouTubeSync();
    sendResponse({ success: true });
    return;
  }

  if (request.type === 'GET_CURRENT_YOUTUBE_TAB') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (activeTab?.url?.includes('youtube.com/watch')) {
        const syncData = parseYouTubeUrl(activeTab.url);
        sendResponse({ data: syncData });
      } else {
        sendResponse({ data: null });
      }
    });
    return true;
  }

  if (request.type === 'YOUTUBE_FULLSCREEN_CHANGE') {
    const tabId = sender?.tab?.id ?? request.tabId ?? null;
    const isFullscreen = Boolean(request.isFullscreen);

    if (tabId == null) {
      sendResponse({ success: false, reason: 'NO_TAB' });
      return;
    }

    log('Toggling side panel for fullscreen change', { tabId, isFullscreen });
    const state = getTabPanelState(tabId);
    state.isFullscreen = isFullscreen;

    let action;

    if (isFullscreen) {
      state.pendingEnable = false;
      action = chrome.sidePanel.setOptions({ tabId, enabled: false });
    } else {
      const shouldOpen = state.pendingEnable;
      state.pendingEnable = false;
      action = chrome.sidePanel
        .setOptions({ tabId, enabled: true, path: 'sidepanel.html' })
        .then(() => {
          if (shouldOpen && typeof chrome?.sidePanel?.open === 'function') {
            return chrome.sidePanel.open({ tabId }).catch((error) => {
              console.error('[YTPPM-BG] Error opening side panel post-fullscreen', { tabId, error });
            });
          }
          return undefined;
        });
    }

    action
      .then(() => {
        log('Side panel state updated', { tabId, isFullscreen });
        sendResponse({ success: true, tabId, isFullscreen });
      })
      .catch((error) => {
        console.error('[YTPPM-BG] Error toggling side panel state', { tabId, error });
        sendResponse({ success: false, tabId, isFullscreen, error: error?.message });
      });

    return true;
  }
});
