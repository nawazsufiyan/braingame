// The only bridge between the web app and Electron: deep links in, external links out.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  /** The virtualbraingym:// link the app was launched with, if any (once). */
  launchUrl: () => ipcRenderer.invoke('desktop:launch-url'),
  /** Calls back with every virtualbraingym:// link opened while the app runs. Returns an unsubscribe. */
  onDeepLink(cb) {
    const fn = (_e, url) => cb(url);
    ipcRenderer.on('desktop:deep-link', fn);
    return () => ipcRenderer.removeListener('desktop:deep-link', fn);
  },
  /** Open an https:// URL in the default browser. */
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
});
