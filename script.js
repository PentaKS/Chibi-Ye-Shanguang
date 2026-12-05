const { ipcRenderer } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

// Looked up on demand so it works wherever the <script> tag sits in index.html
const $ = (id) => document.getElementById(id);

// ---------- Menu ----------
const MENU_HIDE_MS = 3000; // hide the menu this long after the mouse is off it

let menuBound = false;
let menuTimer = null;

function clearMenuTimer() {
  if (menuTimer !== null) {
    clearTimeout(menuTimer);
    menuTimer = null;
  }
}

function startMenuTimer() {
  clearMenuTimer();

  menuTimer = setTimeout(() => {
    menuTimer = null;
    // If the mouse is sitting on the menu, keep it open and check again later
    if ($("menu").matches(":hover")) startMenuTimer();
    else {
      menuOFF();
    } 
  }, MENU_HIDE_MS);
}

function menuON() {
  const menu = $("menu");
  menu.style.visibility = "visible";
  startMenuTimer(); // starts (or restarts) the 4 second countdown

  if (menuBound) return; // attach the listeners only once
  menuBound = true;

  // Mouse on the menu keeps it open; leaving it restarts the countdown
  menu.addEventListener("mouseenter", clearMenuTimer);
  menu.addEventListener("mouseleave", () => {
    if (menu.style.visibility === "visible") startMenuTimer();
  });

  $("exit").addEventListener("click", () => {
    document.body.style.opacity = "0"; // <=== jugaad
    ipcRenderer.send("quit-app");
  });

  $("minimize").addEventListener("click", () => {
    ipcRenderer.send("minimise");
    menuOFF();
  });
}

function menuOFF() {
  clearMenuTimer();
  $("menu").style.visibility = "hidden";
}

// ---------- Assets (always read from userData/assets, in dev and in the build) ----------
const ASSETS_DIR = ipcRenderer.sendSync("get-assets-path"); // answered by main.js
const AUDIO_EXTENSIONS = new Set([".m4a", ".mp3", ".wav", ".webm", ".ogg", ".aac", ".flac"]);
const GIF_EXTENSIONS = new Set([".gif"]);

