// content-scripts/fullscreen-listener.ts
(function() {
  if (!chrome?.runtime?.id) {
    return;
  }
  if (!location.hostname.includes("youtube.com")) {
    return;
  }
  const log = (...args) => console.log("[YTPPM-CS]", ...args);
  const getPlayer = () => document.querySelector(".html5-video-player");
  let tabId = null;
  let state = "idle";
  let pendingEnable = false;
  let player = null;
  let classMutationObserver = null;
  let finderObserver = null;
  const fetchTabContext = () => {
    log("Fetching tab context");
    chrome.runtime.sendMessage({ type: "GET_TAB_CONTEXT" }, (response) => {
      if (chrome.runtime.lastError) {
        log("Tab context fetch failed", chrome.runtime.lastError);
        return;
      }
      if (response && typeof response.tabId === "number") {
        tabId = response.tabId;
        log("Tab context resolved", response);
      }
    });
  };
  fetchTabContext();
  const notifyBackground = (isFullscreen) => {
    log("notifyBackground", { isFullscreen, state });
    chrome.runtime.sendMessage({ type: "YOUTUBE_FULLSCREEN_CHANGE", isFullscreen }, (response) => {
      if (chrome.runtime.lastError) {
        log("notifyBackground error", chrome.runtime.lastError);
        return;
      }
      log("notifyBackground response", response);
      if (!isFullscreen && response?.tabId) {
        tabId = response.tabId;
      }
    });
  };
  const tryEnablePanel = (stage) => {
    if (!tabId) {
      log("tryEnablePanel aborted: no tabId", { stage });
      fetchTabContext();
      return;
    }
    log("Enabling panel", { tabId, stage });
    try {
      const result = chrome.sidePanel.open({ tabId });
      if (result?.then) {
        result.then(() => {
          log("sidePanel.open resolved", { stage });
        }).catch((error) => {
          log("sidePanel.open rejected", { stage, error });
        });
      } else {
        log("sidePanel.open invoked (no promise)", { stage });
      }
    } catch (error) {
      log("sidePanel.open threw", { stage, error });
    }
  };
  const handleFullscreenChange = () => {
    if (!player) return;
    const isFullscreen = player.classList.contains("ytp-fullscreen");
    log("handleFullscreenChange", { isFullscreen, state, pendingEnable });
    if (isFullscreen) {
      state = "entered";
      pendingEnable = false;
      notifyBackground(true);
    } else {
      if (state === "entered" || state === "leaving") {
        notifyBackground(false);
        if (pendingEnable) {
          tryEnablePanel("mutation-exit");
          pendingEnable = false;
        }
      }
      state = "idle";
    }
  };
  const scheduleRestore = (reason) => {
    if (state === "entering" || state === "entered") {
      log("scheduleRestore ignored, still fullscreen", { state, reason });
      return;
    }
    pendingEnable = true;
    log("scheduleRestore pending enable", { reason, tabId });
    chrome.runtime.sendMessage({ type: "ENABLE_SIDE_PANEL", reason }, (response) => {
      if (chrome.runtime.lastError) {
        log("ENABLE_SIDE_PANEL message failed", chrome.runtime.lastError);
        return;
      }
      if (typeof response?.tabId === "number") {
        tabId = response.tabId;
      }
      if (!player?.classList.contains("ytp-fullscreen") && pendingEnable) {
        log("ENABLE_SIDE_PANEL callback opening panel");
        tryEnablePanel(`${reason}-callback`);
        pendingEnable = false;
      }
    });
  };
  const pointerListener = (event) => {
    if (!player) return;
    const toggleButton = event.target?.closest(".ytp-fullscreen-button, .ytp-size-button");
    if (toggleButton && player.classList.contains("ytp-fullscreen")) {
      log("Pointer exit gesture detected");
      state = "leaving";
      scheduleRestore("pointer");
    }
  };
  const keyListener = (event) => {
    if (!player) return;
    const key = event.key?.toLowerCase();
    if (key === "escape" || key === "esc") {
      if (player.classList.contains("ytp-fullscreen")) {
        log("Keyboard exit gesture detected", { key, fullscreen: true });
        state = "leaving";
        scheduleRestore("keyboard");
      } else {
        log("Keyboard shortcut to open panel (Escape)");
        pendingEnable = false;
        tryEnablePanel("keyboard-escape");
      }
    } else if (key === "f" && player.classList.contains("ytp-fullscreen")) {
      log("Keyboard exit gesture detected", { key, fullscreen: true });
      state = "leaving";
      scheduleRestore("keyboard-f");
    }
  };
  const dblClickListener = () => {
    if (!player || !player.classList.contains("ytp-fullscreen")) {
      return;
    }
    log("Double-click exit gesture detected");
    state = "leaving";
    scheduleRestore("dblclick");
  };
  const attachListeners = (target) => {
    target.addEventListener("pointerdown", pointerListener, true);
    window.addEventListener("keydown", keyListener, true);
    target.addEventListener("dblclick", dblClickListener, true);
  };
  const detachListeners = (target) => {
    target.removeEventListener("pointerdown", pointerListener, true);
    window.removeEventListener("keydown", keyListener, true);
    target.removeEventListener("dblclick", dblClickListener, true);
  };
  const observePlayer = (target) => {
    if (player === target) {
      return;
    }
    if (player) {
      detachListeners(player);
    }
    player = target;
    state = player.classList.contains("ytp-fullscreen") ? "entered" : "idle";
    pendingEnable = false;
    attachListeners(player);
    if (classMutationObserver) {
      classMutationObserver.disconnect();
    }
    classMutationObserver = new MutationObserver(handleFullscreenChange);
    classMutationObserver.observe(player, { attributes: true, attributeFilter: ["class"] });
    log("Player observer attached", { state });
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
        observePlayer(nextPlayer);
      }
    });
    finderObserver.observe(document.documentElement, { childList: true, subtree: true });
  };
  document.addEventListener("yt-navigate-start", () => {
    log("yt-navigate-start");
    pendingEnable = false;
    state = "idle";
  });
  document.addEventListener("yt-navigate-finish", () => {
    log("yt-navigate-finish");
    watchForPlayer();
  });
  document.addEventListener("fullscreenchange", () => {
    const isFull = Boolean(document.fullscreenElement);
    log("document fullscreenchange", { isFull, pendingEnable, state });
    if (!isFull && pendingEnable) {
      tryEnablePanel("doc-fullscreenchange");
      pendingEnable = false;
    }
  });
  watchForPlayer();
})();
