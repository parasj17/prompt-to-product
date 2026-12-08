// Deadline reminders: check every 30 minutes, notify 2 days before, 1 day before and on the day.
chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('check', { periodInMinutes: 30, delayInMinutes: 0.1 }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('check', { periodInMinutes: 30, delayInMinutes: 0.1 }));
chrome.alarms.onAlarm.addListener(checkDeadlines);
chrome.runtime.onMessage.addListener(m => { if (m === 'check') checkDeadlines(); });

async function checkDeadlines() {
  const { jobs = [] } = await chrome.storage.local.get('jobs');
  const now = new Date(); now.setHours(0, 0, 0, 0);
  let changed = false;
  for (const j of jobs) {
    if (!j.deadline || j.status === 'Result' || j.status === 'Applied' || j.status === 'Interview') continue;
    const d = new Date(j.deadline + 'T00:00:00'), days = Math.round((d - now) / 86400000);
    if (days < 0 || days > 2) continue;
    const key = j.deadline + ':' + days;
    if (j.reminded === key) continue;
    j.reminded = key; changed = true;
    chrome.notifications.create('job-' + j.id + '-' + days, {
      type: 'basic', iconUrl: 'icon.png', priority: 2,
      title: days === 0 ? '⏰ Deadline TODAY' : `⏰ Deadline in ${days} day${days > 1 ? 's' : ''}`,
      message: `${j.role} at ${j.company}. You haven't marked it Applied yet.`
    });
  }
  if (changed) await chrome.storage.local.set({ jobs });
}
chrome.notifications.onClicked.addListener(() => chrome.tabs.create({ url: chrome.runtime.getURL('board.html') }));
