// ==========================
// PRELOAD (CommonJS)
// ==========================

const { contextBridge, ipcRenderer } = require("electron");

// Exponer APIs seguras al frontend
contextBridge.exposeInMainWorld("api", {
  send: (channel, data) => ipcRenderer.send(channel, data),
  receive: (channel, func) =>
    ipcRenderer.on(channel, (event, ...args) => func(...args))
});

// Activar fetch con cookies
const originalFetch = window.fetch;

window.fetch = function(url, options = {}) {
  return originalFetch(url, {
    ...options,
    credentials: "include"
  });
};

console.log("[PRELOAD] Cookies habilitadas ✔");


console.log("[PRELOAD] cargado correctamente ✔");
