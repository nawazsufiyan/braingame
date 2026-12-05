// Virtual Brain Gym for Windows: Electron shell around the Vite build in dist/.
//
// - The app is served from app://bundle/ (a secure, standard scheme) so it has a stable
//   origin for localStorage, the Supabase session and the PKCE code verifier.
// - Google sign-in opens in the user's default browser and comes back through the
//   virtualbraingym://callback deep link, which is forwarded to the renderer.

const { app, BrowserWindow, Menu, ipcMain, nativeTheme, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SCHEME = 'virtualbraingym';
const ORIGIN = 'app://bundle';
const DIST = path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// One running copy: a second launch (including the OS handing us a deep link) goes to the first.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

// Register virtualbraingym:// for this user. When run unpackaged (`electron .`) Windows has to
// launch electron.exe with the app path, so pass it along.
if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(SCHEME);
}

const findLink = (argv) => argv.find((a) => typeof a === 'string' && a.toLowerCase().startsWith(`${SCHEME}://`));

let win = null;
let pendingLink = findLink(process.argv) || null;   // cold start from a deep link

function deliver(url) {
  if (!url) return;
  if (win && !win.webContents.isLoading()) win.webContents.send('desktop:deep-link', url);
  else pendingLink = url;
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

app.on('second-instance', (_e, argv) => {
  const url = findLink(argv);
  if (url) deliver(url);
  else if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});
app.on('open-url', (e, url) => { e.preventDefault(); deliver(url); });   // macOS

ipcMain.handle('desktop:launch-url', () => { const u = pendingLink; pendingLink = null; return u; });
ipcMain.handle('desktop:open-external', (_e, url) => {
  if (typeof url === 'string' && /^https:\/\//i.test(url)) return shell.openExternal(url);
  return undefined;
});

const isExternal = (url) => /^(https?|mailto):/i.test(url);

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 380,
    minHeight: 640,
    show: false,
    backgroundColor: '#050506',
    title: 'Virtual Brain Gym',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Links that leave the app open in the default browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return;
    e.preventDefault();
    if (isExternal(url)) shell.openExternal(url);
  });
  win.webContents.on('did-finish-load', () => {
    if (pendingLink) { win.webContents.send('desktop:deep-link', pendingLink); pendingLink = null; }
  });
  win.on('closed', () => { win = null; });

  win.loadURL(`${ORIGIN}/index.html#/today`);
}

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);

  // Serve dist/ on app://bundle/. Unknown paths fall back to index.html (hash router).
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    let file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST) || file === DIST) file = path.join(DIST, 'index.html');
    return net.fetch(pathToFileURL(file).toString()).catch(() => net.fetch(pathToFileURL(path.join(DIST, 'index.html')).toString()));
  });

  // The app needs no camera, mic, location or notifications.
  const { session } = require('electron');
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));

  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
