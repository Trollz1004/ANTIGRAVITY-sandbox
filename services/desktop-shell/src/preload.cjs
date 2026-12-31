// The only doors between the page in the window and the app around it.
const { contextBridge, ipcRenderer } = require("electron");

const listen = (channel) => (callback) => ipcRenderer.on(channel, (_event, value) => callback(value));

contextBridge.exposeInMainWorld("shell", {
  onCursor: listen("cursor"),
  onSign: listen("sign"),
  onPose: listen("pose"),
  hot: (part, rects) => ipcRenderer.send("hot", part, rects),
  beat: () => ipcRenderer.send("beat"),
  drag: (on) => ipcRenderer.send("drag", on === true),
  pressMic: (seenKey) => ipcRenderer.send("mic-press", seenKey),
  close: () => ipcRenderer.send("close"),
  ready: (info) => ipcRenderer.send("ready", info),
});
