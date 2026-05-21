/**
 * LLM Wiki Cloud — extension background service worker.
 *
 * Persists the configured Web App URL and forwards clips to the open
 * Web App tab via `chrome.tabs.sendMessage`. If the tab is closed we
 * stash the clip in `chrome.storage.local` so the watcher can drain
 * the queue when the user re-opens the app.
 */

const PENDING_KEY = "llmwiki:pending-clips";
const APP_URL_KEY = "llmwiki:app-url";

async function getAppUrl() {
  const { [APP_URL_KEY]: url } = await chrome.storage.local.get(APP_URL_KEY);
  return url || "";
}

async function pushClip(clip) {
  const url = await getAppUrl();
  if (!url) return enqueuePending(clip);

  const tabs = await chrome.tabs.query({ url: url + "*" });
  if (!tabs.length) return enqueuePending(clip);

  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "llm-wiki-clip", clip });
      return { ok: true };
    } catch {
      /* try next tab */
    }
  }
  return enqueuePending(clip);
}

async function enqueuePending(clip) {
  const { [PENDING_KEY]: pending = [] } =
    await chrome.storage.local.get(PENDING_KEY);
  pending.push({ ...clip, queuedAt: Date.now() });
  await chrome.storage.local.set({ [PENDING_KEY]: pending });
  return { ok: true, queued: true };
}

async function drainPending(tabId) {
  const { [PENDING_KEY]: pending = [] } =
    await chrome.storage.local.get(PENDING_KEY);
  if (!pending.length) return 0;
  let drained = 0;
  for (const clip of pending) {
    try {
      await chrome.tabs.sendMessage(tabId, { type: "llm-wiki-clip", clip });
      drained++;
    } catch {
      break;
    }
  }
  const remaining = pending.slice(drained);
  await chrome.storage.local.set({ [PENDING_KEY]: remaining });
  return drained;
}

// Web App → Extension: the Web App announces itself once it loads so
// the extension knows which tab to push clips to.
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "llm-wiki-hello") {
    if (sender.url) {
      const u = new URL(sender.url);
      chrome.storage.local.set({ [APP_URL_KEY]: u.origin + u.pathname });
    }
    if (sender.tab?.id) {
      drainPending(sender.tab.id).then((n) =>
        sendResponse({ ok: true, drained: n }),
      );
      return true;
    }
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

// Popup → background
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "clip") {
    pushClip(msg.clip).then(sendResponse);
    return true;
  }
  if (msg?.type === "set-app-url") {
    chrome.storage.local
      .set({ [APP_URL_KEY]: msg.url || "" })
      .then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === "get-status") {
    Promise.all([
      getAppUrl(),
      chrome.storage.local.get(PENDING_KEY),
    ]).then(([url, store]) => {
      sendResponse({
        ok: true,
        appUrl: url,
        pending: (store[PENDING_KEY] || []).length,
      });
    });
    return true;
  }
  return false;
});
