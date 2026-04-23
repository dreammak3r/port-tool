var api = window.electronAPI;
var allPorts = [];
var allProxyRules = [];
var isLoading = false;
var isProxyLoading = false;
var refreshTimer = null;
var isDark = true;

var pinBtn = document.getElementById('pinBtn');
var pinWinBtn = document.getElementById('pinWinBtn');
var refreshBtn = document.getElementById('refreshBtn');
var searchInput = document.getElementById('searchInput');
var listContent = document.getElementById('listContent');
var statListen = document.getElementById('statListen');
var statEstab = document.getElementById('statEstab');
var statOther = document.getElementById('statOther');
var themeBtn = document.getElementById('themeBtn');
var themeIcon = document.getElementById('themeIcon');
var proxyListContent = document.getElementById('proxyListContent');
var addProxyBtn = document.getElementById('addProxyBtn');

function applyTheme() {
  if (isDark) {
    document.documentElement.classList.add('dark');
    themeIcon.innerHTML = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  } else {
    document.documentElement.classList.remove('dark');
    themeIcon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }
}

function toggleTheme() {
  isDark = !isDark;
  applyTheme();
}

applyTheme();

function switchTab(tabName) {
  var tabs = document.querySelectorAll('.tab-btn');
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].classList.toggle('active', tabs[i].dataset.tab === tabName);
  }
  var panels = document.querySelectorAll('.tab-panel');
  for (var j = 0; j < panels.length; j++) {
    panels[j].classList.toggle('active', panels[j].id === 'panel-' + tabName);
  }
  if (tabName === 'proxy') loadProxyRules(true);
}

document.querySelectorAll('.tab-btn').forEach(function(btn) {
  btn.addEventListener('click', function() { switchTab(this.dataset.tab); });
});

function updateStats(ports) {
  var listen = 0, estab = 0, other = 0;
  for (var i = 0; i < ports.length; i++) {
    if (ports[i].state === 'LISTENING') listen++;
    else if (ports[i].state === 'ESTABLISHED') estab++;
    else other++;
  }
  statListen.textContent = listen;
  statEstab.textContent = estab;
  statOther.textContent = other;
}

function stateClass(state) {
  if (state === 'LISTENING') return 'listening';
  if (state === 'ESTABLISHED') return 'established';
  return 'other';
}

function stateLabel(state) {
  if (state === 'LISTENING') return '监听';
  if (state === 'ESTABLISHED') return '已连接';
  if (state === 'CLOSE_WAIT') return '等待关闭';
  if (state === 'TIME_WAIT') return '等待';
  if (state === 'FIN_WAIT_2') return '关闭中';
  if (state === 'SYN_SENT') return '连接中';
  return state;
}

function renderList(ports) {
  if (!ports || !ports.length) {
    listContent.innerHTML = '<div class="empty">无端口数据</div>';
    return;
  }
  listContent.innerHTML = ports.map(function(p) {
    return '<div class="list-item">' +
      '<span class="port">' + p.port + '</span>' +
      '<span class="addr">' + p.localAddress + '</span>' +
      '<span class="process">' + p.processName + ' (' + p.pid + ')</span>' +
      '<span class="state-badge ' + stateClass(p.state) + '">' + stateLabel(p.state) + '</span>' +
      '<button class="kill-btn" data-pid="' + p.pid + '"' + (p.state === 'LISTENING' ? '' : ' disabled') + '>结束</button>' +
    '</div>';
  }).join('');

  var btns = listContent.querySelectorAll('.kill-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function() {
      killProcess(this.dataset.pid, this);
    });
  }
}

async function loadPorts(showSpinner) {
  if (isLoading) return;
  if (showSpinner === undefined) showSpinner = allPorts.length === 0;
  isLoading = true;

  if (showSpinner) {
    listContent.innerHTML = '<div class="loading"><div class="spinner"></div>加载中...</div>';
    refreshBtn.disabled = true;
  }

  try {
    var ports = await api.getPorts();
    if (ports && ports.length > 0) {
      allPorts = ports;
      updateStats(allPorts);
      handleSearch();
    } else {
      allPorts = [];
      updateStats([]);
      listContent.innerHTML = '<div class="empty">无端口数据</div>';
    }
  } catch (e) {
    listContent.innerHTML = '<div class="error-msg">加载失败: ' + (e.message || e) + '</div>';
  }

  isLoading = false;
  refreshBtn.disabled = false;
}

async function killProcess(pid, btn) {
  btn.disabled = true;
  btn.textContent = '...';
  try {
    var res = await api.killProcess(parseInt(pid));
    if (res.success) {
      await loadPorts(false);
    } else {
      btn.textContent = '失败';
      setTimeout(function() { btn.textContent = '结束'; btn.disabled = false; }, 1500);
    }
  } catch (e) {
    btn.textContent = '失败';
    setTimeout(function() { btn.textContent = '结束'; btn.disabled = false; }, 1500);
  }
}

