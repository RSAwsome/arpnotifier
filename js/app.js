/* ============================================================
   App.js — Main Application Controller
   ARP Notifier PWA
   ============================================================ */

'use strict';

/* ── App State ── */
const AppState = {
  currentTab: 'dashboard',
  theme: localStorage.getItem('theme') || 'dark',
  countdownTimer: null,
  calendarYear: new Date().getFullYear(),
  calendarMonth: new Date().getMonth() + 1,
  calendarMode: 'month', // 'month', '6m', 'year'
  selectedCalDate: null,
  trainSearch: { from: '', to: '', date: '', trains: [], selected: null },
  pnrSearch: { pnr: '', result: null },
};

/* ── Init ── */
document.addEventListener('DOMContentLoaded', async () => {
  applyTheme(AppState.theme);
  registerServiceWorker();
  
  // Render visual UI immediately first (no blocking on network)
  setupNavigation();
  setupTopNav();
  setupThemeToggle();
  renderDashboard();
  renderCalendar();
  setupTrainTab();
  setupSettingsModal();
  startGlobalCountdown();

  // Async cloud sync in background (local UI renders immediately first)
  try {
    FirebaseManager.startAutoSync();
    setupAuthUI();
    setupCloudSyncUI();
    EventsManager.events = FirebaseManager._loadEventsLocal();
    renderDashboard();
    renderCalendar();

    window.addEventListener('cloud-sync-updated', (e) => {
      const sections = e?.detail?.sections || [];
      if (sections.includes('events')) {
        EventsManager.events = FirebaseManager._loadEventsLocal();
        renderDashboard();
        renderCalendar();
        if (typeof renderMonthEvents === 'function') renderMonthEvents();
        if (typeof renderAllEvents === 'function') renderAllEvents();
      }
      if (sections.includes('custom_rakes') && typeof renderTrainCoachSection === 'function') {
        renderTrainCoachSection();
      }
      updateCloudSyncCounts();
    });

    if (navigator.onLine !== false) {
      await FirebaseManager.init();
      renderAuthState(FirebaseManager.getCurrentUser());
      if (FirebaseManager.getCurrentUser()) {
        await FirebaseManager.syncAll({ reason: 'boot' });
        EventsManager.events = FirebaseManager._loadEventsLocal();
        renderDashboard();
        renderCalendar();
        updateCloudSyncCounts();
      }
    }
  } catch (err) {
    console.warn('Background sync deferred:', err);
  }

  // Handle PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.deferredInstall = e;
    showInstallBanner();
  });

  // Smoothly hide splash screen after animation
  setTimeout(() => {
    const splash = document.getElementById('app-splash');
    if (splash) splash.classList.add('hidden-splash');
  }, 1100);
});

/* ── Service Worker ── */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      console.log('SW registered:', reg.scope);
    }).catch(console.error);
  }
}

/* ── Theme ── */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  AppState.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    'content', theme === 'dark' ? '#080812' : '#f0f0f8'
  );
}

function setupThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  updateThemeIcon();
  btn.addEventListener('click', () => {
    const newTheme = AppState.theme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
    updateThemeIcon();
    UI.toast(`${newTheme === 'dark' ? '🌙 Dark' : '☀️ Light'} mode activated`, 'success');
  });
}

function updateThemeIcon() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.textContent = AppState.theme === 'dark' ? '☀️' : '🌙';
  btn.title = AppState.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
}

/* ── Navigation ── */
function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      const tab = item.dataset.tab;
      if (!tab) return;
      UI.ripple(item, e);
      switchTab(tab);
    });
  });
}

function switchTab(tab) {
  AppState.currentTab = tab;

  // Update panels
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `tab-${tab}`);
  });

  // Update nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.tab === tab);
  });

  // Lazy render on first visit
  if (tab === 'dashboard') renderDashboard();
  if (tab === 'calendar') renderCalendar();
  if (tab === 'trains') { /* already set up */ }
}

/* ── Top Nav ── */
function setupTopNav() {
  document.getElementById('settings-btn')?.addEventListener('click', () => {
    UI.openModal('settings-modal');
  });
  document.getElementById('install-btn')?.addEventListener('click', () => {
    if (window.deferredInstall) {
      window.deferredInstall.prompt();
    } else {
      UI.toast('Open in Chrome and tap menu → "Add to Home screen"', 'info', 4000);
    }
  });
}

/* ── PWA Install Banner ── */
function showInstallBanner() {
  document.getElementById('install-btn')?.classList.remove('hidden');
}

/* ── Global Countdown Timer ── */
function startGlobalCountdown() {
  if (AppState.countdownTimer) clearInterval(AppState.countdownTimer);
  AppState.countdownTimer = setInterval(() => {
    updateCountdownDisplays();
  }, 1000);
  updateCountdownDisplays();
}

function updateCountdownDisplays() {
  // Dashboard today's ARP countdown
  const journeyInput = document.getElementById('dash-journey-date');
  const dateVal = journeyInput?.value;
  if (dateVal) {
    const arp = ARPCalc.computeARP(dateVal);
    if (arp) updateDashboardARP(arp);
  }
}

/* ═══════════════════════════════════════════════
   TAB 1: DASHBOARD
   ═══════════════════════════════════════════════ */

function renderDashboard() {
  const todayInfo = ARPCalc.getTodaysARPInfo();
  const upcomingARPs = ARPCalc.getUpcomingARPs(5);
  const upcomingEvents = EventsManager.getUpcomingEvents(3);

  // Today's headline
  document.getElementById('today-journey-date').textContent = todayInfo.journeyDateShort;
  document.getElementById('today-arp-time').textContent = `Booking opens at 8:00 AM IST`;

  // Upcoming ARP list
  const upcomingEl = document.getElementById('upcoming-arp-list');
  if (upcomingEl) {
    upcomingEl.innerHTML = upcomingARPs.map((item, i) => `
      <div class="glass-card stat-card row row-between" style="border-radius:14px;padding:12px 14px;">
        <div class="card-content">
          <div class="row row-gap-sm">
            <div class="stat-icon" style="font-size:18px;margin:0;">🚂</div>
            <div>
              <p class="text-xs text-muted">Journey: <span class="font-semibold text-primary">${item.journeyDateStr}</span></p>
              <p class="text-xs font-bold text-accent">Book on: ${item.arpDateStr}</p>
            </div>
          </div>
        </div>
        ${i === 0 ? '<span class="badge badge-success">Today\'s ARP</span>' : ''}
      </div>`).join('');
  }

  // My events on dashboard
  const eventsEl = document.getElementById('dash-events-list');
  if (eventsEl) {
    if (upcomingEvents.length === 0) {
      UI.empty(eventsEl, '📅', 'No upcoming events', 'Go to Calendar tab to add events');
    } else {
      eventsEl.innerHTML = upcomingEvents.map(e => UI.renderEventCard(e, null)).join('');
    }
  }

  // Setup ARP calculator on dashboard
  setupDashARPCalc();
}

function setupDashARPCalc() {
  const form = document.getElementById('dash-arp-form');
  if (!form || form.dataset.setup) return;
  form.dataset.setup = '1';

  const dateInput = document.getElementById('dash-journey-date');
  const resultEl  = document.getElementById('dash-arp-result');

  // Set min date to today, max to 1 year
  const today = new Date().toISOString().split('T')[0];
  const maxDate = new Date();
  maxDate.setFullYear(maxDate.getFullYear() + 1);
  dateInput.min = today;
  dateInput.max = maxDate.toISOString().split('T')[0];

  dateInput.addEventListener('change', () => {
    const arp = ARPCalc.computeARP(dateInput.value);
    if (!arp) return;
    updateDashboardARP(arp);
    resultEl.classList.remove('hidden');
  });
}

function updateDashboardARP(arp) {
  document.getElementById('result-arp-date').textContent = arp.arpDateFull;
  document.getElementById('result-arp-time').textContent = 'at 8:00 AM IST';
  document.getElementById('result-journey-date').textContent = arp.journeyDateStr;
  document.getElementById('result-days-from-now').textContent =
    arp.daysFromNow > 0 ? `${arp.daysFromNow} days from today` : 'Today!';

  const cdEl = document.getElementById('result-countdown');
  if (cdEl) {
    cdEl.innerHTML = UI.renderCountdown(arp.countdown);
  }

  // Progress bar
  const progressEl = document.getElementById('arp-progress');
  if (progressEl) {
    const pct = arp.countdown.opened
      ? 100
      : Math.max(0, 100 - (arp.countdown.days / ARPCalc.ARP_DAYS) * 100);
    progressEl.querySelector('.progress-fill')?.setAttribute('style', `width:${pct}%`);
  }
}

/* ═══════════════════════════════════════════════
   TAB 2: TRAIN SEARCH
   ═══════════════════════════════════════════════ */

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MAJOR_TRAIN_DIRECTORY = [
  // Hyderabad / Secunderabad / Lingampalli / Charlapalli <-> Nidadavolu (and vice versa)
  { number: '12727', name: 'Godavari Express', route: 'HYB ↔ VSKP (via SC, NDD)' },
  { number: '12728', name: 'Godavari Express', route: 'VSKP ↔ HYB (via NDD, SC)' },
  { number: '12737', name: 'Gautami Express', route: 'LPI ↔ COA (via SC, NDD)' },
  { number: '12738', name: 'Gautami Express', route: 'COA ↔ LPI (via NDD, SC)' },
  { number: '17015', name: 'Visakha Express', route: 'SC ↔ BBS (via NDD)' },
  { number: '17016', name: 'Visakha Express', route: 'BBS ↔ SC (via NDD)' },
  { number: '12703', name: 'Falaknuma Express', route: 'HWH ↔ SC (via NDD)' },
  { number: '12704', name: 'Falaknuma Express', route: 'SC ↔ HWH (via NDD)' },
  { number: '11019', name: 'Konark Express', route: 'CSMT ↔ BBS (via SC, NDD)' },
  { number: '11020', name: 'Konark Express', route: 'BBS ↔ CSMT (via NDD, SC)' },
  { number: '18519', name: 'LTT Visakhapatnam Express', route: 'VSKP ↔ LTT (via NDD, CHZ)' },
  { number: '18520', name: 'LTT Visakhapatnam Express', route: 'LTT ↔ VSKP (via CHZ, NDD)' },
  { number: '12739', name: 'Visakhapatnam Garib Rath', route: 'SC ↔ VSKP (via NDD)' },
  { number: '12740', name: 'Secunderabad Garib Rath', route: 'VSKP ↔ SC (via NDD)' },
  { number: '18045', name: 'East Coast Express', route: 'SHM ↔ CHZ (via NDD)' },
  { number: '18046', name: 'East Coast Express', route: 'CHZ ↔ SHM (via NDD)' },
  { number: '12775', name: 'Cocanada AC Express', route: 'LPI ↔ COA (via SC, NDD)' },
  { number: '12776', name: 'Cocanada AC Express', route: 'COA ↔ LPI (via NDD, SC)' },
  { number: '20707', name: 'SC VSKP Vande Bharat', route: 'SC ↔ VSKP (via NDD)' },
  { number: '20708', name: 'VSKP SC Vande Bharat', route: 'VSKP ↔ SC (via NDD)' },
  // Nidadavolu <-> Tirupati (and vice versa) & Hyderabad <-> Tirupati
  { number: '17250', name: 'Kakatiya Express', route: 'CCT ↔ TPTY (via NDD)' },
  { number: '17249', name: 'Tirupati Kakatiya Express', route: 'TPTY ↔ CCT (via NDD)' },
  { number: '17210', name: 'Seshadri Express', route: 'CCT ↔ SMVB (via NDD, TPTY)' },
  { number: '17209', name: 'Seshadri Express', route: 'SMVB ↔ CCT (via TPTY, NDD)' },
  { number: '17487', name: 'Tirumala Express', route: 'TPTY ↔ KRPU (via NDD)' },
  { number: '17488', name: 'Tirumala Express', route: 'KRPU ↔ TPTY (via NDD)' },
  { number: '17479', name: 'Puri Tirupati Express', route: 'PURI ↔ TPTY (via NDD)' },
  { number: '17480', name: 'Tirupati Puri Express', route: 'TPTY ↔ PURI (via NDD)' },
  { number: '17481', name: 'Bilaspur Tirupati Express', route: 'BSP ↔ TPTY (via NDD)' },
  { number: '17482', name: 'Tirupati Bilaspur Express', route: 'TPTY ↔ BSP (via NDD)' },
  { number: '17239', name: 'Simhadri Express', route: 'GNT ↔ VSKP (via NDD)' },
  { number: '17240', name: 'Simhadri Express', route: 'VSKP ↔ GNT (via NDD)' },
  { number: '12733', name: 'Narayanadri Express', route: 'TPTY ↔ LPI (via SC)' },
  { number: '12734', name: 'Narayanadri Express', route: 'LPI ↔ TPTY (via SC)' },
  { number: '12763', name: 'Padmavati Express', route: 'TPTY ↔ SC' },
  { number: '12764', name: 'Padmavati Express', route: 'SC ↔ TPTY' },
  { number: '12769', name: 'Seven Hills Express', route: 'TPTY ↔ SC' },
  { number: '12770', name: 'Seven Hills Express', route: 'SC ↔ TPTY' }
];

