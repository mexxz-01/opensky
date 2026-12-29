const { contextBridge, ipcRenderer: ipc } = require("electron");
contextBridge.exposeInMainWorld("sky", {
  on: (name, fn) => {
    if (["ui", "mark", "clear"].includes(name))
      ipc.on(name, (_, ...args) => fn(...args));
  },
  send: (name, ...args) => {
    if (
      [
        "resize",
        "stop",
        "hide",
        "result",
        "audio",
        "command",
        "next",
        "warm",
      ].includes(name)
    )
      ipc.send(name, ...args);
  },
  invoke: (name, ...args) => {
    if (
      [
        "voice",
        "settings",
        "set",
        "connect",
        "models",
        "permissions",
        "testAccess",
        "shortcut",
        "startAtLogin",
        "checkUpdates",
        "openLink",
        "openSetup",
        "ai-command",
        "command-log",
        "foregroundApp",
        "macro-list",
        "macro-save",
        "macro-play",
        "macro-delete",
        "macro-record-start",
        "macro-record-stop",
        "macro-record-status",
        "clipboard-read",
        "clipboard-write",
      ].includes(name)
    )
      return ipc.invoke(name, ...args);
  },
});
