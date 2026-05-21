/**
 * LLM Wiki Cloud popup. Reads the article via Readability + Turndown
 * (same as the desktop edition) but ships the clip through the
 * extension service worker instead of a localhost HTTP server.
 */

const statusBar = document.getElementById("statusBar");
const titleInput = document.getElementById("titleInput");
const urlPreview = document.getElementById("urlPreview");
const contentPreview = document.getElementById("contentPreview");
const clipBtn = document.getElementById("clipBtn");
const projectSelect = document.getElementById("projectSelect");

let extractedContent = "";
let pageUrl = "";

async function checkConnection() {
  const status = await chrome.runtime.sendMessage({ type: "get-status" });
  if (status?.appUrl) {
    statusBar.className = "status connected";
    statusBar.textContent =
      `✓ Will deliver to ${status.appUrl}` +
      (status.pending ? `  ·  ${status.pending} queued` : "");
    projectSelect.innerHTML = '<option value="active">(active project)</option>';
    return true;
  }
  statusBar.className = "status disconnected";
  statusBar.textContent =
    "✗ Open the LLM Wiki Cloud Web App once to register it.";
  projectSelect.innerHTML = '<option value="">No app yet</option>';
  return false;
}

async function extractContent() {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) return;
    pageUrl = tab.url || "";
    titleInput.value = tab.title || "Untitled";
    urlPreview.textContent = pageUrl;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["Readability.js", "Turndown.js"],
    });
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        try {
          const reader = new window.Readability(document.cloneNode(true));
          const article = reader.parse();
          if (!article?.content) return { error: "no content" };
          const td = new window.TurndownService({
            headingStyle: "atx",
            codeBlockStyle: "fenced",
          });
          return { title: article.title, content: td.turndown(article.content) };
        } catch (e) {
          return { error: e.message };
        }
      },
    });
    const r = results?.[0]?.result;
    if (r?.content) {
      if (r.title) titleInput.value = r.title;
      extractedContent = r.content;
      contentPreview.textContent = extractedContent;
      clipBtn.disabled = false;
    } else {
      contentPreview.textContent = "Extraction failed: " + (r?.error || "unknown");
    }
  } catch (err) {
    contentPreview.textContent = "Error: " + err.message;
  }
}

async function sendClip() {
  clipBtn.disabled = true;
  statusBar.textContent = "⏳ Sending…";
  const res = await chrome.runtime.sendMessage({
    type: "clip",
    clip: {
      title: titleInput.value,
      url: pageUrl,
      content: extractedContent,
    },
  });
  if (res?.ok) {
    statusBar.className = "status success";
    statusBar.textContent = res.queued
      ? "✓ Queued — will deliver when the Web App opens."
      : "✓ Delivered to LLM Wiki Cloud";
    clipBtn.textContent = "✓ Clipped!";
  } else {
    statusBar.className = "status error";
    statusBar.textContent = "✗ " + (res?.error || "send failed");
    clipBtn.disabled = false;
  }
}

clipBtn.addEventListener("click", sendClip);

(async () => {
  await checkConnection();
  await extractContent();
})();