function seedTrainNamesDirectory() {
  if (typeof FirebaseManager === 'undefined') return;
  const map = FirebaseManager._loadTrainNamesLocal();
  let changed = false;
  ['17045', '17046'].forEach(oldNo => {
    if (map[oldNo]?.name === 'East Coast Express') {
      delete map[oldNo];
      changed = true;
    }
  });
  const addIfMissing = (num, name) => {
    const n = String(num || '').trim();
    const nm = String(name || '').trim();
    if (!n || !nm || FirebaseManager._isGenericTrainName(n, nm)) return;
    if (!map[n] || FirebaseManager._isGenericTrainName(n, map[n].name)) {
      map[n] = { name: nm, updatedAt: new Date().toISOString() };
      changed = true;
    }
  };
  MAJOR_TRAIN_DIRECTORY.forEach(t => addIfMissing(t.number, t.name));
  if (Array.isArray(window.POPULAR_TRAINS)) {
    window.POPULAR_TRAINS.forEach(t => addIfMissing(t.number, t.name));
  }
  if (changed) {
    try { localStorage.setItem('train_names_db', JSON.stringify(map)); } catch {}
  }
}

function getAllKnownTrains() {
  const byNum = new Map();
  MAJOR_TRAIN_DIRECTORY.forEach(t => byNum.set(t.number, { ...t }));
  if (Array.isArray(window.POPULAR_TRAINS)) {
    window.POPULAR_TRAINS.forEach(t => {
      if (!byNum.has(t.number)) byNum.set(t.number, { number: t.number, name: t.name, route: t.route || '' });
    });
  }
  if (typeof FirebaseManager !== 'undefined') {
    const map = FirebaseManager._loadTrainNamesLocal();
    Object.entries(map).forEach(([num, info]) => {
      if (!info?.name || FirebaseManager._isGenericTrainName(num, info.name)) return;
      const existing = byNum.get(num);
      byNum.set(num, { number: num, name: info.name, route: existing?.route || '' });
    });
  }
  return Array.from(byNum.values());
}

function setupTrainTab() {
  seedTrainNamesDirectory();
  const trainForm = document.getElementById('train-number-form');
  const trainInput = document.getElementById('train-number-input');
  const suggBox = document.getElementById('train-search-suggestions');
  const boardingSelect = document.getElementById('train-boarding-select');
  const boardingDateInput = document.getElementById('train-boarding-date');
  const pnrForm = document.getElementById('pnr-form');
  const toggleRouteBtn = document.getElementById('toggle-route-btn');
  const toggleCoachBtn = document.getElementById('toggle-coach-btn');

  if (trainForm && !trainForm.dataset.setup) {
    trainForm.dataset.setup = '1';

    const hideSuggestions = () => suggBox?.classList.add('hidden');

    const renderSuggestions = (query) => {
      if (!suggBox) return;
      const q = String(query || '').trim().toLowerCase();
      if (q.length < 2) {
        hideSuggestions();
        return;
      }
      const matches = getAllKnownTrains().filter(t =>
        t.number.includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.route && t.route.toLowerCase().includes(q))
      ).slice(0, 8);

      if (matches.length === 0) {
        hideSuggestions();
        return;
      }
      suggBox.innerHTML = matches.map(m => `
        <div class="suggestion-item" data-train-no="${escapeHtml(m.number)}" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <span class="font-mono font-bold text-accent">${escapeHtml(m.number)}</span>
            <span class="font-semibold text-primary ml-2">${escapeHtml(m.name)}</span>
          </div>
          ${m.route ? `<span class="text-xs text-muted">${escapeHtml(m.route)}</span>` : ''}
        </div>
      `).join('');
      suggBox.classList.remove('hidden');
    };

    suggBox?.addEventListener('click', async (e) => {
      const item = e.target.closest('.suggestion-item[data-train-no]');
      if (!item) return;
      const num = item.getAttribute('data-train-no');
      if (trainInput) trainInput.value = num;
      hideSuggestions();
      await fetchAndDisplayTrainSchedule(num);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#train-number-form')) hideSuggestions();
    });

    // Submit handler for Train Name or Train Number
    trainForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideSuggestions();
      const raw = (trainInput?.value || '').trim();
      if (!raw) return;
      if (/^\d{3,6}$/.test(raw)) {
        await fetchAndDisplayTrainSchedule(raw);
        return;
      }
      // Search by Train Name in known DB
      const q = raw.toLowerCase();
      const all = getAllKnownTrains();
      const exact = all.find(t => t.name.toLowerCase() === q)
        || all.find(t => t.name.toLowerCase().startsWith(q))
        || all.find(t => t.name.toLowerCase().includes(q));
      if (exact) {
        if (trainInput) trainInput.value = exact.number;
        UI.toast(`Matched "${exact.name}" → Train ${exact.number}`, 'success');
        await fetchAndDisplayTrainSchedule(exact.number);
      } else {
        UI.toast(`"${raw}" not in DB yet — please enter its 5-digit Train Number once to save it!`, 'warning');
        trainInput?.focus();
        trainInput?.select();
      }
    });

    // Auto-suggest while typing; auto-fetch on exact 5 digits
    trainInput?.addEventListener('input', async (e) => {
      const val = e.target.value.trim();
      if (/^\d{5}$/.test(val)) {
        hideSuggestions();
        await fetchAndDisplayTrainSchedule(val);
      } else {
        renderSuggestions(val);
      }
    });

    // Quick train chips
    const chips = document.querySelectorAll('.train-quick-chip');
    chips.forEach(chip => {
      chip.addEventListener('click', async () => {
        const trainNum = chip.dataset.train;
        if (trainInput) trainInput.value = trainNum;
        chips.forEach(c => c.classList.remove('selected'));
        chip.classList.add('selected');
        await fetchAndDisplayTrainSchedule(trainNum);
      });
    });

    // Boarding station change handler
    boardingSelect?.addEventListener('change', () => {
      calculateAndRenderTrainARP();
      const stations = AppState.currentTrainSchedule?.stations || [];
      renderTrainFullRoute(stations, boardingSelect.value);
    });

    // Boarding date change handler
    boardingDateInput?.addEventListener('change', () => {
      calculateAndRenderTrainARP();
    });

    // Toggle station route list
    toggleRouteBtn?.addEventListener('click', () => {
      const routeList = document.getElementById('train-full-route');
      const toggleIcon = document.getElementById('route-toggle-icon');
      if (routeList) {
        const isHidden = routeList.classList.toggle('hidden');
        if (toggleIcon) toggleIcon.textContent = isHidden ? '▼ Show' : '▲ Hide';
      }
    });

    // Toggle coach & seat layout
    toggleCoachBtn?.addEventListener('click', () => {
      const coachSec = document.getElementById('train-coach-section');
      const toggleIcon = document.getElementById('coach-toggle-icon');
      if (coachSec) {
        const isHidden = coachSec.classList.toggle('hidden');
        if (toggleIcon) toggleIcon.textContent = isHidden ? '▼ Show' : '▲ Hide';
      }
    });

    // PNR Form submit
    pnrForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await checkPNR();
    });

    // Default: auto-load popular train 12723 (Telangana Express) on first tab visit
    if (trainInput && !trainInput.value) {
      trainInput.value = '12723';
      fetchAndDisplayTrainSchedule('12723');
    }
  }
}

/**
 * Fetches train schedule and all boarding points using live backend / fallback APIs.
 */
