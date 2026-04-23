const { app, BrowserWindow, ipcMain } = require('electron');
const { exec } = require('child_process');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 640,
    minWidth: 640,
    minHeight: 440,
    frame: false,
    resizable: true,
    show: false,
    backgroundColor: '#ffffff',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });
  mainWindow.loadFile('index.html');
  mainWindow.once('ready-to-show', function() { mainWindow.show(); });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', function() { if (process.platform !== 'darwin') app.quit(); });

function runCmd(cmd, timeout) {
  timeout = timeout || 8000;
  var fullCmd = 'chcp 65001 >nul && ' + cmd;
  return new Promise(function(resolve) {
    var timer = setTimeout(function() { resolve(''); }, timeout);
    exec(fullCmd, { encoding: 'utf8', maxBuffer: 1024 * 1024, windowsHide: true }, function(err, stdout) {
      clearTimeout(timer);
      resolve(err ? '' : (stdout || ''));
    });
  });
}

function runCmdRaw(cmd, timeout) {
  timeout = timeout || 8000;
  return new Promise(function(resolve) {
    var timer = setTimeout(function() { resolve({ ok: false, output: '' }); }, timeout);
    exec(cmd, { encoding: 'utf8', maxBuffer: 1024 * 1024, windowsHide: true }, function(err, stdout, stderr) {
      clearTimeout(timer);
      resolve({ ok: !err, output: (stdout || '') + (stderr || '') });
    });
  });
}

ipcMain.handle('get-ports', async function() {
  var netstatOut = await runCmd('netstat -ano -p tcp');
  if (!netstatOut) return [];

  var lines = netstatOut.split('\n');
  var ports = [];

  for (var i = 0; i < lines.length; i++) {
    var parts = lines[i].trim().split(/\s+/);
    if (parts.length >= 5 && parts[0] === 'TCP') {
      var localAddr = parts[1];
      var state = parts[parts.length - 2];
      var pid = parseInt(parts[parts.length - 1]);
      if (!isNaN(pid) && pid > 0) {
        var addrParts = localAddr.split(':');
        var portNum = parseInt(addrParts[addrParts.length - 1]);
        if (portNum) {
          ports.push({ port: portNum, localAddress: localAddr.replace(':' + portNum, ''), state: state, pid: pid, processName: '' });
        }
      }
    }
  }

  var tasklistOut = await runCmd('tasklist /FO CSV /NH');
  if (tasklistOut) {
    var procMap = {};
    tasklistOut.split('\n').forEach(function(l) {
      var m = l.match(/"([^"]+)","(\d+)"/);
      if (m) procMap[m[2]] = m[1];
    });
    ports.forEach(function(p) { p.processName = procMap[p.pid] || 'Unknown'; });
  }

  return ports;
});

ipcMain.handle('kill-process', async function(event, pid) {
  return new Promise(function(resolve) {
    exec('taskkill /PID ' + pid + ' /F', function(err) { resolve({ success: !err }); });
  });
});

ipcMain.handle('get-portproxy', async function() {
  var out = await runCmd('netsh interface portproxy show v4tov4');
  if (!out) return [];
  var rules = [];
  var lines = out.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var parts = lines[i].trim().split(/\s+/);
    if (parts.length >= 4 && /^\d+$/.test(parts[0])) {
      rules.push({
        listenAddr: parts[0],
        listenPort: parts[1],
        connectAddr: parts[2],
        connectPort: parts[3]
      });
    }
  }
  return rules;
});

ipcMain.handle('add-portproxy', async function(event, rule) {
  var cmd = 'netsh interface portproxy add v4tov4 listenaddress=' + rule.listenAddr + ' listenport=' + rule.listenPort + ' connectaddress=' + rule.connectAddr + ' connectport=' + rule.connectPort;
  var res = await runCmdRaw(cmd);
  return res;
});

ipcMain.handle('remove-portproxy', async function(event, rule) {
  var cmd = 'netsh interface portproxy delete v4tov4 listenaddress=' + rule.listenAddr + ' listenport=' + rule.listenPort;
  var res = await runCmdRaw(cmd);
  return res;
});

ipcMain.on('window-minimize', function() { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('window-maximize', function() {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});
ipcMain.on('window-close', function() { if (mainWindow) mainWindow.close(); });
ipcMain.on('set-always-on-top', function(event, flag) { if (mainWindow) mainWindow.setAlwaysOnTop(flag); });
