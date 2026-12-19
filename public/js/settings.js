/**
 * ApiLatency — Settings Page Controller
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('settingsForm');
    const fastInput = document.getElementById('setFastThreshold');
    const slowInput = document.getElementById('setSlowThreshold');
    const timeoutInput = document.getElementById('setRequestTimeout');
    const maxHistInput = document.getElementById('setMaxHistory');
    const confirmMutatingInput = document.getElementById('setConfirmMutating');
    const themeSelect = document.getElementById('setTheme');
    const legendEl = document.getElementById('settingsThresholdPreview');
    const usageContainer = document.getElementById('storageUsageContainer');
    const originEl = document.getElementById('currentOriginText');

    if (originEl) originEl.textContent = window.location.origin;

    function loadSettings() {
      const s = Storage.settings.get();
      fastInput.value = s.fastThresholdMs;
      slowInput.value = s.slowThresholdMs;
      timeoutInput.value = s.requestTimeoutMs / 1000;
      maxHistInput.value = s.maxHistoryEntries;
      confirmMutatingInput.checked = s.confirmMutatingRequests;
      if (themeSelect) themeSelect.value = s.theme;
      if (legendEl) legendEl.innerHTML = UI.renderThresholdLegend();
    }

    function renderUsage() {
      const usage = Storage.getStorageUsage();
      const rows = [
        { label: 'Applications', key: Storage.KEYS.APPLICATIONS, count: Storage.apps.getAll().length, bytes: usage.breakdown.APPLICATIONS.bytes },
        { label: 'API Endpoints', key: Storage.KEYS.ENDPOINTS, count: Storage.endpoints.getAll().length, bytes: usage.breakdown.ENDPOINTS.bytes },
        { label: 'Auth Configs', key: Storage.KEYS.AUTH_CONFIG, count: Object.keys(Storage.auth.getAll()).length, bytes: usage.breakdown.AUTH_CONFIG.bytes },
        { label: 'Monitoring History', key: Storage.KEYS.HISTORY, count: Storage.history.getAll().length, bytes: usage.breakdown.HISTORY.bytes },
        { label: 'Settings', key: Storage.KEYS.SETTINGS, count: 1, bytes: usage.breakdown.SETTINGS.bytes }
      ];

      usageContainer.innerHTML = `
        <div class="table-responsive">
          <table class="al-table">
            <thead>
              <tr>
                <th>Collection</th>
                <th>localStorage Key</th>
                <th>Items</th>
                <th class="text-end">Size</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                    <tr>
                      <td class="fw-medium">${UI.escapeHtml(r.label)}</td>
                      <td><code class="small">${UI.escapeHtml(r.key)}</code></td>
                      <td>${r.count}</td>
                      <td class="text-end font-mono small">${UI.escapeHtml(UI.formatBytes(r.bytes))}</td>
                    </tr>
                  `
                )
                .join('')}
              <tr class="al-table-total">
                <td colspan="3" class="fw-semibold">Total Used</td>
                <td class="text-end font-mono fw-semibold">${UI.escapeHtml(UI.formatBytes(usage.totalBytes))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fast = Number(fastInput.value);
      const slow = Number(slowInput.value);
      const timeoutSec = Number(timeoutInput.value);
      const maxHist = Number(maxHistInput.value);

      if (!Number.isFinite(fast) || fast < 10) {
        UI.showToast('Fast threshold must be at least 10 ms.', 'warning');
        return;
      }
      if (!Number.isFinite(slow) || slow <= fast) {
        UI.showToast('Slow threshold must be greater than the fast threshold.', 'warning');
        return;
      }
      if (!Number.isFinite(timeoutSec) || timeoutSec < 1 || timeoutSec > 120) {
        UI.showToast('Request timeout must be between 1 and 120 seconds.', 'warning');
        return;
      }
      if (!Number.isFinite(maxHist) || maxHist < 50 || maxHist > 10000) {
        UI.showToast('Max history records must be between 50 and 10,000.', 'warning');
        return;
      }

      Storage.settings.save({
        fastThresholdMs: Math.round(fast),
        slowThresholdMs: Math.round(slow),
        requestTimeoutMs: Math.round(timeoutSec * 1000),
        maxHistoryEntries: Math.round(maxHist),
        confirmMutatingRequests: confirmMutatingInput.checked,
        theme: themeSelect ? themeSelect.value : Storage.settings.get().theme
      });

      UI.applyTheme(Storage.settings.get().theme);
      loadSettings();
      renderUsage();
      UI.showToast('Settings saved successfully.', 'success');
    });

    themeSelect?.addEventListener('change', () => {
      const nextTheme = themeSelect.value === 'dark' ? 'dark' : 'light';
      Storage.settings.save({ theme: nextTheme });
      UI.applyTheme(nextTheme);
      renderUsage();
    });

    window.addEventListener('apilatency:theme-changed', (e) => {
      if (themeSelect && e.detail?.theme) {
        themeSelect.value = e.detail.theme;
      }
    });

    document.getElementById('resetSettingsBtn')?.addEventListener('click', async () => {
      const confirmed = await UI.confirmAction({
        title: 'Reset Settings',
        message: 'Restore default latency thresholds (300 ms / 1000 ms), 10s timeout, and safety prompt settings?',
        confirmText: 'Reset Defaults',
        confirmVariant: 'warning'
      });
      if (!confirmed) return;
      Storage.settings.reset();
      loadSettings();
      renderUsage();
      UI.showToast('Settings restored to defaults.', 'info');
    });

    document.getElementById('settingsClearHistoryBtn')?.addEventListener('click', async () => {
      const confirmed = await UI.confirmAction({
        title: 'Clear Monitoring History',
        message: 'Delete all recorded API monitoring history entries? Applications and endpoints will be kept.',
        confirmText: 'Clear History',
        confirmVariant: 'danger'
      });
      if (!confirmed) return;
      Storage.history.clear();
      renderUsage();
      UI.showToast('Monitoring history cleared.', 'info');
    });

    document.getElementById('settingsClearAllBtn')?.addEventListener('click', async () => {
      const confirmed = await UI.confirmAction({
        title: 'Clear All Local Data',
        message: 'This will permanently delete <strong>all</strong> applications, API endpoints, auth configurations, monitoring history, and settings from browser <code>localStorage</code>.',
        confirmText: 'Delete Everything',
        confirmVariant: 'danger'
      });
      if (!confirmed) return;
      Storage.clearAll();
      UI.applyTheme(Storage.settings.get().theme);
      loadSettings();
      renderUsage();
      UI.showToast('All ApiLatency data has been cleared from localStorage.', 'info');
    });

    loadSettings();
    renderUsage();
  });
})(window);
