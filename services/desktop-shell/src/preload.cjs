// The only doors between the page in the window and the app around it.
const { contextBridge, ipcRenderer } = require("electron");

const listen = (channel) => (callback) => ipcRenderer.on(channel, (_event, value) => callback(value));

contextBridge.exposeInMainWorld("shell", {
  onCursor: listen("cursor"),
  onSign: listen("sign"),
  onPose: listen("pose"),
  hot: (rects) => ipcRenderer.send("hot", rects),
  drag: (on) => ipcRenderer.send("drag", on === true),
  pressMic: () => ipcRenderer.send("mic-press"),
  close: () => ipcRenderer.send("close"),
  ready: (info) => ipcRenderer.send("ready", info),
});
