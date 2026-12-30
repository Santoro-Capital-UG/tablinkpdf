// Two Poppler renderings of the downloadable PDF, using its linked tab rectangles.
const january = document.getElementById("jump-january");
const july = document.getElementById("jump-july");
const hit = document.getElementById("jump-tap");
const next = document.getElementById("jump-other");
const heading = document.querySelector(".jump-case h2");
function switchPage() {
  const showJuly = july.hidden;
  january.hidden = showJuly;
  july.hidden = !showJuly;
  document.getElementById("jump-position").textContent = showJuly ? "July · Page 190 · File 2" : "January · Page 3 · File 1";
  heading.textContent = showJuly ? "Tap JAN to go back" : "Try the July tab";
  hit.setAttribute("aria-label",showJuly ? "Return to January on page 3" : "Jump to July on page 190");
  hit.classList.toggle("back",showJuly);
  next.textContent = showJuly ? "Go to January" : "Go to July";
}
for (const button of [hit,next]) {
  button.hidden = false;
  button.addEventListener("click",switchPage);
}

// Preserve ordinary links on static mirrors. The hosted app also serves
// an attachment so mobile readers can save the inputs before importing.
if (location.hostname === "tablinkpdf.com") {
  for (const link of document.querySelectorAll(".jump-download,#input-a,#input-b")) {
    link.href += "?download=1";
  }
}

// Share only the public exercise. Leave the teacher's own referral and any
// other query parameters behind, including on the GitHub Pages mirror.
const copy = document.getElementById("copy-class");
const note = document.getElementById("copy-note");
const lesson = "https://tablinkpdf.com/canva-pdf-merger-over-200-pages?utm_source=class_shared#workshop";
copy.hidden = false;
copy.addEventListener("click", async () => {
  note.hidden = false;
  try {
    await navigator.clipboard.writeText(lesson);
    note.textContent = "Class link copied. It opens the question before students see the answer.";
  } catch {
    note.textContent = "Select and copy the class link below.";
    const url = document.createElement("span");
    url.textContent = lesson;
    note.append(url);
  }
});
