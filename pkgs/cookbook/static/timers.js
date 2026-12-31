const bar = document.querySelector("#timers");
const running = new Map();
let audio;

function format(seconds) {
  const pad = (n) => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function beep() {
  navigator.vibrate?.(250);
  // Phones suspend the sound when the page is hidden. The next beep is heard once it resumes.
  if (audio.state !== "running") {
    audio.resume().catch(() => {});
    return;
  }
  const tone = audio.createOscillator();
  tone.frequency.value = 880;
  tone.connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.25);
}

function stop(key) {
  const { item, interval } = running.get(key);
  clearInterval(interval);
  item.remove();
  running.delete(key);
}

export const stopTimers = () => [...running.keys()].forEach(stop);

export function startTimer(key, label, seconds) {
  if (running.has(key)) return;
  // Otherwise the iPhone silent switch mutes the alarm.
  if (navigator.audioSession) navigator.audioSession.type = "playback";
  // Browsers only allow sound from a context opened by a click.
  audio ??= new AudioContext();
  audio.resume();

  const end = Date.now() + seconds * 1000;
  const item = document.createElement("li");
  const name = document.createElement("span");
  const time = document.createElement("strong");
  const button = document.createElement("button");
  name.textContent = label;
  button.type = "button";
  button.textContent = "Arrêter";
  button.setAttribute("aria-label", `Arrêter le minuteur ${label}`);
  button.addEventListener("click", () => stop(key));
  item.append(name, time, button);
  bar.append(item);

  // Reads the clock, because browsers slow intervals down in background tabs.
  const tick = () => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left > 0) {
      time.textContent = format(left);
      return;
    }
    if (!item.classList.contains("done")) {
      item.classList.add("done");
      item.setAttribute("role", "alert");
      time.textContent = "Terminé";
    }
    beep();
  };
  running.set(key, { item, interval: setInterval(tick, 1000) });
  tick();
}

// Leaving the page would silently drop the timers.
window.addEventListener("beforeunload", (event) => {
  if (running.size) event.preventDefault();
});
