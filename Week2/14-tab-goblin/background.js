// Keep a badge with the number of open tabs, so the goblin's hunger is always visible.
async function updateBadge() {
  const tabs = await chrome.tabs.query({});
  const n = tabs.length;
  chrome.action.setBadgeText({ text: String(n) });
  chrome.action.setBadgeBackgroundColor({ color: n > 30 ? '#dc2626' : n > 15 ? '#d97706' : '#15803d' });
}
chrome.tabs.onCreated.addListener(updateBadge);
chrome.tabs.onRemoved.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);
chrome.runtime.onInstalled.addListener(updateBadge);
