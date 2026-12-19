import {
  makeScramble,
  readStore,
  saveStore,
  formatTime,
  bestOf,
  averageOf,
} from './core.js';

const palettes = {
  'after hours': { bg: '#323437', panel: '#2c2f31', raised: '#414447', text: '#d1d0c5', muted: '#646669', accent: '#e2b714', line: '#45484a' },
  'paper cut': { bg: '#f2f0e9', panel: '#fbfaf6', raised: '#e9e6dc', text: '#272821', muted: '#858578', accent: '#a88a09', line: '#dfddd3' },
  'blue hour': { bg: '#18202a', panel: '#1e2835', raised: '#2b3948', text: '#dbe5ef', muted: '#8091a4', accent: '#78c9ec', line: '#34404d' },
};

let data = readStore();
let scramble = makeScramble();
let state = 'ready';
let startedAt = 0;
let ticker;
let currentView = 'timer';
let currentTheme = localStorage.getItem('bare.theme') || 'after hours';
let customCSS = localStorage.getItem('bare.css') || '';
let resetTimer;

const $ = (id) => document.getElementById(id);
const activeSolves = () => data.solves.filter((solve) => !solve.archived);
const displayTime = (ms) => ms == null ? '—' : formatTime(ms);

$('app').innerHTML = `
  <div class="app-shell">
    <header class="topbar">
      <button class="wordmark" data-view="timer" aria-label="bare home">bare</button>
      <div class="puzzle-label">3×3×3</div>
      <nav class="top-actions" aria-label="Timer pages">
        <button class="nav-item" data-view="sessions">solves <span id="nav-count">0</span></button>
        <button class="nav-item" data-view="customize">settings</button>
        <button class="help-button" id="help" aria-label="Shortcuts">?</button>
      </nav>
    </header>

    <main>
      <section class="view active" id="timer">
        <div class="playfield">
          <div class="scramble-line">
            <div class="scramble" id="scramble"></div>
            <button class="quiet-button" id="scramble-refresh" aria-label="New scramble" title="New scramble (R)">⟳</button>
          </div>
          <button class="timer-face" id="face" aria-label="Start or stop timer">
            <span id="time">0.00</span>
          </button>
          <div class="timer-message" id="timer-message"><kbd>space</kbd><span>to start</span></div>
          <div class="timer-state" id="timer-state">ready</div>
        </div>
        <footer class="timer-footer">
          <div class="stats">
            <div><span>ao5</span><b id="ao5">—</b></div>
            <div><span>best</span><b id="best">—</b></div>
          </div>
          <div class="footer-note"><span id="solve-count">0 solves</span><span>space start / stop</span><span>r new scramble</span></div>
        </footer>
      </section>
      <section class="view" id="sessions"></section>
      <section class="view" id="customize"></section>
    </main>
    <div class="command-wrap" id="command-wrap">
      <div class="command-menu">
        <button class="command-close" id="close-menu" aria-label="Close">×</button>
        <div class="command-caption">bare / shortcuts</div>
        <button data-command="timer"><kbd>t</kbd><span>return to timer</span></button>
        <button data-command="sessions"><kbd>s</kbd><span>view solves</span></button>
        <button data-command="customize"><kbd>g</kbd><span>open settings</span></button>
        <button data-command="scramble"><kbd>r</kbd><span>new scramble</span></button>
        <div class="command-foot"><kbd>space</kbd> start / stop <span>·</span> <kbd>esc</kbd> close</div>
      </div>
    </div>
    <div class="toast" id="toast"></div>
    <input type="file" id="theme-files" accept=".json,.css,application/json,text/css" multiple hidden />
  </div>`;

function applyTheme() {
  const colors = palettes[currentTheme] || palettes['after hours'];
  for (const [key, value] of Object.entries(colors)) {
    document.documentElement.style.setProperty(`--${key}`, value);
  }
  let style = $('user-theme');
  if (!style) {
    style = document.createElement('style');
    style.id = 'user-theme';
    document.head.appendChild(style);
  }
  style.textContent = customCSS;
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove('visible'), 1800);
}

function setView(view) {
  currentView = view;
  document.querySelectorAll('.view').forEach((section) => section.classList.toggle('active', section.id === view));
  document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  if (view === 'sessions') renderSessions();
  if (view === 'customize') renderCustomize();
  $('command-wrap').classList.remove('visible');
}

