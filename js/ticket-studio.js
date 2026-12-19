/* ============================================================
   Ticket Alert Studio & Sleeper Ticket Tracker (Standalone)
   Isolated from Tabs 1-3 (Dashboard, Trains, Calendar).
   ============================================================ */
(function () {
  const STORAGE_KEYS = {
    GENERATOR_LIVE: 'tas_generator_live_v2',
    GENERATOR_DRAFT: 'tas_generator_draft_v2',
    TICKETS_DATA: 'tas_tickets_actual_date_v2',
    MONEY_LEDGER: 'tas_money_ledger_v1'
  };

  const DEFAULT_GENERATOR_STATE = {
    line1: '🚨FRIDAY SLEEPER TICKET ALERT🚨',
    line2: '🚆 PRE CHRISTMAS 🎄TRAIN TICKET🎫',
    train: 'LTT Visakapatnam🔥 Express (CHZ➡️NDD)',
    trainNumber: '18520',
    date: '18 December 2026',
    time: '9:00pm in Charlapalli',
    route: 'Charlapalli to Nidadavolu',
    passenger: 'Male, Age 22 👨‍✈️',
    seat: 'SL(Confirmed)✅️',
    price: '380(Normal Tckt price)',
    whatsapp: '9989203868 (only Msg)',
    disclaimerTitle: 'Disclaimer❤️‍🔥:',
    bullets: [
      'Boarding station can be changed if required for Next station boardings and ticket available upto Nidadavolu(RJY prior stop).',
      'Age must be 19 to 26 yr Male looking 22M.',
      'Ticket price less than nonac sleeper bus🙂‍↕️'
    ]
  };

  // Tickets start empty unless saved in localStorage
  const DEFAULT_TICKETS = [];

  const FULL_MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const SHORT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const UPPER_DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

  const STATION_NAMES = {
    chz: 'Charlapalli',
    ndd: 'Nidadavolu',
    sc: 'Secunderabad',
    tpty: 'Tirupati',
    vskp: 'Visakhapatnam',
    rjy: 'Rajahmundry',
    bza: 'Vijayawada',
    cct: 'Kakinada Town'
  };

  const TRAIN_FULL_NAMES = {
    'ltt vsk': 'LTT Visakapatnam🔥 Express',
    'gdvri': 'Godavari Express',
    'vska': 'Visakha Express',
    'nydri': 'Narayanadri Express',
    'cct': 'Circar Express',
    'akpchz': 'Anakapalli Charlapalli Special'
  };

  const BERTH_TYPE_LABELS = {
    mb: 'Middle Berth',
    su: 'Side Upper',
    sl: 'Side Lower',
    ub: 'Upper Berth',
    lb: 'Lower Berth'
  };

  let genState = structuredClone(DEFAULT_GENERATOR_STATE);
  let tickets = [];
  let moneyLedger = [];
  let activeLogSection = 'spent';
  let ticketViewMode = 'active'; // 'active' | 'archived'
  let moneyFilter = { scope: 'all', year: 'all', month: 'all', task: 'all' };

  function getJourneyYear(dateStr) {
    const m = String(dateStr || '').trim().match(/^(\d{4})/);
    return m ? m[1] : '';
  }
  let sortState = { key: 'date', dir: 'asc' };
  let filterState = { search: '', task: 'all', fromDate: '', toDate: '', status: 'all', name: 'all', route: 'all' };

  function isArchivedTicket(t) {
    return String(t?.status || 'active').toLowerCase() === 'archived';
  }

  function isRealPnr(pnr) {
    const clean = String(pnr || '').trim();
    if (!/^\d{10}$/.test(clean)) return false;
    if (/^412345\d{4}$/.test(clean)) return false; // skip legacy synthetic placeholders
    return true;
  }

  function getTicketDedupKey(item) {
    if (!item || typeof item !== 'object') return '';
    if (isRealPnr(item.pnr)) {
      return `pnr:${String(item.pnr).trim()}`;
    }
    const parts = [
      item.trNo,
      item.date,
      item.src,
      item.dest,
      item.name,
      item.seat,
      parseMoneyValue(item.price) || 0
    ].map(v => String(v ?? '').trim().toLowerCase());
    return `fp:${parts.join('|')}`;
  }

  function getLedgerEntryStatus(entry) {
    if (!entry || !entry.ticketId) return 'archived';
    const match = tickets.find(t => t && t.id === entry.ticketId);
    if (match && !isArchivedTicket(match)) return 'active';
    return 'archived';
  }

  function getTicketCounts() {
    let active = 0;
    let archived = 0;
    tickets.forEach(t => {
      if (isArchivedTicket(t)) archived++;
      else active++;
    });
    return { active, archived, total: tickets.length };
  }

  function formatMonthLabel(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
    const [y, m] = ym.split('-').map(Number);
    const name = SHORT_MONTH_NAMES[(m - 1)] || '';
    return name ? `${name} ${y}` : ym;
  }

  function getAvailableMoneyYears() {
    const years = new Set();
    moneyLedger.forEach(t => {
      if (!t || typeof t !== 'object') return;
      const y = String(t.journeyYear || getJourneyYear(t.date) || '').trim();
      if (/^\d{4}$/.test(y)) years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }

  function getAvailableMoneyMonths() {
    const months = new Set();
    moneyLedger.forEach(t => {
      if (!t || typeof t !== 'object') return;
      const d = String(t.date || '').trim();
      if (/^\d{4}-\d{2}/.test(d)) {
        if (moneyFilter.year === 'all' || d.startsWith(moneyFilter.year)) {
          months.add(d.slice(0, 7));
        }
      }
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }

  function matchesMoneyFilter(entry) {
    if (!entry || typeof entry !== 'object') return false;
    const status = getLedgerEntryStatus(entry);
    if (moneyFilter.scope !== 'all' && status !== moneyFilter.scope) return false;
    const yr = String(entry.journeyYear || getJourneyYear(entry.date) || '').trim();
    if (moneyFilter.year !== 'all' && yr !== moneyFilter.year) return false;
    if (moneyFilter.month !== 'all') {
      const d = String(entry.date || '').trim();
      if (!d.startsWith(moneyFilter.month)) return false;
    }
    if (moneyFilter.task !== 'all' && normalizeTask(entry.task) !== moneyFilter.task) return false;
    return true;
  }

  function updateTicketBadgeCounts() {
    const { active, archived } = getTicketCounts();
    const badge = document.getElementById('ticketCountBadge');
    if (badge) {
      badge.textContent = archived > 0
        ? `${active} Active • ${archived} Archived`
        : `${active} Ticket${active === 1 ? '' : 's'}`;
    }
    const tabActive = document.getElementById('btnTicketsViewActive');
    const tabArchived = document.getElementById('btnTicketsViewArchived');
    if (tabActive) {
      tabActive.textContent = `Active (${active})`;
      tabActive.classList.toggle('active', ticketViewMode === 'active');
    }
    if (tabArchived) {
      tabArchived.textContent = `Archived (${archived})`;
      tabArchived.classList.toggle('active', ticketViewMode === 'archived');
    }
  }

  function normalizeTask(val) {
    const v = String(val || '').trim().toLowerCase();
    if (v === 'self' || v === 'others' || v === 'sell') return v;
    return 'sell';
  }

  function notify(msg, type = 'success') {
    if (typeof window.UI !== 'undefined' && typeof window.UI.toast === 'function') {
      window.UI.toast(msg, type);
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTodayISODate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseISODateLocal(isoStr) {
    if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
    const [y, m, d] = isoStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }

  function parsePnrDateToISO(dojStr) {
    if (!dojStr) return '';
    const raw = String(dojStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    // Handle DD-MMM-YYYY (e.g. 15-Dec-2026) or DD-MM-YYYY
    const monthMap = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const m1 = raw.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,})[-/\s](\d{4})$/);
    if (m1) {
      const mm = monthMap[m1[2].slice(0, 3).toLowerCase()];
      if (mm) return `${m1[3]}-${mm}-${String(m1[1]).padStart(2, '0')}`;
    }
    const m2 = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m2) {
      return `${m2[3]}-${String(m2[2]).padStart(2, '0')}-${String(m2[1]).padStart(2, '0')}`;
    }
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return '';
  }

  function parseSinglePassengerSeat(pass) {
    if (!pass) return { coach: '', seat: '', type: '-' };
    let coach = (pass.Coach || '').trim();
    let seat = (pass.Berth || '').toString().trim();
    let type = (pass.BerthType || '-').trim() || '-';

    if (!coach || !seat) {
      const status = String(pass.CurrentStatus || pass.BookingStatus || '').trim();
      const parts = status.split(/[\/\s]+/).filter(Boolean);
      const upper0 = (parts[0] || '').toUpperCase();
      // e.g. CNF/S4/23, CONFIRM/S1/5, RAC/12, RLWL/13, GNWL/188, PQWL/4, TQWL/2, WL/5
      if (parts.length >= 3 && (upper0 === 'CNF' || upper0 === 'CONFIRM' || upper0 === 'CONFIRMED')) {
        if (!coach) coach = parts[1];
        if (!seat) seat = parts[2];
        if ((!type || type === '-') && parts[3]) type = parts[3].toUpperCase();
      } else if (parts.length >= 2) {
        if (!coach) coach = parts[0];
        if (!seat) seat = parts[1];
      } else if (parts.length === 1 && !coach) {
        coach = parts[0];
      }
    }

    // Infer berth type from coach & seat number using CoachLayout (same logic as Trains tab)
    const seatNum = parseInt(seat, 10);
    const isWaitlistOrRac = /^(WL|RLWL|PQWL|GNWL|TQWL|RAC)$/i.test(coach);
    if ((!type || type === '-') && coach && !isWaitlistOrRac && seatNum > 0 && window.CoachLayout) {
      const cInfo = window.CoachLayout.classifyCoach(coach);
      const bInfo = cInfo ? window.CoachLayout.getBerthInfo(cInfo.type, seatNum) : null;
      if (bInfo && bInfo.short) {
        type = bInfo.short;
      }
    }
    return { coach, seat, type };
  }

  function aggregatePnrPassengers(passengerList) {
    if (!Array.isArray(passengerList) || passengerList.length === 0) {
      return { coach: '', seat: '', type: '-' };
    }
    const parsed = passengerList.map(parseSinglePassengerSeat);
    const uniqueCoaches = [...new Set(parsed.map(p => p.coach).filter(Boolean))];
    const allSeats = parsed.map(p => p.seat).filter(Boolean);
    const uniqueTypes = [...new Set(parsed.map(p => p.type).filter(t => t && t !== '-'))];

    return {
      coach: uniqueCoaches.length === 1 ? uniqueCoaches[0] : uniqueCoaches.join(','),
      seat: allSeats.join(','),
      type: uniqueTypes.length > 0 ? uniqueTypes.join(',') : '-'
    };
  }

  async function fetchAndPrefillTicketFromPNR(pnrVal) {
    const pnr = String(pnrVal || '').trim();
    const statusEl = document.getElementById('addTicketPnrStatus');
    const setStatus = (msg, color) => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.style.color = color;
      statusEl.classList.remove('hidden');
    };

    if (!/^\d{10}$/.test(pnr)) {
      setStatus('Invalid PNR — please enter a valid 10-digit PNR or add ticket details manually.', '#f87171');
      notify('Invalid PNR — enter 10 digits or fill manually', 'warning');
      return;
    }

    if (typeof window.TRAIN_API === 'undefined' || typeof window.TRAIN_API.getPNRStatus !== 'function') {
      setStatus('PNR service unavailable — please fill details manually.', '#f87171');
      return;
    }

    setStatus('⏳ Fetching PNR details...', 'var(--accent)');
    const res = await window.TRAIN_API.getPNRStatus(pnr);

    if (!res || !res.success || !res.data) {
      setStatus('Invalid or flushed PNR — enter a valid PNR or add ticket details manually.', '#f87171');
      notify('Invalid PNR — enter a valid PNR or fill manually', 'warning');
      return;
    }

    const p = res.data;
    const isoDate = parsePnrDateToISO(p.Doj || p.SourceDoj);
    const src = (p.BoardingPoint || p.From || '').trim();
    const dest = (p.ReservationUpto || p.To || '').trim();
    const trNo = (p.TrainNo || '').toString().trim();
    const trainName = (p.TrainName || '').trim();
    const passList = Array.isArray(p.PassengerStatus) ? p.PassengerStatus : [];
    const paxCount = passList.length || parseInt(p.PassengerCount, 10) || 1;
    const rawFare = parseFloat(p.TicketFare || p.BookingFare || '');
    const price = (!isNaN(rawFare) && rawFare > 0)
      ? String(Math.round(rawFare + 11.80 + (0.45 * paxCount)))
      : '';
    const seatInfo = aggregatePnrPassengers(passList);

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined && v !== null && String(v).trim() !== '') el.value = String(v).trim();
    };

    setVal('addTicketTrNoInput', trNo);
    setVal('addTicketDateInput', isoDate);
    setVal('addTicketSrcInput', src);
    setVal('addTicketDestInput', dest);
    setVal('addTicketPriceInput', price);
    const taskSel = document.getElementById('addTicketTaskSelect');
    if (taskSel && taskSel.value === 'sell' && price) {
      setVal('addTicketSellPriceInput', price);
    }
    setVal('addTicketCoachInput', seatInfo.coach);
    setVal('addTicketSeatInput', seatInfo.seat);
    setVal('addTicketTypeInput', seatInfo.type);
    setVal('addTicketTrainInput', trainName);

    setStatus(`✅ Auto-filled from PNR (${trNo}${trainName ? ' • ' + trainName : ''} • ${paxCount} pax). Review & Save.`, '#34d399');
    notify('PNR details auto-filled!', 'success');
  }

  function formatISOToHumanSublabel(isoStr) {
    const dt = parseISODateLocal(isoStr);
    if (!dt) return 'Invalid date';
    return `${SHORT_DAY_NAMES[dt.getDay()]}, ${dt.getDate()} ${SHORT_MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function formatISOToLongDate(isoStr) {
    const dt = parseISODateLocal(isoStr);
    if (!dt) return isoStr || '';
    return `${dt.getDate()} ${FULL_MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function copyTextToClipboard(text) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      notify(ok ? 'Copied formatted text!' : 'Copy failed — select text in Raw tab', ok ? 'success' : 'warning');
    };

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => notify('Copied formatted text!', 'success'))
        .catch(fallback);
    } else {
      fallback();
    }
  }

  /* ── Tab 4: Template Editor Logic ── */
  function buildFormattedAlertText(d) {
    return [
      d.line1,
      d.line2,
      `Train: ${d.train}`,
      `Train Number: ${d.trainNumber}`,
      '',
      `Date of Journey: ${d.date}`,
      `Time : ${d.time}`,
      `Route: ${d.route}`,
      `Passenger Details: ${d.passenger}`,
      `Seat / Berth: ${d.seat}`,
      `Price: ${d.price}`,
      `Whatsapp Number: ${d.whatsapp}`,
      '',
      d.disclaimerTitle,
      ...d.bullets.map(b => `• ${b}`)
    ].join('\n');
  }

  function syncGeneratorInputsFromState() {
    const ids = [
      ['genLine1', 'line1'],
      ['genLine2', 'line2'],
      ['genTrain', 'train'],
      ['genTrainNumber', 'trainNumber'],
      ['genDate', 'date'],
      ['genTime', 'time'],
      ['genRoute', 'route'],
      ['genPassenger', 'passenger'],
      ['genSeat', 'seat'],
      ['genPrice', 'price'],
      ['genWhatsapp', 'whatsapp'],
      ['genDisclaimerTitle', 'disclaimerTitle']
    ];
    ids.forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el) el.value = genState[key] ?? '';
    });
    renderGeneratorBullets();
  }

  function renderGeneratorBullets() {
    const container = document.getElementById('genBulletsList');
    if (!container) return;
    container.innerHTML = '';

    genState.bullets.forEach((text, idx) => {
      const row = document.createElement('div');
      row.className = 'tas-bullet-row';

      const dot = document.createElement('span');
      dot.className = 'text-accent font-bold';
      dot.style.paddingTop = '4px';
      dot.textContent = '•';

      const ta = document.createElement('textarea');
      ta.rows = 2;
      ta.value = text;
      ta.placeholder = 'Enter disclaimer bullet...';
      ta.addEventListener('input', (e) => {
        genState.bullets[idx] = e.target.value;
        updateGeneratorPreview();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn';
      delBtn.style.cssText = 'width:28px;height:28px;border-radius:8px;font-size:12px;color:#f87171;flex-shrink:0;';
      delBtn.textContent = '✕';
      delBtn.title = 'Delete bullet';
      delBtn.addEventListener('click', () => {
        genState.bullets.splice(idx, 1);
        renderGeneratorBullets();
        updateGeneratorPreview();
      });

      row.append(dot, ta, delBtn);
      container.appendChild(row);
    });
  }

  function updateGeneratorPreview(syncToCloud = true) {
    const formatted = buildFormattedAlertText(genState);
    const bubbleEl = document.getElementById('previewBubbleText');
    const rawEl = document.getElementById('previewRawTextarea');
    const charEl = document.getElementById('genCharInfo');
    if (bubbleEl) bubbleEl.textContent = formatted;
    if (rawEl) rawEl.value = formatted;
    if (charEl) charEl.textContent = `${formatted.length} chars`;
    if (syncToCloud) {
      genState.updatedAt = new Date().toISOString();
    }
    try {
      localStorage.setItem(STORAGE_KEYS.GENERATOR_LIVE, JSON.stringify(genState));
    } catch (e) {}
    if (syncToCloud && window.FirebaseManager && typeof window.FirebaseManager.syncSingleDocLocal === 'function') {
      window.FirebaseManager.syncSingleDocLocal('generator_live', genState, false, 1200);
    }
  }

  function parseMoneyValue(val) {
    if (val === undefined || val === null) return NaN;
    const cleaned = String(val).replace(/[₹,\s]/g, '');
    if (!cleaned) return NaN;
    const num = parseFloat(cleaned);
    return isFinite(num) ? num : NaN;
  }

  function saveMoneyLedger() {
    try {
      localStorage.setItem(STORAGE_KEYS.MONEY_LEDGER, JSON.stringify(moneyLedger));
    } catch (e) {}
  }

  function syncTicketToMoneyLedger(ticket, shouldSave = true, syncToCloud = false) {
    if (!ticket || !ticket.id) return;
    const idx = moneyLedger.findIndex(m => m && m.ticketId === ticket.id);
    const existing = idx >= 0 ? moneyLedger[idx] : {};
    const status = isArchivedTicket(ticket) ? 'archived' : 'active';
    const entry = {
      ticketId: ticket.id,
      trNo: ticket.trNo || '',
      train: ticket.train || '',
      date: ticket.date || '',
      journeyYear: ticket.journeyYear || getJourneyYear(ticket.date),
      src: ticket.src || '',
      dest: ticket.dest || '',
      name: ticket.name || '',
      task: normalizeTask(ticket.task),
      price: ticket.price || '',
      sellPrice: ticket.sellPrice || 'NA',
      pnr: ticket.pnr || '',
      bookedBy: ticket.bookedBy || '9989',
      status,
      hideSpent: !!existing.hideSpent,
      hideEarned: !!existing.hideEarned,
      hideWasted: !!existing.hideWasted,
      updatedAt: syncToCloud ? new Date().toISOString() : (existing.updatedAt || ticket.updatedAt || new Date().toISOString())
    };
    if (idx >= 0) moneyLedger[idx] = entry;
    else moneyLedger.unshift(entry);
    if (shouldSave) saveMoneyLedger();
    if (syncToCloud && window.FirebaseManager && typeof window.FirebaseManager.queueUpsert === 'function') {
      window.FirebaseManager.queueUpsert('money_ledger', entry.ticketId, entry, 150);
    }
  }

  function syncAllTicketsToLedger() {
    tickets.forEach(t => syncTicketToMoneyLedger(t, false, false));
    saveMoneyLedger();
  }

  function queueTicketCloudUpsert(ticket) {
    if (!ticket || !ticket.id) return;
    ticket.updatedAt = new Date().toISOString();
    if (window.FirebaseManager && typeof window.FirebaseManager.queueUpsert === 'function') {
      window.FirebaseManager.queueUpsert('tickets', ticket.id, ticket, 150);
    }
  }

  function queueTicketCloudDelete(ticketId) {
    if (!ticketId) return;
    if (window.FirebaseManager && typeof window.FirebaseManager.queueDelete === 'function') {
      window.FirebaseManager.queueDelete('tickets', ticketId);
    }
  }

  function archiveTicket(ticketId) {
    const ticket = tickets.find(t => t && t.id === ticketId);
    if (!ticket) return false;
    ticket.status = 'archived';
    ticket.archivedAt = new Date().toISOString();
    queueTicketCloudUpsert(ticket);
    return true;
  }

  function restoreTicketFromArchiveOrLedger(ticketId) {
    const existing = tickets.find(t => t && t.id === ticketId);
    if (existing) {
      existing.status = 'active';
      delete existing.archivedAt;
      queueTicketCloudUpsert(existing);
      saveTicketsToStorage({ changedTicket: existing });
      renderTicketsTable();
      const logsModal = document.getElementById('money-logs-modal');
      if (logsModal && logsModal.classList.contains('open')) renderMoneyLogsList(activeLogSection, false);
      notify(`Restored ${existing.trNo || existing.train || 'ticket'} to Active Tickets!`, 'success');
      return true;
    }

    // Legacy entry that only exists in moneyLedger (deleted before v3.2.2)
    const entry = moneyLedger.find(m => m && m.ticketId === ticketId);
    if (!entry) return false;
    const restored = {
      id: entry.ticketId,
      trNo: entry.trNo || '',
      date: entry.date || getTodayISODate(),
      task: normalizeTask(entry.task),
      src: entry.src || '',
      dest: entry.dest || '',
      name: entry.name || '',
      price: entry.price || '',
      sellPrice: entry.sellPrice || 'NA',
      age: '',
      coach: '',
      seat: '',
      type: '-',
      pnr: entry.pnr || '',
      train: entry.train || '',
      bookedBy: entry.bookedBy || '9989',
      status: 'active',
      updatedAt: new Date().toISOString()
    };
    tickets.unshift(restored);
    queueTicketCloudUpsert(restored);
    saveTicketsToStorage({ changedTicket: restored });
    renderTicketsTable();
    const logsModal = document.getElementById('money-logs-modal');
    if (logsModal && logsModal.classList.contains('open')) renderMoneyLogsList(activeLogSection, false);
    notify(`Restored ${restored.trNo || restored.train || 'ticket'} from Money Logs!`, 'success');
    return true;
  }

  function findDuplicateGroupsInLedger() {
    const groups = new Map();
    moneyLedger.forEach(entry => {
      if (!entry || typeof entry !== 'object') return;
      if (entry.hideSpent && entry.hideEarned && entry.hideWasted) return;
      const key = getTicketDedupKey(entry);
      if (!key) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    });
    const dupGroups = [];
    groups.forEach((items, key) => {
      if (items.length > 1) dupGroups.push({ key, items });
    });
    return dupGroups;
  }

  function cleanDuplicateMoneyLogs() {
    const dupGroups = findDuplicateGroupsInLedger();
    if (dupGroups.length === 0) {
      notify('No duplicate entries found!', 'success');
      return;
    }
    let extraCount = 0;
    let extraAmount = 0;
    dupGroups.forEach(({ items }) => {
      extraCount += items.length - 1;
      const sorted = [...items].sort((a, b) => {
        const sa = getLedgerEntryStatus(a) === 'active' ? 1 : 0;
        const sb = getLedgerEntryStatus(b) === 'active' ? 1 : 0;
        if (sb !== sa) return sb - sa;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      sorted.slice(1).forEach(d => {
        if (!d.hideSpent) extraAmount += (parseMoneyValue(d.price) || 0);
      });
    });

    const msg = `Found ${extraCount} duplicate log entr${extraCount === 1 ? 'y' : 'ies'} across ${dupGroups.length} ticket group(s) (≈₹${Math.round(extraAmount).toLocaleString('en-IN')} overlap).\n\nKeep the newest Active record for each PNR/ticket and remove duplicates? (Changes sync to Firebase.)`;
    if (typeof window.confirm === 'function' && !window.confirm(msg)) return;

    const toDeleteIds = new Set();
    dupGroups.forEach(({ items }) => {
      const sorted = [...items].sort((a, b) => {
        const sa = getLedgerEntryStatus(a) === 'active' ? 1 : 0;
        const sb = getLedgerEntryStatus(b) === 'active' ? 1 : 0;
        if (sb !== sa) return sb - sa;
        const ra = isRealPnr(a.pnr) ? 1 : 0;
        const rb = isRealPnr(b.pnr) ? 1 : 0;
        if (rb !== ra) return rb - ra;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      const keeper = sorted[0];
      const extras = sorted.slice(1);
      // Fill any blank details on keeper from duplicates
      extras.forEach(d => {
        if (!keeper.name && d.name) keeper.name = d.name;
        if (!keeper.train && d.train) keeper.train = d.train;
        if (!isRealPnr(keeper.pnr) && isRealPnr(d.pnr)) keeper.pnr = d.pnr;
        if ((keeper.sellPrice === 'NA' || !keeper.sellPrice) && d.sellPrice && d.sellPrice !== 'NA') keeper.sellPrice = d.sellPrice;
        if (!parseMoneyValue(keeper.price) && parseMoneyValue(d.price)) keeper.price = d.price;
        toDeleteIds.add(d.ticketId);
      });
      keeper.updatedAt = new Date().toISOString();
      if (window.FirebaseManager && typeof window.FirebaseManager.queueUpsert === 'function') {
        window.FirebaseManager.queueUpsert('money_ledger', keeper.ticketId, keeper);
      }
    });

    moneyLedger = moneyLedger.filter(m => m && !toDeleteIds.has(m.ticketId));
    // Also archive any duplicate rows in tickets array if not the keeper
    tickets.forEach(t => {
      if (t && toDeleteIds.has(t.id)) {
        t.status = 'archived';
        t.archivedAt = new Date().toISOString();
        queueTicketCloudUpsert(t);
      }
    });
    toDeleteIds.forEach(id => {
      if (window.FirebaseManager && typeof window.FirebaseManager.queueDelete === 'function') {
        window.FirebaseManager.queueDelete('money_ledger', id);
      }
    });

    saveMoneyLedger();
    try { localStorage.setItem(STORAGE_KEYS.TICKETS_DATA, JSON.stringify(tickets)); } catch {}
    updateTicketBadgeCounts();
    renderTicketsTable();
    renderAnalyticsCharts();
    renderMoneyLogsList(activeLogSection, false);
    notify(`Cleaned ${extraCount} duplicate entr${extraCount === 1 ? 'y' : 'ies'}!`, 'success');
  }

  /* ── Tab 5: Ticket Tracker Logic ── */
  function saveTicketsToStorage(options = {}) {
    try {
      localStorage.setItem(STORAGE_KEYS.TICKETS_DATA, JSON.stringify(tickets));
    } catch (e) {}
    if (!options.skipLedgerSync) {
      if (options.changedTicket) {
        syncTicketToMoneyLedger(options.changedTicket, true, true);
      } else if (!options.skipFullLedgerSync) {
        syncAllTicketsToLedger();
      }
    }
    updateTicketBadgeCounts();
    renderAnalyticsCharts();
  }

  function isWaitlistCoach(coach) {
    const c = (coach || '').trim().toUpperCase();
    return c.includes('WL') || c.includes('RAC');
  }

  function refreshFilterDropdownOptions() {
    const nameSelect = document.getElementById('filterName');
    const routeSelect = document.getElementById('filterRoute');
    if (!nameSelect || !routeSelect) return;

    const currentName = filterState.name;
    const uniqueNames = [...new Set(tickets.map(t => (t.name || '').trim()).filter(Boolean))].sort();
    nameSelect.innerHTML = `<option value="all">All (${uniqueNames.length})</option>` +
      uniqueNames.map(n => `<option value="${escapeHtml(n.toLowerCase())}">${escapeHtml(n)}</option>`).join('');
    if ([...nameSelect.options].some(o => o.value === currentName)) {
      nameSelect.value = currentName;
    } else {
      filterState.name = 'all';
    }

    const currentRoute = filterState.route;
    const routePairs = [...new Set(tickets.map(t => `${(t.src || '').trim().toUpperCase()} → ${(t.dest || '').trim().toUpperCase()}`))].sort();
    const stations = [...new Set(tickets.flatMap(t => [(t.src || '').trim().toUpperCase(), (t.dest || '').trim().toUpperCase()]).filter(Boolean))].sort();

    let optionsHtml = `<option value="all">All Routes</option>`;
    if (routePairs.length) {
      optionsHtml += `<optgroup label="Routes">` +
        routePairs.map(r => `<option value="route:${escapeHtml(r.toLowerCase())}">${escapeHtml(r)}</option>`).join('') +
        `</optgroup>`;
    }
    if (stations.length) {
      optionsHtml += `<optgroup label="Stations">` +
        stations.map(s => `<option value="station:${escapeHtml(s.toLowerCase())}">Station: ${escapeHtml(s)}</option>`).join('') +
        `</optgroup>`;
    }
    routeSelect.innerHTML = optionsHtml;
    if ([...routeSelect.options].some(o => o.value === currentRoute)) {
      routeSelect.value = currentRoute;
    } else {
      filterState.route = 'all';
    }
  }

  function getFilteredAndSortedTickets() {
    const q = filterState.search.trim().toLowerCase();

    const filtered = tickets.filter(t => {
      if (ticketViewMode === 'active' && isArchivedTicket(t)) return false;
      if (ticketViewMode === 'archived' && !isArchivedTicket(t)) return false;
      const tTask = normalizeTask(t.task);
      if (q) {
        const humanSub = formatISOToHumanSublabel(t.date);
        const hay = [t.trNo, t.date, tTask, humanSub, t.src, t.dest, t.name, t.price, t.sellPrice, t.age, t.coach, t.seat, t.type, t.pnr, t.train, t.bookedBy]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (filterState.task !== 'all' && tTask !== filterState.task) return false;
      if (filterState.fromDate && t.date < filterState.fromDate) return false;
      if (filterState.toDate && t.date > filterState.toDate) return false;

      if (filterState.status === 'confirmed' && isWaitlistCoach(t.coach)) return false;
      if (filterState.status === 'waitlist' && !isWaitlistCoach(t.coach)) return false;

      if (filterState.name !== 'all' && (t.name || '').trim().toLowerCase() !== filterState.name) return false;

      if (filterState.route !== 'all') {
        const srcLow = (t.src || '').trim().toLowerCase();
        const destLow = (t.dest || '').trim().toLowerCase();
        const pair = `${srcLow} → ${destLow}`;
        if (filterState.route.startsWith('route:')) {
          if (pair !== filterState.route.replace('route:', '')) return false;
        } else if (filterState.route.startsWith('station:')) {
          const st = filterState.route.replace('station:', '');
          if (srcLow !== st && destLow !== st) return false;
        }
      }

      return true;
    });

    const numericCols = new Set(['price', 'sellPrice', 'age', 'seat', 'trNo']);
    const { key, dir } = sortState;
    const mult = dir === 'asc' ? 1 : -1;

    filtered.sort((a, b) => {
      if (key === 'date') {
        return (a.date || '').localeCompare(b.date || '') * mult;
      }
      if (numericCols.has(key)) {
        const na = (key === 'price' || key === 'sellPrice' ? parseMoneyValue(a[key]) : parseFloat(a[key])) || 0;
        const nb = (key === 'price' || key === 'sellPrice' ? parseMoneyValue(b[key]) : parseFloat(b[key])) || 0;
        return (na - nb) * mult;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), undefined, { sensitivity: 'base' }) * mult;
    });

    return filtered;
  }

  function renderTicketsTable() {
    refreshFilterDropdownOptions();
    const rows = getFilteredAndSortedTickets();
    const tbody = document.getElementById('ticketsTableBody');
    if (!tbody) return;

    const todayISO = getTodayISODate();
    const { active: activeCount, archived: archivedCount } = getTicketCounts();
    const modeTotal = ticketViewMode === 'archived' ? archivedCount : activeCount;
    const visEl = document.getElementById('visibleRowCount');
    const totEl = document.getElementById('totalRowCount');
    if (visEl) visEl.textContent = rows.length;
    if (totEl) totEl.textContent = modeTotal;
    updateTicketBadgeCounts();

    document.querySelectorAll('#tab-tickets th[data-sort]').forEach(th => {
      const col = th.getAttribute('data-sort');
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = col === sortState.key ? (sortState.dir === 'asc' ? '↑' : '↓') : '';
    });

    const sortSelect = document.getElementById('sortSelect');
    const comboVal = `${sortState.key}:${sortState.dir}`;
    if (sortSelect && [...sortSelect.options].some(o => o.value === comboVal)) {
      sortSelect.value = comboVal;
    }

    const colDisplayNames = {
      trNo: `Train No (${sortState.dir.toUpperCase()})`,
      date: sortState.dir === 'asc' ? 'Date (Earliest First)' : 'Date (Latest First)',
      task: `Task (${sortState.dir.toUpperCase()})`,
      src: `Src (${sortState.dir.toUpperCase()})`,
      dest: `Dest (${sortState.dir.toUpperCase()})`,
      name: `Name (${sortState.dir.toUpperCase()})`,
      price: `Price (${sortState.dir.toUpperCase()})`,
      sellPrice: `SellPrice (${sortState.dir.toUpperCase()})`,
      age: `Age (${sortState.dir.toUpperCase()})`,
      coach: `Coach (${sortState.dir.toUpperCase()})`,
      seat: `Seat (${sortState.dir.toUpperCase()})`,
      type: `Type (${sortState.dir.toUpperCase()})`,
      pnr: `PNR (${sortState.dir.toUpperCase()})`,
      train: `Train Name (${sortState.dir.toUpperCase()})`,
      bookedBy: `Login (${sortState.dir.toUpperCase()})`
    };
    const sortLbl = document.getElementById('currentSortLabel');
    if (sortLbl) sortLbl.textContent = colDisplayNames[sortState.key] || comboVal;

    if (rows.length === 0) {
      const emptyMsg = ticketViewMode === 'archived'
        ? 'No archived tickets yet. Deleting a ticket moves it here so Firebase &amp; Money history stay safe.'
        : (modeTotal === 0
            ? 'No active tickets yet. Tap <strong>+ Add Ticket</strong> or restore one from <strong>Archived</strong>.'
            : 'No tickets match your current filters. Tap <strong>Reset Filters</strong> or <strong>+ Add Ticket</strong>.');
      tbody.innerHTML = `
        <tr>
          <td colspan="16" style="padding:32px 16px;text-align:center;color:var(--text-muted);">
            ${emptyMsg}
          </td>
        </tr>`;
      return;
    }

    const middleCols = ['src', 'dest', 'name', 'price', 'sellPrice', 'age', 'coach', 'seat', 'type'];

    const renderEditableCell = (ticket, col) => {
      const val = ticket[col] ?? '';
      const isMono = ['price', 'sellPrice', 'seat', 'trNo', 'age'].includes(col);
      if (col === 'coach') {
        const wl = isWaitlistCoach(ticket.coach);
        const coachClass = wl ? 'tas-coach-wl' : 'tas-coach-cnf';
        return `
          <td>
            <span contenteditable="true" spellcheck="false" data-id="${escapeHtml(ticket.id)}" data-col="${col}"
              class="editable-cell tas-editable ${coachClass}" style="border-radius:6px;padding:3px 7px;">${escapeHtml(val)}</span>
          </td>`;
      }
      if (col === 'sellPrice') {
        const pNum = parseMoneyValue(ticket.price);
        const sNum = parseMoneyValue(val);
        let extraStyle = 'color:var(--text-muted);';
        if (!isNaN(pNum) && !isNaN(sNum)) {
          if (sNum > pNum) extraStyle = 'color:#34d399;font-weight:700;';
          else if (sNum < pNum) extraStyle = 'color:#f87171;font-weight:700;';
          else extraStyle = 'color:var(--text-primary);font-weight:600;';
        }
        return `
          <td>
            <div contenteditable="true" spellcheck="false" data-id="${escapeHtml(ticket.id)}" data-col="${col}"
              class="editable-cell tas-editable font-mono" style="${extraStyle}">${escapeHtml(val || 'NA')}</div>
          </td>`;
      }
      return `
        <td>
          <div contenteditable="true" spellcheck="false" data-id="${escapeHtml(ticket.id)}" data-col="${col}"
            class="editable-cell tas-editable ${isMono ? 'font-mono' : ''}">${escapeHtml(val)}</div>
        </td>`;
    };

    tbody.innerHTML = rows.map(ticket => {
      const isPast = ticket.date && ticket.date < todayISO;
      const taskVal = normalizeTask(ticket.task);
      const taskLetter = taskVal === 'others' ? 'O' : 'S';
      const taskTitle = taskVal === 'self' ? 'Self (tap to change)' : (taskVal === 'others' ? 'Others (tap to change)' : 'Sell (tap to change)');
      const bookedVal = (ticket.bookedBy && String(ticket.bookedBy).trim()) ? String(ticket.bookedBy).trim() : '9989';

      const trNoCell = renderEditableCell(ticket, 'trNo');

      const dateCell = `
        <td>
          <div style="display:flex;flex-direction:column;gap:2px;">
            <input type="date" value="${escapeHtml(ticket.date)}" data-id="${escapeHtml(ticket.id)}"
              class="row-date-input tas-date-input ${isPast ? 'past' : ''}" />
            <span style="font-size:10px;padding-left:2px;color:${isPast ? '#f87171' : 'var(--text-muted)'};">
              ${escapeHtml(formatISOToHumanSublabel(ticket.date))}${isPast ? ' • Past' : ''}
            </span>
          </div>
        </td>`;

      const taskCell = `
        <td style="text-align:center;">
          <button type="button" data-action="edit-task" data-id="${escapeHtml(ticket.id)}" data-task="${taskVal}"
            class="tas-task-badge tas-task-${taskVal}" title="${taskTitle}">${taskLetter}</button>
        </td>`;

      const middleCells = middleCols.map(col => renderEditableCell(ticket, col)).join('');

      const pnrCell = `
        <td>
          <div class="tas-pnr-box">
            <span contenteditable="true" spellcheck="false" data-id="${escapeHtml(ticket.id)}" data-col="pnr"
              class="editable-cell tas-editable font-mono" style="min-width:82px;padding:2px 4px;font-size:11px;">${escapeHtml(ticket.pnr || '')}</span>
            <button type="button" data-action="copy-pnr" data-id="${escapeHtml(ticket.id)}"
              class="tas-copy-btn" title="Copy PNR">📋</button>
          </div>
        </td>`;

      const trainNameCell = renderEditableCell(ticket, 'train');

      const bookedByCell = `
        <td>
          <button type="button" data-action="edit-booked-by" data-id="${escapeHtml(ticket.id)}" data-booked="${escapeHtml(bookedVal)}"
            class="tas-editable font-mono" style="background:var(--input-bg);border:1px solid var(--glass-border);border-radius:6px;padding:3px 7px;font-size:11px;cursor:pointer;"
            title="Login / Booked By (tap to change)">${escapeHtml(bookedVal)}</button>
        </td>`;

      return `
        <tr>
          ${trNoCell}
          ${dateCell}
          ${taskCell}
          ${middleCells}
          ${bookedByCell}
          ${trainNameCell}
          ${pnrCell}
          <td style="text-align:right;">
            <div class="row row-gap-xs" style="justify-content:flex-end;">
              ${ticketViewMode === 'archived' ? `
                <button type="button" data-action="restore-row" data-id="${escapeHtml(ticket.id)}"
                  class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;" title="Restore to Active Tickets">
                  ↩ Restore
                </button>
                <button type="button" data-action="delete-forever" data-id="${escapeHtml(ticket.id)}"
                  class="icon-btn" style="width:28px;height:28px;border-radius:8px;font-size:13px;" title="Delete forever from Tickets & Firebase">
                  🗑️
                </button>
              ` : `
                <button type="button" data-action="use-alert" data-id="${escapeHtml(ticket.id)}"
                  class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;" title="Use in Template Editor">
                  Use
                </button>
                <button type="button" data-action="delete-row" data-id="${escapeHtml(ticket.id)}"
                  class="icon-btn" style="width:28px;height:28px;border-radius:8px;font-size:13px;" title="Archive ticket (kept in Firebase & Money Logs)">
                  📦
                </button>
              `}
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  /* ── Tab 6: Money Analytics & SVG Pie Charts ── */
  function renderSvgPieChart(containerId, slices, centerTitle, centerSub, emptyMsg) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const validSlices = slices.filter(s => s.value > 0);
    const total = validSlices.reduce((sum, s) => sum + s.value, 0);

    if (total <= 0) {
      container.innerHTML = `
        <div style="position:relative;width:160px;height:160px;display:flex;align-items:center;justify-content:center;">
          <svg class="tas-pie-svg" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="18"></circle>
          </svg>
          <div style="position:absolute;text-align:center;">
            <p class="text-base font-black text-muted">₹0</p>
            <p class="text-xs text-muted">${escapeHtml(centerSub)}</p>
          </div>
        </div>
        <p class="text-xs text-muted text-center">${escapeHtml(emptyMsg)}</p>`;
      return;
    }

    const r = 38;
    const circumference = 2 * Math.PI * r;
    let cumulative = 0;

    const circlesHtml = validSlices.map(slice => {
      const pct = slice.value / total;
      const dashLen = pct * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += pct;
      return `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${slice.color}" stroke-width="18"
        stroke-dasharray="${dashLen} ${circumference}" stroke-dashoffset="${dashOffset}"></circle>`;
    }).join('');

    const legendHtml = validSlices.map(slice => {
      const pctText = ((slice.value / total) * 100).toFixed(1);
      return `
        <div class="tas-legend-item">
          <div class="row row-gap-sm" style="align-items:center;min-width:0;">
            <span class="tas-legend-dot" style="background:${slice.color};"></span>
            <span class="text-primary font-semibold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(slice.label)}</span>
          </div>
          <span class="font-mono font-bold text-primary" style="flex-shrink:0;">₹${Math.round(slice.value).toLocaleString('en-IN')} <span class="text-muted" style="font-weight:400;">(${pctText}%)</span></span>
        </div>`;
    }).join('');

    container.innerHTML = `
      <div style="position:relative;width:170px;height:170px;display:flex;align-items:center;justify-content:center;">
        <svg class="tas-pie-svg" viewBox="0 0 100 100">
          ${circlesHtml}
        </svg>
        <div style="position:absolute;text-align:center;pointer-events:none;">
          <p class="text-base font-black text-primary">${escapeHtml(centerTitle)}</p>
          <p class="text-xs text-muted">${escapeHtml(centerSub)}</p>
        </div>
      </div>
      <div class="tas-legend-list">${legendHtml}</div>`;
  }

  function refreshMoneyFilterControls() {
    const scopeBtns = document.querySelectorAll('[data-money-scope]');
    scopeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-money-scope') === moneyFilter.scope);
    });

    const yearSel = document.getElementById('moneyYearFilter');
    const years = getAvailableMoneyYears();
    if (yearSel) {
      yearSel.innerHTML = `<option value="all">All Years</option>` +
        years.map(y => `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`).join('');
      yearSel.value = years.includes(moneyFilter.year) ? moneyFilter.year : 'all';
    }
    if (moneyFilter.year !== 'all' && !years.includes(moneyFilter.year)) moneyFilter.year = 'all';

    const monthSel = document.getElementById('moneyMonthFilter');
    const modalMonthSel = document.getElementById('moneyLogsMonthFilter');
    const months = getAvailableMoneyMonths();
    const monthOptions = `<option value="all">All Months</option>` +
      months.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(formatMonthLabel(m))}</option>`).join('');
    [monthSel, modalMonthSel].forEach(sel => {
      if (!sel) return;
      sel.innerHTML = monthOptions;
      sel.value = months.includes(moneyFilter.month) ? moneyFilter.month : 'all';
    });
    if (moneyFilter.month !== 'all' && !months.includes(moneyFilter.month)) moneyFilter.month = 'all';

    const taskSel = document.getElementById('moneyTaskFilter');
    if (taskSel) taskSel.value = moneyFilter.task;

    // Count active vs archived spent logs for clear scope labels
    let activeSpentCount = 0;
    let archivedSpentCount = 0;
    moneyLedger.forEach(t => {
      if (!t || typeof t !== 'object' || t.hideSpent) return;
      const p = parseMoneyValue(t.price);
      if (isNaN(p) || p <= 0) return;
      if (getLedgerEntryStatus(t) === 'active') activeSpentCount++;
      else archivedSpentCount++;
    });
    const scopeHint = document.getElementById('money-scope-summary');
    if (scopeHint) {
      scopeHint.textContent = `${activeSpentCount} active • ${archivedSpentCount} archived`;
    }
    document.querySelectorAll('[data-money-scope="all"]').forEach(el => { el.textContent = `All-Time (${activeSpentCount + archivedSpentCount})`; });
    document.querySelectorAll('[data-money-scope="active"]').forEach(el => { el.textContent = `Active (${activeSpentCount})`; });
    document.querySelectorAll('[data-money-scope="archived"]').forEach(el => { el.textContent = `Archived (${archivedSpentCount})`; });

    const dupBtn = document.getElementById('btnCleanMoneyDuplicates');
    if (dupBtn) {
      const dupGroups = findDuplicateGroupsInLedger();
      const dupCount = dupGroups.reduce((s, g) => s + (g.items.length - 1), 0);
      if (dupCount > 0) {
        dupBtn.textContent = `🧹 Clean Dupes (${dupCount})`;
        dupBtn.classList.remove('hidden');
      } else {
        dupBtn.classList.add('hidden');
      }
    }
  }

  function renderAnalyticsCharts() {
    refreshMoneyFilterControls();

    let spentSell = 0, spentSelf = 0, spentOthers = 0;
    let countSell = 0, countSelf = 0, countOthers = 0;
    const profitItems = [];
    const wastedItems = [];

    moneyLedger.forEach(t => {
      if (!matchesMoneyFilter(t)) return;
      const price = parseMoneyValue(t.price);
      const sellPrice = parseMoneyValue(t.sellPrice);
      const taskVal = normalizeTask(t.task);

      if (!t.hideSpent && !isNaN(price) && price > 0) {
        if (taskVal === 'sell') { spentSell += price; countSell++; }
        else if (taskVal === 'self') { spentSelf += price; countSelf++; }
        else { spentOthers += price; countOthers++; }
      }

      if (!isNaN(price) && !isNaN(sellPrice)) {
        const label = `${t.trNo || t.train || 'Ticket'} (${t.src || ''}→${t.dest || ''})`;
        if (!t.hideEarned && sellPrice > price) {
          profitItems.push({ label, value: sellPrice - price });
        } else if (!t.hideWasted && sellPrice < price) {
          wastedItems.push({ label, value: price - sellPrice });
        }
      }
    });

    const totalSpent = spentSell + spentSelf + spentOthers;
    const totalProfit = profitItems.reduce((s, x) => s + x.value, 0);
    const totalWasted = wastedItems.reduce((s, x) => s + x.value, 0);
    const netPL = totalProfit - totalWasted;

    const kpiSpent = document.getElementById('kpi-total-spent');
    const kpiProfit = document.getElementById('kpi-total-profit');
    const kpiWasted = document.getElementById('kpi-total-wasted');
    const kpiNet = document.getElementById('kpi-net-pl');

    if (kpiSpent) kpiSpent.textContent = `₹${Math.round(totalSpent).toLocaleString('en-IN')}`;
    if (kpiProfit) kpiProfit.textContent = `+₹${Math.round(totalProfit).toLocaleString('en-IN')}`;
    if (kpiWasted) kpiWasted.textContent = `-₹${Math.round(totalWasted).toLocaleString('en-IN')}`;
    if (kpiNet) {
      kpiNet.textContent = `${netPL >= 0 ? '+' : '-'}₹${Math.abs(Math.round(netPL)).toLocaleString('en-IN')}`;
      kpiNet.style.color = netPL >= 0 ? '#34d399' : '#f87171';
    }

    // 1. Money Spent Pie Chart (Sell / Self / Others)
    renderSvgPieChart(
      'chart-spent-container',
      [
        { label: `Sell (${countSell})`, value: spentSell, color: '#ef4444' },
        { label: `Self (${countSelf})`, value: spentSelf, color: '#10b981' },
        { label: `Others (${countOthers})`, value: spentOthers, color: '#f97316' }
      ],
      `₹${Math.round(totalSpent).toLocaleString('en-IN')}`,
      'Total Spent',
      'Add tickets with Price to see Money Spent breakdown.'
    );

    // 2. Money Earned Pie Chart (Accumulated Profits where SellPrice > Price)
    const profitColors = ['#10b981', '#34d399', '#059669', '#6ee7b7', '#22c55e', '#14b8a6'];
    const profitSlices = profitItems.map((item, i) => ({
      ...item,
      color: profitColors[i % profitColors.length]
    }));
    renderSvgPieChart(
      'chart-earned-container',
      profitSlices,
      `+₹${Math.round(totalProfit).toLocaleString('en-IN')}`,
      `${profitItems.length} Profitable`,
      'No profits yet (set SellPrice > Price on sold tickets).'
    );

    // 3. Money Got Wasted Pie Chart (Accumulated Losses where SellPrice < Price)
    const wasteColors = ['#ef4444', '#f87171', '#dc2626', '#fb923c', '#f97316', '#e11d48'];
    const wasteSlices = wastedItems.map((item, i) => ({
      ...item,
      color: wasteColors[i % wasteColors.length]
    }));
    renderSvgPieChart(
      'chart-wasted-container',
      wasteSlices,
      `-₹${Math.round(totalWasted).toLocaleString('en-IN')}`,
      `${wastedItems.length} Loss(es)`,
      'Zero wasted money (no tickets with SellPrice < Price).'
    );
  }

  function renderMoneyLogsList(section, resetScroll = false) {
    activeLogSection = section;
    refreshMoneyFilterControls();
    const titleEl = document.getElementById('money-logs-title');
    const subEl = document.getElementById('money-logs-subtitle');
    const listEl = document.getElementById('money-logs-list');
    if (!listEl) return;

    const titles = {
      spent: '💳 Money Spent Logs',
      earned: '📈 Money Earned Logs (Profit)',
      wasted: '📉 Money Wasted Logs (Loss)'
    };
    const scopeLabel = moneyFilter.scope === 'active'
      ? 'Active tickets only'
      : (moneyFilter.scope === 'archived' ? 'Archived tickets only' : 'All-Time (Active + Archived)');
    if (titleEl) titleEl.textContent = titles[section] || '📋 Money Logs';

    const filtered = moneyLedger.filter(t => {
      if (!matchesMoneyFilter(t)) return false;
      const price = parseMoneyValue(t.price);
      const sellPrice = parseMoneyValue(t.sellPrice);
      if (section === 'spent') return !t.hideSpent && !isNaN(price) && price > 0;
      if (section === 'earned') return !t.hideEarned && !isNaN(price) && !isNaN(sellPrice) && sellPrice > price;
      if (section === 'wasted') return !t.hideWasted && !isNaN(price) && !isNaN(sellPrice) && sellPrice < price;
      return false;
    }).sort((a, b) => {
      const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });

    const sectionTotal = filtered.reduce((sum, t) => {
      const price = parseMoneyValue(t.price) || 0;
      const sellPrice = parseMoneyValue(t.sellPrice) || 0;
      if (section === 'spent') return sum + price;
      if (section === 'earned') return sum + (sellPrice - price);
      return sum + (price - sellPrice);
    }, 0);
    if (subEl) {
      const prefix = section === 'earned' ? '+₹' : (section === 'wasted' ? '-₹' : '₹');
      const yearTag = moneyFilter.year !== 'all' ? ` • ${moneyFilter.year}` : '';
      const monthTag = moneyFilter.month !== 'all' ? ` • ${formatMonthLabel(moneyFilter.month)}` : '';
      subEl.textContent = `${filtered.length} entr${filtered.length === 1 ? 'y' : 'ies'} • ${prefix}${Math.round(sectionTotal).toLocaleString('en-IN')} • ${scopeLabel}${yearTag}${monthTag}`;
    }

    if (filtered.length === 0) {
      listEl.innerHTML = `<p class="text-sm text-muted text-center" style="padding:24px 8px;">No logs match this filter.</p>`;
      if (resetScroll) listEl.scrollTop = 0;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const price = parseMoneyValue(t.price) || 0;
      const sellPrice = parseMoneyValue(t.sellPrice);
      const taskVal = normalizeTask(t.task);
      const taskLabel = taskVal.toUpperCase();
      const taskColor = taskVal === 'sell' ? '#f87171' : (taskVal === 'self' ? '#34d399' : '#fb923c');
      const entryStatus = getLedgerEntryStatus(t);
      const statusBadge = entryStatus === 'active'
        ? `<span class="tas-log-status tas-log-active">ACTIVE</span>`
        : `<span class="tas-log-status tas-log-archived">ARCHIVED</span>`;
      const pnrTag = isRealPnr(t.pnr) ? ` • PNR ${escapeHtml(t.pnr)}` : '';

      let amtHtml = '';
      if (section === 'spent') {
        amtHtml = `<span class="font-mono font-bold text-primary">₹${Math.round(price).toLocaleString('en-IN')}</span>`;
      } else if (section === 'earned') {
        const profit = sellPrice - price;
        amtHtml = `<span class="font-mono font-bold" style="color:#34d399;">+₹${Math.round(profit).toLocaleString('en-IN')}</span><span class="text-xs text-muted font-mono"> (₹${Math.round(price)}→₹${Math.round(sellPrice)})</span>`;
      } else {
        const loss = price - sellPrice;
        amtHtml = `<span class="font-mono font-bold" style="color:#f87171;">-₹${Math.round(loss).toLocaleString('en-IN')}</span><span class="text-xs text-muted font-mono"> (₹${Math.round(price)}→₹${Math.round(sellPrice)})</span>`;
      }

      return `
        <div class="tas-money-log-item">
          <div class="row row-between" style="gap:10px;align-items:center;">
            <div style="min-width:0;flex:1;">
              <div class="row row-gap-xs" style="align-items:center;flex-wrap:wrap;">
                <span class="font-mono text-xs font-bold text-accent">${escapeHtml(t.trNo || '—')}</span>
                <span class="text-xs font-bold text-primary">${escapeHtml((t.src || '').toUpperCase())} → ${escapeHtml((t.dest || '').toUpperCase())}</span>
                <span class="text-xs font-bold" style="color:${taskColor};">• ${taskLabel}</span>
                ${statusBadge}
              </div>
              <p class="text-xs text-muted mt-1" style="overflow-wrap:anywhere;">
                ${escapeHtml(t.date || '')}${t.name ? ` • ${escapeHtml(t.name)}` : ''}${t.train ? ` • ${escapeHtml(t.train)}` : ''}${pnrTag}
              </p>
              <div class="mt-1">${amtHtml}</div>
            </div>
            <div class="row row-gap-xs" style="flex-shrink:0;">
              ${entryStatus === 'archived' && !t.moneyOnlyArchive ? `
                <button type="button" data-action="restore-money-log" data-id="${escapeHtml(t.ticketId)}"
                  class="icon-btn" style="width:30px;height:30px;border-radius:8px;font-size:13px;flex-shrink:0;" title="Restore to Active Tickets" aria-label="Restore to Active Tickets">
                  ↩
                </button>
              ` : ''}
              <button type="button" data-action="delete-money-log" data-id="${escapeHtml(t.ticketId)}" data-section="${section}"
                class="icon-btn" style="width:30px;height:30px;border-radius:8px;font-size:13px;flex-shrink:0;" title="Hide from ${section} logs" aria-label="Hide from ${section} logs">
                🗑️
              </button>
            </div>
          </div>
        </div>`;
    }).join('');
    if (resetScroll) listEl.scrollTop = 0;
  }

  function openMoneyLogsModal(section) {
    renderMoneyLogsList(section, true);
    if (typeof window.UI !== 'undefined' && typeof window.UI.openModal === 'function') {
      window.UI.openModal('money-logs-modal');
    } else {
      document.getElementById('money-logs-modal')?.classList.add('open');
    }
  }

  function deleteMoneyLogEntry(ticketId, section) {
    const entry = moneyLedger.find(m => m && m.ticketId === ticketId);
    if (!entry) return;
    if (section === 'spent') entry.hideSpent = true;
    if (section === 'earned') entry.hideEarned = true;
    if (section === 'wasted') entry.hideWasted = true;
    entry.updatedAt = new Date().toISOString();

    const stillInTickets = tickets.some(t => t.id === ticketId);
    if (!stillInTickets && entry.hideSpent && entry.hideEarned && entry.hideWasted) {
      moneyLedger = moneyLedger.filter(m => m && m.ticketId !== ticketId);
      if (window.FirebaseManager && typeof window.FirebaseManager.queueDelete === 'function') {
        window.FirebaseManager.queueDelete('money_ledger', ticketId);
      }
    } else if (window.FirebaseManager && typeof window.FirebaseManager.queueUpsert === 'function') {
      window.FirebaseManager.queueUpsert('money_ledger', ticketId, entry);
    }
    saveMoneyLedger();
    renderAnalyticsCharts();
    renderMoneyLogsList(section);
    notify(`Removed log from ${section} section`, 'success');
  }

  function useTicketInGenerator(ticketId) {
    const t = tickets.find(item => item.id === ticketId);
    if (!t) return;

    const parsedDate = parseISODateLocal(t.date);
    const dayTitle = parsedDate ? UPPER_DAY_NAMES[parsedDate.getDay()] : 'SLEEPER';

    const srcCode = (t.src || '').trim().toUpperCase();
    const destCode = (t.dest || '').trim().toUpperCase();
    const srcFull = STATION_NAMES[srcCode.toLowerCase()] || (t.src || '').trim();
    const destFull = STATION_NAMES[destCode.toLowerCase()] || (t.dest || '').trim();

    const trainKey = (t.train || '').trim().toLowerCase();
    const expandedTrain = TRAIN_FULL_NAMES[trainKey] || `${(t.train || '').trim()} Express`;

    const wl = isWaitlistCoach(t.coach);
    const berthDesc = BERTH_TYPE_LABELS[(t.type || '').trim().toLowerCase()];
    const seatFormatted = wl
      ? `${(t.coach || '').toUpperCase()} #${t.seat} (Waitlist)⏳`
      : `SL(${(t.coach || '').toUpperCase()} - ${t.seat}${berthDesc ? ` ${berthDesc}` : ''})✅️`;

    genState.line1 = `🚨${dayTitle} SLEEPER TICKET ALERT🚨`;
    genState.train = `${expandedTrain} (${srcCode}➡️${destCode})`;
    genState.trainNumber = t.trNo || 'N/A';
    genState.date = formatISOToLongDate(t.date);
    genState.route = `${srcFull} to ${destFull}`;
    genState.passenger = `Male, Age ${t.age || '22'} 👨‍✈️`;
    genState.seat = seatFormatted;
    genState.price = `${t.price}(Normal Tckt price)`;

    syncGeneratorInputsFromState();
    updateGeneratorPreview();
    if (typeof window.switchTab === 'function') window.switchTab('template');
    notify(`Loaded ${t.train} (${formatISOToLongDate(t.date)}) into Template!`, 'success');
  }

  function bindEvents() {
    // Template Generator Inputs
    const genMap = [
      ['genLine1', 'line1'],
      ['genLine2', 'line2'],
      ['genTrain', 'train'],
      ['genTrainNumber', 'trainNumber'],
      ['genDate', 'date'],
      ['genTime', 'time'],
      ['genRoute', 'route'],
      ['genPassenger', 'passenger'],
      ['genSeat', 'seat'],
      ['genPrice', 'price'],
      ['genWhatsapp', 'whatsapp'],
      ['genDisclaimerTitle', 'disclaimerTitle']
    ];
    genMap.forEach(([elId, key]) => {
      document.getElementById(elId)?.addEventListener('input', (e) => {
        genState[key] = e.target.value;
        updateGeneratorPreview();
      });
    });

    document.getElementById('genDatePicker')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      const formatted = formatISOToLongDate(e.target.value);
      genState.date = formatted;
      const dateInput = document.getElementById('genDate');
      if (dateInput) dateInput.value = formatted;
      updateGeneratorPreview();
      notify(`Date set to ${formatted}`, 'success');
    });

    document.querySelectorAll('#tab-template [data-emoji-target]').forEach(group => {
      const targetEl = document.getElementById(group.getAttribute('data-emoji-target'));
      if (!targetEl) return;
      group.querySelectorAll('.tas-emoji-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          const emoji = chip.getAttribute('data-emoji');
          const start = targetEl.selectionStart ?? targetEl.value.length;
          const end = targetEl.selectionEnd ?? targetEl.value.length;
          targetEl.value = targetEl.value.slice(0, start) + emoji + targetEl.value.slice(end);
          targetEl.focus();
          targetEl.setSelectionRange(start + emoji.length, start + emoji.length);
          targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
    });

    document.getElementById('btnGenAddBullet')?.addEventListener('click', () => {
      genState.bullets.push('New disclaimer condition here.');
      renderGeneratorBullets();
      updateGeneratorPreview();
    });

    const btnBubble = document.getElementById('btnPreviewBubble');
    const btnRaw = document.getElementById('btnPreviewRaw');
    const wrapBubble = document.getElementById('previewBubbleWrapper');
    const wrapRaw = document.getElementById('previewRawWrapper');

    btnBubble?.addEventListener('click', () => {
      wrapBubble?.classList.remove('hidden');
      wrapRaw?.classList.add('hidden');
      btnBubble.classList.add('selected');
      btnRaw?.classList.remove('selected');
    });

    btnRaw?.addEventListener('click', () => {
      wrapBubble?.classList.add('hidden');
      wrapRaw?.classList.remove('hidden');
      btnRaw.classList.add('selected');
      btnBubble?.classList.remove('selected');
    });

    document.getElementById('btnSaveDraft')?.addEventListener('click', () => {
      try {
        const draftPayload = { ...genState, updatedAt: new Date().toISOString() };
        localStorage.setItem(STORAGE_KEYS.GENERATOR_DRAFT, JSON.stringify(draftPayload));
        if (window.FirebaseManager && typeof window.FirebaseManager.syncSingleDocLocal === 'function') {
          window.FirebaseManager.syncSingleDocLocal('generator_draft', draftPayload, false, 300);
        }
        notify('Draft saved locally & queued for cloud!', 'success');
      } catch (e) {
        notify('Could not save draft', 'warning');
      }
    });

    document.getElementById('btnLoadDraft')?.addEventListener('click', () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.GENERATOR_DRAFT);
        if (!saved) {
          notify('No saved draft found', 'warning');
          return;
        }
        genState = { ...structuredClone(DEFAULT_GENERATOR_STATE), ...JSON.parse(saved) };
        syncGeneratorInputsFromState();
        updateGeneratorPreview();
        notify('Loaded saved draft!', 'success');
      } catch (e) {
        notify('Error loading draft', 'warning');
      }
    });

    document.getElementById('btnResetGen')?.addEventListener('click', () => {
      genState = structuredClone(DEFAULT_GENERATOR_STATE);
      syncGeneratorInputsFromState();
      updateGeneratorPreview();
      notify('Reset to default alert template', 'success');
    });

    document.getElementById('btnCopyFormatted')?.addEventListener('click', () => {
      copyTextToClipboard(buildFormattedAlertText(genState));
    });

    document.getElementById('btnShareWhatsApp')?.addEventListener('click', () => {
      const text = buildFormattedAlertText(genState);
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    });

    // Ticket Tracker Controls
    const addForm = document.getElementById('quickAddTicketForm');
    const addDateInput = document.getElementById('addTicketDateInput');
    if (addDateInput) addDateInput.value = getTodayISODate();

    const pnrAddInput = document.getElementById('addTicketPnrInput');
    const taskAddSelect = document.getElementById('addTicketTaskSelect');
    const priceAddInput = document.getElementById('addTicketPriceInput');
    const sellPriceAddInput = document.getElementById('addTicketSellPriceInput');
    const bookedBySelect = document.getElementById('addTicketBookedBySelect');
    const bookedByCustomGroup = document.getElementById('addTicketBookedByCustomGroup');
    const bookedByCustomInput = document.getElementById('addTicketBookedByCustom');

    const syncAddSellPriceDefault = () => {
      if (!taskAddSelect || !sellPriceAddInput) return;
      const tVal = normalizeTask(taskAddSelect.value);
      if (tVal === 'sell') {
        sellPriceAddInput.value = (priceAddInput?.value || '').trim() || 'NA';
      } else {
        sellPriceAddInput.value = 'NA';
      }
    };

    taskAddSelect?.addEventListener('change', syncAddSellPriceDefault);
    priceAddInput?.addEventListener('input', () => {
      if (taskAddSelect && normalizeTask(taskAddSelect.value) === 'sell' && sellPriceAddInput) {
        sellPriceAddInput.value = priceAddInput.value.trim() || 'NA';
      }
    });

    document.getElementById('btnToggleAddForm')?.addEventListener('click', () => {
      addForm?.classList.toggle('hidden');
      if (addForm && !addForm.classList.contains('hidden')) {
        if (addDateInput && !addDateInput.value) addDateInput.value = getTodayISODate();
        document.getElementById('addTicketPnrStatus')?.classList.add('hidden');
        (pnrAddInput || addDateInput)?.focus();
      }
    });

    document.getElementById('btnCancelAddForm')?.addEventListener('click', () => {
      addForm?.classList.add('hidden');
    });

    document.getElementById('btnFetchTicketPnr')?.addEventListener('click', () => {
      fetchAndPrefillTicketFromPNR(pnrAddInput?.value);
    });

    pnrAddInput?.addEventListener('input', () => {
      const val = pnrAddInput.value.trim();
      if (val.length === 10 && /^\d{10}$/.test(val)) {
        fetchAndPrefillTicketFromPNR(val);
      }
    });

    bookedBySelect?.addEventListener('change', () => {
      if (bookedBySelect.value === '__custom__') {
        bookedByCustomGroup?.classList.remove('hidden');
        if (bookedByCustomInput) {
          bookedByCustomInput.required = true;
          bookedByCustomInput.focus();
        }
      } else {
        bookedByCustomGroup?.classList.add('hidden');
        if (bookedByCustomInput) {
          bookedByCustomInput.required = false;
          bookedByCustomInput.value = '';
        }
      }
    });

    addForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(addForm);
      const selBooked = (fd.get('bookedBySelect') || '9989').toString().trim();
      const customBooked = (fd.get('bookedByCustom') || '').toString().trim();
      const bookedByVal = (selBooked === '__custom__' ? customBooked : selBooked) || '9989';

      const taskVal = normalizeTask(fd.get('task'));
      const priceVal = (fd.get('price') || '').toString().trim();
      const rawSell = (fd.get('sellPrice') || '').toString().trim();
      const sellPriceVal = rawSell && rawSell.toUpperCase() !== 'NA'
        ? rawSell
        : (taskVal === 'sell' ? (priceVal || 'NA') : 'NA');

      const newTicket = {
        id: 't_' + Date.now(),
        trNo: (fd.get('trNo') || '').toString().trim(),
        date: (fd.get('date') || getTodayISODate()).toString().trim(),
        task: taskVal,
        src: (fd.get('src') || '').toString().trim(),
        dest: (fd.get('dest') || '').toString().trim(),
        name: (fd.get('name') || '').toString().trim(),
        price: priceVal,
        sellPrice: sellPriceVal,
        age: (fd.get('age') || '').toString().trim(),
        coach: (fd.get('coach') || '').toString().trim(),
        seat: (fd.get('seat') || '').toString().trim(),
        type: (fd.get('type') || '-').toString().trim() || '-',
        pnr: (fd.get('pnr') || '').toString().trim(),
        train: (fd.get('train') || '').toString().trim(),
        bookedBy: bookedByVal,
        status: 'active',
        updatedAt: new Date().toISOString()
      };

      // Deduplicate by real 10-digit PNR to prevent double-counting in Money Logs
      let savedTicket = newTicket;
      let toastMsg = `Added ticket (${newTicket.date} • ${newTicket.trNo || newTicket.train})`;
      if (isRealPnr(newTicket.pnr)) {
        const dup = tickets.find(t => t && isRealPnr(t.pnr) && String(t.pnr).trim() === newTicket.pnr);
        if (dup) {
          const wasArchived = isArchivedTicket(dup);
          Object.assign(dup, newTicket, { id: dup.id, status: 'active' });
          delete dup.archivedAt;
          savedTicket = dup;
          toastMsg = wasArchived
            ? `Restored & updated PNR ${newTicket.pnr} (no duplicate!)`
            : `Updated existing PNR ${newTicket.pnr} (no duplicate!)`;
        } else {
          tickets.unshift(newTicket);
        }
      } else {
        tickets.unshift(newTicket);
      }

      ticketViewMode = 'active';
      queueTicketCloudUpsert(savedTicket);
      saveTicketsToStorage({ changedTicket: savedTicket });
      renderTicketsTable();
      addForm.reset();
      if (addDateInput) addDateInput.value = getTodayISODate();
      if (sellPriceAddInput) sellPriceAddInput.value = 'NA';
      bookedByCustomGroup?.classList.add('hidden');
      document.getElementById('addTicketPnrStatus')?.classList.add('hidden');
      addForm.classList.add('hidden');
      notify(toastMsg, 'success');
    });

    const tbody = document.getElementById('ticketsTableBody');
    tbody?.addEventListener('change', (e) => {
      const bookedSelect = e.target.closest('.tas-booked-select');
      if (bookedSelect) {
        const id = bookedSelect.getAttribute('data-id');
        if (bookedSelect.value === '__custom__') {
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'tas-booked-custom-input font-mono';
          inp.placeholder = 'Enter name';
          inp.style.width = '92px';
          inp.setAttribute('data-id', id);
          bookedSelect.replaceWith(inp);
          inp.focus();
          return;
        }
        const ticket = tickets.find(t => t.id === id);
        if (ticket) {
          ticket.bookedBy = bookedSelect.value;
          queueTicketCloudUpsert(ticket);
          saveTicketsToStorage({ changedTicket: ticket });
          renderTicketsTable();
          notify(`Login updated to ${bookedSelect.value}`, 'success');
        }
        return;
      }

      const taskSelect = e.target.closest('.tas-task-select');
      if (taskSelect) {
        const id = taskSelect.getAttribute('data-id');
        const newTask = normalizeTask(taskSelect.value);
        const ticket = tickets.find(t => t.id === id);
        if (ticket) {
          ticket.task = newTask;
          if (newTask === 'sell') {
            if (!ticket.sellPrice || ticket.sellPrice === 'NA') {
              ticket.sellPrice = ticket.price || 'NA';
            }
          } else {
            ticket.sellPrice = 'NA';
          }
          queueTicketCloudUpsert(ticket);
          saveTicketsToStorage({ changedTicket: ticket });
          renderTicketsTable();
          notify(`Task updated to ${newTask.toUpperCase()}`, 'success');
        }
        return;
      }

      const dateInput = e.target.closest('.row-date-input');
      if (!dateInput) return;
      const id = dateInput.getAttribute('data-id');
      const newIso = dateInput.value;
      if (!newIso) return;
      const ticket = tickets.find(t => t.id === id);
      if (ticket && ticket.date !== newIso) {
        ticket.date = newIso;
        queueTicketCloudUpsert(ticket);
        saveTicketsToStorage({ changedTicket: ticket });
        renderTicketsTable();
        notify(`Updated date to ${formatISOToHumanSublabel(newIso)}`, 'success');
      }
    });

    tbody?.addEventListener('focusout', (e) => {
      const bookedInp = e.target.closest('.tas-booked-custom-input');
      if (bookedInp) {
        const id = bookedInp.getAttribute('data-id');
        const val = bookedInp.value.trim();
        const ticket = tickets.find(t => t.id === id);
        if (ticket && val) {
          ticket.bookedBy = val;
          queueTicketCloudUpsert(ticket);
          saveTicketsToStorage({ changedTicket: ticket });
          notify(`Login updated to ${val}`, 'success');
        }
        renderTicketsTable();
        return;
      }
      if (e.target.closest('.tas-task-select') || e.target.closest('.tas-booked-select')) {
        return;
      }
      const cell = e.target.closest('.editable-cell');
      if (!cell) return;
      const id = cell.getAttribute('data-id');
      const col = cell.getAttribute('data-col');
      const newVal = cell.textContent.trim();
      const ticket = tickets.find(t => t.id === id);
      if (ticket && ticket[col] !== newVal) {
        ticket[col] = newVal;
        queueTicketCloudUpsert(ticket);
        saveTicketsToStorage({ changedTicket: ticket });
        if (['coach', 'name', 'src', 'dest', 'price', 'sellPrice'].includes(col)) {
          renderTicketsTable();
        }
        notify('Saved edit', 'success');
      }
    });

    tbody?.addEventListener('keydown', (e) => {
      const bookedInp = e.target.closest('.tas-booked-custom-input');
      if (bookedInp && e.key === 'Enter') {
        e.preventDefault();
        bookedInp.blur();
        return;
      }
      const cell = e.target.closest('.editable-cell');
      if (!cell) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        cell.blur();
      }
    });

    tbody?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      if (action === 'edit-task') {
        const curTask = normalizeTask(btn.getAttribute('data-task'));
        const sel = document.createElement('select');
        sel.className = 'tas-task-select';
        sel.setAttribute('data-id', id);
        sel.innerHTML = `
          <option value="self" ${curTask === 'self' ? 'selected' : ''}>Self</option>
          <option value="sell" ${curTask === 'sell' ? 'selected' : ''}>Sell</option>
          <option value="others" ${curTask === 'others' ? 'selected' : ''}>Others</option>
        `;
        btn.replaceWith(sel);
        sel.focus();
      } else if (action === 'edit-booked-by') {
        const curVal = btn.getAttribute('data-booked') || '9989';
        const isPreset = curVal === '9989' || curVal === '8185';
        const sel = document.createElement('select');
        sel.className = 'tas-booked-select font-mono';
        sel.setAttribute('data-id', id);
        sel.innerHTML = `
          <option value="9989" ${curVal === '9989' ? 'selected' : ''}>9989</option>
          <option value="8185" ${curVal === '8185' ? 'selected' : ''}>8185</option>
          ${!isPreset ? `<option value="${escapeHtml(curVal)}" selected>${escapeHtml(curVal)}</option>` : ''}
          <option value="__custom__">Enter Name...</option>
        `;
        btn.replaceWith(sel);
        sel.focus();
      } else if (action === 'copy-pnr') {
        const ticket = tickets.find(t => t.id === id);
        const pnrVal = (ticket?.pnr || '').trim();
        if (!pnrVal) {
          notify('PNR is empty — tap the cell to enter one', 'warning');
          return;
        }
        copyTextToClipboard(pnrVal);
      } else if (action === 'use-alert') {
        useTicketInGenerator(id);
      } else if (action === 'delete-row') {
        if (archiveTicket(id)) {
          const archivedObj = tickets.find(t => t.id === id);
          saveTicketsToStorage({ changedTicket: archivedObj });
          renderTicketsTable();
          notify('Moved to Archived (kept in Firebase & Money Logs)', 'success');
        }
      } else if (action === 'restore-row') {
        restoreTicketFromArchiveOrLedger(id);
      } else if (action === 'delete-forever') {
        if (typeof window.confirm === 'function' && !window.confirm('Permanently delete this ticket from Active/Archived Tickets and Firebase?\n\n(Its Money Log will remain unless hidden in Money tab.)')) {
          return;
        }
        tickets = tickets.filter(t => t.id !== id);
        queueTicketCloudDelete(id);
        saveTicketsToStorage({ skipLedgerSync: true });
        renderTicketsTable();
        notify('Permanently deleted from Tickets & Firebase', 'success');
      }
    });

    document.querySelectorAll('#tab-tickets th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (sortState.key === key) {
          sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
        } else {
          sortState.key = key;
          sortState.dir = 'asc';
        }
        renderTicketsTable();
      });
    });

    document.getElementById('sortSelect')?.addEventListener('change', (e) => {
      const [key, dir] = e.target.value.split(':');
      sortState = { key, dir };
      renderTicketsTable();
    });

    document.getElementById('filterSearch')?.addEventListener('input', (e) => {
      filterState.search = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterTask')?.addEventListener('change', (e) => {
      filterState.task = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterFromDate')?.addEventListener('change', (e) => {
      filterState.fromDate = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterToDate')?.addEventListener('change', (e) => {
      filterState.toDate = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterStatus')?.addEventListener('change', (e) => {
      filterState.status = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterName')?.addEventListener('change', (e) => {
      filterState.name = e.target.value;
      renderTicketsTable();
    });
    document.getElementById('filterRoute')?.addEventListener('change', (e) => {
      filterState.route = e.target.value;
      renderTicketsTable();
    });

    document.getElementById('btnClearFilters')?.addEventListener('click', () => {
      filterState = { search: '', task: 'all', fromDate: '', toDate: '', status: 'all', name: 'all', route: 'all' };
      ['filterSearch', 'filterFromDate', 'filterToDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      ['filterTask', 'filterStatus', 'filterName', 'filterRoute'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = 'all';
      });
      renderTicketsTable();
      notify('All filters reset', 'success');
    });

    document.getElementById('btnTicketsViewActive')?.addEventListener('click', () => {
      ticketViewMode = 'active';
      renderTicketsTable();
    });
    document.getElementById('btnTicketsViewArchived')?.addEventListener('click', () => {
      ticketViewMode = 'archived';
      renderTicketsTable();
    });

    document.getElementById('btnDeleteBeforeDate')?.addEventListener('click', () => {
      const cutoffISO = document.getElementById('cutoffDateInput')?.value;
      if (!cutoffISO) {
        notify('Select a cutoff date first', 'warning');
        return;
      }
      const targets = tickets.filter(t => !isArchivedTicket(t) && (t.date || '') < cutoffISO);
      targets.forEach(t => {
        archiveTicket(t.id);
        syncTicketToMoneyLedger(t, false, true);
      });
      saveMoneyLedger();
      saveTicketsToStorage({ skipLedgerSync: true });
      renderTicketsTable();
      notify(targets.length > 0 ? `Archived ${targets.length} ticket(s) before ${cutoffISO} (kept in Firebase & Money)` : `No active tickets older than ${cutoffISO}`, 'success');
    });

    document.getElementById('btnRemovePastTickets')?.addEventListener('click', () => {
      const todayISO = getTodayISODate();
      const targets = tickets.filter(t => !isArchivedTicket(t) && (t.date || '') < todayISO);
      targets.forEach(t => {
        archiveTicket(t.id);
        syncTicketToMoneyLedger(t, false, true);
      });
      saveMoneyLedger();
      saveTicketsToStorage({ skipLedgerSync: true });
      renderTicketsTable();
      notify(targets.length > 0 ? `Archived ${targets.length} past ticket(s) (kept in Firebase & Money)` : `All active tickets are on or after ${todayISO}`, 'success');
    });

    document.querySelectorAll('[data-money-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        moneyFilter.scope = btn.getAttribute('data-money-scope') || 'all';
        renderAnalyticsCharts();
        const logsModal = document.getElementById('money-logs-modal');
        if (logsModal && logsModal.classList.contains('open')) renderMoneyLogsList(activeLogSection, true);
      });
    });

    document.getElementById('moneyYearFilter')?.addEventListener('change', (e) => {
      moneyFilter.year = e.target.value || 'all';
      moneyFilter.month = 'all';
      renderAnalyticsCharts();
      const logsModal = document.getElementById('money-logs-modal');
      if (logsModal && logsModal.classList.contains('open')) renderMoneyLogsList(activeLogSection, true);
    });
    document.getElementById('moneyMonthFilter')?.addEventListener('change', (e) => {
      moneyFilter.month = e.target.value || 'all';
      renderAnalyticsCharts();
    });
    document.getElementById('moneyLogsMonthFilter')?.addEventListener('change', (e) => {
      moneyFilter.month = e.target.value || 'all';
      renderAnalyticsCharts();
      renderMoneyLogsList(activeLogSection, true);
    });
    document.getElementById('moneyTaskFilter')?.addEventListener('change', (e) => {
      moneyFilter.task = e.target.value || 'all';
      renderAnalyticsCharts();
      const logsModal = document.getElementById('money-logs-modal');
      if (logsModal && logsModal.classList.contains('open')) renderMoneyLogsList(activeLogSection, true);
    });
    document.getElementById('btnCleanMoneyDuplicates')?.addEventListener('click', cleanDuplicateMoneyLogs);

    document.getElementById('btnOpenArchiveTicketModal')?.addEventListener('click', () => {
      const form = document.getElementById('archive-ticket-form');
      form?.reset();
      const dateEl = document.getElementById('archiveTicketDateInput');
      if (dateEl && !dateEl.value) dateEl.value = getTodayLocalISO();
      const spEl = document.getElementById('archiveTicketSellPriceInput');
      if (spEl) spEl.value = 'NA';
      document.getElementById('archiveTicketPnrStatus')?.classList.add('hidden');
      if (typeof window.UI !== 'undefined' && typeof window.UI.openModal === 'function') {
        window.UI.openModal('archive-ticket-modal');
      }
    });

    document.getElementById('archiveTicketTaskSelect')?.addEventListener('change', (e) => {
      const spEl = document.getElementById('archiveTicketSellPriceInput');
      const pEl = document.getElementById('archiveTicketPriceInput');
      if (!spEl) return;
      if (e.target.value === 'sell') {
        if (!spEl.value || spEl.value === 'NA') spEl.value = pEl?.value || '';
      } else {
        spEl.value = 'NA';
      }
    });

    document.getElementById('btnArchivePnrFetch')?.addEventListener('click', async () => {
      const pnr = (document.getElementById('archiveTicketPnrInput')?.value || '').trim();
      const statusEl = document.getElementById('archiveTicketPnrStatus');
      const showSt = (msg, color) => {
        if (!statusEl) return;
        statusEl.textContent = msg;
        statusEl.style.color = color;
        statusEl.classList.remove('hidden');
      };
      if (!/^\d{10}$/.test(pnr)) {
        showSt('Enter 10 digits or fill fields manually (expired PNRs can be entered manually).', '#fbbf24');
        return;
      }
      if (typeof window.TRAIN_API === 'undefined' || typeof window.TRAIN_API.getPNRStatus !== 'function') return;
      showSt('⏳ Fetching PNR...', 'var(--accent)');
      const res = await window.TRAIN_API.getPNRStatus(pnr);
      if (!res || !res.success || !res.data) {
        showSt('PNR flushed/expired — enter details manually below.', '#fbbf24');
        return;
      }
      const p = res.data;
      const paxCount = (Array.isArray(p.PassengerStatus) ? p.PassengerStatus.length : 0) || parseInt(p.PassengerCount, 10) || 1;
      const rawFare = parseFloat(p.TicketFare || p.BookingFare || '');
      const price = (!isNaN(rawFare) && rawFare > 0) ? String(Math.round(rawFare + 11.80 + (0.45 * paxCount))) : '';
      const setF = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = String(v).trim(); };
      setF('archiveTicketDateInput', parsePnrDateToISO(p.Doj || p.SourceDoj));
      setF('archiveTicketTrNoInput', p.TrainNo);
      setF('archiveTicketSrcInput', p.BoardingPoint || p.From);
      setF('archiveTicketDestInput', p.ReservationUpto || p.To);
      setF('archiveTicketPriceInput', price);
      setF('archiveTicketTrainInput', p.TrainName);
      if (document.getElementById('archiveTicketTaskSelect')?.value === 'sell' && price) {
        setF('archiveTicketSellPriceInput', price);
      }
      showSt('✅ Auto-filled from PNR!', '#34d399');
    });

    document.getElementById('archive-ticket-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const taskVal = normalizeTask(fd.get('task') || 'self');
      const priceRaw = (fd.get('price') || '').toString().trim();
      let sellRaw = (fd.get('sellPrice') || '').toString().trim();
      if (taskVal !== 'sell') {
        sellRaw = 'NA';
      } else if (!sellRaw || sellRaw.toUpperCase() === 'NA') {
        sellRaw = priceRaw;
      }
      const entry = {
        ticketId: `arch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        trNo: (fd.get('trNo') || '').toString().trim(),
        train: (fd.get('train') || '').toString().trim(),
        date: (fd.get('date') || '').toString().trim(),
        journeyYear: getJourneyYear((fd.get('date') || '').toString().trim()),
        src: (fd.get('src') || '').toString().trim().toUpperCase(),
        dest: (fd.get('dest') || '').toString().trim().toUpperCase(),
        name: (fd.get('name') || '').toString().trim(),
        task: taskVal,
        price: priceRaw,
        sellPrice: sellRaw,
        pnr: (fd.get('pnr') || '').toString().trim(),
        bookedBy: 'Archive',
        status: 'archived',
        moneyOnlyArchive: true,
        hideSpent: false,
        hideEarned: false,
        hideWasted: false,
        updatedAt: new Date().toISOString()
      };
      moneyLedger.unshift(entry);
      saveMoneyLedger();
      if (window.FirebaseManager && typeof window.FirebaseManager.queueUpsert === 'function') {
        window.FirebaseManager.queueUpsert('money_ledger', entry.ticketId, entry);
      }
      renderAnalyticsCharts();
      if (typeof window.UI !== 'undefined' && typeof window.UI.closeModal === 'function') {
        window.UI.closeModal('archive-ticket-modal');
      }
      notify('Added expired ticket to Money Archive (kept out of Active Tickets)', 'success');
    });

    document.querySelectorAll('.nav-item').forEach(nav => {
      nav.addEventListener('click', () => {
        if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('editable-cell')) {
          document.activeElement.blur();
        }
      });
    });

    document.querySelector('.nav-item[data-tab="analytics"]')?.addEventListener('click', () => {
      renderAnalyticsCharts();
    });

    document.getElementById('btn-logs-spent')?.addEventListener('click', () => openMoneyLogsModal('spent'));
    document.getElementById('btn-logs-earned')?.addEventListener('click', () => openMoneyLogsModal('earned'));
    document.getElementById('btn-logs-wasted')?.addEventListener('click', () => openMoneyLogsModal('wasted'));

    document.getElementById('money-logs-list')?.addEventListener('click', (e) => {
      const restoreBtn = e.target.closest('button[data-action="restore-money-log"]');
      if (restoreBtn) {
        const id = restoreBtn.getAttribute('data-id');
        if (id) restoreTicketFromArchiveOrLedger(id);
        return;
      }
      const btn = e.target.closest('button[data-action="delete-money-log"]');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const sec = btn.getAttribute('data-section') || activeLogSection;
      if (id) deleteMoneyLogEntry(id, sec);
    });
  }

  function loadAllStateFromLocal() {
    try {
      const savedGen = localStorage.getItem(STORAGE_KEYS.GENERATOR_LIVE);
      if (savedGen) {
        genState = { ...structuredClone(DEFAULT_GENERATOR_STATE), ...JSON.parse(savedGen) };
      }
    } catch (e) {}

    try {
      const savedLedger = localStorage.getItem(STORAGE_KEYS.MONEY_LEDGER);
      if (savedLedger) {
        const parsedLedger = JSON.parse(savedLedger);
        moneyLedger = Array.isArray(parsedLedger)
          ? parsedLedger.filter(item => item && typeof item === 'object')
          : [];
      }
    } catch (e) {
      moneyLedger = [];
    }

    try {
      const savedTickets = localStorage.getItem(STORAGE_KEYS.TICKETS_DATA);
      if (savedTickets) {
        const parsed = JSON.parse(savedTickets);
        tickets = Array.isArray(parsed)
          ? parsed.map((t, idx) => {
              const tTask = normalizeTask(t.task);
              const existingSell = (t.sellPrice !== undefined && t.sellPrice !== null && String(t.sellPrice).trim() !== '')
                ? String(t.sellPrice).trim()
                : (tTask === 'sell' ? (String(t.price || '').trim() || 'NA') : 'NA');
              return {
                ...t,
                task: tTask,
                sellPrice: existingSell,
                pnr: (t.pnr && String(t.pnr).trim()) ? String(t.pnr).trim() : `412345${String(6781 + idx).padStart(4, '0')}`,
                bookedBy: (t.bookedBy && String(t.bookedBy).trim()) ? String(t.bookedBy).trim() : '9989'
              };
            })
          : structuredClone(DEFAULT_TICKETS);
      } else {
        tickets = structuredClone(DEFAULT_TICKETS);
      }
    } catch (e) {
      tickets = structuredClone(DEFAULT_TICKETS);
    }

    // Auto-purge the 7 legacy dummy sample rows (t1, t2, t4..t8 with 412345678* PNRs) if present locally
    const isLegacyDummy = (rec, idKey) => {
      const id = String(rec?.[idKey] || '');
      const pnr = String(rec?.pnr || '');
      return ['t1', 't2', 't4', 't5', 't6', 't7', 't8'].includes(id) && pnr.startsWith('412345678');
    };
    const hadDummyTk = tickets.some(t => isLegacyDummy(t, 'id'));
    const hadDummyMl = moneyLedger.some(m => isLegacyDummy(m, 'ticketId'));
    if (hadDummyTk || hadDummyMl) {
      tickets = tickets.filter(t => !isLegacyDummy(t, 'id'));
      moneyLedger = moneyLedger.filter(m => !isLegacyDummy(m, 'ticketId'));
      try {
        localStorage.setItem(STORAGE_KEYS.TICKETS_DATA, JSON.stringify(tickets));
        localStorage.setItem(STORAGE_KEYS.MONEY_LEDGER, JSON.stringify(moneyLedger));
      } catch (e) {}
      if (window.FirebaseManager && typeof window.FirebaseManager.queueDelete === 'function') {
        ['t1', 't2', 't4', 't5', 't6', 't7', 't8'].forEach(id => {
          window.FirebaseManager.queueDelete('tickets', id, 300);
          window.FirebaseManager.queueDelete('money_ledger', id, 300);
        });
      }
    }
  }

  function reloadFromCloudSync(sections) {
    loadAllStateFromLocal();
    if (!Array.isArray(sections) || sections.includes('generator_live')) {
      syncGeneratorInputsFromState();
      updateGeneratorPreview(false);
    }
    if (!Array.isArray(sections) || sections.includes('tickets')) {
      updateTicketBadgeCounts();
      renderTicketsTable();
    }
    if (!Array.isArray(sections) || sections.includes('money_ledger') || sections.includes('tickets')) {
      renderAnalyticsCharts();
      const logsModal = document.getElementById('money-logs-modal');
      if (logsModal && logsModal.classList.contains('open')) {
        renderMoneyLogsList(activeLogSection, false);
      }
    }
  }

  function initTicketStudio() {
    loadAllStateFromLocal();

    const tsEl = document.getElementById('previewTimeStamp');
    if (tsEl) {
      tsEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    syncGeneratorInputsFromState();
    updateGeneratorPreview(false);
    saveTicketsToStorage();
    renderTicketsTable();
    renderAnalyticsCharts();
    bindEvents();

    window.addEventListener('cloud-sync-updated', (e) => {
      reloadFromCloudSync(e?.detail?.sections);
    });
  }

  window.TicketStudio = {
    init: initTicketStudio,
    renderTicketsTable,
    renderAnalyticsCharts,
    aggregatePnrPassengers,
    reloadFromCloudSync
  };
  window.addEventListener('DOMContentLoaded', initTicketStudio);
})();