function handleSearch() {
  var q = searchInput.value.toLowerCase().trim();
  if (!q) { renderList(allPorts); return; }
  var filtered = allPorts.filter(function(p) {
    return p.port.toString().includes(q) ||
      p.pid.toString().includes(q) ||
      p.processName.toLowerCase().includes(q);
  });
  renderList(filtered);
}

function renderProxyList(rules) {
  if (!rules || !rules.length) {
    proxyListContent.innerHTML = '<div class="empty">暂无端口映射规则</div>';
    return;
  }
  proxyListContent.innerHTML = rules.map(function(r) {
    return '<div class="proxy-list-item">' +
      '<span class="proxy-val">' + r.listenAddr + '</span>' +
      '<span class="proxy-val">' + r.listenPort + '</span>' +
      '<span class="proxy-val">' + r.connectAddr + '</span>' +
      '<span class="proxy-val">' + r.connectPort + '</span>' +
      '<button class="kill-btn" data-la="' + r.listenAddr + '" data-lp="' + r.listenPort + '" data-ca="' + r.connectAddr + '" data-cp="' + r.connectPort + '">删除</button>' +
    '</div>';
  }).join('');

  var delBtns = proxyListContent.querySelectorAll('.kill-btn');
  for (var i = 0; i < delBtns.length; i++) {
    delBtns[i].addEventListener('click', function() {
      removeProxyRule({
        listenAddr: this.dataset.la,
        listenPort: this.dataset.lp,
        connectAddr: this.dataset.ca,
        connectPort: this.dataset.cp
      }, this);
    });
  }
}

async function loadProxyRules(showLoading) {
  if (isProxyLoading) return;
  isProxyLoading = true;

  if (showLoading) {
    proxyListContent.innerHTML = '<div class="loading"><div class="spinner"></div>加载中...</div>';
  }

  try {
    var rules = await api.getPortProxy();
    allProxyRules = rules;
    renderProxyList(allProxyRules);
  } catch (e) {
    proxyListContent.innerHTML = '<div class="error-msg">加载失败: ' + (e.message || e) + '</div>';
  }

  isProxyLoading = false;
}

async function addProxyRule() {
  var rule = {
    listenAddr: document.getElementById('proxyListenAddr').value.trim(),
    listenPort: document.getElementById('proxyListenPort').value.trim(),
    connectAddr: document.getElementById('proxyConnectAddr').value.trim(),
    connectPort: document.getElementById('proxyConnectPort').value.trim()
  };

  if (!rule.listenAddr || !rule.listenPort || !rule.connectAddr || !rule.connectPort) {
    alert('请填写完整的监听地址、监听端口、目标地址和目标端口');
    return;
  }

  addProxyBtn.disabled = true;
  addProxyBtn.textContent = '...';

  try {
    var res = await api.addPortProxy(rule);
    if (res.ok) {
      loadProxyRules(false);
      document.getElementById('proxyListenPort').value = '';
      document.getElementById('proxyConnectAddr').value = '';
      document.getElementById('proxyConnectPort').value = '';
    } else {
      alert('添加失败: ' + res.output);
    }
  } catch (e) {
    alert('添加失败: ' + e.message);
  }

  addProxyBtn.disabled = false;
  addProxyBtn.innerHTML = '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> 添加';
}

async function removeProxyRule(rule, btn) {
  btn.disabled = true;
  btn.textContent = '...';

  try {
    var res = await api.removePortProxy(rule);
    if (res.ok) {
      loadProxyRules(false);
    } else {
      btn.textContent = '失败';
      setTimeout(function() { btn.textContent = '删除'; btn.disabled = false; }, 1500);
    }
  } catch (e) {
    btn.textContent = '失败';
    setTimeout(function() { btn.textContent = '删除'; btn.disabled = false; }, 1500);
  }
}

var pinned = false;

function togglePin() {
  pinned = !pinned;
  pinBtn.classList.toggle('pin-active', pinned);
  pinWinBtn.classList.toggle('active', pinned);
  api.setAlwaysOnTop(pinned);
}

function startAutoRefresh() {
  stopAutoRefresh();
  refreshTimer = setInterval(function() { loadPorts(false); }, 5000);
}

function stopAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function resetAutoRefresh() {
  stopAutoRefresh();
  startAutoRefresh();
}

themeBtn.addEventListener('click', toggleTheme);
pinBtn.addEventListener('click', togglePin);
pinWinBtn.addEventListener('click', togglePin);
refreshBtn.addEventListener('click', function() { loadPorts(false); resetAutoRefresh(); });
searchInput.addEventListener('input', handleSearch);
addProxyBtn.addEventListener('click', addProxyRule);
document.getElementById('minBtn').addEventListener('click', function() { api.minimize(); });
document.getElementById('maxBtn').addEventListener('click', function() { api.maximize(); });
document.getElementById('closeBtn').addEventListener('click', function() { api.close(); });

loadPorts().then(function() { startAutoRefresh(); });