function render() {
  const solves = activeSolves();
  $('nav-count').textContent = solves.length;
  $('solve-count').textContent = `${solves.length} ${solves.length === 1 ? 'solve' : 'solves'}`;
  $('ao5').textContent = displayTime(averageOf(solves, 5));
  $('best').textContent = displayTime(bestOf(solves, solves.length));
  $('scramble').textContent = scramble;
}

function startTimer() {
  if (state === 'running') return;
  state = 'running';
  startedAt = performance.now();
  $('face').classList.add('running');
  $('timer-state').textContent = 'timing';
  $('timer-message').innerHTML = '<kbd>space</kbd><span>to stop</span>';
  ticker = setInterval(() => {
    $('time').textContent = formatTime(performance.now() - startedAt);
  }, 20);
}

function stopTimer() {
  if (state !== 'running') return;
  const time = Math.round(performance.now() - startedAt);
  clearInterval(ticker);
  state = 'ready';
  data.solves.unshift({ time, plus2: false, dnf: false, scramble, created: Date.now() });
  saveStore(data);
  $('time').textContent = formatTime(time);
  $('face').classList.remove('running');
  $('timer-state').textContent = 'saved';
  $('timer-message').innerHTML = '<kbd>space</kbd><span>to start</span>';
  scramble = makeScramble();
  render();
  clearTimeout(resetTimer);
  resetTimer = setTimeout(() => {
    if (state === 'ready') {
      $('time').textContent = '0.00';
      $('timer-state').textContent = 'ready';
    }
  }, 1000);
}

function toggleTimer() {
  state === 'running' ? stopTimer() : startTimer();
}

function newScramble() {
  if (state === 'running') return;
  scramble = makeScramble();
  $('time').textContent = '0.00';
  $('timer-state').textContent = 'ready';
  render();
}

function setPenalty(kind) {
  const solve = activeSolves()[0];
  if (!solve) return showToast('no solves yet');
  if (kind === 'dnf') solve.dnf = !solve.dnf;
  else solve.plus2 = !solve.plus2;
  saveStore(data);
  render();
  if (currentView === 'sessions') renderSessions();
  showToast(solve.dnf ? 'marked dnf' : solve.plus2 ? '+2 added' : 'penalty cleared');
}

