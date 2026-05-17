const ALARM_NAME = "water-break-timer";

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== ALARM_NAME) return;

  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.svg",
    title: "💧 Time to Hydrate!",
    message: "Drink a glass of water and stay refreshed!",
    priority: 2,
    silent: false,
    buttons: [
      { title: "💧 Got it, thanks!" }
    ]
  });

  chrome.storage.local.get(["isWaterBreakMode", "waterBreakInterval"], (data) => {
    if (data.isWaterBreakMode && data.waterBreakInterval > 0) {
      const nextEndTime = Date.now() + data.waterBreakInterval * 60 * 1000;
      chrome.storage.local.set({
        endTime: nextEndTime,
        isRunning: true,
        isPaused: false,
        duration: data.waterBreakInterval,
        remainingSeconds: data.waterBreakInterval * 60
      });
      chrome.alarms.create(ALARM_NAME, { delayInMinutes: data.waterBreakInterval });
    } else {
      chrome.storage.local.set({
        isRunning: false,
        endTime: null
      });
    }
  });
});

chrome.notifications.onButtonClicked.addListener((notificationId) => {
  chrome.notifications.clear(notificationId);
});

chrome.notifications.onClicked.addListener((notificationId) => {
  chrome.notifications.clear(notificationId);
});
