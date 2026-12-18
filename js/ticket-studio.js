/* ============================================================
   Ticket Alert Studio & Sleeper Ticket Tracker (Standalone)
   Isolated from Tabs 1-3 (Dashboard, Trains, Calendar).
   ============================================================ */
(function () {
  const STORAGE_KEYS = {
    GENERATOR_LIVE: 'tas_generator_live_v2',
    GENERATOR_DRAFT: 'tas_generator_draft_v2',
    TICKETS_DATA: 'tas_tickets_actual_date_v2'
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

  const SAMPLE_TICKETS = [
    { id: 't1', trNo: '18520', date: '2026-12-17', task: 'sell', src: 'Chz', dest: 'Ndd', name: 'Ramsai', price: '322', age: '22', coach: 'RLWL', seat: '13', type: '-', pnr: '4123456781', train: 'Ltt vsk', bookedBy: '9989' },
    { id: 't2', trNo: '18520', date: '2026-12-18', task: 'sell', src: 'Chz', dest: 'Ndd', name: 'Ramsai', price: '322', age: '22', coach: 'S2', seat: '2', type: 'Mb', pnr: '4123456782', train: 'Ltt vsk', bookedBy: '9989' },
    { id: 't3', trNo: '18520', date: '2026-12-18', task: 'others', src: 'Chz', dest: 'Ndd', name: 'Surya', price: '322', age: '22', coach: 'S4', seat: '40', type: 'Su', pnr: '4123456783', train: 'Ltt vsk', bookedBy: '8185' },
    { id: 't8', trNo: '17233', date: '2027-01-03', task: 'self', src: 'ndd', dest: 'chz', name: 'Ramsai', price: '307', age: '22', coach: 'S10', seat: '8', type: 'Su', pnr: '4123456784', train: 'Akpchz', bookedBy: '9989' },
    { id: 't4', trNo: '12727', date: '2027-01-19', task: 'sell', src: 'ndd', dest: 'SC', name: 'Ramsai', price: '347', age: '22', coach: 'Glwl', seat: '188', type: '-', pnr: '4123456785', train: 'Gdvri', bookedBy: '9989' },
    { id: 't5', trNo: '12703', date: '2027-01-19', task: 'sell', src: 'ndd', dest: 'SC', name: 'Ramsai', price: '307', age: '22', coach: 'Rlwl', seat: '5', type: '-', pnr: '4123456786', train: 'vska', bookedBy: '8185' },
    { id: 't6', trNo: '12734', date: '2027-01-22', task: 'self', src: 'Sc', dest: 'tpty', name: 'Ramsai', price: '442', age: '22', coach: 'S6', seat: '6', type: 'Ub', pnr: '4123456787', train: 'Nydri', bookedBy: '9989' },
    { id: 't7', trNo: '17250', date: '2027-01-22', task: 'others', src: 'ndd', dest: 'Tpty', name: 'Ramsai', price: '342', age: '22', coach: 'S6', seat: '40', type: 'Su', pnr: '4123456788', train: 'cct', bookedBy: '8185' }
  ];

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
  let sortState = { key: 'date', dir: 'asc' };
  let filterState = { search: '', task: 'all', fromDate: '', toDate: '', status: 'all', name: 'all', route: 'all' };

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

  function parsePnrSeatInfo(pass) {
    if (!pass) return { coach: '', seat: '', type: '-' };
    let coach = (pass.Coach || '').trim();
    let seat = (pass.Berth || '').toString().trim();
    let type = (pass.BerthType || '-').trim() || '-';

    if (!coach || !seat) {
      const status = String(pass.CurrentStatus || pass.BookingStatus || '').trim();
      const parts = status.split(/[\/\s]+/).filter(Boolean);
      // e.g. CNF/S4/23 or RLWL/13
      if (parts.length >= 3 && parts[0].toUpperCase() === 'CNF') {
        if (!coach) coach = parts[1];
        if (!seat) seat = parts[2];
      } else if (parts.length >= 2) {
        if (!coach) coach = parts[0];
        if (!seat) seat = parts[1];
      } else if (parts.length === 1 && !coach) {
        coach = parts[0];
      }
    }
    return { coach, seat, type };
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
    const price = (p.TicketFare || p.BookingFare || '').toString().trim();
    const firstPass = Array.isArray(p.PassengerStatus) && p.PassengerStatus.length > 0 ? p.PassengerStatus[0] : null;
    const seatInfo = parsePnrSeatInfo(firstPass);

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined && v !== null && String(v).trim() !== '') el.value = String(v).trim();
    };

    setVal('addTicketTrNoInput', trNo);
    setVal('addTicketDateInput', isoDate);
    setVal('addTicketSrcInput', src);
    setVal('addTicketDestInput', dest);
    setVal('addTicketPriceInput', price);
    setVal('addTicketCoachInput', seatInfo.coach);
    setVal('addTicketSeatInput', seatInfo.seat);
    setVal('addTicketTypeInput', seatInfo.type);
    setVal('addTicketTrainInput', trainName);

    setStatus(`✅ Auto-filled from PNR (${trNo}${trainName ? ' • ' + trainName : ''}). Fill/edit remaining fields and Save.`, '#34d399');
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

  function updateGeneratorPreview() {
    const formatted = buildFormattedAlertText(genState);
    const bubbleEl = document.getElementById('previewBubbleText');
    const rawEl = document.getElementById('previewRawTextarea');
    const charEl = document.getElementById('genCharInfo');
    if (bubbleEl) bubbleEl.textContent = formatted;
    if (rawEl) rawEl.value = formatted;
    if (charEl) charEl.textContent = `${formatted.length} chars`;
    try {
      localStorage.setItem(STORAGE_KEYS.GENERATOR_LIVE, JSON.stringify(genState));
    } catch (e) {}
  }

  /* ── Tab 5: Ticket Tracker Logic ── */
  function saveTicketsToStorage() {
    try {
      localStorage.setItem(STORAGE_KEYS.TICKETS_DATA, JSON.stringify(tickets));
    } catch (e) {}
    const badge = document.getElementById('ticketCountBadge');
    if (badge) badge.textContent = `${tickets.length} Ticket${tickets.length === 1 ? '' : 's'}`;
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
      const tTask = normalizeTask(t.task);
      if (q) {
        const humanSub = formatISOToHumanSublabel(t.date);
        const hay = [t.trNo, t.date, tTask, humanSub, t.src, t.dest, t.name, t.price, t.age, t.coach, t.seat, t.type, t.pnr, t.train, t.bookedBy]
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

    const numericCols = new Set(['price', 'age', 'seat', 'trNo']);
    const { key, dir } = sortState;
    const mult = dir === 'asc' ? 1 : -1;

    filtered.sort((a, b) => {
      if (key === 'date') {
        return (a.date || '').localeCompare(b.date || '') * mult;
      }
      if (numericCols.has(key)) {
        const na = parseFloat(a[key]) || 0;
        const nb = parseFloat(b[key]) || 0;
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
    const visEl = document.getElementById('visibleRowCount');
    const totEl = document.getElementById('totalRowCount');
    if (visEl) visEl.textContent = rows.length;
    if (totEl) totEl.textContent = tickets.length;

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
      tbody.innerHTML = `
        <tr>
          <td colspan="15" style="padding:32px 16px;text-align:center;color:var(--text-muted);">
            No tickets match your current filters. Tap <strong>Reset Filters</strong> or <strong>+ Add Ticket</strong>.
          </td>
        </tr>`;
      return;
    }

    const middleCols = ['src', 'dest', 'name', 'price', 'age', 'coach', 'seat', 'type'];

    const renderEditableCell = (ticket, col) => {
      const val = ticket[col] ?? '';
      const isMono = ['price', 'seat', 'trNo', 'age'].includes(col);
      if (col === 'coach') {
        const wl = isWaitlistCoach(ticket.coach);
        const coachClass = wl ? 'tas-coach-wl' : 'tas-coach-cnf';
        return `
          <td>
            <span contenteditable="true" spellcheck="false" data-id="${escapeHtml(ticket.id)}" data-col="${col}"
              class="editable-cell tas-editable ${coachClass}" style="border-radius:6px;padding:3px 7px;">${escapeHtml(val)}</span>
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
          ${pnrCell}
          ${trainNameCell}
          ${bookedByCell}
          <td style="text-align:right;">
            <div class="row row-gap-xs" style="justify-content:flex-end;">
              <button type="button" data-action="use-alert" data-id="${escapeHtml(ticket.id)}"
                class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;" title="Use in Template Editor">
                Use
              </button>
              <button type="button" data-action="delete-row" data-id="${escapeHtml(ticket.id)}"
                class="icon-btn" style="width:28px;height:28px;border-radius:8px;font-size:13px;" title="Delete row">
                🗑️
              </button>
            </div>
          </td>
        </tr>`;
    }).join('');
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
        localStorage.setItem(STORAGE_KEYS.GENERATOR_DRAFT, JSON.stringify(genState));
        notify('Draft saved locally!', 'success');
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
    const bookedBySelect = document.getElementById('addTicketBookedBySelect');
    const bookedByCustomGroup = document.getElementById('addTicketBookedByCustomGroup');
    const bookedByCustomInput = document.getElementById('addTicketBookedByCustom');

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

      const newTicket = {
        id: 't_' + Date.now(),
        trNo: (fd.get('trNo') || '').toString().trim(),
        date: (fd.get('date') || getTodayISODate()).toString().trim(),
        task: normalizeTask(fd.get('task')),
        src: (fd.get('src') || '').toString().trim(),
        dest: (fd.get('dest') || '').toString().trim(),
        name: (fd.get('name') || '').toString().trim(),
        price: (fd.get('price') || '').toString().trim(),
        age: (fd.get('age') || '').toString().trim(),
        coach: (fd.get('coach') || '').toString().trim(),
        seat: (fd.get('seat') || '').toString().trim(),
        type: (fd.get('type') || '-').toString().trim() || '-',
        pnr: (fd.get('pnr') || '').toString().trim(),
        train: (fd.get('train') || '').toString().trim(),
        bookedBy: bookedByVal
      };
      tickets.unshift(newTicket);
      saveTicketsToStorage();
      renderTicketsTable();
      addForm.reset();
      if (addDateInput) addDateInput.value = getTodayISODate();
      bookedByCustomGroup?.classList.add('hidden');
      document.getElementById('addTicketPnrStatus')?.classList.add('hidden');
      addForm.classList.add('hidden');
      notify(`Added ticket (${newTicket.date} • ${newTicket.trNo || newTicket.train})`, 'success');
    });

    const tbody = document.getElementById('ticketsTableBody');
    tbody?.addEventListener('change', (e) => {
      const taskSelect = e.target.closest('.tas-task-select');
      if (taskSelect) {
        const id = taskSelect.getAttribute('data-id');
        const newTask = normalizeTask(taskSelect.value);
        const ticket = tickets.find(t => t.id === id);
        if (ticket) {
          ticket.task = newTask;
          saveTicketsToStorage();
          renderTicketsTable();
          notify(`Task updated to ${newTask.toUpperCase()}`, 'success');
        }
        return;
      }

      const bookedSelect = e.target.closest('.tas-booked-select');
      if (bookedSelect) {
        const id = bookedSelect.getAttribute('data-id');
        if (bookedSelect.value === '__custom__') {
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'tas-task-select tas-booked-custom-input font-mono';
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
          saveTicketsToStorage();
          renderTicketsTable();
          notify(`Login updated to ${bookedSelect.value}`, 'success');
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
        saveTicketsToStorage();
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
          saveTicketsToStorage();
          notify(`Login updated to ${val}`, 'success');
        }
        renderTicketsTable();
        return;
      }
      if (e.target.closest('.tas-task-select') || e.target.closest('.tas-booked-select')) {
        renderTicketsTable();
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
        saveTicketsToStorage();
        if (['coach', 'name', 'src', 'dest'].includes(col)) {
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
        sel.className = 'tas-task-select tas-booked-select font-mono';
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
        tickets = tickets.filter(t => t.id !== id);
        saveTicketsToStorage();
        renderTicketsTable();
        notify('Ticket row removed', 'success');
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

    document.getElementById('btnDeleteBeforeDate')?.addEventListener('click', () => {
      const cutoffISO = document.getElementById('cutoffDateInput')?.value;
      if (!cutoffISO) {
        notify('Select a cutoff date first', 'warning');
        return;
      }
      const beforeCount = tickets.length;
      tickets = tickets.filter(t => (t.date || '') >= cutoffISO);
      const removed = beforeCount - tickets.length;
      saveTicketsToStorage();
      renderTicketsTable();
      notify(removed > 0 ? `Deleted ${removed} ticket(s) before ${cutoffISO}` : `No tickets older than ${cutoffISO}`, 'success');
    });

    document.getElementById('btnRemovePastTickets')?.addEventListener('click', () => {
      const todayISO = getTodayISODate();
      const beforeCount = tickets.length;
      tickets = tickets.filter(t => (t.date || '') >= todayISO);
      const removed = beforeCount - tickets.length;
      saveTicketsToStorage();
      renderTicketsTable();
      notify(removed > 0 ? `Removed ${removed} past ticket(s) before ${todayISO}` : `All tickets are on or after ${todayISO}`, 'success');
    });

    document.getElementById('btnResetSampleRows')?.addEventListener('click', () => {
      tickets = structuredClone(SAMPLE_TICKETS);
      saveTicketsToStorage();
      renderTicketsTable();
      notify('Restored 8 sample tickets', 'success');
    });
  }

  function initTicketStudio() {
    try {
      const savedGen = localStorage.getItem(STORAGE_KEYS.GENERATOR_LIVE);
      if (savedGen) {
        genState = { ...structuredClone(DEFAULT_GENERATOR_STATE), ...JSON.parse(savedGen) };
      }
    } catch (e) {}

    try {
      const savedTickets = localStorage.getItem(STORAGE_KEYS.TICKETS_DATA);
      if (savedTickets) {
        const parsed = JSON.parse(savedTickets);
        tickets = Array.isArray(parsed)
          ? parsed.map((t, idx) => ({
              ...t,
              task: normalizeTask(t.task),
              pnr: (t.pnr && String(t.pnr).trim()) ? String(t.pnr).trim() : `412345${String(6781 + idx).padStart(4, '0')}`,
              bookedBy: (t.bookedBy && String(t.bookedBy).trim()) ? String(t.bookedBy).trim() : '9989'
            }))
          : structuredClone(SAMPLE_TICKETS);
      } else {
        tickets = structuredClone(SAMPLE_TICKETS);
      }
    } catch (e) {
      tickets = structuredClone(SAMPLE_TICKETS);
    }

    const tsEl = document.getElementById('previewTimeStamp');
    if (tsEl) {
      tsEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    syncGeneratorInputsFromState();
    updateGeneratorPreview();
    saveTicketsToStorage();
    renderTicketsTable();
    bindEvents();
  }

  window.TicketStudio = { init: initTicketStudio, renderTicketsTable };
  window.addEventListener('DOMContentLoaded', initTicketStudio);
})();