function renderSessions() {
  const solves = activeSolves();
  $('sessions').innerHTML = `
    <div class="subpage-head"><button class="back-button" data-view="timer">bare</button><span>solves</span><button class="clear-button" id="clear-solves">clear</button></div>
    <div class="session-summary"><span>${solves.length} solves</span><span>ao5 ${displayTime(averageOf(solves, 5))}</span><span>best ${displayTime(bestOf(solves, solves.length))}</span><button id="export-csv">export csv</button></div>
    <div class="solve-list">${solves.map((solve, index) => `
      <div class="solve-row"><span class="solve-index">${String(solves.length - index).padStart(2, '0')}</span><b class="${solve.dnf ? 'dnf' : ''}">${solve.dnf ? 'dnf' : displayTime(solve.time + (solve.plus2 ? 2000 : 0))}${solve.plus2 && !solve.dnf ? '<sup>+2</sup>' : ''}</b><span class="solve-scramble">${solve.scramble}</span><time>${new Date(solve.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><button class="delete-solve" data-delete="${solve.created}" aria-label="Delete solve">×</button></div>`).join('') || '<div class="no-solves">no solves yet</div>'}</div>`;
  $('clear-solves').onclick = () => {
    if (!confirm('clear all solves?')) return;
    data.solves = [];
    saveStore(data);
    render();
    renderSessions();
  };
  $('export-csv').onclick = exportCSV;
  document.querySelectorAll('[data-delete]').forEach((button) => {
    button.onclick = () => {
      data.solves = data.solves.filter((solve) => String(solve.created) !== button.dataset.delete);
      saveStore(data);
      render();
      renderSessions();
    };
  });
}

function renderCustomize() {
  $('customize').innerHTML = `
    <div class="subpage-head"><button class="back-button" data-view="timer">bare</button><span>settings</span><span></span></div>
    <div class="settings-wrap">
      <section class="settings-section"><div class="section-label">theme</div><div class="theme-options">${Object.keys(palettes).map((name) => `<button class="theme-option ${name === currentTheme ? 'selected' : ''}" data-theme="${name}"><i style="--swatch:${palettes[name].bg};--spark:${palettes[name].accent}"></i>${name}</button>`).join('')}</div></section>
      <section class="settings-section"><div class="section-label">custom css</div><textarea class="css-editor" id="css-editor" spellcheck="false" placeholder=":root {\n  --accent: #e2b714;\n}"></textarea><div class="editor-actions"><span>saved on this device</span><button id="reset-css">reset</button></div></section>
      <section class="settings-section"><div class="section-label">setup files</div><p>themes are plain css and a small json manifest.</p><div class="file-actions"><button id="export-theme">export setup</button><button id="import-theme">import setup</button></div></section>
    </div>`;
  $('css-editor').value = customCSS;
  $('css-editor').oninput = (event) => {
    customCSS = event.target.value;
    localStorage.setItem('bare.css', customCSS);
    applyTheme();
  };
  $('reset-css').onclick = () => {
    customCSS = '';
    localStorage.removeItem('bare.css');
    applyTheme();
    renderCustomize();
  };
  document.querySelectorAll('[data-theme]').forEach((button) => {
    button.onclick = () => {
      currentTheme = button.dataset.theme;
      localStorage.setItem('bare.theme', currentTheme);
      applyTheme();
      renderCustomize();
    };
  });
  $('export-theme').onclick = exportTheme;
  $('import-theme').onclick = () => $('theme-files').click();
  $('theme-files').onchange = importTheme;
}

function download(name, content, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 800);
}

function exportTheme() {
  const manifest = { name: `${currentTheme} setup`, version: 1, compatibility: 'bare >=0.1', theme: currentTheme, files: ['theme.css'] };
  const theme = customCSS || `:root {\n  --bg: ${palettes[currentTheme].bg};\n  --text: ${palettes[currentTheme].text};\n  --muted: ${palettes[currentTheme].muted};\n  --accent: ${palettes[currentTheme].accent};\n}`;
  download('manifest.json', JSON.stringify(manifest, null, 2), 'application/json');
  download('theme.css', theme, 'text/css');
  showToast('setup exported');
}

async function importTheme(event) {
  for (const file of event.target.files) {
    const content = await file.text();
    if (file.name.endsWith('.css')) customCSS = content;
    if (file.name.endsWith('.json')) {
      try {
        const manifest = JSON.parse(content);
        if (palettes[manifest.theme]) currentTheme = manifest.theme;
      } catch {
        return showToast('could not read manifest');
      }
    }
  }
  localStorage.setItem('bare.theme', currentTheme);
  localStorage.setItem('bare.css', customCSS);
  applyTheme();
  renderCustomize();
  showToast('setup imported');
  event.target.value = '';
}

function exportCSV() {
  const rows = [['time_ms', 'penalty', 'scramble', 'created'], ...activeSolves().map((solve) => [solve.dnf ? 'DNF' : solve.time, solve.dnf ? 'DNF' : solve.plus2 ? '+2' : '', solve.scramble, new Date(solve.created).toISOString()])];
  download('bare-solves.csv', rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n'), 'text/csv');
}

function toggleCommandMenu() {
  $('command-wrap').classList.toggle('visible');
}

document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
document.querySelectorAll('[data-command]').forEach((button) => button.addEventListener('click', () => {
  if (button.dataset.command === 'scramble') newScramble();
  else setView(button.dataset.command);
}));
$('face').addEventListener('click', toggleTimer);
$('scramble-refresh').addEventListener('click', newScramble);
$('help').addEventListener('click', toggleCommandMenu);
$('close-menu').addEventListener('click', () => $('command-wrap').classList.remove('visible'));
$('command-wrap').addEventListener('click', (event) => {
  if (event.target === $('command-wrap')) $('command-wrap').classList.remove('visible');
});

window.addEventListener('keydown', (event) => {
  if (event.target.matches('textarea,input')) return;
  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) toggleTimer();
  }
  if (event.key.toLowerCase() === 'r' && currentView === 'timer') newScramble();
  if (event.key.toLowerCase() === 't') setView('timer');
  if (event.key.toLowerCase() === 's' && currentView === 'timer') setView('sessions');
  if (event.key.toLowerCase() === 'g' && currentView === 'timer') setView('customize');
  if (event.key === 'ArrowUp') setPenalty('plus2');
  if (event.key.toLowerCase() === 'f') setPenalty('dnf');
  if (event.key === 'Escape') {
    if (state === 'running') {
      clearInterval(ticker);
      state = 'ready';
      $('time').textContent = '0.00';
      $('timer-state').textContent = 'ready';
      $('face').classList.remove('running');
      $('timer-message').innerHTML = '<kbd>space</kbd><span>to start</span>';
    } else toggleCommandMenu();
  }
});

window.addEventListener('blur', () => {
  if (state === 'running') stopTimer();
});

applyTheme();
render();
