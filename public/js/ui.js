/**
 * ApiLatency Shared UI Utilities
 * Handles escaping, badges, latency coloring, toasts, confirmations, and sidebar toggling.
 */
(function (window) {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMs(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—';
    const num = Number(ms);
    if (num >= 1000) return `${Math.round(num)} ms`;
    return `${num % 1 === 0 ? num : num.toFixed(1)} ms`;
  }

  function getLatencyLevel(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return 'none';
    const { fastThresholdMs, slowThresholdMs } = window.ApiLatencyStorage.settings.get();
    const val = Number(ms);
    if (val < fastThresholdMs) return 'fast';
    if (val <= slowThresholdMs) return 'medium';
    return 'slow';
  }

  function getLatencyColorHex(ms) {
    const level = getLatencyLevel(ms);
    if (level === 'fast') return '#10b981';
    if (level === 'medium') return '#f59e0b';
    if (level === 'slow') return '#ef4444';
    return '#94a3b8';
  }

  function renderLatencyPill(ms) {
    const level = getLatencyLevel(ms);
    return `<span class="latency-pill latency-${level}">${escapeHtml(formatMs(ms))}</span>`;
  }

  function renderMethodBadge(method) {
    const m = String(method || 'GET').toUpperCase();
    return `<span class="method-badge method-${escapeHtml(m)}">${escapeHtml(m)}</span>`;
  }

  function renderEnvBadge(env) {
    const safe = escapeHtml(env || 'Development');
    return `<span class="env-badge env-${safe}">${safe}</span>`;
  }

  function renderStatusBadge(statusCode, success, errorType) {
    if (statusCode === null || statusCode === undefined) {
      if (errorType === 'timeout') {
        return `<span class="status-badge status-err"><i class="bi bi-hourglass-split"></i> Timeout</span>`;
      }
      if (errorType === 'cors_or_network') {
        return `<span class="status-badge status-err"><i class="bi bi-wifi-off"></i> Network / CORS</span>`;
      }
      return `<span class="status-badge status-none">—</span>`;
    }
    const code = Number(statusCode);
    let cls = 'status-none';
    if (code >= 200 && code < 300) cls = 'status-2xx';
    else if (code >= 300 && code < 400) cls = 'status-3xx';
    else if (code >= 400 && code < 500) cls = 'status-4xx';
    else if (code >= 500) cls = 'status-5xx';

    const icon = success ? 'bi-check-circle-fill' : 'bi-x-circle-fill';
    return `<span class="status-badge ${cls}"><i class="bi ${icon}"></i> ${code}</span>`;
  }

  function renderAuthBadge(appId) {
    const summary = window.ApiLatencyStorage.auth.getSummary(appId);
    if (summary.type === 'none') {
      return `<span class="auth-badge auth-none"><i class="bi bi-unlock"></i> ${escapeHtml(summary.label)}</span>`;
    }
    if (summary.configured) {
      return `<span class="auth-badge auth-configured"><i class="bi bi-shield-lock-fill"></i> ${escapeHtml(summary.label)}</span>`;
    }
    return `<span class="auth-badge auth-missing"><i class="bi bi-exclamation-triangle-fill"></i> ${escapeHtml(summary.label)}</span>`;
  }

  function formatTimestamp(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  function formatRelativeTime(iso) {
    if (!iso) return '—';
    const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 10) return 'just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return `${Math.round(diffHr / 24)}d ago`;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showToast(message, type = 'info', title = null) {
    const container = document.getElementById('al-toast-container');
    if (!container) return;

    const iconMap = {
      success: 'bi-check-circle-fill text-success',
      danger: 'bi-x-circle-fill text-danger',
      warning: 'bi-exclamation-triangle-fill text-warning',
      info: 'bi-info-circle-fill text-primary'
    };

    const el = document.createElement('div');
    el.className = 'toast al-toast show';
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex align-items-start gap-2 p-3">
        <i class="bi ${iconMap[type] || iconMap.info} fs-6 mt-1"></i>
        <div class="flex-grow-1 min-w-0">
          ${title ? `<div class="fw-semibold small mb-1">${escapeHtml(title)}</div>` : ''}
          <div class="small text-secondary">${escapeHtml(message)}</div>
        </div>
        <button type="button" class="btn-close btn-sm" aria-label="Close"></button>
      </div>
    `;

    el.querySelector('.btn-close').addEventListener('click', () => el.remove());
    container.appendChild(el);

    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, type === 'danger' ? 6000 : 3800);
  }

  function confirmAction({ title = 'Confirm Action', message = 'Are you sure?', confirmText = 'Confirm', confirmVariant = 'primary' } = {}) {
    return new Promise((resolve) => {
      const modalEl = document.getElementById('globalConfirmModal');
      if (!modalEl || !window.bootstrap) {
        resolve(window.confirm(message.replace(/<[^>]*>/g, '')));
        return;
      }

      const titleEl = document.getElementById('globalConfirmTitle');
      const bodyEl = document.getElementById('globalConfirmBody');
      const confirmBtn = document.getElementById('globalConfirmBtn');

      titleEl.textContent = title;
      bodyEl.innerHTML = message;
      confirmBtn.textContent = confirmText;
      confirmBtn.className = `btn btn-${confirmVariant}`;

      const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
      let settled = false;

      const cleanup = () => {
        confirmBtn.removeEventListener('click', onConfirm);
        modalEl.removeEventListener('hidden.bs.modal', onHide);
      };

      const onConfirm = () => {
        settled = true;
        cleanup();
        modal.hide();
        resolve(true);
      };

      const onHide = () => {
        if (!settled) {
          cleanup();
          resolve(false);
        }
      };

      confirmBtn.addEventListener('click', onConfirm);
      modalEl.addEventListener('hidden.bs.modal', onHide);
      modal.show();
    });
  }

  function renderThresholdLegend() {
    const { fastThresholdMs, slowThresholdMs } = window.ApiLatencyStorage.settings.get();
    return `
      <div class="threshold-legend">
        <span><span class="latency-pill latency-fast">&lt; ${fastThresholdMs} ms</span> Fast</span>
        <span><span class="latency-pill latency-medium">${fastThresholdMs}–${slowThresholdMs} ms</span> Moderate</span>
        <span><span class="latency-pill latency-slow">&gt; ${slowThresholdMs} ms</span> Slow</span>
      </div>
    `;
  }

  function isValidHttpUrl(value) {
    try {
      const parsed = new URL(String(value || '').trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_err) {
      return false;
    }
  }

  function getTheme() {
    return window.ApiLatencyStorage.settings.get().theme === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    document.documentElement.setAttribute('data-bs-theme', normalized);
    syncThemeToggleButton(normalized);
    return normalized;
  }

  function syncThemeToggleButton(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if (!btn) return;
    const isDark = theme === 'dark';
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('aria-pressed', String(isDark));
    btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
    btn.innerHTML = isDark
      ? '<i class="bi bi-sun-fill"></i><span class="d-none d-sm-inline">Light</span>'
      : '<i class="bi bi-moon-stars-fill"></i><span class="d-none d-sm-inline">Dark</span>';
  }

  function toggleTheme() {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    window.ApiLatencyStorage.settings.save({ theme: next });
    return applyTheme(next);
  }

  function getChartTheme() {
    const isDark = getTheme() === 'dark';
    return {
      gridColor: isDark ? 'rgba(148, 163, 184, 0.16)' : '#e2e8f0',
      tickColor: isDark ? '#94a3b8' : '#64748b',
      titleColor: isDark ? '#cbd5e1' : '#475569',
      legendColor: isDark ? '#cbd5e1' : '#334155',
      surfaceColor: isDark ? '#111827' : '#ffffff'
    };
  }

  function initTheme() {
    applyTheme(getTheme());
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.addEventListener('click', toggleTheme);
    }
    window.addEventListener('apilatency:theme-changed', (e) => {
      applyTheme(e.detail?.theme || getTheme());
    });
    window.addEventListener('storage', (e) => {
      if (e.key === window.ApiLatencyStorage.KEYS.SETTINGS) {
        const theme = getTheme();
        applyTheme(theme);
        window.dispatchEvent(new CustomEvent('apilatency:theme-changed', { detail: { theme } }));
      }
    });
  }

  // Mobile sidebar setup
  function initSidebar() {
    const btn = document.getElementById('mobileMenuBtn');
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!btn || !sidebar || !backdrop) return;

    const close = () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
    };

    btn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      backdrop.classList.toggle('open');
    });

    backdrop.addEventListener('click', close);
  }

  // Shared Application & Auth modal manager (reused on Applications & Application Details pages)
  function initAuthModal() {
    const modalEl = document.getElementById('authConfigModal');
    const form = document.getElementById('authConfigForm');
    if (!modalEl || !form) return null;

    const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    const appIdInput = document.getElementById('authFormAppId');
    const appNameEl = document.getElementById('authModalAppName');
    const typeSelect = document.getElementById('authFormType');
    const bearerSection = document.getElementById('authBearerSection');
    const apiKeySection = document.getElementById('authApiKeySection');
    const noneSection = document.getElementById('authNoneSection');
    const tokenInput = document.getElementById('authFormToken');
    const placementSelect = document.getElementById('authFormApiKeyPlacement');
    const keyNameInput = document.getElementById('authFormApiKeyName');
    const keyValueInput = document.getElementById('authFormApiKeyValue');
    const clearBtn = document.getElementById('clearAuthBtn');

    const syncSections = () => {
      const t = typeSelect.value;
      bearerSection.classList.toggle('d-none', t !== 'bearer');
      apiKeySection.classList.toggle('d-none', t !== 'apikey');
      noneSection.classList.toggle('d-none', t !== 'none');
    };

    const bindPasswordToggle = (btnId, inputEl) => {
      const btn = document.getElementById(btnId);
      if (!btn || !inputEl) return;
      btn.addEventListener('click', () => {
        const isPassword = inputEl.type === 'password';
        inputEl.type = isPassword ? 'text' : 'password';
        btn.innerHTML = isPassword ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
      });
    };

    bindPasswordToggle('toggleBearerVisibility', tokenInput);
    bindPasswordToggle('toggleApiKeyVisibility', keyValueInput);
    typeSelect.addEventListener('change', syncSections);

    const resetPasswordFields = () => {
      tokenInput.type = 'password';
      keyValueInput.type = 'password';
      const b1 = document.getElementById('toggleBearerVisibility');
      const b2 = document.getElementById('toggleApiKeyVisibility');
      if (b1) b1.innerHTML = '<i class="bi bi-eye"></i>';
      if (b2) b2.innerHTML = '<i class="bi bi-eye"></i>';
    };

    modalEl.addEventListener('hidden.bs.modal', () => {
      // Clear sensitive inputs from DOM when modal closes
      tokenInput.value = '';
      keyValueInput.value = '';
      resetPasswordFields();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const appId = appIdInput.value;
      if (!appId) return;

      const type = typeSelect.value;
      if (type === 'bearer' && !tokenInput.value.trim()) {
        showToast('Please paste a JWT/Bearer token or select No Authentication.', 'warning');
        return;
      }
      if (type === 'apikey' && (!keyNameInput.value.trim() || !keyValueInput.value.trim())) {
        showToast('Please provide both API Key header/parameter name and value.', 'warning');
        return;
      }

      window.ApiLatencyStorage.auth.saveForApp(appId, {
        type,
        token: tokenInput.value,
        apiKeyPlacement: placementSelect.value,
        apiKeyName: keyNameInput.value,
        apiKeyValue: keyValueInput.value
      });

      modal.hide();
      showToast('Authentication configuration saved locally.', 'success');
    });

    clearBtn.addEventListener('click', async () => {
      const appId = appIdInput.value;
      if (!appId) return;
      const confirmed = await confirmAction({
        title: 'Remove Credentials',
        message: 'Are you sure you want to remove the stored authentication credentials for this application?',
        confirmText: 'Remove',
        confirmVariant: 'danger'
      });
      if (!confirmed) return;
      window.ApiLatencyStorage.auth.removeForApp(appId);
      modal.hide();
      showToast('Authentication credentials removed.', 'info');
    });

    return {
      open(appId) {
        const app = window.ApiLatencyStorage.apps.getById(appId);
        if (!app) return;
        const cfg = window.ApiLatencyStorage.auth.getByApp(appId);
        appIdInput.value = appId;
        appNameEl.textContent = `${app.name} (${app.environment})`;
        typeSelect.value = cfg.type || 'none';
        tokenInput.value = cfg.token || '';
        placementSelect.value = cfg.apiKeyPlacement || 'header';
        keyNameInput.value = cfg.apiKeyName || 'X-API-Key';
        keyValueInput.value = cfg.apiKeyValue || '';
        resetPasswordFields();
        syncSections();
        modal.show();
      }
    };
  }

  function initAppFormModal(onSaved) {
    const modalEl = document.getElementById('applicationModal');
    const form = document.getElementById('applicationForm');
    if (!modalEl || !form) return null;

    const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    const titleEl = document.getElementById('applicationModalLabel');
    const idInput = document.getElementById('appFormId');
    const nameInput = document.getElementById('appFormName');
    const baseUrlInput = document.getElementById('appFormBaseUrl');
    const envInput = document.getElementById('appFormEnvironment');
    const descInput = document.getElementById('appFormDescription');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;

      if (!nameInput.value.trim()) {
        nameInput.classList.add('is-invalid');
        valid = false;
      } else {
        nameInput.classList.remove('is-invalid');
      }

      if (!isValidHttpUrl(baseUrlInput.value)) {
        baseUrlInput.classList.add('is-invalid');
        valid = false;
      } else {
        baseUrlInput.classList.remove('is-invalid');
      }

      if (!valid) return;

      const payload = {
        name: nameInput.value,
        baseUrl: baseUrlInput.value,
        environment: envInput.value,
        description: descInput.value
      };

      try {
        let saved;
        if (idInput.value) {
          saved = window.ApiLatencyStorage.apps.update(idInput.value, payload);
          showToast(`Updated "${saved.name}".`, 'success');
        } else {
          saved = window.ApiLatencyStorage.apps.create(payload);
          showToast(`Application "${saved.name}" created.`, 'success');
        }
        modal.hide();
        if (typeof onSaved === 'function') onSaved(saved);
      } catch (err) {
        showToast(err.message, 'danger', 'Storage Error');
      }
    });

    return {
      openCreate() {
        titleEl.textContent = 'Add Application';
        idInput.value = '';
        form.reset();
        envInput.value = 'Development';
        nameInput.classList.remove('is-invalid');
        baseUrlInput.classList.remove('is-invalid');
        modal.show();
      },
      openEdit(appId) {
        const app = window.ApiLatencyStorage.apps.getById(appId);
        if (!app) return;
        titleEl.textContent = 'Edit Application';
        idInput.value = app.id;
        nameInput.value = app.name || '';
        baseUrlInput.value = app.baseUrl || '';
        envInput.value = app.environment || 'Development';
        descInput.value = app.description || '';
        nameInput.classList.remove('is-invalid');
        baseUrlInput.classList.remove('is-invalid');
        modal.show();
      }
    };
  }

  function escapeShellSingleQuote(value) {
    return String(value ?? '').replace(/'/g, "'\\''");
  }

  function hasHeaderCaseInsensitive(headers, targetName) {
    const lower = String(targetName || '').toLowerCase();
    return headers.some((h) => h && String(h.key || '').trim().toLowerCase() === lower);
  }

  function buildCurlCommand(apiId) {
    const Storage = window.ApiLatencyStorage;
    const endpoint = Storage.endpoints.getById(apiId);
    if (!endpoint) return null;
    const app = Storage.apps.getById(endpoint.appId);
    if (!app) return null;

    const method = String(endpoint.method || 'GET').toUpperCase();
    const authConfig = Storage.auth.getByApp(app.id);
    const customHeaders = Array.isArray(endpoint.headers)
      ? endpoint.headers.filter((h) => h && String(h.key || '').trim() !== '')
      : [];

    let apiKeyQueryParam = null;
    let hasAuthPlaceholder = false;
    const headerEntries = customHeaders.map((h) => ({
      key: String(h.key).trim(),
      value: String(h.value ?? '')
    }));

    if (endpoint.authRequired) {
      if (authConfig.type === 'bearer' && !hasHeaderCaseInsensitive(headerEntries, 'authorization')) {
        headerEntries.push({ key: 'Authorization', value: 'Bearer <YOUR_TOKEN>' });
        hasAuthPlaceholder = true;
      } else if (authConfig.type === 'apikey' && authConfig.apiKeyName) {
        if (authConfig.apiKeyPlacement === 'query') {
          apiKeyQueryParam = { name: authConfig.apiKeyName, value: 'YOUR_API_KEY' };
          hasAuthPlaceholder = true;
        } else if (!hasHeaderCaseInsensitive(headerEntries, authConfig.apiKeyName)) {
          headerEntries.push({ key: authConfig.apiKeyName, value: '<YOUR_API_KEY>' });
          hasAuthPlaceholder = true;
        }
      }
    }

    const body = ['POST', 'PUT', 'PATCH'].includes(method) ? String(endpoint.body || '') : '';
    if (body.trim() !== '' && !hasHeaderCaseInsensitive(headerEntries, 'content-type')) {
      try {
        JSON.parse(body);
        headerEntries.push({ key: 'Content-Type', value: 'application/json' });
      } catch (_err) {
        headerEntries.push({ key: 'Content-Type', value: 'text/plain;charset=UTF-8' });
      }
    }

    let fullUrl = Storage.buildFullUrl(app, endpoint, { apiKeyQueryParam });
    if (apiKeyQueryParam) {
      fullUrl = fullUrl.replace(`${encodeURIComponent(apiKeyQueryParam.name)}=YOUR_API_KEY`, `${encodeURIComponent(apiKeyQueryParam.name)}=<YOUR_API_KEY>`);
    }

    const parts = [`curl -X ${method} '${escapeShellSingleQuote(fullUrl)}'`];
    headerEntries.forEach((h) => {
      parts.push(`-H '${escapeShellSingleQuote(`${h.key}: ${h.value}`)}'`);
    });
    if (body.trim() !== '') {
      parts.push(`-d '${escapeShellSingleQuote(body)}'`);
    }

    return {
      command: parts.join(' \\\n  '),
      endpoint,
      hasAuthPlaceholder
    };
  }

  async function writeToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        // Fallback below
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_err) {
      return false;
    }
  }

  function setCopyButtonFeedback(button) {
    if (!button) return;
    const originalHtml = button.dataset.copyOrigHtml || button.innerHTML;
    const originalTitle = button.dataset.copyOrigTitle || button.title;
    button.dataset.copyOrigHtml = originalHtml;
    button.dataset.copyOrigTitle = originalTitle;
    const isIconOnly = button.classList.contains('btn-icon') || button.classList.contains('copy-inline-btn');
    button.innerHTML = isIconOnly
      ? '<i class="bi bi-check-lg text-success"></i>'
      : '<i class="bi bi-check-lg text-success"></i> Copied!';
    button.title = 'Copied!';
    button.classList.add('is-copied');
    clearTimeout(Number(button.dataset.copyTimerId) || 0);
    const timerId = setTimeout(() => {
      button.innerHTML = button.dataset.copyOrigHtml || originalHtml;
      button.title = button.dataset.copyOrigTitle || originalTitle;
      button.classList.remove('is-copied');
      delete button.dataset.copyOrigHtml;
      delete button.dataset.copyOrigTitle;
      delete button.dataset.copyTimerId;
    }, 1600);
    button.dataset.copyTimerId = String(timerId);
  }

  async function copyText(text, { button = null, successMessage = 'Copied to clipboard.', title = null } = {}) {
    const copied = await writeToClipboard(String(text ?? ''));
    if (!copied) {
      showToast('Could not copy to clipboard. Check browser clipboard permissions.', 'warning');
      return false;
    }
    setCopyButtonFeedback(button);
    showToast(successMessage, 'success', title);
    return true;
  }

  async function copyAsCurl(apiId, button = null) {
    const result = buildCurlCommand(apiId);
    if (!result) {
      showToast('Unable to build cURL command for this endpoint.', 'danger');
      return false;
    }

    const note = result.hasAuthPlaceholder
      ? 'Auth placeholder used so secrets are not leaked.'
      : 'Ready to paste in your terminal.';
    return copyText(result.command, {
      button,
      successMessage: note,
      title: `Copied cURL — ${result.endpoint.name}`
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initSidebar();
  });

  window.ApiLatencyUI = {
    escapeHtml,
    formatMs,
    getLatencyLevel,
    getLatencyColorHex,
    renderLatencyPill,
    renderMethodBadge,
    renderEnvBadge,
    renderStatusBadge,
    renderAuthBadge,
    formatTimestamp,
    formatRelativeTime,
    formatBytes,
    showToast,
    confirmAction,
    renderThresholdLegend,
    isValidHttpUrl,
    initAuthModal,
    initAppFormModal,
    getTheme,
    applyTheme,
    toggleTheme,
    getChartTheme,
    copyText,
    buildCurlCommand,
    copyAsCurl
  };
})(window);
