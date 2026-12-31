// Practice windows for any computer that is not Windows, and for pictures of
// the screen. Nothing here touches a real window or a microphone.

const SAMPLES = [
  { process: "claude", title: "Claude", description: "Claude", tint: "#d97757", lines: ["Good evening", "How can I help you today?"] },
  { process: "powershell", title: "Windows PowerShell", description: "Windows PowerShell", tint: "#3b78ff", lines: ["PS >  npm test", "pass 41   fail 0"] },
  { process: "chrome", title: "Chrome Remote Desktop", description: "Google Chrome", tint: "#34a853", lines: ["Remote devices", "Studio PC   online"] },
  { process: "notepad", title: "Shopping list - Notepad", description: "Notepad", tint: "#8ab4f8", lines: ["Milk", "Solder", "Wire nuts"] },
  { process: "explorer", title: "Pictures", description: "Windows Explorer", tint: "#f4b400", lines: ["Camera roll", "Screenshots"] },
];

const escapeXml = (text) => String(text).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

function thumbSvg(win) {
  const rows = win.lines
    .map((line, i) => `<text x="48" y="${170 + i * 64}" font-size="40" fill="#e8eaed" font-family="Segoe UI, system-ui, sans-serif">${escapeXml(line)}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 600" width="960" height="600">
<rect width="960" height="600" fill="#1b1c20"/>
<rect width="960" height="72" fill="${win.tint}"/>
<text x="48" y="48" font-size="30" font-weight="700" fill="#0b0c0e" font-family="Segoe UI, system-ui, sans-serif">${escapeXml(win.title)}</text>
${rows}
<text x="48" y="560" font-size="24" fill="#b6bbc5" font-family="Segoe UI, system-ui, sans-serif">Practice window</text>
</svg>`;
}

function iconSvg(win) {
  const letter = escapeXml(win.description.replace(/^Windows /, "").charAt(0).toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
<rect width="128" height="128" rx="26" fill="${win.tint}"/>
<text x="64" y="90" text-anchor="middle" font-size="76" font-weight="700" fill="#0b0c0e" font-family="Segoe UI, system-ui, sans-serif">${letter}</text>
</svg>`;
}

const OPENABLE = {
  "notepad.exe": { process: "notepad", title: "Untitled - Notepad", description: "Notepad", tint: "#8ab4f8", lines: ["A new note"] },
  "calc.exe": { process: "calculatorapp", title: "Calculator", description: "Calculator", tint: "#c58af9", lines: ["0"] },
  "mspaint.exe": { process: "mspaint", title: "Untitled - Paint", description: "Paint", tint: "#ff8bcb", lines: ["A blank canvas"] },
};

export function createDemoBridge() {
  let nextId = 1001;
  let windows = SAMPLES.map((sample) => ({ ...sample, id: nextId++, minimized: false }));
  windows[3].minimized = true;
  let frontId = windows[0].id;

  return {
    demo: true,
    onEvent() {},
    close() {},
    async request(message) {
      const win = windows.find((item) => item.id === message.id);
      switch (message.op) {
        case "list":
          return {
            windows: windows.map(({ id, title, process, description, minimized }) => ({
              id, title, process, description, minimized, front: id === frontId,
            })),
          };
        case "focus":
          if (!win) throw new Error("That window is gone.");
          win.minimized = false;
          frontId = win.id;
          windows = [win, ...windows.filter((item) => item !== win)];
          return { front: true };
        case "open": {
          const sample = OPENABLE[message.run?.file];
          if (sample) windows = [{ ...sample, id: nextId++, minimized: false }, ...windows];
          return {};
        }
        case "close":
          windows = windows.filter((item) => item.id !== message.id);
          return {};
        case "thumb":
          if (!win || win.minimized) return {};
          return { type: "image/svg+xml", data: Buffer.from(thumbSvg(win)).toString("base64") };
        case "icon":
          if (!win) return {};
          return { type: "image/svg+xml", data: Buffer.from(iconSvg(win)).toString("base64") };
        case "listen":
          if (message.on) return { listening: false, why: "Practice mode has no microphone. Type the words instead." };
          return { listening: false };
        default:
          throw new Error("unknown op");
      }
    },
  };
}
