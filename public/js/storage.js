/**
 * ApiLatency Storage Utility
 * Centralizes all browser localStorage operations using the five canonical keys.
 * No other module should call window.localStorage directly.
 */
(function (window) {
  'use strict';

  const KEYS = Object.freeze({
    APPLICATIONS: 'apilatency_applications',
    ENDPOINTS: 'apilatency_api_endpoints',
    AUTH_CONFIG: 'apilatency_auth_config',
    HISTORY: 'apilatency_monitoring_history',
    SETTINGS: 'apilatency_settings'
  });

  const DEFAULT_SETTINGS = Object.freeze({
    fastThresholdMs: 300,
    slowThresholdMs: 1000,
    requestTimeoutMs: 10000,
    confirmMutatingRequests: true,
    maxHistoryEntries: 1000,
    theme: 'light'
  });

  function generateId(prefix = 'id') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function safeParse(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (_err) {
      return fallback;
    }
  }

  // Generic low-level storage operations
  function get(key, fallback = []) {
    try {
      return safeParse(window.localStorage.getItem(key), fallback);
    } catch (_err) {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
        throw new Error('Browser localStorage quota exceeded. Clear old request history in Settings or History.');
      }
      throw new Error('Unable to save data to browser localStorage.');
    }
  }

  function update(key, id, patch) {
    const items = get(key, []);
    if (!Array.isArray(items)) return null;
    const idx = items.findIndex((item) => item && item.id === id);
    if (idx === -1) return null;
    const updated = {
      ...items[idx],
      ...patch,
      id: items[idx].id,
      updatedAt: new Date().toISOString()
    };
    items[idx] = updated;
    save(key, items);
    return updated;
  }

  function remove(key, id) {
    const items = get(key, []);
    if (!Array.isArray(items)) return false;
    const filtered = items.filter((item) => item && item.id !== id);
    if (filtered.length === items.length) return false;
    save(key, filtered);
    return true;
  }

  function clear(key) {
    try {
      window.localStorage.removeItem(key);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function clearAll() {
    Object.values(KEYS).forEach((key) => clear(key));
  }

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function normalizePath(path) {
    const trimmed = String(path || '').trim();
    if (!trimmed) return '';
    return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  }

  function buildFullUrl(app, endpoint, opts = {}) {
    if (!app || !endpoint) return '';
    const base = normalizeBaseUrl(app.baseUrl);
    const rawPath = normalizePath(endpoint.path);
    let urlString = `${base}${rawPath}`;

    let url;
    try {
      url = new URL(urlString);
    } catch (_err) {
      return urlString;
    }

    const params = Array.isArray(endpoint.queryParams) ? endpoint.queryParams : [];
    params.forEach((param) => {
      if (param && String(param.key || '').trim() !== '') {
        url.searchParams.append(String(param.key).trim(), String(param.value ?? ''));
      }
    });

    if (opts.apiKeyQueryParam && opts.apiKeyQueryParam.name && opts.apiKeyQueryParam.value) {
      url.searchParams.set(opts.apiKeyQueryParam.name, opts.apiKeyQueryParam.value);
    }

    return url.toString();
  }

  function dispatchChange(eventName, detail = {}) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  // Domain helpers
  const apps = {
    getAll() {
      const list = get(KEYS.APPLICATIONS, []);
      return Array.isArray(list) ? list : [];
    },
    getById(id) {
      return this.getAll().find((a) => a.id === id) || null;
    },
    create(data) {
      const now = new Date().toISOString();
      const record = {
        id: generateId('app'),
        name: String(data.name || '').trim(),
        baseUrl: normalizeBaseUrl(data.baseUrl),
        description: String(data.description || '').trim(),
        environment: data.environment || 'Development',
        createdAt: now,
        updatedAt: now
      };
      const all = this.getAll();
      all.push(record);
      save(KEYS.APPLICATIONS, all);
      dispatchChange('apilatency:data-changed', { entity: 'application', action: 'create', id: record.id });
      return record;
    },
    update(id, patch) {
      const cleaned = {
        ...patch
      };
      if (cleaned.name !== undefined) cleaned.name = String(cleaned.name).trim();
      if (cleaned.baseUrl !== undefined) cleaned.baseUrl = normalizeBaseUrl(cleaned.baseUrl);
      if (cleaned.description !== undefined) cleaned.description = String(cleaned.description).trim();
      const updated = update(KEYS.APPLICATIONS, id, cleaned);
      if (updated) {
        dispatchChange('apilatency:data-changed', { entity: 'application', action: 'update', id });
      }
      return updated;
    },
    delete(id) {
      const deleted = remove(KEYS.APPLICATIONS, id);
      if (deleted) {
        // Cascade remove associated endpoints, auth config, and history
        const remainingEndpoints = endpoints.getAll().filter((ep) => ep.appId !== id);
        save(KEYS.ENDPOINTS, remainingEndpoints);

        auth.removeForApp(id);

        const remainingHistory = history.getAll().filter((h) => h.appId !== id);
        save(KEYS.HISTORY, remainingHistory);

        dispatchChange('apilatency:data-changed', { entity: 'application', action: 'delete', id });
      }
      return deleted;
    }
  };

  const endpoints = {
    getAll() {
      const list = get(KEYS.ENDPOINTS, []);
      return Array.isArray(list) ? list : [];
    },
    getById(id) {
      return this.getAll().find((ep) => ep.id === id) || null;
    },
    getByApp(appId) {
      return this.getAll().filter((ep) => ep.appId === appId);
    },
    create(data) {
      const now = new Date().toISOString();
      const method = String(data.method || 'GET').toUpperCase();
      const supportsBody = ['POST', 'PUT', 'PATCH'].includes(method);
      const record = {
        id: generateId('api'),
        appId: String(data.appId || ''),
        name: String(data.name || '').trim(),
        method,
        path: normalizePath(data.path),
        description: String(data.description || '').trim(),
        authRequired: Boolean(data.authRequired),
        headers: Array.isArray(data.headers)
          ? data.headers
              .filter((h) => h && String(h.key || '').trim() !== '')
              .map((h) => ({ key: String(h.key).trim(), value: String(h.value ?? '') }))
          : [],
        queryParams: Array.isArray(data.queryParams)
          ? data.queryParams
              .filter((p) => p && String(p.key || '').trim() !== '')
              .map((p) => ({ key: String(p.key).trim(), value: String(p.value ?? '') }))
          : [],
        body: supportsBody ? String(data.body || '') : '',
        createdAt: now,
        updatedAt: now
      };
      const all = this.getAll();
      all.push(record);
      save(KEYS.ENDPOINTS, all);
      dispatchChange('apilatency:data-changed', { entity: 'endpoint', action: 'create', id: record.id });
      return record;
    },
    update(id, patch) {
      const cleaned = { ...patch };
      if (cleaned.name !== undefined) cleaned.name = String(cleaned.name).trim();
      if (cleaned.method !== undefined) cleaned.method = String(cleaned.method).toUpperCase();
      if (cleaned.path !== undefined) cleaned.path = normalizePath(cleaned.path);
      if (cleaned.description !== undefined) cleaned.description = String(cleaned.description).trim();
      if (cleaned.authRequired !== undefined) cleaned.authRequired = Boolean(cleaned.authRequired);
      if (cleaned.headers !== undefined) {
        cleaned.headers = (Array.isArray(cleaned.headers) ? cleaned.headers : [])
          .filter((h) => h && String(h.key || '').trim() !== '')
          .map((h) => ({ key: String(h.key).trim(), value: String(h.value ?? '') }));
      }
      if (cleaned.queryParams !== undefined) {
        cleaned.queryParams = (Array.isArray(cleaned.queryParams) ? cleaned.queryParams : [])
          .filter((p) => p && String(p.key || '').trim() !== '')
          .map((p) => ({ key: String(p.key).trim(), value: String(p.value ?? '') }));
      }
      if (cleaned.method && !['POST', 'PUT', 'PATCH'].includes(cleaned.method)) {
        cleaned.body = '';
      }
      const updated = update(KEYS.ENDPOINTS, id, cleaned);
      if (updated) {
        dispatchChange('apilatency:data-changed', { entity: 'endpoint', action: 'update', id });
      }
      return updated;
    },
    delete(id) {
      const deleted = remove(KEYS.ENDPOINTS, id);
      if (deleted) {
        const remainingHistory = history.getAll().filter((h) => h.apiId !== id);
        save(KEYS.HISTORY, remainingHistory);
        dispatchChange('apilatency:data-changed', { entity: 'endpoint', action: 'delete', id });
      }
      return deleted;
    }
  };

  const auth = {
    getAll() {
      const raw = get(KEYS.AUTH_CONFIG, {});
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    },
    getByApp(appId) {
      const map = this.getAll();
      return map[appId] || { type: 'none', updatedAt: null };
    },
    saveForApp(appId, config) {
      if (!appId) return null;
      const map = this.getAll();
      const type = ['none', 'bearer', 'apikey'].includes(config.type) ? config.type : 'none';
      const entry = {
        appId,
        type,
        token: type === 'bearer' ? String(config.token || '').trim() : '',
        apiKeyPlacement: type === 'apikey' ? (config.apiKeyPlacement === 'query' ? 'query' : 'header') : 'header',
        apiKeyName: type === 'apikey' ? String(config.apiKeyName || 'X-API-Key').trim() : '',
        apiKeyValue: type === 'apikey' ? String(config.apiKeyValue || '').trim() : '',
        updatedAt: new Date().toISOString()
      };
      map[appId] = entry;
      save(KEYS.AUTH_CONFIG, map);
      dispatchChange('apilatency:data-changed', { entity: 'auth', action: 'save', appId });
      return entry;
    },
    removeForApp(appId) {
      const map = this.getAll();
      if (map[appId]) {
        delete map[appId];
        save(KEYS.AUTH_CONFIG, map);
        dispatchChange('apilatency:data-changed', { entity: 'auth', action: 'delete', appId });
      }
    },
    // Returns safe non-secret metadata for rendering badges in the UI
    getSummary(appId) {
      const cfg = this.getByApp(appId);
      if (cfg.type === 'bearer') {
        const configured = Boolean(cfg.token);
        return {
          type: 'bearer',
          configured,
          label: configured ? 'Bearer JWT configured' : 'Bearer JWT (missing token)'
        };
      }
      if (cfg.type === 'apikey') {
        const configured = Boolean(cfg.apiKeyName && cfg.apiKeyValue);
        return {
          type: 'apikey',
          configured,
          label: configured ? `API Key (${cfg.apiKeyName})` : 'API Key (incomplete)'
        };
      }
      return { type: 'none', configured: false, label: 'No Auth' };
    }
  };

  function computeMetrics(records) {
    if (!records || records.length === 0) {
      return {
        total: 0,
        successCount: 0,
        failCount: 0,
        successRate: 0,
        last: null,
        avgMs: null,
        minMs: null,
        maxMs: null
      };
    }

    const sorted = [...records].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const durations = records
      .map((r) => Number(r.responseTime))
      .filter((v) => Number.isFinite(v) && v >= 0);

    const successCount = records.filter((r) => r.success).length;
    const failCount = records.length - successCount;
    const avgMs = durations.length ? Math.round((durations.reduce((s, v) => s + v, 0) / durations.length) * 100) / 100 : null;
    const minMs = durations.length ? Math.min(...durations) : null;
    const maxMs = durations.length ? Math.max(...durations) : null;

    return {
      total: records.length,
      successCount,
      failCount,
      successRate: Math.round((successCount / records.length) * 1000) / 10,
      last: sorted[0],
      avgMs,
      minMs,
      maxMs
    };
  }

  const history = {
    getAll() {
      const list = get(KEYS.HISTORY, []);
      if (!Array.isArray(list)) return [];
      return list.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    },
    getByApi(apiId) {
      return this.getAll().filter((h) => h.apiId === apiId);
    },
    getByApp(appId) {
      return this.getAll().filter((h) => h.appId === appId);
    },
    add(entry) {
      const currentSettings = settings.get();
      const maxEntries = Math.max(50, Number(currentSettings.maxHistoryEntries) || 1000);
      const record = {
        id: generateId('run'),
        apiId: entry.apiId,
        appId: entry.appId,
        appName: entry.appName || '',
        apiName: entry.apiName || '',
        method: String(entry.method || 'GET').toUpperCase(),
        endpoint: entry.endpoint || '',
        responseTime: Number.isFinite(Number(entry.responseTime)) ? Math.round(Number(entry.responseTime) * 100) / 100 : 0,
        statusCode: entry.statusCode !== undefined && entry.statusCode !== null ? Number(entry.statusCode) : null,
        statusText: entry.statusText || '',
        success: Boolean(entry.success),
        errorType: entry.errorType || null,
        errorMessage: entry.errorMessage || null,
        timestamp: entry.timestamp || new Date().toISOString()
      };

      const all = this.getAll();
      all.unshift(record);
      const trimmed = all.slice(0, maxEntries);
      save(KEYS.HISTORY, trimmed);
      dispatchChange('apilatency:history-updated', { record });
      return record;
    },
    delete(id) {
      const deleted = remove(KEYS.HISTORY, id);
      if (deleted) {
        dispatchChange('apilatency:history-updated', { deletedId: id });
      }
      return deleted;
    },
    clear() {
      save(KEYS.HISTORY, []);
      dispatchChange('apilatency:history-updated', { cleared: true });
    },
    getStatsForApi(apiId, subset) {
      const source = Array.isArray(subset) ? subset.filter((h) => h.apiId === apiId) : this.getByApi(apiId);
      return computeMetrics(source);
    },
    computeMetrics
  };

  function normalizeTheme(value) {
    return value === 'dark' ? 'dark' : 'light';
  }

  const settings = {
    get() {
      const stored = get(KEYS.SETTINGS, {});
      const merged = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
      merged.fastThresholdMs = Math.max(10, Number(merged.fastThresholdMs) || DEFAULT_SETTINGS.fastThresholdMs);
      merged.slowThresholdMs = Math.max(merged.fastThresholdMs + 1, Number(merged.slowThresholdMs) || DEFAULT_SETTINGS.slowThresholdMs);
      merged.requestTimeoutMs = Math.max(1000, Number(merged.requestTimeoutMs) || DEFAULT_SETTINGS.requestTimeoutMs);
      merged.maxHistoryEntries = Math.max(50, Number(merged.maxHistoryEntries) || DEFAULT_SETTINGS.maxHistoryEntries);
      merged.confirmMutatingRequests = Boolean(merged.confirmMutatingRequests);
      merged.theme = normalizeTheme(merged.theme);
      return merged;
    },
    save(patch) {
      const current = this.get();
      const next = {
        ...current,
        ...patch
      };
      next.fastThresholdMs = Math.max(10, Number(next.fastThresholdMs) || DEFAULT_SETTINGS.fastThresholdMs);
      next.slowThresholdMs = Math.max(next.fastThresholdMs + 1, Number(next.slowThresholdMs) || DEFAULT_SETTINGS.slowThresholdMs);
      next.requestTimeoutMs = Math.max(1000, Number(next.requestTimeoutMs) || DEFAULT_SETTINGS.requestTimeoutMs);
      next.maxHistoryEntries = Math.max(50, Number(next.maxHistoryEntries) || DEFAULT_SETTINGS.maxHistoryEntries);
      next.confirmMutatingRequests = Boolean(next.confirmMutatingRequests);
      next.theme = normalizeTheme(next.theme);
      save(KEYS.SETTINGS, next);
      dispatchChange('apilatency:settings-updated', { settings: next });
      if (next.theme !== current.theme) {
        dispatchChange('apilatency:theme-changed', { theme: next.theme });
      }
      return next;
    },
    reset() {
      const prevTheme = this.get().theme;
      save(KEYS.SETTINGS, { ...DEFAULT_SETTINGS });
      dispatchChange('apilatency:settings-updated', { settings: { ...DEFAULT_SETTINGS } });
      if (DEFAULT_SETTINGS.theme !== prevTheme) {
        dispatchChange('apilatency:theme-changed', { theme: DEFAULT_SETTINGS.theme });
      }
      return { ...DEFAULT_SETTINGS };
    },
    defaults: DEFAULT_SETTINGS
  };

  function getStorageUsage() {
    let totalBytes = 0;
    const breakdown = {};
    Object.entries(KEYS).forEach(([label, key]) => {
      try {
        const raw = window.localStorage.getItem(key) || '';
        const bytes = new Blob([raw]).size;
        breakdown[label] = { key, bytes };
        totalBytes += bytes;
      } catch (_err) {
        breakdown[label] = { key, bytes: 0 };
      }
    });
    return { totalBytes, breakdown };
  }

  window.ApiLatencyStorage = {
    KEYS,
    generateId,
    get,
    save,
    update,
    remove,
    clear,
    clearAll,
    buildFullUrl,
    normalizeBaseUrl,
    normalizePath,
    apps,
    endpoints,
    auth,
    history,
    settings,
    getStorageUsage
  };
})(window);
