// Start drawing mode from the keyboard shortcut or the toolbar button.
async function start(tab) {
  if (!tab || !/^(https?|file):/.test(tab.url || '')) return;
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['overlay.js'] });
}
chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'start-drawing') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  start(tab);
});
chrome.action.onClicked.addListener(start);

// The page asks for a screenshot of what is visible (taken locally by Chrome, never uploaded).
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg !== 'capture') return;
  chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' })
    .then(dataUrl => reply({ dataUrl }))
    .catch(e => reply({ error: e.message }));
  return true;
});
