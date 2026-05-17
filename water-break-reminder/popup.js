const ALARM_NAME = "water-break-timer";
const CIRCUMFERENCE = 628.32;

const minutesDisplay = document.getElementById("minutesDisplay");
const secondsDisplay = document.getElementById("secondsDisplay");
const minutesInput = document.getElementById("minutesInput");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");
const progressRing = document.getElementById("progressRing");
const timerLabel = document.getElementById("timerLabel");
const statusBar = document.getElementById("statusBar");
const waterBreakToggle = document.getElementById("waterBreakToggle");
const intervalSelect = document.getElementById("intervalSelect");
const intervalRow = document.getElementById("intervalRow");

let tickInterval = null;
let isRunning = false;
let isPaused = false;
let currentDuration = 0;

function formatNumber(n) {
  return String(n).padStart(2, "0");
}

function updateDisplay(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  minutesDisplay.textContent = formatNumber(mins);
  secondsDisplay.textContent = formatNumber(secs);
}

function updateProgress(totalSeconds, totalDuration) {
  const offset = totalDuration > 0
    ? CIRCUMFERENCE * (1 - totalSeconds / totalDuration)
    : 0;
  progressRing.style.strokeDashoffset = offset;
}

function setStatus(msg, isError = false) {
  statusBar.textContent = msg;
  statusBar.style.color = isError ? "#f87171" : "var(--text-secondary)";
}

async function getState() {
  return new Promise((resolve) => {
    chrome.storage.local.get([
      "endTime", "isRunning", "isPaused", "duration",
      "remainingSeconds", "isWaterBreakMode", "waterBreakInterval"
    ], resolve);
  });
}

async function saveState(partial) {
  return new Promise((resolve) => {
    chrome.storage.local.set(partial, resolve);
  });
}

function stopTicker() {
  if (tickInterval) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

function startTicker() {
  stopTicker();
  tickInterval = setInterval(tick, 200);
}

async function tick() {
  const state = await getState();
  if (!state.endTime || !state.isRunning) {
    stopTicker();
    return;
  }
  const remaining = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
  updateDisplay(remaining);
  updateProgress(remaining, state.duration * 60);

  if (remaining <= 0) {
    stopTicker();
    updateDisplay(0);
    updateProgress(0, state.duration * 60);
    timerLabel.textContent = "Time's up!";
    isRunning = false;
    isPaused = false;
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    minutesInput.disabled = false;
  }
}

async function syncUI() {
  const state = await getState();
  isRunning = state.isRunning || false;
  isPaused = state.isPaused || false;
  currentDuration = state.duration || parseInt(minutesInput.value) || 30;
  waterBreakToggle.checked = state.isWaterBreakMode || false;
  if (state.waterBreakInterval) {
    intervalSelect.value = String(state.waterBreakInterval);
  }
  intervalRow.style.opacity = waterBreakToggle.checked ? "1" : "0.4";

  minutesInput.value = currentDuration;
  minutesInput.disabled = isRunning;

  if (isRunning && state.endTime) {
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    pauseBtn.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
    const remaining = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
    updateDisplay(remaining);
    updateProgress(remaining, currentDuration * 60);
    timerLabel.textContent = isPaused ? "Paused" : "Running";
    if (remaining > 0 && !isPaused) {
      startTicker();
    }
  } else {
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    pauseBtn.textContent = "⏸ Pause";
    if (!state.remainingSeconds || state.remainingSeconds <= 0) {
      updateDisplay(currentDuration * 60);
      updateProgress(currentDuration * 60, currentDuration * 60);
    } else {
      updateDisplay(state.remainingSeconds);
      updateProgress(state.remainingSeconds, currentDuration * 60);
    }
    timerLabel.textContent = "Ready";
  }
}

async function handleStart() {
  const minutes = parseInt(minutesInput.value);
  if (!minutes || minutes < 1) {
    setStatus("Please enter a valid number of minutes", true);
    return;
  }
  if (minutes > 1440) {
    setStatus("Max 1440 minutes (24 hours)", true);
    return;
  }

  const totalSeconds = minutes * 60;
  const endTime = Date.now() + totalSeconds * 1000;

  isRunning = true;
  isPaused = false;

  await saveState({
    endTime,
    isRunning: true,
    isPaused: false,
    duration: minutes,
    remainingSeconds: totalSeconds,
    isWaterBreakMode: waterBreakToggle.checked,
    waterBreakInterval: parseInt(intervalSelect.value)
  });

  chrome.alarms.create(ALARM_NAME, { delayInMinutes: minutes });

  startBtn.disabled = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = "⏸ Pause";
  minutesInput.disabled = true;
  timerLabel.textContent = "Running";
  setStatus(`Timer set for ${minutes} min — drink water when it rings!`);
  updateDisplay(totalSeconds);
  updateProgress(totalSeconds, totalSeconds);
  startTicker();
}

async function handlePause() {
  const state = await getState();
  if (!state.isRunning) return;

  if (state.isPaused) {
    const remaining = state.remainingSeconds || 0;
    if (remaining <= 0) return;

    const endTime = Date.now() + remaining * 1000;
    isPaused = false;
    await saveState({
      endTime,
      isPaused: false,
      remainingSeconds: remaining
    });
    chrome.alarms.create(ALARM_NAME, { delayInMinutes: remaining / 60 });
    pauseBtn.textContent = "⏸ Pause";
    timerLabel.textContent = "Running";
    setStatus("Timer resumed");
    startTicker();
  } else {
    stopTicker();
    const remaining = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
    isPaused = true;
    await saveState({
      isPaused: true,
      remainingSeconds: remaining,
      endTime: null
    });
    chrome.alarms.clear(ALARM_NAME);
    pauseBtn.textContent = "▶ Resume";
    timerLabel.textContent = "Paused";
    setStatus("Timer paused");
  }
}

async function handleReset() {
  stopTicker();
  chrome.alarms.clear(ALARM_NAME);

  isRunning = false;
  isPaused = false;

  await saveState({
    endTime: null,
    isRunning: false,
    isPaused: false,
    duration: parseInt(minutesInput.value) || 30,
    remainingSeconds: (parseInt(minutesInput.value) || 30) * 60
  });

  startBtn.disabled = false;
  pauseBtn.disabled = true;
  pauseBtn.textContent = "⏸ Pause";
  minutesInput.disabled = false;

  const minutes = parseInt(minutesInput.value) || 30;
  const totalSeconds = minutes * 60;
  updateDisplay(totalSeconds);
  updateProgress(totalSeconds, totalSeconds);
  timerLabel.textContent = "Ready";
  setStatus("Timer reset");
}

waterBreakToggle.addEventListener("change", () => {
  intervalRow.style.opacity = waterBreakToggle.checked ? "1" : "0.4";
  if (waterBreakToggle.checked) {
    setStatus("Auto-repeat ON — timer will restart automatically");
  } else {
    setStatus("Auto-repeat OFF");
  }
});

startBtn.addEventListener("click", handleStart);
pauseBtn.addEventListener("click", handlePause);
resetBtn.addEventListener("click", handleReset);

document.addEventListener("DOMContentLoaded", syncUI);
