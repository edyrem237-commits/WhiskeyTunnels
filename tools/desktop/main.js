// The desktop window around the game. The game's files are served from app://game/ because it fetches its data,
// which browsers block on file://. Saves live in the app's own storage, separate from the website's.
const { app, BrowserWindow, Menu, dialog, net, protocol, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, 'game');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

function serve(request) {
  const name = decodeURIComponent(new URL(request.url).pathname);
  const file = path.join(ROOT, name === '/' ? 'index.html' : name);
  if (!file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('Not found', { status: 404 }));
}

// On a PC with two graphics chips (most gaming laptops) Windows may hand the window to the weak one.
app.commandLine.appendSwitch('force_high_performance_gpu');
// Chromium draws on the processor, two to three times slower, when the graphics driver is on its list of doubtful ones.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');

app.on('web-contents-created', (_, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('app://')) return { action: 'allow' };
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11') return;
    const win = BrowserWindow.fromWebContents(contents);
    win.setFullScreen(!win.isFullScreen());
    event.preventDefault();
  });
  // the game asks before leaving a run; Electron would silently refuse to close without this prompt
  contents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(BrowserWindow.fromWebContents(contents), {
      type: 'question',
      buttons: ['Leave', 'Stay'],
      defaultId: 1,
      cancelId: 1,
      message: 'Leave the current run?',
      detail: 'Progress since your last save will be lost.',
    });
    if (choice === 0) event.preventDefault();
  });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    Menu.setApplicationMenu(null); // no browser shortcuts such as Ctrl+W or Ctrl+R
    const win = new BrowserWindow({ width: 1280, height: 800, show: false, backgroundColor: '#111111' });
    win.once('ready-to-show', () => {
      win.maximize();
      win.show();
    });
    // for the F3 overlay; Electron only knows the state after a gpu-info-update, which can come after the page loads
    let known = false,
      loaded = false;
    const report = () => {
      if (!known || !loaded || win.isDestroyed()) return;
      const canvas = JSON.stringify(String(app.getGPUFeatureStatus()['2d_canvas']));
      win.webContents.executeJavaScript('window.WT_CANVAS_GPU = ' + canvas + '; perfGpuName = ""; 0').catch(() => {});
    };
    app.on('gpu-info-update', () => {
      known = true;
      report();
    });
    win.webContents.on('did-finish-load', () => {
      loaded = true;
      report();
    });
    app.getGPUInfo('complete').then(
      () => {
        known = true;
        report();
      },
      () => {}
    );
    win.loadURL('app://game/index.html');
  });
  app.on('window-all-closed', () => app.quit());
}
