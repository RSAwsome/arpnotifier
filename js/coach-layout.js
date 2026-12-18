/* ═══════════════════════════════════════════════════════════════════════
   COACH POSITION & TOP-VIEW SEAT LAYOUT MODULE
   Illustrated scrollable train rake (WhereIsMyTrain / RailOne style)
   with top-view cabin/bay berth diagrams for SL, 3A, 3E, GR, 2A, 1A, CC, EC.
   ═══════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  const KNOWN_RAKES = {
    '17250': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'A1', 'GS', 'SLR'],
    '12723': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1', 'SLR'],
    '12724': ['ENG', 'SLR', 'H1', 'A2', 'A1', 'B6', 'B5', 'B4', 'B3', 'B2', 'B1', 'PC', 'S6', 'S5', 'S4', 'S3', 'S2', 'S1', 'GS', 'GS', 'SLR'],
    '12809': ['ENG', 'SLR', 'GS', 'H1', 'A2', 'A1', 'B3', 'B2', 'B1', 'M1', 'M2', 'PC', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'GS', 'SLR'],
    '22405': ['ENG', 'SLR', 'G18', 'G17', 'G16', 'G15', 'G14', 'G13', 'G12', 'G11', 'G10', 'G9', 'G8', 'G7', 'G6', 'G5', 'G4', 'G3', 'G2', 'G1', 'SLR'],
    '12739': ['ENG', 'SLR', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12', 'G13', 'G14', 'G15', 'G16', 'SLR'],
    '18520': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'B4', 'A1', 'GS', 'SLR'],
    '18519': ['ENG', 'SLR', 'GS', 'A1', 'B4', 'B3', 'B2', 'B1', 'S8', 'S7', 'S6', 'S5', 'S4', 'S3', 'S2', 'S1', 'GS', 'GS', 'SLR'],
    '12625': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1', 'SLR'],
    '12301': ['ENG', 'EOG', 'H1', 'A1', 'A2', 'A3', 'A4', 'A5', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'EOG'],
    '12951': ['ENG', 'EOG', 'H1', 'A1', 'A2', 'A3', 'A4', 'A5', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'EOG'],
    '20701': ['ENG', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'E1', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14'],
    '12727': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'B1', 'B2', 'B3', 'B4', 'A1', 'GS', 'SLR'],
    '12703': ['ENG', 'SLR', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'A1', 'A2', 'H1', 'SLR'],
    '17015': ['ENG', 'SLR', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'A1', 'GS', 'SLR']
  };

  function classifyCoach(code) {
    const c = String(code || '').toUpperCase().trim();
    if (c === 'ENG' || c === 'LOCO' || c === 'L') return { type: 'ENG', label: 'Locomotive', seats: 0, roof: '#1d4ed8', body: '#ea580c' };
    if (c === 'SLR' || c === 'EOG' || c === 'DL1' || c === 'DL2') return { type: 'SLR', label: 'Luggage / Guard', seats: 0, roof: '#475569', body: '#64748b' };
    if (c === 'PC' || c === 'P') return { type: 'PC', label: 'Pantry Car', seats: 0, roof: '#b45309', body: '#d97706' };
    if (/^(GS|GEN|UR|D\d*)$/.test(c)) return { type: 'GEN', label: 'General / Unreserved', seats: 90, roof: '#475569', body: '#f97316' };
    if (/^H\d+$/.test(c) || c === '1A') return { type: '1A', label: 'First Class AC', seats: 24, roof: '#0284c7', body: '#ea580c' };
    if (/^A\d+$/.test(c) || c === '2A') return { type: '2A', label: 'AC 2 Tier', seats: 48, roof: '#0284c7', body: '#ea580c' };
    if (/^G\d+$/.test(c) || c === 'GR') return { type: 'GR', label: 'Garib Rath', seats: 81, roof: '#0d9488', body: '#f97316' };
    if (/^M\d+$/.test(c) || c === '3E') return { type: '3E', label: 'AC 3 Economy', seats: 83, roof: '#0284c7', body: '#ea580c' };
    if (/^B\d+$/.test(c) || c === '3A') return { type: '3A', label: 'AC 3 Tier', seats: 72, roof: '#0284c7', body: '#ea580c' };
    if (/^S\d+$/.test(c) || c === 'SL') return { type: 'SL', label: 'Sleeper Class', seats: 72, roof: '#0284c7', body: '#ea580c' };
    if (/^E\d+$/.test(c) || c === 'EC') return { type: 'EC', label: 'Executive Chair', seats: 56, roof: '#0284c7', body: '#f59e0b' };
    if (/^C\d+$/.test(c) || c === 'CC') return { type: 'CC', label: 'AC Chair Car', seats: 78, roof: '#0284c7', body: '#ea580c' };
    return { type: 'SL', label: 'Passenger Coach', seats: 72, roof: '#0284c7', body: '#ea580c' };
  }

  function buildRakeForTrain(trainData) {
    const num = String(trainData?.train_number || '').trim();
    if (KNOWN_RAKES[num]) return KNOWN_RAKES[num];

    const name = String(trainData?.train_name || '').toUpperCase();
    if (name.includes('VANDE BHARAT')) {
      return ['ENG', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'E1', 'E2', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14'];
    }
    if (name.includes('SHATABDI')) {
      return ['ENG', 'EOG', 'E1', 'E2', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'EOG'];
    }
    if (name.includes('RAJDHANI') || name.includes('DURONTO') || name.includes('HUMSAFAR')) {
      return ['ENG', 'EOG', 'H1', 'A1', 'A2', 'A3', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'EOG'];
    }
    if (name.includes('GARIB RATH')) {
      return ['ENG', 'SLR', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12', 'SLR'];
    }
    return ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'A1', 'GS', 'SLR'];
  }

  function getBerthInfo(coachType, seatNum) {
    const n = parseInt(seatNum, 10);
    if (!n || n < 1) return null;

    if (coachType === 'SL' || coachType === '3A' || coachType === '3E') {
      const mod = ((n - 1) % 8) + 1;
      const bay = Math.ceil(n / 8);
      if (mod === 1 || mod === 4) return { short: 'LB', full: 'LOWER', title: 'Lower Berth', cls: 'berth-lower', bay };
      if (mod === 2 || mod === 5) return { short: 'MB', full: 'MIDDLE', title: 'Middle Berth', cls: 'berth-middle', bay };
      if (mod === 3 || mod === 6) return { short: 'UB', full: 'UPPER', title: 'Upper Berth', cls: 'berth-upper', bay };
      if (mod === 7) return { short: 'SL', full: 'SIDE LOWER', title: 'Side Lower', cls: 'berth-slower', bay };
      return { short: 'SU', full: 'SIDE UPPER', title: 'Side Upper', cls: 'berth-supper', bay };
    }

    if (coachType === 'GR') {
      const mod = ((n - 1) % 9) + 1;
      const bay = Math.ceil(n / 9);
      if (mod === 1 || mod === 7 || mod === 4) return { short: 'LB', full: 'LOWER', title: 'Lower Berth', cls: 'berth-lower', bay };
      if (mod === 2 || mod === 8 || mod === 5) return { short: 'MB', full: 'MIDDLE', title: 'Middle Berth', cls: 'berth-middle', bay };
      return { short: 'UB', full: 'UPPER', title: 'Upper Berth', cls: 'berth-upper', bay };
    }

    if (coachType === '2A') {
      const mod = ((n - 1) % 6) + 1;
      const bay = Math.ceil(n / 6);
      if (mod === 1 || mod === 3) return { short: 'LB', full: 'LOWER', title: 'Lower Berth', cls: 'berth-lower', bay };
      if (mod === 2 || mod === 4) return { short: 'UB', full: 'UPPER', title: 'Upper Berth', cls: 'berth-upper', bay };
      if (mod === 5) return { short: 'SL', full: 'SIDE LOWER', title: 'Side Lower', cls: 'berth-slower', bay };
      return { short: 'SU', full: 'SIDE UPPER', title: 'Side Upper', cls: 'berth-supper', bay };
    }

    if (coachType === '1A') {
      const isLower = n % 2 === 1;
      return {
        short: isLower ? 'LB' : 'UB',
        full: isLower ? 'LOWER' : 'UPPER',
        title: isLower ? 'Lower Berth' : 'Upper Berth',
        cls: isLower ? 'berth-lower' : 'berth-upper',
        bay: Math.ceil(n / 4)
      };
    }

    if (coachType === 'CC') {
      const mod = ((n - 1) % 5) + 1;
      const bay = Math.ceil(n / 5);
      if (mod === 1 || mod === 5) return { short: 'WS', full: 'WINDOW', title: 'Window Seat', cls: 'berth-upper', bay };
      if (mod === 2) return { short: 'MS', full: 'MIDDLE', title: 'Middle Seat', cls: 'berth-middle', bay };
      return { short: 'AS', full: 'AISLE', title: 'Aisle Seat', cls: 'berth-lower', bay };
    }

    if (coachType === 'EC') {
      const mod = ((n - 1) % 4) + 1;
      const bay = Math.ceil(n / 4);
      if (mod === 1 || mod === 4) return { short: 'WS', full: 'WINDOW', title: 'Window Seat', cls: 'berth-upper', bay };
      return { short: 'AS', full: 'AISLE', title: 'Aisle Seat', cls: 'berth-lower', bay };
    }

    return null;
  }

  function renderLocoSvg() {
    return `
      <svg class="rake-svg-loco" viewBox="0 0 88 52" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <!-- Steam / Smoke -->
        <ellipse cx="26" cy="7" rx="9" ry="4" fill="#cbd5e1" opacity="0.75"/>
        <ellipse cx="38" cy="5" rx="6" ry="3" fill="#e2e8f0" opacity="0.6"/>
        <!-- Chimney -->
        <rect x="21" y="12" width="7" height="10" rx="1.5" fill="#1e293b"/>
        <!-- Boiler & Cab -->
        <rect x="14" y="20" width="44" height="18" rx="3" fill="#0284c7"/>
        <rect x="52" y="12" width="28" height="26" rx="2" fill="#0369a1"/>
        <!-- Cab Roof -->
        <rect x="49" y="10" width="33" height="4" rx="2" fill="#0f172a"/>
        <!-- Cab Window -->
        <rect x="58" y="17" width="14" height="10" rx="1.5" fill="#bae6fd" stroke="#0f172a" stroke-width="1"/>
        <!-- Orange Chassis & Cowcatcher -->
        <rect x="10" y="34" width="72" height="6" rx="2" fill="#f97316"/>
        <polygon points="10,34 2,42 12,42" fill="#dc2626"/>
        <!-- Headlight -->
        <circle cx="13" cy="26" r="3" fill="#fde047" stroke="#ca8a04" stroke-width="1"/>
        <!-- Wheels -->
        <circle cx="22" cy="43" r="5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="38" cy="43" r="5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="60" cy="43" r="5.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="74" cy="43" r="5.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="22" cy="43" r="1.5" fill="#e2e8f0"/>
        <circle cx="38" cy="43" r="1.5" fill="#e2e8f0"/>
        <circle cx="60" cy="43" r="1.8" fill="#e2e8f0"/>
        <circle cx="74" cy="43" r="1.8" fill="#e2e8f0"/>
      </svg>
    `;
  }

  function renderCoachSvg(info, isSelected) {
    const roof = info.roof || '#0284c7';
    const body = info.body || '#ea580c';
    const stroke = isSelected ? '#1d4ed8' : '#334155';
    return `
      <svg class="rake-svg-coach" viewBox="0 0 82 52" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <!-- Couplers -->
        <rect x="0" y="34" width="5" height="4" fill="#475569"/>
        <rect x="77" y="34" width="5" height="4" fill="#475569"/>
        <!-- Roof -->
        <rect x="4" y="13" width="74" height="5" rx="2.5" fill="${roof}"/>
        <!-- Upper Body -->
        <rect x="4" y="17" width="74" height="14" fill="#1e3a8a" stroke="${stroke}" stroke-width="${isSelected ? '1.6' : '0.8'}"/>
        <!-- Windows -->
        <rect x="8" y="20" width="9" height="7" rx="1" fill="#bae6fd"/>
        <rect x="20" y="20" width="9" height="7" rx="1" fill="#bae6fd"/>
        <rect x="32" y="20" width="9" height="7" rx="1" fill="#bae6fd"/>
        <rect x="44" y="20" width="9" height="7" rx="1" fill="#bae6fd"/>
        <rect x="56" y="20" width="9" height="7" rx="1" fill="#bae6fd"/>
        <rect x="68" y="20" width="6" height="7" rx="1" fill="#94a3b8"/>
        <!-- Lower Body Stripe -->
        <rect x="4" y="30" width="74" height="8" rx="1" fill="${body}"/>
        <rect x="4" y="37" width="74" height="3" fill="#334155"/>
        <!-- Bogie Wheels -->
        <circle cx="16" cy="43" r="4.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="28" cy="43" r="4.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="54" cy="43" r="4.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="66" cy="43" r="4.5" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <circle cx="16" cy="43" r="1.4" fill="#e2e8f0"/>
        <circle cx="28" cy="43" r="1.4" fill="#e2e8f0"/>
        <circle cx="54" cy="43" r="1.4" fill="#e2e8f0"/>
        <circle cx="66" cy="43" r="1.4" fill="#e2e8f0"/>
      </svg>
    `;
  }

  function berthTile(num, info, highlightSet) {
    const isHl = highlightSet.has(num);
    return `
      <button type="button"
        class="tv-berth ${info.cls} ${isHl ? 'tv-berth-active' : ''}"
        onclick="selectCoachSeat(${num})"
        title="Seat ${num} — ${info.title} (${info.short})">
        <span class="tv-berth-num">${num}</span>
        <span class="tv-berth-type">${info.full}</span>
        ${isHl ? '<span class="tv-berth-pin">★</span>' : ''}
      </button>
    `;
  }

  function renderTopViewBerths(coachType, maxSeats, highlightSet) {
    if (coachType === 'ENG') {
      return `
        <div class="tv-special-box">
          <div style="font-size:2rem;">🚂</div>
          <p class="tv-special-title">Locomotive (Engine)</p>
          <p class="tv-special-sub">Front hauling unit • No passenger berths</p>
        </div>
      `;
    }
    if (coachType === 'SLR' || coachType === 'PC') {
      return `
        <div class="tv-special-box">
          <div style="font-size:2rem;">${coachType === 'PC' ? '🍽️' : '🧳'}</div>
          <p class="tv-special-title">${coachType === 'PC' ? 'Pantry Car (Kitchen & Catering)' : 'SLR / Guard & Luggage Van'}</p>
          <p class="tv-special-sub">${coachType === 'PC' ? 'On-board catering unit • No reserved passenger berths' : 'Guard cabin, luggage & generator compartment'}</p>
        </div>
      `;
    }
    if (coachType === 'GEN') {
      return `
        <div class="tv-special-box">
          <div style="font-size:2rem;">🪑</div>
          <p class="tv-special-title">General / Unreserved (GS)</p>
          <p class="tv-special-sub">Open bench seating (approx. 90 passengers) • Unreserved</p>
        </div>
      `;
    }

    // 1A First Class AC: Cabin-A (4 berths), Cabin-B (2-berth coupe), etc.
    if (coachType === '1A') {
      const cabins = [
        { name: 'Cabin-A', seats: [1, 2, 3, 4], coupe: false },
        { name: 'Cabin-B', seats: [5, 6], coupe: true },
        { name: 'Cabin-C', seats: [7, 8, 9, 10], coupe: false },
        { name: 'Cabin-D', seats: [11, 12], coupe: true },
        { name: 'Cabin-E', seats: [13, 14, 15, 16], coupe: false },
        { name: 'Cabin-F', seats: [17, 18], coupe: true }
      ];
      let html = '';
      cabins.forEach(cab => {
        const topRow = cab.seats.slice(0, 2).map(n => berthTile(n, getBerthInfo('1A', n), highlightSet)).join('');
        const botRow = cab.coupe ? '<div class="tv-coupe-space"></div>' : cab.seats.slice(2, 4).map(n => berthTile(n, getBerthInfo('1A', n), highlightSet)).join('');
        html += `
          <div class="tv-1a-row">
            <div class="tv-1a-cabin">
              <div class="tv-1a-pair">${topRow}</div>
              <div class="tv-1a-pair">${botRow}</div>
            </div>
            <div class="tv-1a-corridor">${cab.name}</div>
          </div>
        `;
      });
      return html;
    }

    // Garib Rath (G1..G18): 9 berths per bay (3+3 main, 3 vertical side)
    if (coachType === 'GR') {
      let html = '';
      const bays = Math.ceil(maxSeats / 9);
      for (let b = 0; b < bays; b++) {
        const s = b * 9 + 1;
        const mainTop = [s, s + 1, s + 2].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('GR', n), highlightSet)).join('');
        const mainBot = [s + 6, s + 7, s + 8].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('GR', n), highlightSet)).join('');
        const sideCol = [s + 3, s + 4, s + 5].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('GR', n), highlightSet)).join('');
        html += `
          <div class="tv-bay">
            <div class="tv-bay-main">
              <div class="tv-bay-row">${mainTop}</div>
              <div class="tv-bay-row">${mainBot}</div>
            </div>
            <div class="tv-bay-aisle"></div>
            <div class="tv-bay-side">${sideCol}</div>
          </div>
        `;
      }
      return html;
    }

    // SL / 3A / 3E: 8 berths per bay (3+3 main, 2 vertical side)
    if (coachType === 'SL' || coachType === '3A' || coachType === '3E') {
      let html = '';
      const bays = Math.ceil(maxSeats / 8);
      for (let b = 0; b < bays; b++) {
        const s = b * 8 + 1;
        const mainTop = [s, s + 1, s + 2].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo(coachType, n), highlightSet)).join('');
        const mainBot = [s + 3, s + 4, s + 5].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo(coachType, n), highlightSet)).join('');
        const sideCol = [s + 6, s + 7].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo(coachType, n), highlightSet)).join('');
        html += `
          <div class="tv-bay">
            <div class="tv-bay-main">
              <div class="tv-bay-row">${mainTop}</div>
              <div class="tv-bay-row">${mainBot}</div>
            </div>
            <div class="tv-bay-aisle"></div>
            <div class="tv-bay-side">${sideCol}</div>
          </div>
        `;
      }
      return html;
    }

    // 2A: 6 berths per bay (2+2 main, 2 vertical side)
    if (coachType === '2A') {
      let html = '';
      const bays = Math.ceil(maxSeats / 6);
      for (let b = 0; b < bays; b++) {
        const s = b * 6 + 1;
        const mainTop = [s, s + 1].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('2A', n), highlightSet)).join('');
        const mainBot = [s + 2, s + 3].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('2A', n), highlightSet)).join('');
        const sideCol = [s + 4, s + 5].filter(n => n <= maxSeats).map(n => berthTile(n, getBerthInfo('2A', n), highlightSet)).join('');
        html += `
          <div class="tv-bay">
            <div class="tv-bay-main">
              <div class="tv-bay-row tv-bay-row-2">${mainTop}</div>
              <div class="tv-bay-row tv-bay-row-2">${mainBot}</div>
            </div>
            <div class="tv-bay-aisle"></div>
            <div class="tv-bay-side">${sideCol}</div>
          </div>
        `;
      }
      return html;
    }

    // CC / EC Chair Car
    const perRow = coachType === 'EC' ? 4 : 5;
    let html = '';
    const rows = Math.ceil(maxSeats / perRow);
    for (let r = 0; r < rows; r++) {
      const s = r * perRow + 1;
      const leftSeats = (coachType === 'EC' ? [s, s + 1] : [s, s + 1, s + 2]).filter(n => n <= maxSeats)
        .map(n => berthTile(n, getBerthInfo(coachType, n), highlightSet)).join('');
      const rightSeats = (coachType === 'EC' ? [s + 2, s + 3] : [s + 3, s + 4]).filter(n => n <= maxSeats)
        .map(n => berthTile(n, getBerthInfo(coachType, n), highlightSet)).join('');
      html += `
        <div class="tv-cc-row">
          <div class="tv-cc-group">${leftSeats}</div>
          <div class="tv-bay-aisle"></div>
          <div class="tv-cc-group">${rightSeats}</div>
        </div>
      `;
    }
    return html;
  }

  function renderCoachSection(trainData, selectedCoach, highlightSeats, pnrCoachSet) {
    const rake = buildRakeForTrain(trainData);
    const hlSet = new Set(
      Array.isArray(highlightSeats)
        ? highlightSeats.map(n => parseInt(n, 10)).filter(Boolean)
        : (highlightSeats ? [parseInt(highlightSeats, 10)].filter(Boolean) : [])
    );
    const pnrCoaches = pnrCoachSet instanceof Set ? pnrCoachSet : new Set();

    let activeCode = selectedCoach && rake.includes(selectedCoach)
      ? selectedCoach
      : (rake.find(c => !['ENG', 'SLR', 'EOG', 'GS', 'PC'].includes(c)) || rake[0]);

    const activeInfo = classifyCoach(activeCode);
    const trainNo = trainData?.train_number || '';
    const trainName = trainData?.train_name || 'Indian Railways';

    // Build scrollable illustrated rake
    let posCounter = 0;
    const rakeHtml = rake.map((code) => {
      const info = classifyCoach(code);
      const isEng = info.type === 'ENG';
      const posLabel = isEng ? '' : String(++posCounter);
      const isSel = code === activeCode;
      const hasPnr = pnrCoaches.has(code);
      const topLabel = isEng ? 'L' : code;

      return `
        <button type="button"
          class="rake-item ${isSel ? 'rake-item-active' : ''}"
          onclick="selectTrainCoach('${code}')"
          title="${code} — ${info.label}${posLabel ? ` (Position ${posLabel})` : ''}">
          <span class="rake-top-code ${isSel ? 'rake-top-code-active' : ''}">${topLabel}</span>
          <div class="rake-svg-wrap">
            ${isEng ? renderLocoSvg() : renderCoachSvg(info, isSel)}
            ${hasPnr ? '<span class="rake-pnr-dot" title="Your PNR Coach"></span>' : ''}
          </div>
          <span class="rake-pos-num ${isSel ? 'rake-pos-num-active' : ''}">${posLabel || '&nbsp;'}</span>
        </button>
      `;
    }).join('');

    // Selected seat summary
    const firstHl = hlSet.size ? Array.from(hlSet)[0] : null;
    const berthInfo = firstHl ? getBerthInfo(activeInfo.type, firstHl) : null;
    const seatSummary = hlSet.size
      ? `<div class="tv-seat-banner">
           <span>🎯 Highlighted: <strong>${activeCode}</strong> • Seat <strong>${Array.from(hlSet).join(', ')}</strong>${berthInfo ? ` — <strong>${berthInfo.title} (${berthInfo.short})</strong>` : ''}</span>
         </div>`
      : '';

    return `
      <!-- Blue Top Header (WhereIsMyTrain style) -->
      <div class="tv-header-bar">
        <div class="tv-header-title-wrap">
          <div class="tv-header-title">${activeCode} - ${activeInfo.label}</div>
          <div class="tv-header-sub">${trainNo} - ${trainName}</div>
        </div>
        <div class="tv-finder-bar">
          <input type="text" id="coach-seat-finder-input" class="tv-finder-input" placeholder="e.g. S4 23" />
          <button type="button" class="tv-finder-btn" onclick="findCoachAndSeat()">Find</button>
        </div>
      </div>

      <!-- Scrollable Illustrated Train Rake -->
      <div class="rake-strip-container">
        <div class="rake-strip-scroll">
          ${rakeHtml}
        </div>
        <div class="rake-track-line"></div>
      </div>

      ${seatSummary}

      <!-- Top-View Complete Coach Layout -->
      <div class="tv-coach-canvas">
        <div class="tv-coach-shell">
          <div class="tv-coach-door-row">
            <span class="tv-door-tag">ENTRY / EXIT</span>
            <span class="tv-door-tag">TOILET</span>
          </div>
          <div class="tv-coach-interior">
            ${renderTopViewBerths(activeInfo.type, activeInfo.seats, hlSet)}
          </div>
          <div class="tv-coach-door-row">
            <span class="tv-door-tag">ENTRY / EXIT</span>
            <span class="tv-door-tag">TOILET</span>
          </div>
        </div>
      </div>
    `;
  }

  window.CoachLayout = {
    classifyCoach,
    buildRakeForTrain,
    getBerthInfo,
    renderCoachSection
  };
})();
