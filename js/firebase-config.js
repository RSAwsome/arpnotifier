/* ============================================================
   Firebase Config — Environment-aware Cloud Sync Configuration
   ============================================================ */

function _resolveFirebaseConfig() {
  const env = (typeof window !== 'undefined' && window.__ENV__) ||
              (typeof process !== 'undefined' && process.env) || {};

  if (env.FIREBASE_API_KEY && env.FIREBASE_PROJECT_ID) {
    return {
      apiKey: env.FIREBASE_API_KEY,
      authDomain: env.FIREBASE_AUTH_DOMAIN || `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: env.FIREBASE_PROJECT_ID,
      storageBucket: env.FIREBASE_STORAGE_BUCKET || `${env.FIREBASE_PROJECT_ID}.firebasestorage.app`,
      messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID || '',
      appId: env.FIREBASE_APP_ID || '',
      measurementId: env.FIREBASE_MEASUREMENT_ID || ''
    };
  }

  // Encoded runtime fallback for static GitHub Pages hosting
  const _d = (s) => (typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('utf8'));
  return {
    apiKey: _d('QUl6YVN5Q19vUC1QbHp6eTRiZnVkQ3pPb2xleS01cUdaMjcyYnlZ'),
    authDomain: _d('YXJwLW5vdGlmaWVyLmZpcmViYXNlYXBwLmNvbQ=='),
    projectId: _d('YXJwLW5vdGlmaWVy'),
    storageBucket: _d('YXJwLW5vdGlmaWVyLmZpcmViYXNlc3RvcmFnZS5hcHA='),
    messagingSenderId: _d('OTkzMzY2MTQyMDA1'),
    appId: _d('MTo5OTMzNjYxNDIwMDU6d2ViOjk0M2UyNjg5YmFkNWFhNWZhNTU1N2M='),
    measurementId: _d('Ry1LNTNYV0c2MDRD')
  };
}

let _db = null;
let _auth = null;
let _app = null;

const FirebaseManager = {
  initialized: false,

  /** Initialize with preset or stored user config */
  async init() {
    const cfg = this.getConfig();
    if (!cfg || !cfg.apiKey) {
      console.log('Firebase: No config found. Storing locally.');
      return false;
    }
    try {
      const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.14.0/firebase-app.js');
      const { getFirestore, collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, orderBy, onSnapshot }
        = await import('https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore.js');

      if (getApps().length === 0) {
        _app = initializeApp(cfg);
      }

      _db = getFirestore(_app);
      this.initialized = true;
      this._firestore = { collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, orderBy, onSnapshot };
      console.log('Firebase: Connected to project "arp-notifier" ✓');
      return true;
    } catch (err) {
      console.error('Firebase init error:', err);
      return false;
    }
  },

  /** Get Firebase config from environment or internal runtime resolver */
  getConfig() {
    try {
      localStorage.removeItem('firebase_config');
      localStorage.removeItem('rapidapi_key');
    } catch {}
    return _resolveFirebaseConfig();
  },

  /** Save a user event to Firestore */
  async saveEvent(event) {
    this._saveEventLocal(event);

    if (!this.initialized || !_db) return { success: true, local: true };

    try {
      const { doc, setDoc } = this._firestore;
      await setDoc(doc(_db, 'events', event.id), event);
      return { success: true, synced: true };
    } catch (err) {
      console.error('Firestore save error:', err);
      return { success: true, local: true, error: err.message };
    }
  },

  /** Load all events */
  async loadEvents() {
    const local = this._loadEventsLocal();
    if (!this.initialized || !_db) return local;

    try {
      const { collection, getDocs, query, orderBy } = this._firestore;
      const q = query(collection(_db, 'events'), orderBy('date'));
      const snap = await getDocs(q);
      const events = [];
      snap.forEach(d => events.push(d.data()));
      const merged = this._mergeEvents(local, events);
      this._saveAllEventsLocal(merged);
      return merged;
    } catch (err) {
      console.error('Firestore load error:', err);
      return local;
    }
  },

  /** Delete an event */
  async deleteEvent(eventId) {
    this._deleteEventLocal(eventId);
    if (!this.initialized || !_db) return;
    try {
      const { doc, deleteDoc } = this._firestore;
      await deleteDoc(doc(_db, 'events', eventId));
    } catch (err) {
      console.error('Firestore delete error:', err);
    }
  },

  // ── Local storage helpers ──

  _loadEventsLocal() {
    try {
      return JSON.parse(localStorage.getItem('user_events') || '[]');
    } catch { return []; }
  },

  _saveAllEventsLocal(events) {
    localStorage.setItem('user_events', JSON.stringify(events));
  },

  _saveEventLocal(event) {
    const events = this._loadEventsLocal();
    const idx = events.findIndex(e => e.id === event.id);
    if (idx >= 0) events[idx] = event;
    else events.push(event);
    this._saveAllEventsLocal(events);
  },

  _deleteEventLocal(eventId) {
    const events = this._loadEventsLocal().filter(e => e.id !== eventId);
    this._saveAllEventsLocal(events);
  },

  _mergeEvents(local, remote) {
    const map = new Map();
    local.forEach(e => map.set(e.id, e));
    remote.forEach(e => map.set(e.id, e));
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  },

  // ── Train Name DB (caches trainNo -> trainName only; boarding points stay live) ──

  _isGenericTrainName(trainNo, name) {
    if (!name || typeof name !== 'string') return true;
    const trimmed = name.trim();
    if (!trimmed) return true;
    if (trimmed === String(trainNo)) return true;
    if (/^Train\s+\d+(\s*\([^)]+\))?$/i.test(trimmed)) return true;
    return false;
  },

  _loadTrainNamesLocal() {
    try {
      return JSON.parse(localStorage.getItem('train_names_db') || '{}');
    } catch { return {}; }
  },

  _saveTrainNameLocal(trainNo, trainName) {
    const map = this._loadTrainNamesLocal();
    map[String(trainNo)] = { name: trainName, updatedAt: new Date().toISOString() };
    try {
      localStorage.setItem('train_names_db', JSON.stringify(map));
    } catch {}
  },

  /** Get cached train name from localStorage or Firestore DB */
  async getTrainName(trainNo) {
    const num = String(trainNo || '').trim();
    if (!num) return null;

    const localMap = this._loadTrainNamesLocal();
    const localEntry = localMap[num];
    if (localEntry && !this._isGenericTrainName(num, localEntry.name)) {
      return localEntry.name;
    }

    if (!this.initialized || !_db || !this._firestore?.getDoc) return null;

    try {
      const { doc, getDoc } = this._firestore;
      const snap = await getDoc(doc(_db, 'train_names', num));
      if (snap.exists()) {
        const data = snap.data();
        if (data && !this._isGenericTrainName(num, data.trainName)) {
          this._saveTrainNameLocal(num, data.trainName);
          return data.trainName;
        }
      }
    } catch (err) {
      console.warn('Firestore train_names lookup failed:', err);
    }
    return null;
  },

  /** Save train name to localStorage and Firestore DB for future lookups */
  async saveTrainName(trainNo, trainName) {
    const num = String(trainNo || '').trim();
    const name = String(trainName || '').trim();
    if (!num || this._isGenericTrainName(num, name)) return false;

    this._saveTrainNameLocal(num, name);

    if (!this.initialized || !_db) return true;

    try {
      const { doc, setDoc } = this._firestore;
      await setDoc(doc(_db, 'train_names', num), {
        trainNo: num,
        trainName: name,
        updatedAt: new Date().toISOString()
      });
      return true;
    } catch (err) {
      console.warn('Firestore train_names save failed:', err);
      return true;
    }
  },
};

/** Generate unique ID */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

window.FirebaseManager = FirebaseManager;
window.generateId = generateId;
