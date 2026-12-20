/* ============================================================
   Firebase Config & Offline-First Cloud Sync Engine
   - Instant localStorage reads/writes when offline or slow
   - Persistent deduplicated sync queue with delete tombstones
   - Auto-flushes & merges with Firestore when back online
   - Timestamp-based conflict resolution + cross-device deletes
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
let _app = null;
let _auth = null;

const ADMIN_UID = 'vhDYsm89pGQSbfrU5ktOf7BIj3H2';
const ADMIN_EMAIL = 'ramsaiachanta0411@gmail.com';

const SYNC_KEYS = {
  QUEUE: 'tas_sync_queue_v1',
  META: 'tas_sync_meta_v1',
  SEEN: 'tas_cloud_seen_v1',
  EVENTS: 'user_events',
  TICKETS: 'tas_tickets_actual_date_v2',
  MONEY_LEDGER: 'tas_money_ledger_v1',
  GEN_LIVE: 'tas_generator_live_v2',
  GEN_DRAFT: 'tas_generator_draft_v2',
  CUSTOM_RAKES: 'tas_custom_rakes_v1',
  TRAIN_NAMES: 'train_names_db'
};

const FirebaseManager = {
  initialized: false,
  _initPromise: null,
  _flushing: false,
  _syncing: false,
  _flushTimer: null,
  _retryTimer: null,
  _retryAttempt: 0,
  _listenersBound: false,
  _statusListeners: new Set(),
  _authListeners: new Set(),
  _authUser: null,
  _authReady: false,
  _authApi: null,
  _firestore: null,
  _status: {
    state: 'idle', // 'idle' | 'offline' | 'pending' | 'syncing' | 'synced' | 'error'
    pendingCount: 0,
    lastSyncedAt: null,
    lastError: null
  },

  /** Initialize Firebase app & Firestore client (safe to call repeatedly) */
  async init() {
    if (this.initialized && _db) return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this._updateStatus('offline');
      return false;
    }
    if (this._initPromise) return this._initPromise;

    const cfg = this.getConfig();
    if (!cfg || !cfg.apiKey) {
      console.log('Firebase: No config found. Storing locally.');
      this._updateStatus('offline');
      return false;
    }

    this._initPromise = (async () => {
      try {
        const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.14.0/firebase-app.js');
        const { getFirestore, collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, orderBy }
          = await import('https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore.js');
        const {
          getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
          GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
          EmailAuthProvider, linkWithCredential,
          sendPasswordResetEmail, signOut
        } = await import('https://www.gstatic.com/firebasejs/10.14.0/firebase-auth.js');

        if (getApps().length === 0) {
          _app = initializeApp(cfg);
        } else {
          _app = getApps()[0];
        }

        _db = getFirestore(_app);
        _auth = getAuth(_app);
        this.initialized = true;
        this._firestore = { collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, orderBy };
        this._authApi = {
          signInWithEmailAndPassword, createUserWithEmailAndPassword,
          GoogleAuthProvider, signInWithPopup, signInWithRedirect,
          EmailAuthProvider, linkWithCredential,
          sendPasswordResetEmail, signOut
        };

        getRedirectResult(_auth).catch(() => {});

        await new Promise((resolve) => {
          let resolved = false;
          onAuthStateChanged(_auth, async (user) => {
            const prevUid = this._authUser?.uid || null;
            this._authUser = user ? {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || '',
              photoURL: user.photoURL || '',
              hasPassword: (user.providerData || []).some(p => p.providerId === 'password'),
              hasGoogle: (user.providerData || []).some(p => p.providerId === 'google.com'),
              role: (user.uid === ADMIN_UID || (user.email || '').toLowerCase() === ADMIN_EMAIL) ? 'admin' : 'user'
            } : null;
            this._authReady = true;

            if (this._authUser) {
              try {
                await setDoc(doc(_db, 'users', this._authUser.uid), {
                  email: this._authUser.email,
                  displayName: this._authUser.displayName || (this._authUser.role === 'admin' ? 'Ramsai (Creator)' : ''),
                  role: this._authUser.role,
                  lastLoginAt: new Date().toISOString()
                }, { merge: true });
              } catch (e) {
                console.warn('User profile update deferred:', e?.message || e);
              }
            }

            const newUid = this._authUser?.uid || null;
            this._emitAuthChanged();
            if (resolved && prevUid !== newUid) {
              this._emitDataUpdated(['events', 'tickets', 'money_ledger', 'generator_live', 'generator_draft', 'custom_rakes']);
              if (newUid) {
                this.syncAll({ reason: 'auth-change' });
              }
            }
            if (!resolved) {
              resolved = true;
              resolve();
            }
          });
        });

        console.log('Firebase: Connected to project "arp-notifier" ✓');
        this._updateStatus(this.getPendingCount() > 0 ? 'pending' : 'synced');
        return true;
      } catch (err) {
        console.warn('Firebase init deferred (offline/network):', err?.message || err);
        this._updateStatus(this._isOnline() ? 'error' : 'offline', err?.message || 'Init failed');
        return false;
      } finally {
        this._initPromise = null;
      }
    })();

    return this._initPromise;
  },

  /** Bind browser online/offline/visibility/SW listeners once */
  startAutoSync() {
    if (this._listenersBound || typeof window === 'undefined') return;
    this._listenersBound = true;

    const meta = this._readJson(SYNC_KEYS.META, {});
    this._status.lastSyncedAt = meta.lastSyncedAt || null;
    this._status.pendingCount = this.getPendingCount();
    this._updateStatus(
      this._isOnline()
        ? (this._status.pendingCount > 0 ? 'pending' : (meta.lastSyncedAt ? 'synced' : 'idle'))
        : 'offline'
    );

    window.addEventListener('online', () => {
      console.log('Network back online — syncing local changes to Firebase...');
      this._retryAttempt = 0;
      this._clearRetry();
      this.syncAll({ reason: 'online' });
    });

    window.addEventListener('offline', () => {
      this._clearRetry();
      this._updateStatus('offline');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this._isOnline()) {
        const last = this._status.lastSyncedAt ? new Date(this._status.lastSyncedAt).getTime() : 0;
        const stale = Date.now() - last > 5 * 60 * 1000;
        if (this.getPendingCount() > 0 || stale) {
          this.syncAll({ reason: 'visibility' });
        }
      }
    });

    if (navigator.serviceWorker && navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'SYNC_EVENTS' && this._isOnline()) {
          this.syncAll({ reason: 'sw-sync' });
        }
      });
    }
  },

  /** Subscribe to live sync status updates */
  onStatusChange(cb) {
    if (typeof cb !== 'function') return () => {};
    this._statusListeners.add(cb);
    try { cb(this.getSyncStatus()); } catch {}
    return () => this._statusListeners.delete(cb);
  },

  getSyncStatus() {
    const queue = this._loadQueue();
    return {
      ...this._status,
      online: this._isOnline(),
      initialized: this.initialized,
      pendingCount: Object.keys(queue).length
    };
  },

  getPendingCount() {
    return Object.keys(this._loadQueue()).length;
  },

  /** Get Firebase config from environment or internal runtime resolver */
  getConfig() {
    try {
      localStorage.removeItem('firebase_config');
      localStorage.removeItem('rapidapi_key');
    } catch {}
    return _resolveFirebaseConfig();
  },

  getUid() {
    return this._authUser?.uid || null;
  },

  getCurrentUser() {
    return this._authUser ? { ...this._authUser } : null;
  },

  isAdmin() {
    return this._authUser?.role === 'admin';
  },

  onAuthChange(cb) {
    if (typeof cb !== 'function') return () => {};
    this._authListeners.add(cb);
    if (this._authReady) {
      try { cb(this.getCurrentUser()); } catch {}
    }
    return () => this._authListeners.delete(cb);
  },

  _emitAuthChanged() {
    const user = this.getCurrentUser();
    this._authListeners.forEach(fn => {
      try { fn(user); } catch {}
    });
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { user } }));
    }
  },

  async signInEmail(email, password) {
    await this.init();
    if (!_auth || !this._authApi) throw new Error('Firebase Auth unavailable');
    const cred = await this._authApi.signInWithEmailAndPassword(_auth, String(email || '').trim(), String(password || ''));
    return cred.user;
  },

  async signUpEmail(email, password) {
    await this.init();
    if (!_auth || !this._authApi) throw new Error('Firebase Auth unavailable');
    const cred = await this._authApi.createUserWithEmailAndPassword(_auth, String(email || '').trim(), String(password || ''));
    return cred.user;
  },

  async signInGoogle() {
    await this.init();
    if (!_auth || !this._authApi) throw new Error('Firebase Auth unavailable');
    const provider = new this._authApi.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const cred = await this._authApi.signInWithPopup(_auth, provider);
      return cred.user;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-web-environment') {
        await this._authApi.signInWithRedirect(_auth, provider);
        return null;
      }
      throw err;
    }
  },

  async resetPassword(email) {
    await this.init();
    if (!_auth || !this._authApi) throw new Error('Firebase Auth unavailable');
    await this._authApi.sendPasswordResetEmail(_auth, String(email || '').trim());
  },

  async linkPasswordToCurrentUser(newPassword) {
    await this.init();
    if (!_auth || !_auth.currentUser || !this._authApi) {
      throw new Error('Sign in first before linking a password');
    }
    const email = _auth.currentUser.email;
    if (!email) throw new Error('Current account has no email address');
    const pw = String(newPassword || '');
    if (pw.length < 6) throw new Error('Password must be at least 6 characters');
    const cred = this._authApi.EmailAuthProvider.credential(email, pw);
    await this._authApi.linkWithCredential(_auth.currentUser, cred);
    if (this._authUser) {
      this._authUser.hasPassword = true;
      this._emitAuthChanged();
    }
    return true;
  },

  async signOutUser() {
    await this.init();
    if (!_auth || !this._authApi) return;
    await this._authApi.signOut(_auth);
  },

  _scopedKey(key) {
    const uid = this.getUid();
    return uid ? `uid_${uid}__${key}` : `anon_${key}`;
  },

  readScopedJson(key, fallback) {
    return this._readJson(key, fallback);
  },

  writeScopedJson(key, value) {
    return this._writeJson(key, value);
  },

  // ── Internal helpers ──

  _isOnline() {
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  },

  _readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(this._scopedKey(key));
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch {
      return fallback;
    }
  },

  _writeJson(key, value) {
    try {
      localStorage.setItem(this._scopedKey(key), JSON.stringify(value));
    } catch (err) {
      console.warn('localStorage write failed:', key, err);
    }
  },

  _sanitize(data) {
    try {
      return JSON.parse(JSON.stringify(data));
    } catch {
      return data;
    }
  },

  _toMs(isoStr) {
    if (!isoStr) return 0;
    const t = Date.parse(isoStr);
    return isNaN(t) ? 0 : t;
  },

  _queueKey(collectionName, docId) {
    return `${collectionName}::${String(docId)}`;
  },

  _loadQueue() {
    const q = this._readJson(SYNC_KEYS.QUEUE, {});
    return q && typeof q === 'object' && !Array.isArray(q) ? q : {};
  },

  _saveQueue(queue) {
    this._writeJson(SYNC_KEYS.QUEUE, queue);
    this._status.pendingCount = Object.keys(queue).length;
  },

  _loadSeen() {
    const s = this._readJson(SYNC_KEYS.SEEN, {});
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  },

  _saveSeen(seen) {
    this._writeJson(SYNC_KEYS.SEEN, seen);
  },

  _markSeen(collectionName, docId, present = true) {
    const seen = this._loadSeen();
    const list = new Set(Array.isArray(seen[collectionName]) ? seen[collectionName] : []);
    if (present) list.add(String(docId));
    else list.delete(String(docId));
    seen[collectionName] = Array.from(list);
    this._saveSeen(seen);
  },

  _saveMeta(patch) {
    const meta = { ...this._readJson(SYNC_KEYS.META, {}), ...patch };
    this._writeJson(SYNC_KEYS.META, meta);
    if (patch.lastSyncedAt !== undefined) this._status.lastSyncedAt = patch.lastSyncedAt;
    if (patch.lastError !== undefined) this._status.lastError = patch.lastError;
  },

  _updateStatus(state, lastError = undefined) {
    this._status.state = state;
    this._status.pendingCount = this.getPendingCount();
    if (lastError !== undefined) {
      this._status.lastError = lastError;
      this._saveMeta({ lastError });
    }
    const snap = this.getSyncStatus();
    this._statusListeners.forEach(fn => {
      try { fn(snap); } catch {}
    });
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('cloud-sync-status', { detail: snap }));
    }
  },

  _clearRetry() {
    if (this._retryTimer) {
      clearTimeout(this._retryTimer);
      this._retryTimer = null;
    }
  },

  _scheduleRetry() {
    if (!this._isOnline() || this._retryTimer || this.getPendingCount() === 0) return;
    const delays = [5000, 15000, 45000, 120000];
    const delay = delays[Math.min(this._retryAttempt, delays.length - 1)];
    this._retryAttempt++;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      if (this._isOnline() && this.getPendingCount() > 0) {
        this.flushSyncQueue();
      }
    }, delay);
  },

  _scheduleFlush(delayMs = 800) {
    if (this._flushTimer) clearTimeout(this._flushTimer);
    if (!this._isOnline()) {
      this._updateStatus('offline');
      return;
    }
    this._updateStatus('pending');
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      if (this._isOnline()) this.flushSyncQueue();
    }, delayMs);
  },

  _emitDataUpdated(sections) {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('cloud-sync-updated', { detail: { sections } }));
    }
  },

  // ── Offline Queue API ──

  queueUpsert(collectionName, docId, data, debounceMs = 800) {
    const id = String(docId || '').trim();
    if (!collectionName || !id || !data) return;
    const updatedAt = data.updatedAt || new Date().toISOString();
    const cleanData = this._sanitize({ ...data, updatedAt });
    const queue = this._loadQueue();
    queue[this._queueKey(collectionName, id)] = {
      collection: collectionName,
      docId: id,
      op: 'upsert',
      data: cleanData,
      updatedAt
    };
    this._saveQueue(queue);
    this._scheduleFlush(debounceMs);
  },

  queueDelete(collectionName, docId, debounceMs = 300) {
    const id = String(docId || '').trim();
    if (!collectionName || !id) return;
    const updatedAt = new Date().toISOString();
    const queue = this._loadQueue();
    queue[this._queueKey(collectionName, id)] = {
      collection: collectionName,
      docId: id,
      op: 'delete',
      data: null,
      updatedAt
    };
    this._saveQueue(queue);
    this._scheduleFlush(debounceMs);
  },

  /** Push all queued offline changes (upserts & deletes) to Firestore */
  async flushSyncQueue() {
    if (this._flushing) return { flushed: 0, remaining: this.getPendingCount(), busy: true };
    const snapshot = Object.entries(this._loadQueue());
    if (snapshot.length === 0) {
      if (this._isOnline()) this._updateStatus(this.initialized ? 'synced' : 'idle', null);
      return { flushed: 0, remaining: 0 };
    }

    if (!this._isOnline()) {
      this._updateStatus('offline');
      return { flushed: 0, remaining: snapshot.length, offline: true };
    }

    this._flushing = true;
    this._updateStatus('syncing');

    try {
      const ok = await this.init();
      const uid = this.getUid();
      if (!ok || !_db || !uid) {
        if (!uid) {
          this._updateStatus('idle', null);
          return { flushed: 0, remaining: snapshot.length, unauthenticated: true };
        }
        this._scheduleRetry();
        return { flushed: 0, remaining: snapshot.length, error: 'Firebase unavailable' };
      }

      const { doc, setDoc, deleteDoc } = this._firestore;
      let flushed = 0;
      let lastErr = null;

      for (const [key, entry] of snapshot) {
        if (!entry || !entry.collection || !entry.docId) {
          const q = this._loadQueue();
          delete q[key];
          this._saveQueue(q);
          continue;
        }
        try {
          const ref = doc(_db, 'users', uid, entry.collection, String(entry.docId));
          if (entry.op === 'delete') {
            await deleteDoc(ref);
            this._markSeen(entry.collection, entry.docId, false);
          } else {
            await setDoc(ref, this._sanitize(entry.data), { merge: true });
            this._markSeen(entry.collection, entry.docId, true);
          }
          // Only remove if not superseded by a newer local change during upload
          const liveQueue = this._loadQueue();
          const cur = liveQueue[key];
          if (cur && cur.updatedAt === entry.updatedAt && cur.op === entry.op) {
            delete liveQueue[key];
            this._saveQueue(liveQueue);
          }
          flushed++;
        } catch (err) {
          lastErr = err;
          console.warn(`Sync queue op failed (${key}):`, err?.message || err);
        }
      }

      const remaining = this.getPendingCount();
      if (remaining === 0) {
        this._retryAttempt = 0;
        this._clearRetry();
        this._saveMeta({ lastSyncedAt: new Date().toISOString(), lastError: null });
        this._updateStatus('synced', null);
      } else if (!this._isOnline()) {
        this._updateStatus('offline', lastErr?.message || null);
      } else {
        this._updateStatus('error', lastErr?.message || 'Some items pending retry');
        this._scheduleRetry();
      }
      return { flushed, remaining, error: lastErr?.message || null };
    } finally {
      this._flushing = false;
    }
  },

  // ── Generic Collection Merge (LWW + Tombstones + First-time Migration) ──

  async _syncCollection(collectionName, localKey, idField, sortFn) {
    const localRaw = this._readJson(localKey, []);
    const localArr = Array.isArray(localRaw) ? localRaw.filter(x => x && typeof x === 'object' && x[idField]) : [];

    const uid = this.getUid();
    if (!this.initialized || !_db || !uid) return { items: localArr, changed: false };

    const queue = this._loadQueue();
    const seen = this._loadSeen();
    const seenSet = new Set(Array.isArray(seen[collectionName]) ? seen[collectionName] : []);

    const { collection, getDocs } = this._firestore;
    const snap = await getDocs(collection(_db, 'users', uid, collectionName));
    const remoteMap = new Map();
    snap.forEach(d => {
      const data = d.data();
      if (data && typeof data === 'object') {
        const id = String(data[idField] || d.id);
        remoteMap.set(id, { ...data, [idField]: id });
      }
    });

    const localMap = new Map();
    localArr.forEach(item => {
      localMap.set(String(item[idField]), item);
    });

    const mergedMap = new Map();
    const newSeen = new Set();
    let changed = false;

    const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
    for (const id of allIds) {
      const qEntry = queue[this._queueKey(collectionName, id)];
      const loc = localMap.get(id);
      const rem = remoteMap.get(id);

      if (qEntry && qEntry.op === 'delete') {
        // Pending local delete — keep deleted locally, wait for flush
        continue;
      }

      if (qEntry && qEntry.op === 'upsert') {
        // Pending local upsert — keep local version until pushed
        mergedMap.set(id, loc || qEntry.data);
        if (rem) newSeen.add(id);
        continue;
      }

      if (loc && rem) {
        newSeen.add(id);
        const lMs = this._toMs(loc.updatedAt || loc.createdAt);
        const rMs = this._toMs(rem.updatedAt || rem.createdAt);
        if (rMs > lMs) {
          mergedMap.set(id, rem);
          if (JSON.stringify(loc) !== JSON.stringify(rem)) changed = true;
        } else if (lMs > rMs) {
          mergedMap.set(id, loc);
          this.queueUpsert(collectionName, id, loc, 200);
        } else {
          // Equal timestamps (or legacy without updatedAt): prefer remote
          mergedMap.set(id, rem);
          if (JSON.stringify(loc) !== JSON.stringify(rem)) changed = true;
        }
      } else if (rem && !loc) {
        mergedMap.set(id, rem);
        newSeen.add(id);
        changed = true;
      } else if (loc && !rem) {
        if (seenSet.has(id) && remoteMap.size > 0) {
          // Was previously on Firestore, now gone -> deleted on another device
          changed = true;
        } else {
          // Created locally before cloud sync (or cloud collection empty) -> keep & queue upload!
          const stamped = { ...loc, updatedAt: loc.updatedAt || loc.createdAt || new Date().toISOString() };
          mergedMap.set(id, stamped);
          this.queueUpsert(collectionName, id, stamped, 200);
        }
      }
    }

    const mergedArr = Array.from(mergedMap.values());
    if (typeof sortFn === 'function') mergedArr.sort(sortFn);

    this._writeJson(localKey, mergedArr);
    seen[collectionName] = Array.from(newSeen);
    this._saveSeen(seen);

    return { items: mergedArr, changed };
  },

  async _syncSingleDoc(docId, localKey, wrapPayload = false) {
    const uid = this.getUid();
    if (!this.initialized || !_db || !uid) return { changed: false };
    const queue = this._loadQueue();
    const qEntry = queue[this._queueKey('app_data', docId)];
    if (qEntry) return { changed: false }; // Local edit queued, don't overwrite

    const { doc, getDoc } = this._firestore;
    const snap = await getDoc(doc(_db, 'users', uid, 'app_data', docId));
    const localRaw = this._readJson(localKey, null);
    const localMeta = this._readJson(SYNC_KEYS.META, {});
    const localUpdatedAt = (localRaw && typeof localRaw === 'object' && localRaw.updatedAt)
      || localMeta[`doc_${docId}_updatedAt`]
      || null;

    if (!snap.exists()) {
      if (localRaw !== null) {
        const ts = localUpdatedAt || new Date().toISOString();
        const payload = wrapPayload
          ? { value: this._sanitize(localRaw), updatedAt: ts }
          : this._sanitize({ ...localRaw, updatedAt: ts });
        this.queueUpsert('app_data', docId, payload, 200);
      }
      return { changed: false };
    }

    const remoteData = snap.data();
    const remMs = this._toMs(remoteData?.updatedAt);
    const locMs = this._toMs(localUpdatedAt);

    if (localRaw === null || remMs > locMs) {
      const valueToStore = wrapPayload ? (remoteData.value ?? {}) : remoteData;
      this._writeJson(localKey, valueToStore);
      this._saveMeta({ [`doc_${docId}_updatedAt`]: remoteData.updatedAt || new Date().toISOString() });
      return { changed: true, data: valueToStore };
    }
    if (locMs > remMs) {
      const payload = wrapPayload
        ? { value: this._sanitize(localRaw), updatedAt: localUpdatedAt }
        : this._sanitize({ ...localRaw, updatedAt: localUpdatedAt });
      this.queueUpsert('app_data', docId, payload, 200);
    }
    return { changed: false };
  },

  /** Full two-way sync: push queued offline changes, then pull & merge all collections */
  async syncAll({ reason = 'manual' } = {}) {
    if (this._syncing) return { busy: true };
    if (!this._isOnline()) {
      this._updateStatus('offline');
      return { offline: true };
    }

    this._syncing = true;
    this._updateStatus('syncing');

    try {
      const ok = await this.init();
      const uid = this.getUid();
      if (!ok || !_db) {
        this._scheduleRetry();
        return { error: 'Firebase unavailable' };
      }
      if (!uid) {
        this._updateStatus('idle', null);
        return { unauthenticated: true };
      }

      // 1. Push any pending offline edits/deletes first
      await this.flushSyncQueue();

      // 2. Pull & merge every persisted dataset
      const updatedSections = [];
      const [evRes, tkRes, mlRes, glRes, gdRes, crRes] = await Promise.allSettled([
        this._syncCollection('events', SYNC_KEYS.EVENTS, 'id', (a, b) => String(a.date || '').localeCompare(String(b.date || ''))),
        this._syncCollection('tickets', SYNC_KEYS.TICKETS, 'id', (a, b) => String(a.date || '').localeCompare(String(b.date || ''))),
        this._syncCollection('money_ledger', SYNC_KEYS.MONEY_LEDGER, 'ticketId', (a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
        this._syncSingleDoc('generator_live', SYNC_KEYS.GEN_LIVE, false),
        this._syncSingleDoc('generator_draft', SYNC_KEYS.GEN_DRAFT, false),
        this._syncSingleDoc('custom_rakes', SYNC_KEYS.CUSTOM_RAKES, true)
      ]);

      if (evRes.status === 'fulfilled' && evRes.value.changed) updatedSections.push('events');
      if (tkRes.status === 'fulfilled' && tkRes.value.changed) updatedSections.push('tickets');
      if (mlRes.status === 'fulfilled' && mlRes.value.changed) updatedSections.push('money_ledger');
      if (glRes.status === 'fulfilled' && glRes.value.changed) updatedSections.push('generator_live');
      if (gdRes.status === 'fulfilled' && gdRes.value.changed) updatedSections.push('generator_draft');
      if (crRes.status === 'fulfilled' && crRes.value.changed) updatedSections.push('custom_rakes');

      // 3. Immediately flush any local-only records that were queued during merge
      if (this.getPendingCount() > 0) {
        await this.flushSyncQueue();
      }

      // Capture any sync error if one of the collections failed
      const rejected = [evRes, tkRes, mlRes, glRes, gdRes, crRes].find(r => r.status === 'rejected');
      if (rejected) {
        console.warn('Partial cloud sync error:', rejected.reason);
      }

      // 3. Flush any local-only records newly queued during step 2 (first-time backup/migration)
      if (this.getPendingCount() > 0) {
        await this.flushSyncQueue();
      }

      if (updatedSections.length > 0) {
        this._emitDataUpdated(updatedSections);
      }

      if (this.getPendingCount() === 0 && !rejected) {
        this._retryAttempt = 0;
        this._clearRetry();
        this._saveMeta({ lastSyncedAt: new Date().toISOString(), lastError: null });
        this._updateStatus('synced', null);
      } else if (rejected) {
        this._updateStatus('error', rejected.reason?.message || 'Partial sync failed');
      }

      return { ok: !rejected, updatedSections, pendingCount: this.getPendingCount(), reason };
    } catch (err) {
      console.warn('Cloud sync failed:', err);
      this._updateStatus(this._isOnline() ? 'error' : 'offline', err?.message || 'Sync failed');
      this._scheduleRetry();
      return { error: err?.message || 'Sync failed' };
    } finally {
      this._syncing = false;
    }
  },

  /** Force-upload every local record (events, tickets, money ledger, template, rakes) to Firebase */
  async uploadAllLocalToCloud() {
    const events = this._loadEventsLocal();
    const tickets = this._readJson(SYNC_KEYS.TICKETS, []);
    const ledger = this._readJson(SYNC_KEYS.MONEY_LEDGER, []);
    const genLive = this._readJson(SYNC_KEYS.GEN_LIVE, null);
    const genDraft = this._readJson(SYNC_KEYS.GEN_DRAFT, null);
    const customRakes = this._readJson(SYNC_KEYS.CUSTOM_RAKES, null);

    events.forEach(ev => {
      if (ev && ev.id) this.queueUpsert('events', ev.id, { ...ev, updatedAt: ev.updatedAt || new Date().toISOString() }, 50);
    });
    if (Array.isArray(tickets)) {
      tickets.forEach(t => {
        if (t && t.id) this.queueUpsert('tickets', t.id, { ...t, updatedAt: t.updatedAt || new Date().toISOString() }, 50);
      });
    }
    if (Array.isArray(ledger)) {
      ledger.forEach(m => {
        if (m && m.ticketId) this.queueUpsert('money_ledger', m.ticketId, { ...m, updatedAt: m.updatedAt || new Date().toISOString() }, 50);
      });
    }
    if (genLive && typeof genLive === 'object') {
      this.syncSingleDocLocal('generator_live', genLive, false, 50);
    }
    if (genDraft && typeof genDraft === 'object') {
      this.syncSingleDocLocal('generator_draft', genDraft, false, 50);
    }
    if (customRakes && typeof customRakes === 'object') {
      this.syncSingleDocLocal('custom_rakes', customRakes, true, 50);
    }

    return await this.flushSyncQueue();
  },

  /** Helper for single-doc modules (Template Live/Draft, Custom Rakes) */
  syncSingleDocLocal(docId, value, wrapPayload = false, debounceMs = 1200) {
    const ts = new Date().toISOString();
    this._saveMeta({ [`doc_${docId}_updatedAt`]: ts });
    const payload = wrapPayload
      ? { value: this._sanitize(value), updatedAt: ts }
      : this._sanitize({ ...value, updatedAt: ts });
    this.queueUpsert('app_data', docId, payload, debounceMs);
  },

  // ── Events API (backward compatible + offline queue) ──

  /** Save a user event locally immediately and queue/sync to Firestore */
  async saveEvent(event) {
    const stamped = { ...event, updatedAt: event.updatedAt || new Date().toISOString() };
    this._saveEventLocal(stamped);
    this.queueUpsert('events', stamped.id, stamped, 200);

    if (!this._isOnline()) return { success: true, local: true, queued: true };
    if (!this.initialized || !_db) return { success: true, local: true, queued: true };

    return { success: true, synced: true, queued: true };
  },

  /** Load all events (local-first; merges with Firestore when online) */
  async loadEvents() {
    const local = this._loadEventsLocal();
    if (!this._isOnline() || !this.initialized || !_db) return local;

    try {
      const res = await this._syncCollection('events', SYNC_KEYS.EVENTS, 'id', (a, b) => String(a.date || '').localeCompare(String(b.date || '')));
      return res.items;
    } catch (err) {
      console.error('Firestore load error:', err);
      return local;
    }
  },

  /** Delete an event locally immediately and queue tombstone for Firestore */
  async deleteEvent(eventId) {
    this._deleteEventLocal(eventId);
    this.queueDelete('events', eventId, 150);
  },

  // ── Local storage helpers ──

  _loadEventsLocal() {
    const arr = this._readJson(SYNC_KEYS.EVENTS, []);
    return Array.isArray(arr) ? arr : [];
  },

  _saveAllEventsLocal(events) {
    this._writeJson(SYNC_KEYS.EVENTS, events);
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
    return Array.from(map.values()).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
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
      return JSON.parse(localStorage.getItem(SYNC_KEYS.TRAIN_NAMES) || '{}');
    } catch { return {}; }
  },

  _saveTrainNameLocal(trainNo, trainName) {
    const map = this._loadTrainNamesLocal();
    map[String(trainNo)] = { name: trainName, updatedAt: new Date().toISOString() };
    try {
      localStorage.setItem(SYNC_KEYS.TRAIN_NAMES, JSON.stringify(map));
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

    if (!this._isOnline() || !this.initialized || !_db || !this._firestore?.getDoc) return null;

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

  /** Save train name to localStorage and queue/sync to Firestore DB */
  async saveTrainName(trainNo, trainName) {
    const num = String(trainNo || '').trim();
    const name = String(trainName || '').trim();
    if (!num || this._isGenericTrainName(num, name)) return false;

    this._saveTrainNameLocal(num, name);
    this.queueUpsert('train_names', num, {
      trainNo: num,
      trainName: name,
      updatedAt: new Date().toISOString()
    }, 1500);
    return true;
  },
};

/** Generate unique ID */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

window.FirebaseManager = FirebaseManager;
window.generateId = generateId;