function getMediaArray(extensions, dirPath = ASSETS_DIR) {
  try {
    return fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((fileName) => extensions.has(path.extname(fileName).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
      .map((fileName) => pathToFileURL(path.join(dirPath, fileName)).href);
  } catch (err) {
    console.error("Could not read assets folder:", dirPath, err);
    return [];
  }
}

// Modulo that never goes negative (so prev works past index 0)
const wrap = (i, n) => ((i % n) + n) % n;

// ---------- Time-seeded random ----------
// mulberry32: small seedable PRNG. Seeded once at startup, then reused for every pick.
function mulberry32(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(Date.now()); // time seed, created once
const randInt = (n) => Math.floor(rand() * n);

// ---------- Volume fade ----------
const FADE_MS = 700; // length of each fade-out / fade-in

let fadeTimer = null;
let fadeResolve = null;

// Stops any fade in progress. Its promise resolves with false ("superseded").
function cancelFade() {
  if (fadeTimer !== null) {
    clearInterval(fadeTimer);
    fadeTimer = null;
  }
  if (fadeResolve) {
    fadeResolve(false);
    fadeResolve = null;
  }
}

// Ramps aud.volume from its current value to `target`. Resolves true when finished.
// Progress is based on the clock, so it still finishes if timers are throttled.
function fadeVolume(aud, target, ms) {
  cancelFade();

  return new Promise((resolve) => {
    fadeResolve = resolve;
    const from = aud.volume;
    const t0 = Date.now();

    fadeTimer = setInterval(() => {
      const p = Math.min((Date.now() - t0) / ms, 1);
      aud.volume = from + (target - from) * p;

      if (p >= 1) {
        clearInterval(fadeTimer);
        fadeTimer = null;
        fadeResolve = null;
        resolve(true);
      }
    }, 30);
  });
}

// ---------- Audio ----------
const audio_array = getMediaArray(AUDIO_EXTENSIONS);
const AUDIO_SIZE = audio_array.length;
let current_audio = 0;

let autoMode = false; // when a song ends, play a random different one
let loopMode = false; // repeat the current song
let trackToken = 0; // lets a newer track change cancel an older one that is mid-fade

// Switches to track `index`.
//   play: start playback after switching
//   fade: fade the current song out first (only if it is audible), fade the new one in
async function loadTrack(index, { play = false, fade = true } = {}) {
  if (AUDIO_SIZE === 0) return;

  const aud = $("aud");
  const token = ++trackToken;
  current_audio = wrap(index, AUDIO_SIZE); // updated immediately so rapid next/prev clicks keep counting

  const audible = !aud.paused && !aud.ended && !aud.muted;
  if (fade && audible) {
    await fadeVolume(aud, 0, FADE_MS);
    if (token !== trackToken) return; // a newer request took over during the fade-out
  }

  aud.setAttribute("src", audio_array[current_audio]);

  if (play && fade) {
    cancelFade();
    aud.volume = 0;
    aud.play().catch(() => {});
    fadeVolume(aud, 1, FADE_MS);
  } else {
    cancelFade();
    aud.volume = 1;
    if (play) aud.play().catch(() => {});
  }
}

// Random track that is different from the current one (when there is more than one)
function randomOtherIndex() {
  if (AUDIO_SIZE <= 1) return 0;

  const i = randInt(AUDIO_SIZE - 1);
  return i >= current_audio ? i + 1 : i;
}

function mute_audio() {
  $("aud").muted = true;
}

function un_mute_audio() {
  if (AUDIO_SIZE === 0) return;

  $("aud").muted = false;
  loadTrack(randInt(AUDIO_SIZE), { play: true });
}

function next() {
  loadTrack(current_audio + 1, { play: true });
}

function prev() {
  loadTrack(current_audio - 1, { play: true });
}

// ---------- Auto / Loop toggles ----------
function toggle_auto() {
  autoMode = !autoMode;
  const btn = $("auto");
  if (btn) btn.classList.toggle("active", autoMode);
}

function toggle_loop() {
  loopMode = !loopMode;
  $("aud").loop = loopMode; // while true, the browser never fires "ended"
  const btn = $("repeat");
  if (btn) btn.classList.toggle("active", loopMode);
}

// Fires when a song finishes on its own (never fires while loop is on)
function onAudioEnded() {
  if (!autoMode || AUDIO_SIZE === 0) return;
  loadTrack(randomOtherIndex(), { play: true });
}

// ---------- Gifs ----------
const girl_array = getMediaArray(GIF_EXTENSIONS);
let current_girl = 0;

function change_girl(index) {
  if (girl_array.length === 0) return;

  current_girl = wrap(index, girl_array.length);
  $("girl_image").setAttribute("src", girl_array[current_girl]);
}

function next_girl() {
  change_girl(current_girl + 1);
}

function prev_girl() {
  change_girl(current_girl - 1);
}

// ---------- Keyboard shortcuts ----------
// Hold a letter, then press the key:
//   A + Right / Left  -> next / previous audio
//   G + Right / Left  -> next / previous gif
//   L                 -> loop
//   A + L             -> auto
//   K                 -> un-mute
const heldKeys = new Set();

function onKeyDown(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return; // leave system shortcuts alone
  if (e.target.matches && e.target.matches("input, textarea, [contenteditable]")) return;

  const key = e.key.toLowerCase();
  heldKeys.add(key);
  if (e.repeat) return; // holding a key down shouldn't spam actions

  if (key === "arrowright" || key === "arrowleft") {
    const forward = key === "arrowright";

    if (heldKeys.has("a")) {
      e.preventDefault();
      forward ? next() : prev();
    } else if (heldKeys.has("g")) {
      e.preventDefault();
      forward ? next_girl() : prev_girl();
    }
  } else if (key === "l") {
    if (heldKeys.has("a")) toggle_auto(); // A + L
    else toggle_loop(); // L alone
  } else if (key === "k") {
    un_mute_audio();
  }
}

function onKeyUp(e) {
  heldKeys.delete(e.key.toLowerCase());
}

function bindShortcuts() {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  // If the window loses focus while a key is held, the keyup never arrives
  window.addEventListener("blur", () => heldKeys.clear());
}

// ---------- Initial load from userData ----------
function initAssets() {
  console.log("ASSETS_DIR:", ASSETS_DIR, "| audio:", AUDIO_SIZE, "| gifs:", girl_array.length);

  // Random gif at launch (use change_girl(0) instead to always start with the first one)
  change_girl(randInt(girl_array.length));

  // Point the player at a random userData file (no playback, no fade)
  if (AUDIO_SIZE > 0) {
    loadTrack(randInt(AUDIO_SIZE), { play: false, fade: false });
  }

  // Bind the audio events and the two buttons
  $("aud").addEventListener("ended", onAudioEnded);

  const autoBtn = $("auto");
  if (autoBtn) autoBtn.addEventListener("click", toggle_auto);

  const repeatBtn = $("repeat");
  if (repeatBtn) repeatBtn.addEventListener("click", toggle_loop);

  bindShortcuts();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAssets);
} else {
  initAssets();
}