async function fetchAndDisplayTrainSchedule(trainNumber) {
  trainNumber = String(trainNumber || '').trim();
  if (!trainNumber || !/^\d{3,6}$/.test(trainNumber)) {
    UI.toast('Please enter a valid train number (e.g. 12723)', 'warning');
    return;
  }

  const loadingEl = document.getElementById('train-loading-status');
  const errorEl = document.getElementById('train-error-status');
  const errorTextEl = document.getElementById('train-error-text');
  const scheduleSection = document.getElementById('train-schedule-section');

  loadingEl?.classList.remove('hidden');
  errorEl?.classList.add('hidden');
  scheduleSection?.classList.add('hidden');

  const res = await TRAIN_API.fetchTrainSchedule(trainNumber);
  loadingEl?.classList.add('hidden');

  if (!res.success || !res.data) {
    if (errorTextEl) errorTextEl.textContent = res.error || `Train ${trainNumber} not found. Please verify the train number.`;
    errorEl?.classList.remove('hidden');
    return;
  }

  const trainData = res.data;
  AppState.currentTrainSchedule = trainData;
  if (typeof FirebaseManager !== 'undefined' && trainData.train_name && !FirebaseManager._isGenericTrainName(trainNumber, trainData.train_name)) {
    FirebaseManager._saveTrainNameLocal(trainNumber, trainData.train_name);
  }

  // Render Train Banner
  const dispNum = document.getElementById('disp-train-number');
  const dispName = document.getElementById('disp-train-name');
  const dispOrigin = document.getElementById('disp-train-origin');
  const dispDest = document.getElementById('disp-train-destination');
  const dispStats = document.getElementById('disp-train-stats');

  if (dispNum) dispNum.textContent = trainData.train_number;
  if (dispName) dispName.textContent = trainData.train_name;

  const originStn = trainData.source_station || trainData.stations?.[0];
  const destStn = trainData.destination_station || trainData.stations?.[trainData.stations.length - 1];

  if (dispOrigin) dispOrigin.textContent = originStn ? `${originStn.station_name} (${originStn.station_code})` : 'Origin';
  if (dispDest) dispDest.textContent = destStn ? `${destStn.station_name} (${destStn.station_code})` : 'Destination';

  const maxDay = destStn?.day || 1;
  const dist = destStn?.distance_km ? `${destStn.distance_km} km` : 'Complete Route';
  if (dispStats) {
    let runLabel = '';
    if (trainData.run_days && /^[01]{7}$/.test(trainData.run_days)) {
      if (trainData.run_days === '1111111') {
        runLabel = ' • Daily (Mon–Sun)';
      } else {
        const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const active = dayNames.filter((_, i) => trainData.run_days[i] === '1');
        runLabel = ` • Runs: ${active.join(', ')}`;
      }
    }
    dispStats.textContent = `${trainData.total_stations || trainData.stations?.length} Stops • ${dist} • Runs across ${maxDay} Day(s)${runLabel}`;
  }

  // Populate Boarding Stations Select
  const selectEl = document.getElementById('train-boarding-select');
  if (selectEl) {
    selectEl.innerHTML = '';
    (trainData.stations || []).forEach((stn, idx) => {
      const opt = document.createElement('option');
      opt.value = stn.station_code;
      opt.dataset.day = stn.day || 1;
      opt.dataset.name = stn.station_name;
      opt.dataset.arr = stn.arrival_time || 'Start';
      opt.dataset.dep = stn.departure_time || 'End';
      opt.dataset.dist = stn.distance_km || 0;

      const dayLabel = `Day ${stn.day || 1}`;
      const timeLabel = stn.departure_time ? `Dep: ${stn.departure_time}` : (stn.arrival_time ? `Arr: ${stn.arrival_time}` : '');
      opt.textContent = `[${stn.station_code}] ${stn.station_name} — ${dayLabel} • ${timeLabel} • ${stn.distance_km}km`;

      if (idx === 0) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  // Set default Boarding Date
  const boardingDateInput = document.getElementById('train-boarding-date');
  if (boardingDateInput) {
    const today = new Date();
    const defDate = new Date();
    defDate.setDate(today.getDate() + 60);
    const defDateStr = defDate.toISOString().split('T')[0];
    const todayStr = today.toISOString().split('T')[0];

    boardingDateInput.min = todayStr;
    if (!boardingDateInput.value || boardingDateInput.value < todayStr) {
      boardingDateInput.value = defDateStr;
    }
  }

  // Populate Route Timeline & Coach Layout
  renderTrainFullRoute(trainData.stations, selectEl?.value);
  AppState.selectedCoachCode = null;
  AppState.highlightSeatNum = null;
  AppState.pnrCoachSet = null;
  AppState.pnrSeatsByCoach = null;
  renderTrainCoachSection();

  // Show schedule section and calculate ARP
  scheduleSection?.classList.remove('hidden');
  calculateAndRenderTrainARP();
}

/**
 * Renders the train's weekly schedule verification banner for a boarding station & date.
 */
function renderWeeklyRunStatusCard(runCheck, trainNumber, stationName, stationCode, boardingDateShort, originName, originDateShort, stationDay, compact = false) {
  if (!runCheck || !runCheck.known) return '';

  const daysToShow = (stationDay > 1) ? runCheck.boardingDays : runCheck.originDays;
  const pillsHtml = daysToShow.map(d => {
    let style = 'padding:3px 7px;border-radius:6px;font-size:10px;font-weight:700;';
    if (d.active && d.isSelected) {
      style += 'background:rgba(16,185,129,0.3);color:#34d399;border:1px solid #34d399;';
    } else if (!d.active && d.isSelected) {
      style += 'background:rgba(239,68,68,0.3);color:#f87171;border:1px solid #ef4444;text-decoration:line-through;';
    } else if (d.active) {
      style += 'background:rgba(255,255,255,0.1);color:#e2e8f0;border:1px solid rgba(255,255,255,0.15);';
    } else {
      style += 'background:rgba(255,255,255,0.03);color:#64748b;border:1px solid rgba(255,255,255,0.06);opacity:0.65;text-decoration:line-through;';
    }
    return `<span style="${style}">${d.short}</span>`;
  }).join('');

  if (!runCheck.runs) {
    return `
      <div class="glass-card" style="background:rgba(239,68,68,0.14);border:1.5px solid rgba(239,68,68,0.55);border-radius:${compact ? '10px' : '16px'};padding:${compact ? '10px 12px' : '16px'};">
        <div class="card-content">
          <div class="row row-gap-sm mb-1" style="align-items:center;">
            <span style="font-size:${compact ? '15px' : '18px'};">🚫</span>
            <span class="text-xs font-bold uppercase tracking-wide" style="color:#f87171;">Train Not Running on Selected Boarding Date</span>
          </div>
          <p class="text-xs text-primary mb-2 leading-relaxed">
            Train <strong>${escapeHtml(trainNumber)}</strong> does <strong>NOT</strong> run at <strong>${escapeHtml(stationName || stationCode)} (${escapeHtml(stationCode)})</strong> on <strong>${runCheck.boardingDayName}</strong> (${boardingDateShort}).
            ${stationDay > 1
              ? ` To board on ${runCheck.boardingDayName} (Day ${stationDay}), the train would need to depart origin (${escapeHtml(originName)}) on ${runCheck.originDayName} (${originDateShort}), which is an off-day.`
              : ''}
          </p>
          <p class="text-xs text-muted mb-1 font-semibold">
            ${stationDay > 1 ? `Weekly Schedule at ${escapeHtml(stationCode)} (Day ${stationDay}):` : 'Weekly Origin Schedule:'}
            <span class="text-primary">${stationDay > 1 ? runCheck.boardingSummary : runCheck.originSummary}</span>
          </p>
          <div class="row row-gap-xs" style="flex-wrap:wrap;margin-top:6px;">${pillsHtml}</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="glass-card" style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28);border-radius:${compact ? '10px' : '14px'};padding:${compact ? '8px 10px' : '12px 14px'};">
      <div class="card-content">
        <div class="row row-between" style="flex-wrap:wrap;gap:6px;align-items:center;">
          <p class="text-xs text-primary font-semibold">
            ✅ Runs on <strong>${runCheck.boardingDayName}</strong> at <strong>${escapeHtml(stationCode)}</strong>
          </p>
          <div class="row row-gap-xs" style="flex-wrap:wrap;">${pillsHtml}</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Calculates and renders exact ARP opening date based on train origin departure date vs boarding date.
 */
function calculateAndRenderTrainARP() {
  const trainData = AppState.currentTrainSchedule;
  if (!trainData) return;

  const selectEl = document.getElementById('train-boarding-select');
  const dateInput = document.getElementById('train-boarding-date');
  const resultCard = document.getElementById('boarding-arp-card');
  if (!selectEl || !dateInput || !resultCard) return;

  const selectedOption = selectEl.options[selectEl.selectedIndex];
  if (!selectedOption) return;

  const stationCode = selectedOption.value;
  const stationName = selectedOption.dataset.name || stationCode;
  const stationDay = parseInt(selectedOption.dataset.day || '1', 10);
  const departureTime = selectedOption.dataset.dep || 'Scheduled Departure';
  const boardingDateStr = dateInput.value;

  if (!boardingDateStr) {
    resultCard.innerHTML = `<p class="text-xs text-muted">Please select a valid boarding date.</p>`;
    return;
  }

  const originStn = trainData.source_station || trainData.stations?.[0] || { station_name: 'Origin Station', station_code: '' };

  const arp = ARPCalc.computeBoardingARP(boardingDateStr, stationDay);
  if (!arp) return;

  const runCheck = ARPCalc.checkTrainRunsOnDate(boardingDateStr, stationDay, trainData.run_days);
  const weeklyRunHtml = renderWeeklyRunStatusCard(
    runCheck,
    trainData.train_number,
    stationName,
    stationCode,
    arp.boardingDateShort,
    originStn.station_name,
    arp.originDateShort,
    arp.stationDay,
    false
  );

  // Google Calendar URL generator
  const arpYear = arp.arpDate.getFullYear();
  const arpMonth = String(arp.arpDate.getMonth() + 1).padStart(2, '0');
  const arpDay = String(arp.arpDate.getDate()).padStart(2, '0');
  const calStart = `${arpYear}${arpMonth}${arpDay}T022500Z`;
  const calEnd   = `${arpYear}${arpMonth}${arpDay}T024500Z`;
  const calTitle = encodeURIComponent(`IRCTC Booking Opens: Train ${trainData.train_number} (${stationCode})`);
  const calDesc  = encodeURIComponent(`Indian Railways ARP 60-Day booking opens today at 8:00 AM IST for Train ${trainData.train_number} (${trainData.train_name}). Boarding at ${stationName} on ${arp.boardingDateStr}. Train origin departs on ${arp.originDateStr}.`);
  const gCalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${calTitle}&dates=${calStart}/${calEnd}&details=${calDesc}`;

  const countdownText = arp.isOpened
    ? `<span class="badge badge-success" style="font-size:12px;padding:6px 12px;">🟢 BOOKING OPEN NOW</span>`
    : `<span class="badge badge-warning" style="font-size:12px;padding:6px 12px;">⏳ Opens in ${ARPCalc.formatCountdownShort(arp.countdown)}</span>`;

  resultCard.innerHTML = `
    <!-- Weekly Running Schedule Check (Origin & Boarding Station) -->
    ${weeklyRunHtml}

    <!-- Multi-Day Origin Alert (Crucial for Avoiding Wrong Date) -->
    ${arp.isMultiDay ? `
      <div class="glass-card" style="background:rgba(245,158,11,0.12);border:1.5px solid rgba(245,158,11,0.4);border-radius:16px;padding:16px;">
        <div class="card-content">
          <div class="row row-gap-sm mb-2" style="align-items:center;">
            <span style="font-size:18px;">⚠️</span>
            <span class="text-xs font-bold uppercase tracking-wide" style="color:#fbbf24;">Indian Railways ARP Multi-Day Departure Rule</span>
          </div>
          <p class="text-xs text-primary mb-2 leading-relaxed">
            You are boarding at <strong>${escapeHtml(stationName)} (${escapeHtml(stationCode)})</strong> on <strong class="text-accent">Day ${arp.stationDay}</strong> of the train's journey (${arp.boardingDateShort}).
          </p>
          <div style="background:rgba(0,0,0,0.25);border-radius:10px;padding:10px 12px;" class="mb-2">
            <p class="text-xs" style="color:#fde68a;">
              🚂 Train <strong>${trainData.train_number}</strong> departs from origin (<strong>${escapeHtml(originStn.station_name)}</strong>) on <strong style="text-decoration:underline;">${arp.originDateShort}</strong> (<span class="font-bold text-accent">${arp.offsetDays} day(s) earlier</span>).
            </p>
          </div>
          <p class="text-xs text-muted leading-relaxed">
            <strong>Why this matters:</strong> Indian Railways 60-day reservation opens <strong>60 days before the train departs from its originating station</strong>, NOT your intermediate boarding date!
          </p>
        </div>
      </div>
    ` : `
      <div class="glass-card" style="background:rgba(52,211,153,0.1);border:1.5px solid rgba(52,211,153,0.3);border-radius:16px;padding:14px;">
        <div class="card-content">
          <p class="text-xs text-primary">
            ✅ <strong>Day 1 Origin Boarding:</strong> Your boarding station is the train starting point. Train departs on your boarding date (<strong>${arp.boardingDateShort}</strong>).
          </p>
        </div>
      </div>
    `}

    <!-- Main ARP Booking Card -->
    <div class="glass-card" style="background:var(--accent-glass);border:1.5px solid var(--accent-dim);border-radius:18px;padding:18px;">
      <div class="card-content">
        <div class="row row-between mb-3" style="align-items:flex-start;">
          <div>
            <span class="text-xs text-muted uppercase tracking-wide font-bold">Ticket Booking Opens On (ARP 60 Days)</span>
            <p class="text-xl font-black text-accent tracking-tight mt-1" id="calculated-arp-date">${arp.arpDateFull}</p>
            <p class="text-xs font-semibold text-secondary">at 8:00 AM IST (IRCTC Online & PRS Counters)</p>
          </div>
          <div>
            ${countdownText}
          </div>
        </div>

        <!-- Live Countdown Timer -->
        ${!arp.isOpened ? `
          <div class="glass-card mb-3" style="padding:14px;background:rgba(0,0,0,0.3);border-radius:12px;">
            <p class="text-xs text-muted text-center uppercase tracking-wide font-semibold mb-2">Countdown to 8:00 AM Opening</p>
            <div id="train-live-countdown">${UI.renderCountdown(arp.countdown)}</div>
          </div>
        ` : `
          <div class="glass-card mb-3" style="padding:12px;background:rgba(16,185,129,0.15);border-radius:12px;text-align:center;">
            <p class="text-xs text-success font-bold">🎉 The 60-day reservation window for this train is currently active!</p>
          </div>
        `}

        <!-- Journey Summary Grid -->
        <div class="grid-2 mt-3 row-gap-md" style="border-top:1px solid rgba(255,255,255,0.1);padding-top:12px;">
          <div>
            <p class="text-xs text-muted font-semibold">Train Origin Departs (Day 1)</p>
            <p class="text-sm font-bold text-primary">${arp.originDateShort}</p>
            <p class="text-xs text-muted">${escapeHtml(originStn.station_name)}</p>
          </div>
          <div>
            <p class="text-xs text-muted font-semibold">Your Boarding (Day ${arp.stationDay})</p>
            <p class="text-sm font-bold text-accent">${arp.boardingDateShort}</p>
            <p class="text-xs text-muted">${escapeHtml(stationName)} (${departureTime})</p>
          </div>
          <div>
            <p class="text-xs text-muted font-semibold">Tatkal AC Opens (10 AM)</p>
            <p class="text-xs font-bold text-primary">${arp.tatkalDateStr} @ 10:00 AM</p>
          </div>
          <div>
            <p class="text-xs text-muted font-semibold">Tatkal Sleeper Opens (11 AM)</p>
            <p class="text-xs font-bold text-primary">${arp.tatkalDateStr} @ 11:00 AM</p>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="stack stack-sm mt-4">
          <div class="grid-2 row-gap-sm">
            <button type="button" class="btn btn-primary btn-sm text-center" onclick="saveTrainARPEvent('${trainData.train_number}', '${escapeHtml(trainData.train_name)}', '${stationCode}', '${escapeHtml(stationName)}', '${boardingDateStr}', '${arp.originDate.toISOString().split('T')[0]}', '${arp.arpDate.toISOString().split('T')[0]}', ${arp.stationDay}, '${escapeHtml(originStn.station_code || stationCode)}', '${escapeHtml((trainData.destination_station || {}).station_code || '')}')">
              <span>📌 Save as My Event</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm text-center" style="display:flex;align-items:center;justify-content:center;" onclick="addToSamsungCalendar('${trainData.train_number}', '${escapeHtml(trainData.train_name)}', '${stationCode}', '${escapeHtml(stationName)}', '${arp.boardingDateStr}', '${arp.originDateStr}', '${arpYear}${arpMonth}${arpDay}')">
              <span>📅 Samsung Calendar</span>
            </button>
          </div>
          <button type="button" class="btn btn-accent btn-sm text-center w-full" style="display:flex;align-items:center;justify-content:center;gap:6px;" onclick="openRailOneApp()">
            <span>🚄 Book on RailOne App →</span>
          </button>
          <div class="row row-between mt-2 pt-2" style="border-top:1px dashed rgba(255,255,255,0.1);font-size:11px;">
            <span class="text-muted">Official Verification:</span>
            <div class="row row-gap-sm">
              <a href="https://enquiry.indianrail.gov.in/mntes/q?opt=TrainServiceSchedule&subOpt=main&trainNo=${trainData.train_number}" target="_blank" rel="noopener noreferrer" class="text-accent" style="text-decoration:underline;">
                CRIS NTES Schedule ↗
              </a>
              <span class="text-muted">•</span>
              <a href="https://www.irctc.co.in/nget/booking/check-train-schedule" target="_blank" rel="noopener noreferrer" class="text-accent" style="text-decoration:underline;">
                IRCTC Timetable ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Start live countdown ticking
  if (!arp.isOpened) {
    if (AppState.arpCountdownTimer) clearInterval(AppState.arpCountdownTimer);
    AppState.arpCountdownTimer = setInterval(() => {
      const cdEl = document.getElementById('train-live-countdown');
      if (!cdEl) {
        clearInterval(AppState.arpCountdownTimer);
        return;
      }
      const updatedCd = ARPCalc.getCountdownToARP(arp.originDate);
      cdEl.innerHTML = UI.renderCountdown(updatedCd);
    }, 1000);
  }
}

/**
 * Renders complete station route timeline.
 */
function renderTrainFullRoute(stations, selectedCode) {
  const container = document.getElementById('train-full-route');
  const countEl = document.getElementById('route-stops-count');
  if (!container) return;
  if (countEl) countEl.textContent = stations.length;

  container.innerHTML = stations.map((stn, idx) => {
    const isSelected = stn.station_code === selectedCode;
    return `
      <div class="glass-card" style="flex-shrink:0;padding:10px 12px;border-radius:12px;border:${isSelected ? '1.5px solid var(--accent)' : '1px solid var(--glass-border)'};background:${isSelected ? 'var(--accent-glass)' : 'rgba(255,255,255,0.03)'};cursor:pointer;overflow:visible;" onclick="selectRouteStation('${stn.station_code}')">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:flex-start;gap:8px;min-width:0;flex:1;">
            <span class="font-mono text-xs text-muted" style="flex-shrink:0;min-width:20px;padding-top:2px;">${idx + 1}.</span>
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;">
                <span class="font-bold text-sm text-primary" style="word-break:break-word;">${escapeHtml(stn.station_name)}</span>
                <span class="font-mono text-xs text-accent font-bold">(${escapeHtml(stn.station_code)})</span>
                <span class="badge" style="font-size:9px;padding:2px 6px;background:rgba(255,255,255,0.12);">Day ${stn.day}</span>
              </div>
              <p class="text-xs text-muted mt-1" style="line-height:1.35;">
                ${stn.arrival_time ? `Arr: ${stn.arrival_time}` : 'Starts'} • ${stn.departure_time ? `Dep: ${stn.departure_time}` : 'Ends'} • Halt: ${stn.halt_time || '0m'} • ${stn.distance_km} km
              </p>
            </div>
          </div>
          <div style="flex-shrink:0;">
            ${isSelected ? '<span class="badge badge-accent" style="font-size:10px;">Selected</span>' : '<button type="button" class="btn btn-glass btn-sm" style="padding:5px 9px;font-size:11px;white-space:nowrap;">Board</button>'}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Downloads an .ics iCalendar file that opens directly in Samsung Calendar on Android/S24+.
 */
function addToSamsungCalendar(trainNum, trainName, stationCode, stationName, boardingDateStr, originDateStr, yyyymmdd) {
  const uid = `arp-${trainNum}-${yyyymmdd}-${Date.now()}@arpnotifier`;
  const summary = `IRCTC ARP Opens: Train ${trainNum} (${stationCode})`;
  const description = `Indian Railways 60-Day ARP booking opens at 8:00 AM IST for Train ${trainNum} (${trainName}). Boarding at ${stationName} (${stationCode}) on ${boardingDateStr}. Origin departs on ${originDateStr}.`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ARP Notifier//Train Booking Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART;TZID=Asia/Kolkata:${yyyymmdd}T080000`,
    `DTEND;TZID=Asia/Kolkata:${yyyymmdd}T081500`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${stationName} (${stationCode})`,
    'BEGIN:VALARM',
    'TRIGGER:-PT10M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ARP_${trainNum}_${yyyymmdd}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  UI.toast('Calendar file downloaded — tap to open in Samsung Calendar!', 'success');
}

/**
 * Launches CRIS RailOne app directly on Android (org.cris.aikyam) with Play Store fallback.
 */
function openRailOneApp() {
  const playStoreUrl = 'https://play.google.com/store/apps/details?id=org.cris.aikyam';
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  if (isAndroid) {
    const intentUrl = `intent://#Intent;package=org.cris.aikyam;S.browser_fallback_url=${encodeURIComponent(playStoreUrl)};end;`;
    window.location.href = intentUrl;
  } else {
    window.open(playStoreUrl, '_blank', 'noopener,noreferrer');
  }
}

window.selectRouteStation = function(code) {
  const selectEl = document.getElementById('train-boarding-select');
  if (selectEl) {
    selectEl.value = code;
    calculateAndRenderTrainARP();
    renderTrainFullRoute(AppState.currentTrainSchedule?.stations || [], code);
  }
};

async function saveTrainARPEvent(trainNum, trainName, stationCode, stationName, boardingDate, originDate, arpDate, stationDay = 1, fromCode = '', toCode = '') {
  try {
    const event = buildUserEvent({
      name: `${trainNum} ${trainName} (${stationCode})`,
      date: boardingDate,
      trainNumber: trainNum,
      trainName: trainName,
      fromStation: fromCode || stationCode,
      toStation: toCode || '',
      boardingStation: `${stationName} (${stationCode})`,
      boardingStationCode: stationCode,
      stationDay: stationDay || 1,
      notes: `Origin departs on ${originDate}. 60-day ARP opens on ${arpDate} at 8:00 AM IST.`
    });
    await EventsManager.addEvent(event);
    UI.toast(`Saved to My Events! ARP opens on ${arpDate} at 8:00 AM IST.`, 'success');
    renderDashboard();
    renderCalendar();
    if (typeof renderAllEvents === 'function') renderAllEvents();
  } catch (err) {
    console.error('Failed to save event:', err);
    UI.toast('Event saved locally!', 'success');
  }
}
window.saveTrainARPEvent = saveTrainARPEvent;
window.addToSamsungCalendar = addToSamsungCalendar;
window.openRailOneApp = openRailOneApp;

/**
 * Live PNR Status Checker without any external redirects.
 */
async function checkPNR() {
  const pnrInput = document.getElementById('pnr-input');
  const pnr = pnrInput?.value.trim();
  if (!pnr || pnr.length !== 10 || !/^\d{10}$/.test(pnr)) {
    UI.toast('Please enter a valid 10-digit PNR number', 'warning');
    return;
  }

  const resultEl = document.getElementById('pnr-result');
  UI.loader(resultEl, 'Checking live PNR status from railway PRS database...');
  resultEl.classList.remove('hidden');

  const res = await TRAIN_API.getPNRStatus(pnr);

  if (!res.success || !res.data) {
    resultEl.innerHTML = `
      <div class="glass-card" style="border-left:3px solid #ef4444;padding:16px;">
        <div class="row row-gap-sm mb-1">
          <span>⚠️</span>
          <p class="text-sm font-bold text-danger">PNR Status Unavailable</p>
        </div>
        <p class="text-xs text-secondary mb-2">${escapeHtml(res.message || 'PNR details could not be retrieved.')}</p>
        <p class="text-xs text-muted">Note: Flushed PNRs (for past journeys) are purged from IRCTC PRS database after a few days.</p>
      </div>
    `;
    return;
  }

  const p = res.data;
  const trainNo = p.TrainNo || '—';
  const trainName = p.TrainName || 'Indian Railways';
  const doj = p.Doj || p.SourceDoj || '—';
  const from = p.BoardingStationName || p.BoardingPoint || p.From || '—';
  const to = p.ReservationUptoName || p.ReservationUpto || p.To || '—';
  const cls = p.Class || '—';
  const quota = p.Quota || 'GN';
  const chartPrepared = !!p.ChartPrepared;
  const passengers = Array.isArray(p.PassengerStatus) ? p.PassengerStatus : [];

  const parsedPassengers = passengers.map((pass) => {
    const normFn = window.CoachLayout?.normalizeCoachCode || ((v) => String(v || '').toUpperCase().trim());
    let coach = normFn(pass.Coach || pass.CurrentCoach || pass.BookingCoach || '');
    let seatNum = parseInt(pass.Berth || pass.SeatNumber || pass.CurrentBerth || pass.BookingBerth || '', 10) || null;
    if (!coach || !seatNum) {
      const statusText = `${pass.CurrentStatus || ''} ${pass.BookingStatus || ''}`.toUpperCase();
      // Match patterns like CNF/S4/23/SL, CNF S4 23, S04/23, B2-45, H1,12
      const matches = [...statusText.matchAll(/\b([A-Z]{1,3}\d{0,2})\s*[/\-,\s]\s*(\d{1,3})\b/g)];
      for (const m of matches) {
        if (/^(WL|RLWL|PQWL|GNWL|TQWL|RAC|CNF|RL|PQ|GN|TQ)$/i.test(m[1])) continue;
        if (!coach) coach = normFn(m[1]);
        if (!seatNum) seatNum = parseInt(m[2], 10);
        break;
      }
    }
    const coachInfo = coach && window.CoachLayout ? window.CoachLayout.classifyCoach(coach) : null;
    const berthInfo = (coachInfo && seatNum && window.CoachLayout)
      ? window.CoachLayout.getBerthInfo(coachInfo.type, seatNum)
      : null;
    const berthLabel = pass.BerthType || (berthInfo ? `${berthInfo.title} (${berthInfo.short})` : '');
    return { pass, coach, seatNum, berthLabel };
  });

  // Sync PNR coach & seat highlights for Coach Position & Top-View Layout
  const pnrCoachSet = new Set();
  const pnrSeatsByCoach = {};
  parsedPassengers.forEach(({ coach, seatNum }) => {
    if (coach) {
      pnrCoachSet.add(coach);
      if (seatNum) {
        if (!pnrSeatsByCoach[coach]) pnrSeatsByCoach[coach] = [];
        if (!pnrSeatsByCoach[coach].includes(seatNum)) pnrSeatsByCoach[coach].push(seatNum);
      }
    }
  });

  const firstAssigned = parsedPassengers.find(x => x.coach);
  AppState.pnrCoachSet = pnrCoachSet.size ? pnrCoachSet : null;
  AppState.pnrSeatsByCoach = Object.keys(pnrSeatsByCoach).length ? pnrSeatsByCoach : null;
  if (!AppState.currentTrainSchedule || String(AppState.currentTrainSchedule.train_number) !== String(trainNo)) {
    AppState.currentTrainSchedule = {
      train_number: String(trainNo),
      train_name: trainName,
      coach_position: p.CoachPosition || p.coach_position || null,
      stations: []
    };
  } else if (p.CoachPosition || p.coach_position) {
    AppState.currentTrainSchedule.coach_position = p.CoachPosition || p.coach_position;
  }
  if (firstAssigned) {
    AppState.selectedCoachCode = firstAssigned.coach;
    AppState.highlightSeatNum = firstAssigned.seatNum || null;
    document.getElementById('train-schedule-section')?.classList.remove('hidden');
    const coachSec = document.getElementById('train-coach-section');
    const toggleIcon = document.getElementById('coach-toggle-icon');
    if (coachSec) coachSec.classList.remove('hidden');
    if (toggleIcon) toggleIcon.textContent = '▲ Hide';
  }
  renderTrainCoachSection();

  resultEl.innerHTML = `
    <div class="glass-card stack stack-sm" style="padding:16px;border-radius:16px;border:1.5px solid var(--accent-dim);">
      <!-- PNR Header -->
      <div class="row row-between mb-2">
        <div>
          <span class="text-xs text-muted uppercase font-bold">PNR: <span class="text-accent font-mono text-base font-bold">${p.Pnr || pnr}</span></span>
          <h3 class="text-base font-bold text-primary mt-1">${trainNo} — ${escapeHtml(trainName)}</h3>
        </div>
        <div>
          ${chartPrepared
            ? '<span class="badge badge-success">🟢 Chart Prepared</span>'
            : '<span class="badge badge-warning">🟡 Chart Not Prepared</span>'}
        </div>
      </div>

      <!-- Route & Journey Info -->
      <div class="grid-2 row-gap-sm mb-3" style="background:rgba(0,0,0,0.25);border-radius:12px;padding:12px;">
        <div>
          <p class="text-xs text-muted">From (Boarding)</p>
          <p class="text-xs font-bold text-primary">${escapeHtml(from)}</p>
          <p class="text-xs text-muted">${p.DepartureTime ? `Dep: ${p.DepartureTime}` : ''}</p>
        </div>
        <div>
          <p class="text-xs text-muted">To (Destination)</p>
          <p class="text-xs font-bold text-primary">${escapeHtml(to)}</p>
          <p class="text-xs text-muted">${p.ArrivalTime ? `Arr: ${p.ArrivalTime}` : ''}</p>
        </div>
        <div>
          <p class="text-xs text-muted">Journey Date</p>
          <p class="text-xs font-bold text-accent">${doj}</p>
        </div>
        <div>
          <p class="text-xs text-muted">Class & Quota</p>
          <p class="text-xs font-bold text-primary">${cls} • ${quota}</p>
        </div>
      </div>

      <!-- Passenger Status Table -->
      <div>
        <div class="row row-between mb-2">
          <p class="text-xs text-muted uppercase font-bold">Passenger Berth / Seat Status (${passengers.length || 1})</p>
          <button type="button" class="btn btn-sm btn-secondary" onclick="viewPnrCoachLayout('${firstAssigned?.coach || ''}', '${firstAssigned?.seatNum || ''}')">
            🚆 View Coach & Berth
          </button>
        </div>
        <div class="stack stack-xs">
          ${parsedPassengers.length ? parsedPassengers.map(({ pass, coach, seatNum, berthLabel }, i) => `
            <div class="glass-card row row-between" style="padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.03);">
              <div>
                <span class="text-xs font-bold text-primary">Passenger ${pass.Number || (i + 1)}</span>
                <p class="text-xs text-muted">Booking: <span class="font-mono text-secondary">${pass.BookingStatus || '—'}</span></p>
              </div>
              <div class="text-right">
                <span class="badge ${pass.CurrentStatus?.includes('CNF') || pass.CurrentStatus?.includes('CONFIRM') ? 'badge-success' : 'badge-warning'}">
                  ${pass.CurrentStatus || '—'}
                </span>
                ${(coach || seatNum || berthLabel) ? `<p class="text-xs font-mono font-bold text-accent mt-1">${coach || '—'} / ${seatNum || '—'}${berthLabel ? ` • ${escapeHtml(berthLabel)}` : ''}</p>` : ''}
              </div>
            </div>
          `).join('') : `
            <div class="glass-card" style="padding:10px 12px;border-radius:10px;">
              <p class="text-xs text-secondary">${escapeHtml(p.InformationMessage || 'Status: Confirmed')}</p>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}

/* ═══════════════════════════════════════════════
   TAB 3: CALENDAR
   ═══════════════════════════════════════════════ */

function renderCalendar() {
  const year  = AppState.calendarYear;
  const month = AppState.calendarMonth;
  setupCalendarSelectors(year, month);
  
  if (AppState.calendarMode === 'month') {
    document.getElementById('month-view-container')?.classList.remove('hidden');
    document.getElementById('multi-month-container')?.classList.add('hidden');
    document.getElementById('cal-nav-bar')?.classList.remove('hidden');
    renderCalendarGrid(year, month);
  } else if (AppState.calendarMode === '6m') {
    document.getElementById('month-view-container')?.classList.add('hidden');
    document.getElementById('multi-month-container')?.classList.remove('hidden');
    document.getElementById('cal-nav-bar')?.classList.remove('hidden');
    renderMultiMonthCalendar(year, month, 6);
  } else if (AppState.calendarMode === 'year') {
    document.getElementById('month-view-container')?.classList.add('hidden');
    document.getElementById('multi-month-container')?.classList.remove('hidden');
    document.getElementById('cal-nav-bar')?.classList.remove('hidden');
    renderMultiMonthCalendar(year, 1, 12);
  }

  renderEventsListForMode();
  setupCalendarNav();
  setupAddEventButton();
}

function setCalendarMode(mode) {
  AppState.calendarMode = mode;
  ['month', '6m', 'year'].forEach(m => {
    document.getElementById(`cal-mode-${m}`)?.classList.toggle('selected', m === mode);
  });
  renderCalendar();
}

function setupCalendarSelectors(currYear, currMonth) {
  const monthSelect = document.getElementById('cal-month-select');
  const yearSelect = document.getElementById('cal-year-select');
  if (!monthSelect || !yearSelect) return;

  const monthNames = ['January','February','March','April','May','June',
    'July','August','September','October','November','December'];

  if (monthSelect.children.length === 0) {
    monthSelect.innerHTML = monthNames.map((m, idx) => 
      `<option value="${idx + 1}">${m}</option>`
    ).join('');

    monthSelect.addEventListener('change', () => {
      AppState.calendarMonth = parseInt(monthSelect.value);
      renderCalendar();
    });
  }
  monthSelect.value = currMonth;

  if (yearSelect.children.length === 0) {
    const years = [2025, 2026, 2027, 2028];
    yearSelect.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');

    yearSelect.addEventListener('change', () => {
      AppState.calendarYear = parseInt(yearSelect.value);
      renderCalendar();
    });
  }
  yearSelect.value = currYear;
}

function renderCalendarGrid(year, month) {
  const grid = document.getElementById('calendar-grid');
  if (!grid) return;

  const today = new Date().toISOString().split('T')[0];
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay(); // 0=Sun

  const festivals = FestivalsUtil.getSpecialDays(year, month);
  const userEvents = EventsManager.getEventsForMonth(year, month);
  const userEventDates = new Set(userEvents.map(e => e.date));

  let html = '';

  for (let i = 0; i < firstDayOfWeek; i++) {
    html += `<div class="cal-day empty"></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isTodayD = dateStr === today;
    const isSundayD = FestivalsUtil.isSunday(dateStr);
    const isFridayD = FestivalsUtil.isFriday(dateStr);
    const isFest = !!festivals[dateStr];
    const hasUserEvent = userEventDates.has(dateStr);
    const isSelected = dateStr === AppState.selectedCalDate;

    const classes = [
      'cal-day',
      isTodayD ? 'today' : '',
      isSelected ? 'selected' : '',
      isSundayD ? 'sunday' : '',
      isFridayD ? 'friday' : '',
      isFest ? 'holiday' : '',
      hasUserEvent ? 'has-event' : '',
    ].filter(Boolean).join(' ');

    const festInfo = festivals[dateStr];
    const festEmoji = festInfo ? festInfo[0].emoji : (isSundayD ? '🔴' : (isFridayD ? '🟡' : ''));

    html += `
      <div class="${classes}" data-date="${dateStr}" onclick="onCalDayClick('${dateStr}')">
        <span>${d}</span>
        ${festEmoji ? `<span style="font-size:8px;line-height:1;">${festEmoji}</span>` : ''}
      </div>`;
  }

  grid.innerHTML = html;
}

function renderMultiMonthCalendar(startYear, startMonth, monthCount) {
  const container = document.getElementById('multi-month-container');
  if (!container) return;

  const monthNames = ['January','February','March','April','May','June',
    'July','August','September','October','November','December'];
  const today = new Date().toISOString().split('T')[0];

  let html = '';
  let y = startYear;
  let m = startMonth;

  for (let i = 0; i < monthCount; i++) {
    const daysInMonth = new Date(y, m, 0).getDate();
    const firstDayOfWeek = new Date(y, m - 1, 1).getDay();

    const festivals = FestivalsUtil.getSpecialDays(y, m);
    const userEvents = EventsManager.getEventsForMonth(y, m);
    const userEventDates = new Set(userEvents.map(e => e.date));

    let daysHtml = '';
    for (let k = 0; k < firstDayOfWeek; k++) {
      daysHtml += `<div class="cal-day empty"></div>`;
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const isTodayD = dateStr === today;
      const isSundayD = FestivalsUtil.isSunday(dateStr);
      const isFridayD = FestivalsUtil.isFriday(dateStr);
      const isFest = !!festivals[dateStr];
      const hasUserEvent = userEventDates.has(dateStr);
      const isSelected = dateStr === AppState.selectedCalDate;

      const classes = [
        'cal-day',
        isTodayD ? 'today' : '',
        isSelected ? 'selected' : '',
        isSundayD ? 'sunday' : '',
        isFridayD ? 'friday' : '',
        isFest ? 'holiday' : '',
        hasUserEvent ? 'has-event' : '',
      ].filter(Boolean).join(' ');

      const festInfo = festivals[dateStr];
      const festEmoji = festInfo ? festInfo[0].emoji : (isSundayD ? '🔴' : (isFridayD ? '🟡' : ''));

      daysHtml += `
        <div class="${classes}" data-date="${dateStr}" onclick="onCalDayClick('${dateStr}')">
          <span>${d}</span>
          ${festEmoji ? `<span style="font-size:7px;line-height:1;">${festEmoji}</span>` : ''}
        </div>`;
    }

    html += `
      <div class="glass-card" style="padding:14px;border-radius:14px;">
        <div class="row row-between mb-2">
          <span class="font-bold text-accent text-sm">${monthNames[m - 1]} ${y}</span>
          <button class="btn btn-glass btn-sm" style="padding:3px 8px;font-size:11px;" onclick="jumpToSingleMonth(${y}, ${m})">View Month</button>
        </div>
        <div class="calendar-grid mb-1" style="font-size:10px;">
          <div class="cal-day-header">S</div><div class="cal-day-header">M</div><div class="cal-day-header">T</div>
          <div class="cal-day-header">W</div><div class="cal-day-header">T</div><div class="cal-day-header">F</div><div class="cal-day-header">S</div>
        </div>
        <div class="calendar-grid">${daysHtml}</div>
      </div>`;

    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }

  container.innerHTML = html;
}

function jumpToSingleMonth(year, month) {
  AppState.calendarYear = year;
  AppState.calendarMonth = month;
  setCalendarMode('month');
}

function renderEventsListForMode() {
  const container = document.getElementById('month-events-list');
  const titleEl = document.getElementById('events-section-title');
  const subtitleEl = document.getElementById('events-range-subtitle');
  if (!container) return;

  let festivals = [];
  let userEvents = [];

  const currYear = AppState.calendarYear;
  const currMonth = AppState.calendarMonth;

  if (AppState.calendarMode === 'month') {
    festivals = FestivalsUtil.getEventsForMonth(currYear, currMonth);
    userEvents = EventsManager.getEventsForMonth(currYear, currMonth);
    if (titleEl) titleEl.textContent = `📌 Events for ${document.getElementById('cal-month-select')?.selectedOptions[0]?.text || ''} ${currYear}`;
    if (subtitleEl) subtitleEl.textContent = 'Selected Month';
  } else if (AppState.calendarMode === '6m') {
    const today = new Date();
    festivals = FestivalsUtil.getEventsForNextNMonths(today, 6);
    userEvents = EventsManager.getAllEvents().filter(e => {
      const d = new Date(e.date);
      const sixMonthsOut = new Date(today);
      sixMonthsOut.setMonth(sixMonthsOut.getMonth() + 6);
      return d >= today && d <= sixMonthsOut;
    });
    if (titleEl) titleEl.textContent = `📌 Upcoming Festivals & Public Holidays`;
    if (subtitleEl) subtitleEl.textContent = 'Next 6 Months Auto-Timeline';
  } else if (AppState.calendarMode === 'year') {
    festivals = FestivalsUtil.getEventsForYear(currYear);
    userEvents = EventsManager.getAllEvents().filter(e => e.date && e.date.startsWith(String(currYear)));
    if (titleEl) titleEl.textContent = `📌 Full Year Calendar: ${currYear}`;
    if (subtitleEl) subtitleEl.textContent = `All Holidays & Festivals in ${currYear}`;
  }

  const all = [
    ...festivals.map(f => ({ ...f, type: f.type, source: 'festival' })),
    ...userEvents.map(e => ({ ...e, source: 'user' }))
  ].sort((a,b) => a.date.localeCompare(b.date));

  if (!all.length) {
    UI.empty(container, '🌸', 'No events in this period', 'No public holidays or saved events found');
    return;
  }

  container.innerHTML = all.map(e => {
    const arp = ARPCalc.computeARP(e.date);
    return `
      <div class="glass-card event-card ${e.source === 'festival' ? e.type : 'user-event'}" style="padding:12px 14px;border-radius:12px;margin-bottom:8px;">
        <div class="card-content">
          <div class="row row-between">
            <div class="row row-gap-sm">
              <span style="font-size:20px;">${e.emoji || '📌'}</span>
              <div>
                <p class="text-sm font-bold text-primary">${e.name}</p>
                <p class="text-xs text-muted">${formatDateDisplay(e.date)}</p>
              </div>
            </div>
            ${e.source === 'festival'
              ? `<span class="badge badge-warning" style="font-size:10px;">${e.type}</span>`
              : `<span class="badge badge-accent" style="font-size:10px;">My Event</span>`}
          </div>
          ${arp ? `
            <div class="row row-between mt-2 pt-2" style="border-top:1px solid var(--glass-border);font-size:11px;">
              <span class="text-muted">ARP Opens: <strong class="text-accent">${arp.arpDateStr}</strong></span>
              <span class="badge ${arp.isOpened ? 'badge-success' : 'badge-warning'}" style="font-size:9px;">
                ${arp.isOpened ? '🟢 Open Now' : ARPCalc.formatCountdownShort(arp.countdown)}
              </span>
            </div>` : ''}
        </div>
      </div>`;
  }).join('');
}

function onCalDayClick(dateStr) {
  AppState.selectedCalDate = dateStr;
  renderCalendarGrid(AppState.calendarYear, AppState.calendarMonth);
  renderDateDetails(dateStr);
  document.getElementById('cal-date-details')?.classList.remove('hidden');
}

function renderDateDetails(dateStr) {
  const el = document.getElementById('cal-date-details');
  if (!el) return;

  const arpInfo = ARPCalc.computeARP(dateStr);
  const festivals = FestivalsUtil.getEventsForDate(dateStr);
  const userEvents = EventsManager.getEventsForDate(dateStr);
  const isSun = FestivalsUtil.isSunday(dateStr);
  const isFri = FestivalsUtil.isFriday(dateStr);

  el.innerHTML = `
    <div class="glass-card stack stack-md">
      <div class="card-content">
        <!-- Date heading -->
        <div class="row row-between mb-3">
          <div>
            <p class="text-xl font-bold text-primary">${formatDateDisplay(dateStr)}</p>
            ${isSun ? '<span class="badge badge-error ml-0 mt-1">Sunday 🔴</span>' : ''}
            ${isFri ? '<span class="badge badge-warning ml-0 mt-1">Friday 🟡</span>' : ''}
          </div>
          <button class="btn btn-primary btn-sm" onclick="openAddEventModal('${dateStr}')">+ Add Event</button>
        </div>

        <!-- ARP Info -->
        ${arpInfo ? `
          <div class="glass-card mb-3" style="border-left:3px solid var(--accent);border-radius:12px;padding:12px;">
            <div class="card-content">
              <p class="text-xs text-muted uppercase tracking-wide font-semibold">ARP Window for this date</p>
              <p class="text-base font-bold text-accent mt-1">📅 ${arpInfo.arpDateFull}</p>
              <p class="text-xs text-muted">at 8:00 AM IST</p>
              <div class="row row-between mt-2">
                <div>
                  <p class="text-xs text-muted">Journey ${arpInfo.daysFromNow > 0 ? 'in ' + arpInfo.daysFromNow + ' days' : 'today!'}</p>
                </div>
                ${arpInfo.isOpened
                  ? '<span class="badge badge-success">✅ Booking Open</span>'
                  : `<span class="badge badge-warning">${ARPCalc.formatCountdownShort(arpInfo.countdown)} to open</span>`}
              </div>
            </div>
          </div>` : ''}

        <!-- Festivals -->
        ${festivals.length ? `
          <p class="text-xs text-muted uppercase tracking-wide font-semibold mb-2">Festivals / Holidays</p>
          ${festivals.map(f => `
            <div class="event-card festival mb-2">
              <div class="row row-gap-sm">
                <span style="font-size:20px;">${f.emoji}</span>
                <div>
                  <p class="text-sm font-bold text-primary">${f.name}</p>
                  <span class="badge badge-warning mt-1" style="font-size:10px;">${f.type}</span>
                </div>
              </div>
            </div>`).join('')}` : ''}

        <!-- User Events -->
        ${userEvents.length ? `
          <p class="text-xs text-muted uppercase tracking-wide font-semibold mb-2 mt-2">My Events</p>
          ${userEvents.map(e => UI.renderEventCard(e, deleteUserEvent, openEditEventModal)).join('')}` : ''}

        ${!festivals.length && !userEvents.length && !isSun && !isFri
          ? `<p class="text-sm text-muted text-center py-2">No special events on this date</p>` : ''}
      </div>
    </div>`;
}

function setupCalendarNav() {
  if (document.getElementById('cal-prev')?.dataset.setup) return;
  document.getElementById('cal-prev').dataset.setup = '1';

  document.getElementById('cal-prev')?.addEventListener('click', () => {
    if (AppState.calendarMonth === 1) {
      AppState.calendarMonth = 12;
      AppState.calendarYear--;
    } else {
      AppState.calendarMonth--;
    }
    renderCalendar();
  });

  document.getElementById('cal-next')?.addEventListener('click', () => {
    if (AppState.calendarMonth === 12) {
      AppState.calendarMonth = 1;
      AppState.calendarYear++;
    } else {
      AppState.calendarMonth++;
    }
    renderCalendar();
  });

  document.getElementById('cal-today')?.addEventListener('click', () => {
    const now = new Date();
    AppState.calendarYear = now.getFullYear();
    AppState.calendarMonth = now.getMonth() + 1;
    renderCalendar();
  });
}

function setupAddEventButton() {
  const btn = document.getElementById('add-event-fab');
  btn?.addEventListener('click', () => openAddEventModal(AppState.selectedCalDate));
}

/* ── Delete User Event ── */
async function deleteUserEvent(eventId) {
  if (!confirm('Delete this event?')) return;
  await EventsManager.deleteEvent(eventId);
  renderCalendar();
  if (AppState.selectedCalDate) {
    renderDateDetails(AppState.selectedCalDate);
  }
  if (typeof renderAllEvents === 'function') renderAllEvents();
  renderDashboard();
  UI.toast('Event deleted', 'success');
}

/* ── Add / Edit Event Modal ── */
function resetEventModalForm() {
  const form = document.getElementById('add-event-form');
  form?.reset();
  const editIdEl = document.getElementById('event-edit-id');
  if (editIdEl) editIdEl.value = '';
  const titleEl = document.getElementById('event-modal-title');
  if (titleEl) titleEl.textContent = '📌 Add Event';
  const submitBtn = document.getElementById('event-submit-btn');
  if (submitBtn) submitBtn.textContent = '💾 Save Event';

  AppState.currentModalTrainSchedule = null;
  document.getElementById('event-boarding-select-group')?.classList.add('hidden');
  document.getElementById('event-manual-route-group')?.classList.remove('hidden');
  document.getElementById('event-manual-boarding-group')?.classList.add('hidden');
  document.getElementById('event-train-loading')?.classList.add('hidden');
  document.getElementById('event-train-error')?.classList.add('hidden');
  document.getElementById('event-train-suggestions')?.classList.add('hidden');
  document.getElementById('event-arp-preview')?.classList.add('hidden');
}

function openAddEventModal(prefillDate) {
  resetEventModalForm();
  UI.openModal('add-event-modal');
  if (prefillDate) {
    document.getElementById('event-date').value = prefillDate;
  }
  setupEventTrainSearch();
  setupEventFormPreview();
  updateEventPreview();
}

async function openEditEventModal(eventId) {
  const ev = EventsManager.events.find(e => e.id === eventId);
  if (!ev) {
    UI.toast('Event not found', 'warning');
    return;
  }

  resetEventModalForm();
  UI.openModal('add-event-modal');
  setupEventTrainSearch();
  setupEventFormPreview();

  const editIdEl = document.getElementById('event-edit-id');
  if (editIdEl) editIdEl.value = ev.id;
  const titleEl = document.getElementById('event-modal-title');
  if (titleEl) titleEl.textContent = '✏️ Edit Event';
  const submitBtn = document.getElementById('event-submit-btn');
  if (submitBtn) submitBtn.textContent = '💾 Update Event';

  document.getElementById('event-name').value = ev.name || '';
  document.getElementById('event-date').value = ev.date || '';
  document.getElementById('event-train-number').value = ev.trainNumber || '';
  document.getElementById('event-train-name').value = ev.trainName || '';
  document.getElementById('event-from-station').value = ev.fromStation || '';
  document.getElementById('event-to-station').value = ev.toStation || '';
  document.getElementById('event-boarding-station').value = ev.boardingStation || '';
  document.getElementById('event-notes').value = ev.notes || '';

  updateEventPreview();

  if (ev.trainNumber && /^\d{3,6}$/.test(ev.trainNumber.trim())) {
    const preselect = ev.boardingStationCode || (ev.boardingStation?.match(/\(([A-Z0-9]+)\)/)?.[1]) || ev.fromStation || '';
    await fetchEventTrainRoute(ev.trainNumber.trim(), preselect, ev.trainName);
  }
}

function prefillEventFromTrain(trainNum, trainName, from, to, date) {
  UI.closeModal('train-detail-modal');
  setTimeout(async () => {
    openAddEventModal(date);
    document.getElementById('event-train-number').value = trainNum;
    document.getElementById('event-train-name').value = trainName;
    document.getElementById('event-from-station').value = from;
    document.getElementById('event-to-station').value = to;
    document.getElementById('event-boarding-station').value = from;
    document.getElementById('event-name').value = `Train journey - ${trainName}`;
    await fetchEventTrainRoute(trainNum, from, trainName);
    updateEventPreview();
  }, 300);
}

async function fetchEventTrainRoute(trainNum, preselectCode = '', existingTrainName = '') {
  trainNum = String(trainNum || '').trim();
  const loadingEl = document.getElementById('event-train-loading');
  const errEl = document.getElementById('event-train-error');
  const boardingGroup = document.getElementById('event-boarding-select-group');
  const selectEl = document.getElementById('event-boarding-select');
  const nameInput = document.getElementById('event-train-name');
  const fromInput = document.getElementById('event-from-station');
  const toInput = document.getElementById('event-to-station');

  if (!trainNum || !/^\d{3,6}$/.test(trainNum)) {
    if (errEl) {
      errEl.textContent = 'Please enter a valid 5-digit train number.';
      errEl.classList.remove('hidden');
    }
    return;
  }

  loadingEl?.classList.remove('hidden');
  errEl?.classList.add('hidden');

  const res = await TRAIN_API.fetchTrainSchedule(trainNum);
  loadingEl?.classList.add('hidden');

  if (!res.success || !res.data) {
    AppState.currentModalTrainSchedule = null;
    boardingGroup?.classList.add('hidden');
    if (errEl) {
      errEl.textContent = res.error || `Could not fetch route for train ${trainNum}.`;
      errEl.classList.remove('hidden');
    }
    updateEventPreview();
    return;
  }

  const trainData = res.data;
  AppState.currentModalTrainSchedule = trainData;

  const resolvedName = trainData.has_official_name
    ? trainData.train_name
    : (existingTrainName && !/^Train\s+\d+/i.test(existingTrainName) ? existingTrainName : trainData.train_name);

  if (nameInput && resolvedName) nameInput.value = resolvedName;

  const originStn = trainData.source_station || trainData.stations?.[0];
  const destStn = trainData.destination_station || trainData.stations?.[trainData.stations.length - 1];
  if (fromInput && originStn) fromInput.value = originStn.station_code || '';
  if (toInput && destStn) toInput.value = destStn.station_code || '';

  if (selectEl) {
    selectEl.innerHTML = '';
    (trainData.stations || []).forEach((stn, idx) => {
      const opt = document.createElement('option');
      opt.value = stn.station_code;
      opt.dataset.day = stn.day || 1;
      opt.dataset.name = stn.station_name;
      opt.dataset.arr = stn.arrival_time || 'Start';
      opt.dataset.dep = stn.departure_time || 'End';
      opt.dataset.dist = stn.distance_km || 0;

      const dayLabel = `Day ${stn.day || 1}`;
      const timeLabel = stn.departure_time ? `Dep: ${stn.departure_time}` : (stn.arrival_time ? `Arr: ${stn.arrival_time}` : '');
      opt.textContent = `[${stn.station_code}] ${stn.station_name} — ${dayLabel} • ${timeLabel} • ${stn.distance_km}km`;

      if (preselectCode && stn.station_code === preselectCode) {
        opt.selected = true;
      } else if (!preselectCode && idx === 0) {
        opt.selected = true;
      }
      selectEl.appendChild(opt);
    });
    boardingGroup?.classList.remove('hidden');
  }

  updateEventPreview();
}

function setupEventTrainSearch() {
  const trainInput = document.getElementById('event-train-number');
  const fetchBtn   = document.getElementById('event-fetch-train-btn');
  const suggBox    = document.getElementById('event-train-suggestions');
  const boardingSelect = document.getElementById('event-boarding-select');
  if (!trainInput || trainInput.dataset.setup) return;
  trainInput.dataset.setup = '1';

  trainInput.addEventListener('input', async () => {
    const q = trainInput.value.trim().toUpperCase();
    if (!q || q.length < 2) {
      suggBox?.classList.add('hidden');
      return;
    }

    if (q.length === 5 && /^\d{5}$/.test(q)) {
      suggBox?.classList.add('hidden');
      await fetchEventTrainRoute(q);
      return;
    }

    const matches = POPULAR_TRAINS.filter(t =>
      t.number.includes(q) || t.name.toUpperCase().includes(q)
    ).slice(0, 5);
    if (!matches.length) { suggBox?.classList.add('hidden'); return; }
    if (suggBox) {
      suggBox.innerHTML = matches.map(t => `
        <div class="suggestion-item" data-num="${t.number}" data-name="${t.name}"
             data-from="${t.from}" data-to="${t.to}">
          <span class="font-mono font-bold text-accent text-sm">${t.number}</span>
          <span class="text-sm text-secondary ml-2">${t.name}</span>
        </div>`).join('');
      suggBox.classList.remove('hidden');
    }
  });

  fetchBtn?.addEventListener('click', async () => {
    suggBox?.classList.add('hidden');
    const num = trainInput.value.trim();
    if (num) await fetchEventTrainRoute(num);
  });

  suggBox?.addEventListener('click', async (e) => {
    const item = e.target.closest('[data-num]');
    if (!item) return;
    trainInput.value = item.dataset.num;
    document.getElementById('event-train-name').value = item.dataset.name;
    document.getElementById('event-from-station').value = item.dataset.from;
    document.getElementById('event-to-station').value = item.dataset.to;
    document.getElementById('event-boarding-station').value = item.dataset.from;
    if (!document.getElementById('event-name').value) {
      document.getElementById('event-name').value = `Train - ${item.dataset.name}`;
    }
    suggBox.classList.add('hidden');
    await fetchEventTrainRoute(item.dataset.num, item.dataset.from, item.dataset.name);
  });

  boardingSelect?.addEventListener('change', updateEventPreview);
}

function setupEventFormPreview() {
  const form = document.getElementById('add-event-form');
  if (!form || form.dataset.previewSetup) return;
  form.dataset.previewSetup = '1';

  ['event-date', 'event-train-number', 'event-train-name', 'event-name'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateEventPreview);
    document.getElementById(id)?.addEventListener('change', updateEventPreview);
  });
}

function updateEventPreview() {
  const date = document.getElementById('event-date')?.value;
  const trainNum = document.getElementById('event-train-number')?.value?.trim();
  const trainName = document.getElementById('event-train-name')?.value?.trim();
  const previewEl = document.getElementById('event-arp-preview');
  if (!previewEl) return;
  if (!date) { previewEl.classList.add('hidden'); return; }

  const boardingSelectGroup = document.getElementById('event-boarding-select-group');
  const boardingSelect = document.getElementById('event-boarding-select');
  let stationDay = 1;
  let boardingLabel = '';

  if (boardingSelectGroup && !boardingSelectGroup.classList.contains('hidden') && boardingSelect && boardingSelect.selectedIndex >= 0) {
    const opt = boardingSelect.options[boardingSelect.selectedIndex];
    stationDay = parseInt(opt?.dataset?.day || '1', 10) || 1;
    boardingLabel = opt ? `${opt.dataset.name} (${opt.value})` : '';
  }

  const arp = ARPCalc.computeBoardingARP(date, stationDay);
  if (!arp) { previewEl.classList.add('hidden'); return; }

  const originStn = AppState.currentModalTrainSchedule?.source_station;
  const runDays = AppState.currentModalTrainSchedule?.run_days || null;
  let boardingCode = '';
  let boardingName = '';
  if (boardingSelectGroup && !boardingSelectGroup.classList.contains('hidden') && boardingSelect && boardingSelect.selectedIndex >= 0) {
    const opt = boardingSelect.options[boardingSelect.selectedIndex];
    boardingCode = opt?.value || '';
    boardingName = opt?.dataset?.name || boardingCode;
  }
  const runCheck = (trainNum && runDays)
    ? ARPCalc.checkTrainRunsOnDate(date, stationDay, runDays)
    : null;
  const weeklyRunHtml = runCheck
    ? `<div class="mb-2">${renderWeeklyRunStatusCard(
        runCheck,
        trainNum,
        boardingName,
        boardingCode,
        arp.boardingDateShort,
        originStn?.station_name || 'Origin',
        arp.originDateShort,
        arp.stationDay,
        true
      )}</div>`
    : '';

  previewEl.classList.remove('hidden');
  previewEl.innerHTML = `
    <div class="glass-card" style="border:1.5px solid var(--accent-dim);border-radius:12px;padding:12px;">
      <div class="card-content">
        <p class="text-xs text-muted uppercase font-semibold tracking-wide mb-2">📋 Event ARP Preview</p>
        ${weeklyRunHtml}
        ${arp.isMultiDay ? `
          <div style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.4);border-radius:8px;padding:8px 10px;" class="mb-2">
            <p class="text-xs font-semibold" style="color:#fbbf24;">
              ⚠️ Day ${arp.stationDay} Boarding: Train departs ${originStn ? escapeHtml(originStn.station_name) : 'origin'} on <strong>${arp.originDateShort}</strong> (${arp.offsetDays} day(s) earlier).
            </p>
          </div>
        ` : ''}
        <div class="row row-between">
          <div>
            <p class="text-xs text-muted">${arp.isMultiDay ? 'Boarding Date' : 'Journey Date'}</p>
            <p class="text-sm font-bold">${formatDateDisplay(date)}</p>
            ${boardingLabel ? `<p class="text-xs text-muted">${escapeHtml(boardingLabel)}</p>` : ''}
          </div>
          <div class="text-right">
            <p class="text-xs text-muted">ARP Opens</p>
            <p class="text-sm font-bold text-accent">${arp.arpDateStr}</p>
            <p class="text-xs text-muted">at 8:00 AM IST</p>
          </div>
        </div>
        ${trainNum ? `
          <div class="mt-2 row row-gap-sm">
            <span class="train-number-badge">${escapeHtml(trainNum)}</span>
            <span class="text-xs font-semibold text-secondary">${escapeHtml(trainName || '')}</span>
          </div>` : ''}
        <div class="mt-2">
          ${arp.isOpened
            ? '<span class="badge badge-success">✅ Booking Already Open!</span>'
            : `<span class="badge badge-warning">⏳ ${ARPCalc.formatCountdownVerbose(arp.countdown)}</span>`}
        </div>
      </div>
    </div>`;
}

/* ── Save / Update Event Form ── */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('add-event-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('[type="submit"]');
    const editId = document.getElementById('event-edit-id')?.value?.trim();
    submitBtn.disabled = true;
    submitBtn.textContent = editId ? 'Updating...' : 'Saving...';

    const trainNumber = document.getElementById('event-train-number').value.trim();
    const trainName = document.getElementById('event-train-name').value.trim();
    const fromStation = document.getElementById('event-from-station').value.trim().toUpperCase();
    const toStation = document.getElementById('event-to-station').value.trim().toUpperCase();

    let boardingStation = document.getElementById('event-boarding-station').value.trim().toUpperCase();
    let boardingStationCode = boardingStation;
    let stationDay = 1;

    const boardingSelectGroup = document.getElementById('event-boarding-select-group');
    const boardingSelect = document.getElementById('event-boarding-select');
    if (boardingSelectGroup && !boardingSelectGroup.classList.contains('hidden') && boardingSelect && boardingSelect.selectedIndex >= 0) {
      const opt = boardingSelect.options[boardingSelect.selectedIndex];
      boardingStationCode = opt.value;
      boardingStation = `${opt.dataset.name || opt.value} (${opt.value})`;
      stationDay = parseInt(opt.dataset.day || '1', 10) || 1;
    }

    // Save real train name to DB for future lookups across both tabs
    if (trainNumber && trainName && typeof FirebaseManager !== 'undefined' && FirebaseManager.saveTrainName) {
      FirebaseManager.saveTrainName(trainNumber, trainName).catch(() => {});
    }

    const eventPayload = buildUserEvent({
      name: document.getElementById('event-name').value.trim(),
      date: document.getElementById('event-date').value,
      trainNumber,
      trainName,
      fromStation,
      toStation,
      boardingStation,
      boardingStationCode,
      stationDay,
      notes: document.getElementById('event-notes').value.trim(),
    });

    if (editId) {
      await EventsManager.updateEvent(editId, eventPayload);
      UI.toast('Event updated! ✅', 'success');
    } else {
      await EventsManager.addEvent(eventPayload);
      UI.toast('Event saved! 🎉', 'success');
    }

    submitBtn.disabled = false;
    submitBtn.textContent = '💾 Save Event';

    UI.closeModal('add-event-modal');
    resetEventModalForm();

    // Refresh UI across tabs
    renderCalendar();
    if (typeof renderAllEvents === 'function') renderAllEvents();
    if (AppState.selectedCalDate) renderDateDetails(AppState.selectedCalDate);
    renderDashboard();
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        if (overlay.id === 'auth-modal' && !FirebaseManager.getCurrentUser()) return;
        UI.closeModal(overlay.id);
      }
    });
  });
});

/* ── Cloud Sync UI (Top Nav Pill + Settings Card) ── */
function formatSyncTime(isoStr) {
  if (!isoStr) return 'Never';
  try {
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return 'Never';
    return dt.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Never';
  }
}

function updateCloudSyncCounts() {
  const countsEl = document.getElementById('sync-local-counts');
  if (!countsEl) return;
  try {
    const ev = FirebaseManager.readScopedJson('user_events', []);
    const tk = FirebaseManager.readScopedJson('tas_tickets_actual_date_v2', []);
    const ml = FirebaseManager.readScopedJson('tas_money_ledger_v1', []);
    countsEl.textContent = `${Array.isArray(ev) ? ev.length : 0} events • ${Array.isArray(tk) ? tk.length : 0} tickets • ${Array.isArray(ml) ? ml.length : 0} logs`;
  } catch {
    countsEl.textContent = '—';
  }
}

let _authMode = 'signin';

function renderAuthState(user) {
  const pill = document.getElementById('auth-user-pill');
  const pillText = document.getElementById('auth-user-pill-text');
  const roleBadge = document.getElementById('auth-role-badge');
  const emailEl = document.getElementById('auth-user-email');
  const uidEl = document.getElementById('auth-user-uid');
  const providersEl = document.getElementById('auth-providers-label');
  const linkPwBtn = document.getElementById('btn-link-password');
  const signOutBtn = document.getElementById('btn-sign-out');

  if (user) {
    const isAdmin = user.role === 'admin';
    if (pill) pill.classList.remove('hidden');
    if (pillText) pillText.textContent = isAdmin ? '👑 Creator' : `👤 ${(user.displayName || user.email || 'User').split('@')[0]}`;
    if (roleBadge) {
      roleBadge.textContent = isAdmin ? '👑 Creator / Admin' : '👤 User';
      roleBadge.className = `badge ${isAdmin ? 'badge-accent' : 'badge-success'}`;
    }
    if (emailEl) emailEl.textContent = user.email || '—';
    if (uidEl) uidEl.textContent = user.uid || '—';
    if (providersEl) {
      const methods = [];
      if (user.hasGoogle) methods.push('Google');
      if (user.hasPassword) methods.push('Password');
      providersEl.textContent = methods.length ? methods.join(' + ') : 'Email';
    }
    if (linkPwBtn) linkPwBtn.classList.toggle('hidden', !!user.hasPassword);
    if (signOutBtn) signOutBtn.disabled = false;
    UI.closeModal('auth-modal');
  } else {
    if (pill) pill.classList.remove('hidden');
    if (pillText) pillText.textContent = '🔑 Sign In';
    if (roleBadge) {
      roleBadge.textContent = 'Signed Out';
      roleBadge.className = 'badge';
    }
    if (emailEl) emailEl.textContent = 'Not signed in';
    if (uidEl) uidEl.textContent = '—';
    if (providersEl) providersEl.textContent = '—';
    if (linkPwBtn) linkPwBtn.classList.add('hidden');
    if (signOutBtn) signOutBtn.disabled = true;
    UI.openModal('auth-modal');
  }
  updateCloudSyncCounts();
}

function setupAuthUI() {
  const tabIn = document.getElementById('auth-tab-signin');
  const tabUp = document.getElementById('auth-tab-signup');
  const submitBtn = document.getElementById('auth-submit-btn');
  const form = document.getElementById('auth-form');
  const errEl = document.getElementById('auth-error-msg');
  const emailInp = document.getElementById('auth-email-input');
  const passInp = document.getElementById('auth-password-input');

  const setMode = (mode) => {
    _authMode = mode;
    tabIn?.classList.toggle('active', mode === 'signin');
    tabUp?.classList.toggle('active', mode === 'signup');
    if (submitBtn) submitBtn.textContent = mode === 'signin' ? 'Sign In' : 'Create Account';
    if (passInp) passInp.autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    errEl?.classList.add('hidden');
  };

  tabIn?.addEventListener('click', () => setMode('signin'));
  tabUp?.addEventListener('click', () => setMode('signup'));

  document.getElementById('auth-user-pill')?.addEventListener('click', () => {
    if (FirebaseManager.getCurrentUser()) {
      updateCloudSyncCounts();
      UI.openModal('settings-modal');
    } else {
      UI.openModal('auth-modal');
    }
  });

  document.getElementById('btn-open-auth-modal')?.addEventListener('click', () => {
    UI.closeModal('settings-modal');
    UI.openModal('auth-modal');
  });

  document.getElementById('btn-link-password')?.addEventListener('click', async () => {
    const user = FirebaseManager.getCurrentUser();
    if (!user) return;
    const pw = window.prompt(`Enter a password (min 6 chars) to link Email/Password login to ${user.email}:`);
    if (!pw) return;
    if (pw.length < 6) {
      UI.toast('Password must be at least 6 characters', 'warning');
      return;
    }
    try {
      await FirebaseManager.linkPasswordToCurrentUser(pw);
      UI.toast('Password linked! Both Google & Email/Password now work on this account.', 'success');
    } catch (err) {
      if (err?.code === 'auth/requires-recent-login') {
        UI.toast('Sign out and sign back in with Google, then tap Link Password right away.', 'warning');
      } else {
        UI.toast(err?.message || 'Could not link password', 'warning');
      }
    }
  });

  document.getElementById('btn-sign-out')?.addEventListener('click', async () => {
    await FirebaseManager.signOutUser();
    UI.closeModal('settings-modal');
    UI.toast('Signed out cleanly', 'success');
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl?.classList.add('hidden');
    const email = emailInp?.value.trim() || '';
    const pass = passInp?.value || '';
    if (submitBtn) submitBtn.disabled = true;
    try {
      if (_authMode === 'signin') {
        await FirebaseManager.signInEmail(email, pass);
        UI.toast('Signed in!', 'success');
      } else {
        await FirebaseManager.signUpEmail(email, pass);
        UI.toast('Account created & signed in!', 'success');
      }
      form.reset();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'Authentication failed';
        errEl.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('btn-auth-google')?.addEventListener('click', async () => {
    errEl?.classList.add('hidden');
    try {
      await FirebaseManager.signInGoogle();
      UI.toast('Signed in with Google!', 'success');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'Google sign-in failed';
        errEl.classList.remove('hidden');
      }
    }
  });

  document.getElementById('btn-auth-forgot')?.addEventListener('click', async () => {
    const email = emailInp?.value.trim() || '';
    if (!email) {
      UI.toast('Enter your email first to reset password', 'warning');
      return;
    }
    try {
      await FirebaseManager.resetPassword(email);
      UI.toast(`Password reset link sent to ${email}`, 'success');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'Could not send reset email';
        errEl.classList.remove('hidden');
      }
    }
  });

  FirebaseManager.onAuthChange((user) => {
    renderAuthState(user);
    EventsManager.events = FirebaseManager._loadEventsLocal();
    renderDashboard();
    renderCalendar();
    if (typeof renderMonthEvents === 'function') renderMonthEvents();
    if (typeof renderAllEvents === 'function') renderAllEvents();
  });
}

function renderCloudSyncStatus(snap) {
  const pill = document.getElementById('cloud-sync-pill');
  const pillDot = document.getElementById('cloud-sync-dot');
  const pillText = document.getElementById('cloud-sync-text');
  const badge = document.getElementById('sync-status-badge');
  const pendingEl = document.getElementById('sync-pending-count');
  const lastEl = document.getElementById('sync-last-time');
  const errEl = document.getElementById('sync-error-msg');
  const descEl = document.getElementById('sync-data-storage-label');

  const st = snap?.state || 'idle';
  const pending = snap?.pendingCount || 0;

  let dotColor = '#94a3b8';
  let shortLabel = 'Cloud';
  let badgeText = 'Idle';
  let badgeClass = 'badge';

  if (st === 'offline') {
    dotColor = '#fbbf24';
    shortLabel = pending > 0 ? `Offline (${pending})` : 'Offline';
    badgeText = 'Offline • Local';
    badgeClass = 'badge badge-warning';
  } else if (st === 'syncing') {
    dotColor = '#60a5fa';
    shortLabel = 'Syncing…';
    badgeText = 'Syncing…';
    badgeClass = 'badge badge-accent';
  } else if (st === 'pending') {
    dotColor = '#fbbf24';
    shortLabel = `${pending} queued`;
    badgeText = `${pending} Waiting`;
    badgeClass = 'badge badge-warning';
  } else if (st === 'synced') {
    dotColor = '#34d399';
    shortLabel = 'Synced';
    badgeText = 'Synced';
    badgeClass = 'badge badge-success';
  } else if (st === 'error') {
    dotColor = '#f87171';
    shortLabel = pending > 0 ? `Retry (${pending})` : 'Retry';
    badgeText = 'Sync Error';
    badgeClass = 'badge badge-error';
  }

  if (pillDot) pillDot.style.background = dotColor;
  if (pillText) pillText.textContent = shortLabel;
  if (pill) pill.title = `Cloud Sync: ${badgeText}${pending > 0 ? ` (${pending} queued)` : ''}`;
  if (badge) { badge.className = badgeClass; badge.textContent = badgeText; badge.style.fontSize = '10px'; }
  if (pendingEl) pendingEl.textContent = pending === 0 ? '0 pending' : `${pending} waiting to upload`;
  if (lastEl) lastEl.textContent = formatSyncTime(snap?.lastSyncedAt);
  if (descEl) descEl.textContent = st === 'offline' ? 'Offline (Saved in Browser)' : 'Local + Firebase Auto-Sync';
  if (errEl) {
    if (snap?.lastError && st === 'error') {
      errEl.textContent = `Last error: ${snap.lastError}`;
      errEl.classList.remove('hidden');
    } else {
      errEl.classList.add('hidden');
    }
  }
  updateCloudSyncCounts();
}

function setupCloudSyncUI() {
  if (!window.FirebaseManager || typeof window.FirebaseManager.onStatusChange !== 'function') return;
  FirebaseManager.onStatusChange(renderCloudSyncStatus);

  document.getElementById('cloud-sync-pill')?.addEventListener('click', () => {
    updateCloudSyncCounts();
    UI.openModal('settings-modal');
  });

  document.getElementById('settings-btn')?.addEventListener('click', () => {
    updateCloudSyncCounts();
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', async () => {
    if (navigator.onLine === false) {
      UI.toast('You are offline — changes stay safe locally and will auto-sync when back online.', 'warning');
      return;
    }
    const res = await FirebaseManager.syncAll({ reason: 'manual' });
    if (res?.ok) {
      UI.toast('Cloud sync complete!', 'success');
    } else if (res?.error) {
      UI.toast(`Sync issue: ${res.error}`, 'warning');
    }
  });

  document.getElementById('btn-upload-all-cloud')?.addEventListener('click', async () => {
    if (navigator.onLine === false) {
      UI.toast('No internet — connect to upload all local data to Firebase.', 'warning');
      return;
    }
    const res = await FirebaseManager.uploadAllLocalToCloud();
    if (res && res.remaining === 0) {
      UI.toast(`Uploaded ${res.flushed} item(s) to Firebase!`, 'success');
    } else {
      UI.toast(`Uploaded ${res?.flushed || 0}, ${res?.remaining || 0} still queued.`, 'warning');
    }
  });

  document.getElementById('btn-force-refresh-app')?.addEventListener('click', async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch {}
    window.location.reload(true);
  });
}

/* ── Settings Modal ── */
function setupSettingsModal() {
  document.getElementById('settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    UI.closeModal('settings-modal');
  });
}

function renderTrainCoachSection() {
  const container = document.getElementById('train-coach-section');
  if (!container || !window.CoachLayout || !AppState.currentTrainSchedule) return;

  const pnrSeats = AppState.selectedCoachCode && AppState.pnrSeatsByCoach?.[AppState.selectedCoachCode];
  const seatsToHighlight = pnrSeats?.length ? pnrSeats : AppState.highlightSeatNum;

  container.innerHTML = window.CoachLayout.renderCoachSection(
    AppState.currentTrainSchedule,
    AppState.selectedCoachCode,
    seatsToHighlight,
    AppState.pnrCoachSet
  );

  const activePill = container.querySelector('.rake-item-active');
  if (activePill) {
    activePill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  const input = document.getElementById('coach-seat-finder-input');
  if (input && !input.dataset.boundEnter) {
    input.dataset.boundEnter = '1';
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        findCoachAndSeat();
      }
    });
  }
}

function viewPnrCoachLayout(coach, seat) {
  if (coach) AppState.selectedCoachCode = coach;
  if (seat) AppState.highlightSeatNum = parseInt(seat, 10) || null;
  document.getElementById('train-schedule-section')?.classList.remove('hidden');
  const coachSec = document.getElementById('train-coach-section');
  const toggleIcon = document.getElementById('coach-toggle-icon');
  if (coachSec) coachSec.classList.remove('hidden');
  if (toggleIcon) toggleIcon.textContent = '▲ Hide';
  renderTrainCoachSection();
  const card = document.getElementById('train-coach-card');
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function toggleRakeStyle(currentStyle) {
  if (!AppState.currentTrainSchedule) return;
  AppState.currentTrainSchedule.rake_style = currentStyle === 'LHB' ? 'ICF' : 'LHB';
  renderTrainCoachSection();
}

function editTrainRake() {
  if (!AppState.currentTrainSchedule || !window.CoachLayout) return;
  const num = AppState.currentTrainSchedule.train_number || '';
  const currentRake = window.CoachLayout.buildRakeForTrain(AppState.currentTrainSchedule).join(' ');
  const entered = window.prompt(
    `Enter coach sequence for Train ${num} (space/comma separated, leave blank to reset to default):`,
    currentRake
  );
  if (entered === null) return;
  window.CoachLayout.saveCustomRake(num, entered.trim());
  AppState.selectedCoachCode = null;
  AppState.highlightSeatNum = null;
  renderTrainCoachSection();
  UI.toast(entered.trim() ? `Saved custom rake for Train ${num}` : `Reset Train ${num} to default rake`, 'success');
}

function selectTrainCoach(code) {
  AppState.selectedCoachCode = code;
  AppState.highlightSeatNum = null;
  renderTrainCoachSection();
}

function selectCoachSeat(seatNum) {
  const num = parseInt(seatNum, 10);
  if (!num) return;
  AppState.highlightSeatNum = AppState.highlightSeatNum === num ? null : num;
  renderTrainCoachSection();
}

function findCoachAndSeat() {
  const input = document.getElementById('coach-seat-finder-input');
  const raw = (input?.value || '').trim().toUpperCase();
  if (!raw) {
    UI.toast('Enter coach & seat (e.g. S4 23 or B2/45)', 'warning');
    return;
  }
  const parts = raw.split(/[\s,/\\-]+/).filter(Boolean);
  let coachQuery = null;
  let seatQuery = null;

  for (const p of parts) {
    if (/^\d+$/.test(p) && seatQuery === null) {
      seatQuery = parseInt(p, 10);
    } else if (/^[A-Z]+\d*[A-Z]*$/.test(p) && coachQuery === null) {
      coachQuery = p;
    }
  }

  if (coachQuery) {
    AppState.selectedCoachCode = coachQuery;
  }
  if (seatQuery !== null) {
    AppState.highlightSeatNum = seatQuery;
  } else if (coachQuery) {
    AppState.highlightSeatNum = null;
  }

  renderTrainCoachSection();

  const highlighted = document.querySelector('#train-coach-section .tv-berth.tv-berth-active');
  if (highlighted) {
    highlighted.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  } else if (seatQuery !== null) {
    UI.toast(`Seat ${seatQuery} not found in ${AppState.selectedCoachCode || 'selected coach'}`, 'warning');
  }
}

/* ── Expose globals needed by inline handlers ── */
window.onCalDayClick = onCalDayClick;
window.openAddEventModal = openAddEventModal;
window.openEditEventModal = openEditEventModal;
window.deleteUserEvent = deleteUserEvent;
window.fetchEventTrainRoute = fetchEventTrainRoute;
window.prefillEventFromTrain = prefillEventFromTrain;
window.updateEventPreview = updateEventPreview;
window.switchTab = switchTab;
window.fetchAndDisplayTrainSchedule = fetchAndDisplayTrainSchedule;
window.calculateAndRenderTrainARP = calculateAndRenderTrainARP;
window.renderTrainFullRoute = renderTrainFullRoute;
window.selectRouteStation = selectRouteStation;
window.saveTrainARPEvent = saveTrainARPEvent;
window.addToSamsungCalendar = addToSamsungCalendar;
window.openRailOneApp = openRailOneApp;
window.checkPNR = checkPNR;
window.selectTrainCoach = selectTrainCoach;
window.selectCoachSeat = selectCoachSeat;
window.findCoachAndSeat = findCoachAndSeat;
window.viewPnrCoachLayout = viewPnrCoachLayout;
window.toggleRakeStyle = toggleRakeStyle;
window.editTrainRake = editTrainRake;
window.setCalendarMode = setCalendarMode;
window.jumpToSingleMonth = jumpToSingleMonth;
