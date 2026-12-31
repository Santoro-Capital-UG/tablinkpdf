// The same MP4 opens directly without JavaScript. Keep the written version
// available even where the browser cannot decode H.264.
const player = document.querySelector("#walkthrough video");
const steps = document.querySelector("#steps");
const links = [...steps.querySelectorAll("li a")];
const offsets = links.map(a => Number(a.hash.slice(3)));
const describe = document.getElementById("step-text");
const label = document.getElementById("step-label");
const toggle = document.getElementById("toggle-steps");
const copy = document.getElementById("copy-step");
const notice = document.getElementById("copy-status");
const theme = document.getElementById("theme");
const key = "tablinkpdf_theme_v1";
const canonical = document.querySelector('link[rel="canonical"]').href;

// Keep keyboard and screen-reader order aligned with the two layouts.
const layout = matchMedia("(max-width: 900px)");
const tryJump = document.querySelector(".try-jump");
function arrange() {
  if (layout.matches) steps.before(tryJump);
  else steps.after(tryJump);
}
arrange();
layout.addEventListener?.("change", arrange);

theme.hidden = false;
let dark = matchMedia("(prefers-color-scheme: dark)").matches;
try {
  const saved = localStorage.getItem(key);
  if (saved) dark = saved === "dark";
} catch {}
document.documentElement.dataset.theme = dark ? "dark" : "light";
theme.addEventListener("click", () => {
  const value = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = value;
  try { localStorage.setItem(key, value); } catch {}
});

let active = -1;
let pending = null;
const urlFor = i => canonical + "?t=" + offsets[i];
function highlight(i) {
  if (active === i) return;
  if (active >= 0) links[active].removeAttribute("aria-current");
  active = i;
  links[i].setAttribute("aria-current", "step");
  label.textContent = (i+1) + " / " + links.length;
  describe.textContent = links[i].nextElementSibling.textContent;
  notice.hidden = true;
}

function setExpanded(open) {
  steps.classList.toggle("condensed", !open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.textContent = open ? "Hide written instructions" : "Show all instructions";
}
toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
document.querySelector(".skip-steps").addEventListener("click", () => setExpanded(true));
function fallback() {
  pending = null;
  document.getElementById("playback-note").hidden = false;
  setExpanded(true);
  toggle.hidden = true;
}
function seek(i) {
  highlight(i);
  if (player.error) return;
  if (player.readyState < 1) {
    pending = i;
    return;
  }
  pending = null;
  player.currentTime = offsets[i];
}
player.addEventListener("loadedmetadata", () => {
  if (pending !== null) seek(pending);
});
player.addEventListener("error", fallback);
player.addEventListener("timeupdate", () => {
  if (pending !== null || player.error || player.seeking) return;
  highlight(offsets.findLastIndex(time => time <= player.currentTime + 0.02));
});
links.forEach((link, i) => {
  link.href = "?t=" + offsets[i];
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    // Stop on the selected frame so a student can inspect the controls.
    player.pause();
    seek(i);
    try { history.replaceState(null, "", link.getAttribute("href")); } catch {}
    if (!player.error && player.getBoundingClientRect().top < 0) {
      player.scrollIntoView({block:"start"});
      player.focus({preventScroll:true});
    }
  });
});
copy.hidden = false;
copy.addEventListener("click", async () => {
  const i = active;
  const url = urlFor(i);
  player.pause();
  try {
    await navigator.clipboard.writeText(url);
    notice.textContent = "Copied the link to step " + (i+1) + ".";
  } catch {
    const address = document.createElement("span");
    address.textContent = url;
    notice.replaceChildren("Select and copy this link.", address);
  }
  notice.hidden = false;
});
toggle.hidden = false;
setExpanded(location.hash === "#steps");
const requested = new URLSearchParams(location.search).get("t");
const first = offsets.findIndex(n => String(n) === requested);
if (first > 0) seek(first);
else highlight(0);
if (player.error || !player.canPlayType("video/mp4")) fallback();
