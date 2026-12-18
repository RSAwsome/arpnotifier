/* ============================================================
   Coach Position Rake & Seat Layout Engine
   Inspired by RailOne Coach Position & WhereIsMyTrain Seat Maps
   ============================================================ */
(function () {
  // Known rake compositions (Engine -> Rear) for major trains
  const KNOWN_RAKES = {
    '17250': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'A1', 'GS', 'SLR'],
    '17249': ['ENG', 'SLR', 'GS', 'A1', 'B3', 'B2', 'B1', 'S8', 'S7', 'S6', 'S5', 'S4', 'S3', 'S2', 'S1', 'GS', 'GS', 'SLR'],
    '12723': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1', 'EOG'],
    '12625': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1', 'EOG'],
    '12301': ['ENG', 'EOG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'PC', 'A1', 'A2', 'A3', 'A4', 'H1', 'EOG'],
    '12951': ['ENG', 'EOG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'PC', 'A1', 'A2', 'A3', 'A4', 'A5', 'H1', 'EOG'],
    '20701': ['ENG', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'E1', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14', 'E2'],
    '12760': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'B1', 'B2', 'B3', 'B4', 'A1', 'H1', 'GS', 'SLR'],
    '22691': ['ENG', 'EOG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'PC', 'A1', 'A2', 'A3', 'A4', 'H1', 'EOG'],
    '18520': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'B4', 'A1', 'A2', 'GS', 'SLR'],
    '12727': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'B4', 'A1', 'A2', 'H1', 'EOG'],
    '12703': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'B1', 'B2', 'B3', 'B4', 'B5', 'A1', 'A2', 'GS', 'SLR'],
    '12734': ['ENG', 'EOG', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'B1', 'B2', 'B3', 'B4', 'A1', 'A2', 'GS', 'SLR'],
    '17233': ['ENG', 'SLR', 'GS', 'GS', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'B1', 'B2', 'B3', 'A1', 'GS', 'SLR']
  };

  function getRakeForTrain(trainData) {
    const num = String(trainData?.train_number || '').trim();
    if (KNOWN_RAKES[num]) return KNOWN_RAKES[num];

    const nameUpper = String(trainData?.train_name || '').toUpperCase();
    const dbEntry = (typeof window.TRAIN_DATABASE !== 'undefined')
      ? window.TRAIN_DATABASE.find(t => t.number === num)
      : null;
    const typeUpper = String(dbEntry?.type || '').toUpperCase();

    if (nameUpper.includes('VANDE BHARAT') || typeUpper.includes('VANDE')) {
      return ['ENG', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'E1', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13', 'C14', 'E2'];
    }
    if (nameUpper.includes('RAJDHANI') || typeUpper.includes('RAJDHANI')) {
      return ['ENG', 'EOG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'PC', 'A1', 'A2', 'A3', 'H1', 'EOG'];
    }
    if (nameUpper.includes('SHATABDI') || typeUpper.includes('SHATABDI')) {
      return ['ENG', 'EOG', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'E1', 'E2', 'C7', 'C8', 'C9', 'C10', 'EOG'];
    }

    const classes = dbEntry?.classes || ['SL', '3A', '2A', '1A'];
    const rake = ['ENG', 'SLR', 'GS', 'GS'];
    if (classes.includes('SL')) rake.push('S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7');
    if (classes.includes('3E')) rake.push('M1', 'M2');
    if (classes.includes('3A')) rake.push('B1', 'B2', 'B3', 'B4');
    if (classes.includes('2A')) rake.push('A1', 'A2');
    if (classes.includes('1A')) rake.push('H1');
    if (classes.includes('CC')) rake.push('C1', 'C2', 'C3', 'C4');
    if (classes.includes('EC')) rake.push('E1');
    rake.push('GS', 'SLR');
    return rake;
  }

  function classifyCoach(code) {
    const c = String(code || '').trim().toUpperCase();
    if (c === 'ENG' || c === 'LOCO') return { type: 'ENG', label: 'Engine / Loco', seats: 0, css: 'coach-eng' };
    if (c === 'SLR' || c === 'EOG' || c === 'DL1' || c === 'DL2') return { type: 'SLR', label: 'Guard / Luggage / Generator', seats: 0, css: 'coach-slr' };
    if (c === 'GS' || c === 'GEN' || c === 'UR' || c.startsWith('D')) return { type: 'GEN', label: 'General Unreserved', seats: 90, css: 'coach-gen' };
    if (c === 'PC' || c === 'PANTRY') return { type: 'PC', label: 'Pantry Car', seats: 0, css: 'coach-pc' };
    if (/^S\d+/i.test(c)) return { type: 'SL', label: 'Sleeper Class (SL)', seats: 72, css: 'coach-sl' };
    if (/^M\d+/i.test(c)) return { type: '3E', label: '3AC Economy (3E)', seats: 80, css: 'coach-3e' };
    if (/^B\d+/i.test(c)) return { type: '3A', label: 'Third AC (3A)', seats: 64, css: 'coach-3a' };
    if (/^A\d+/i.test(c)) return { type: '2A', label: 'Second AC (2A)', seats: 48, css: 'coach-2a' };
    if (/^H\d+/i.test(c)) return { type: '1A', label: 'First AC (1A)', seats: 18, css: 'coach-1a' };
    if (/^C\d+/i.test(c)) return { type: 'CC', label: 'AC Chair Car (CC)', seats: 78, css: 'coach-cc' };
    if (/^E\d+/i.test(c)) return { type: 'EC', label: 'Executive Chair Car (EC)', seats: 56, css: 'coach-ec' };
    return { type: 'SL', label: 'Passenger Coach', seats: 72, css: 'coach-sl' };
  }

  function getBerthInfo(coachType, seatNum) {
    const n = parseInt(seatNum, 10);
    if (isNaN(n) || n < 1) return null;

    if (coachType === 'SL' || coachType === '3A' || coachType === '3E') {
      const rem = ((n - 1) % 8) + 1;
      const bay = Math.ceil(n / 8);
      const map = {
        1: { short: 'LB', full: 'Lower Berth', cls: 'seat-lower' },
        2: { short: 'MB', full: 'Middle Berth', cls: '' },
        3: { short: 'UB', full: 'Upper Berth', cls: '' },
        4: { short: 'LB', full: 'Lower Berth', cls: 'seat-lower' },
        5: { short: 'MB', full: 'Middle Berth', cls: '' },
        6: { short: 'UB', full: 'Upper Berth', cls: '' },
        7: { short: 'SL', full: 'Side Lower', cls: 'seat-side' },
        8: { short: 'SU', full: 'Side Upper', cls: 'seat-side' }
      };
      return { ...map[rem], bay };
    }

    if (coachType === '2A') {
      const rem = ((n - 1) % 6) + 1;
      const bay = Math.ceil(n / 6);
      const map = {
        1: { short: 'LB', full: 'Lower Berth', cls: 'seat-lower' },
        2: { short: 'UB', full: 'Upper Berth', cls: '' },
        3: { short: 'LB', full: 'Lower Berth', cls: 'seat-lower' },
        4: { short: 'UB', full: 'Upper Berth', cls: '' },
        5: { short: 'SL', full: 'Side Lower', cls: 'seat-side' },
        6: { short: 'SU', full: 'Side Upper', cls: 'seat-side' }
      };
      return { ...map[rem], bay };
    }

    if (coachType === '1A') {
      const rem = ((n - 1) % 4) + 1;
      const bay = Math.ceil(n / 4);
      const isLower = rem === 1 || rem === 3;
      return { short: isLower ? 'LB' : 'UB', full: isLower ? 'Lower Berth' : 'Upper Berth', cls: isLower ? 'seat-lower' : '', bay };
    }

    if (coachType === 'CC') {
      const rem = ((n - 1) % 5) + 1;
      const bay = Math.ceil(n / 5);
      const map = {
        1: { short: 'W', full: 'Window Seat', cls: 'seat-lower' },
        2: { short: 'M', full: 'Middle Seat', cls: '' },
        3: { short: 'A', full: 'Aisle Seat', cls: '' },
        4: { short: 'A', full: 'Aisle Seat', cls: '' },
        5: { short: 'W', full: 'Window Seat', cls: 'seat-lower' }
      };
      return { ...map[rem], bay };
    }

    if (coachType === 'EC') {
      const rem = ((n - 1) % 4) + 1;
      const bay = Math.ceil(n / 4);
      const map = {
        1: { short: 'W', full: 'Window Seat', cls: 'seat-lower' },
        2: { short: 'A', full: 'Aisle Seat', cls: '' },
        3: { short: 'A', full: 'Aisle Seat', cls: '' },
        4: { short: 'W', full: 'Window Seat', cls: 'seat-lower' }
      };
      return { ...map[rem], bay };
    }

    return null;
  }

  function renderSeatTile(seatNum, berthObj, highlightSeat) {
    const isMatch = highlightSeat && Number(highlightSeat) === seatNum;
    const cls = `${berthObj.cls || ''} ${isMatch ? 'seat-highlight' : ''}`.trim();
    return `
      <div class="seat-tile ${cls}" data-seat="${seatNum}" onclick="selectCoachSeat(${seatNum})" title="Seat ${seatNum} (${berthObj.full})">
        <span class="seat-num">${seatNum}</span>
        <span class="seat-berth">${berthObj.short}</span>
      </div>`;
  }

  function renderSeatMapHtml(coachCode, highlightSeat) {
    const info = classifyCoach(coachCode);
    if (info.seats === 0 || info.type === 'GEN') {
      return `
        <div class="coach-body-frame text-center" style="padding:20px;">
          <p class="text-base font-bold text-primary mb-1">${coachCode} — ${info.label}</p>
          <p class="text-xs text-muted">
            ${info.type === 'ENG' ? 'Locomotive at the front of the train. Follow coach position numbers from Engine.' :
              info.type === 'GEN' ? 'Unreserved General Seating coach. Board directly without reserved seat.' :
              info.type === 'PC' ? 'On-board Pantry Car serving meals & refreshments.' :
              'End-of-train / Guard / Generator luggage coach.'}
          </p>
        </div>`;
    }

    const total = info.seats;
    const baysHtml = [];

    if (info.type === 'SL' || info.type === '3A' || info.type === '3E') {
      const bayCount = Math.ceil(total / 8);
      for (let b = 0; b < bayCount; b++) {
        const base = b * 8;
        const leftSeats = [1, 2, 3, 4, 5, 6].map(offset => {
          const n = base + offset;
          return n <= total ? renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat) : '';
        }).join('');
        const sideSeats = [7, 8].map(offset => {
          const n = base + offset;
          return n <= total ? renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat) : '';
        }).join('');

        baysHtml.push(`
          <div class="coach-bay">
            <div class="coach-bay-main">${leftSeats}</div>
            <div class="coach-bay-aisle">AISLE</div>
            <div class="coach-bay-side">${sideSeats}</div>
          </div>`);
      }
    } else if (info.type === '2A') {
      const bayCount = Math.ceil(total / 6);
      for (let b = 0; b < bayCount; b++) {
        const base = b * 6;
        const leftSeats = [1, 2, 3, 4].map(offset => {
          const n = base + offset;
          return n <= total ? renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat) : '';
        }).join('');
        const sideSeats = [5, 6].map(offset => {
          const n = base + offset;
          return n <= total ? renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat) : '';
        }).join('');

        baysHtml.push(`
          <div class="coach-bay">
            <div class="coach-bay-main two-col">${leftSeats}</div>
            <div class="coach-bay-aisle">AISLE</div>
            <div class="coach-bay-side">${sideSeats}</div>
          </div>`);
      }
    } else if (info.type === '1A') {
      const bayCount = Math.ceil(total / 4);
      for (let b = 0; b < bayCount; b++) {
        const base = b * 4;
        const seats = [1, 2, 3, 4].map(offset => {
          const n = base + offset;
          return n <= total ? renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat) : '';
        }).join('');
        baysHtml.push(`
          <div class="coach-bay" style="grid-template-columns:1fr;">
            <div class="row row-between mb-1"><span class="text-xs text-muted font-bold">Cabin ${String.fromCharCode(65 + b)}</span></div>
            <div class="coach-bay-main two-col">${seats}</div>
          </div>`);
      }
    } else if (info.type === 'CC' || info.type === 'EC') {
      const perRow = info.type === 'CC' ? 5 : 4;
      const rowCount = Math.ceil(total / perRow);
      for (let r = 0; r < rowCount; r++) {
        const base = r * perRow;
        const leftCount = info.type === 'CC' ? 3 : 2;
        const leftSeats = [];
        for (let i = 1; i <= leftCount; i++) {
          const n = base + i;
          if (n <= total) leftSeats.push(renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat));
        }
        const rightSeats = [];
        for (let i = leftCount + 1; i <= perRow; i++) {
          const n = base + i;
          if (n <= total) rightSeats.push(renderSeatTile(n, getBerthInfo(info.type, n), highlightSeat));
        }
        baysHtml.push(`
          <div class="${info.type === 'CC' ? 'cc-row' : 'ec-row'}">
            ${leftSeats.join('')}
            <div class="coach-bay-aisle" style="writing-mode:horizontal-tb;font-size:8px;text-align:center;">•</div>
            ${rightSeats.join('')}
          </div>`);
      }
    }

    const matchInfo = highlightSeat ? getBerthInfo(info.type, highlightSeat) : null;
    const matchBanner = (highlightSeat && matchInfo)
      ? `<div class="mb-2" style="padding:8px 12px;border-radius:10px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);">
           <p class="text-xs font-bold" style="color:#34d399;">
             🎯 Seat ${highlightSeat} in ${coachCode} → ${matchInfo.full} (${matchInfo.short}) • Bay/Row ${matchInfo.bay}
           </p>
         </div>`
      : '';

    return `
      <div class="coach-body-frame stack stack-sm">
        <div class="row row-between" style="flex-wrap:wrap;gap:6px;">
          <div>
            <span class="badge badge-accent font-mono">${coachCode}</span>
            <span class="text-xs font-bold text-primary ml-1">${info.label}</span>
          </div>
          <span class="text-xs text-muted">${total} Seats</span>
        </div>
        ${matchBanner}
        <div class="coach-ends-bar">
          <span>🚪 Entry Door</span>
          <span>↔ Coach Front (Towards Engine)</span>
          <span>🚻 Washroom</span>
        </div>
        <div class="stack stack-xs" style="max-height:360px;overflow-y:auto;padding-right:2px;">
          ${baysHtml.join('')}
        </div>
        <div class="coach-ends-bar">
          <span>🚻 Washroom</span>
          <span>Coach Rear</span>
          <span>🚪 Entry Door</span>
        </div>
      </div>`;
  }

  function renderCoachSection(trainData, selectedCoach, highlightSeat) {
    const rake = getRakeForTrain(trainData);
    let activeCoach = selectedCoach;
    if (!activeCoach || !rake.includes(activeCoach)) {
      activeCoach = rake.find(c => /^S\d+/i.test(c) || /^B\d+/i.test(c) || /^C\d+/i.test(c)) || rake[1] || rake[0];
    }

    const posIndex = rake.indexOf(activeCoach);
    const rakeHtml = rake.map((code, idx) => {
      const info = classifyCoach(code);
      const isSel = code === activeCoach;
      return `
        <div class="coach-pill-wrap">
          <button type="button" class="coach-pill ${info.css} ${isSel ? 'selected' : ''}" onclick="selectTrainCoach('${code}')" title="${code} (${info.label})">
            ${code === 'ENG' ? '🚂 ENG' : code}
          </button>
          <span class="coach-pos-num">${idx === 0 ? 'LOCO' : idx}</span>
        </div>`;
    }).join('');

    return `
      <div class="stack stack-sm">
        <div class="row row-between" style="flex-wrap:wrap;gap:8px;">
          <p class="text-xs text-muted">
            Selected: <strong class="text-accent font-mono">${activeCoach}</strong>
            ${posIndex > 0 ? `• <strong>Position ${posIndex}</strong> behind Engine` : ''}
          </p>
          <div style="display:flex;gap:6px;align-items:center;">
            <input type="text" id="coach-seat-finder-input" class="input-field font-mono"
              placeholder="e.g. S4 23 or B2 45" value="${selectedCoach && highlightSeat ? `${selectedCoach} ${highlightSeat}` : ''}"
              style="padding:5px 8px;font-size:11px;width:135px;" />
            <button type="button" class="btn btn-primary btn-sm" style="padding:5px 10px;font-size:11px;" onclick="findCoachAndSeat()">Find</button>
          </div>
        </div>

        <div class="text-xs text-muted" style="font-size:10px;">← Engine Direction • Tap any coach to inspect seat layout</div>
        <div class="coach-rake-scroll">${rakeHtml}</div>

        ${renderSeatMapHtml(activeCoach, highlightSeat)}
      </div>`;
  }

  window.CoachLayout = {
    getRakeForTrain,
    classifyCoach,
    getBerthInfo,
    renderCoachSection
  };
})();
