// The sign and the two buttons. This file stands alone: it works when the
// figure cannot be drawn, and it never waits for her.

const shell = window.shell;
const signButton = document.getElementById("sign");
const closeButton = document.getElementById("close");

const QUIET_MS = 3000;
let lastWord = performance.now();

function show(sign) {
  signButton.dataset.sign = sign.key;
  signButton.firstElementChild.textContent = sign.word;
  signButton.lastElementChild.textContent = sign.hint;
}

shell.onSign((sign) => {
  lastWord = performance.now();
  show(sign);
});

// The press carries the word that was on the sign, so the app acts on what was seen.
signButton.addEventListener("click", () => shell.pressMic(signButton.dataset.sign));
closeButton.addEventListener("click", () => shell.close());

function reportButtons() {
  shell.hot(
    "buttons",
    [signButton, closeButton].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }),
  );
}
reportButtons();
window.addEventListener("resize", reportButtons);

// Tells the app this page is alive and showing the sign. If the app stops sending the word, the sign stops claiming one.
setInterval(() => {
  shell.beat();
  if (signButton.dataset.sign !== "none" && performance.now() - lastWord > QUIET_MS) {
    show({ key: "unknown", word: "CHECK MIC", hint: "No word from the app" });
  }
}, 500);
shell.beat();
