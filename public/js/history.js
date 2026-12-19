/**
 * ApiLatency — Request History Page Controller
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;
  const Runner = window.ApiLatencyRunner;

  document.addEventListener('DOMContentLoaded', () => {
    const tbody = document.getElementById('historyTableBody');
    const apiFilter = document.getElementById('histApiFilter');
    const resultFilter = document.getElementById('histResultFilter');
    const searchInput = document.getElementById('histSearchInput');
    const countBadge = document.getElementById('histCountBadge');
    const topbarActions = document.getElementById('topbarActions');

    function escapeCsvCell(value) {
      let str = String(value ?? '');
      // Prevent spreadsheet formula injection
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    }

    let currentFiltered = [];

    if (topbarActions) {
      topbarActions.innerHTML = `
        <button type="button" class="btn btn-outline-secondary btn-sm" id="exportHistoryCsvBtn" title="Export currently visible history rows as CSV">
          <i class="bi bi-download"></i> Export CSV
        </button>
        <button type="button" class="btn btn-outline-danger btn-sm" id="clearAllHistoryBtn">
          <i class="bi bi-trash"></i> Clear All History
        </button>
      `;
    }

    function populateApiFilter() {
      const endpoints = Storage.endpoints.getAll();
      const prev = apiFilter.value;
      apiFilter.innerHTML =
        '<option value="">All APIs</option>' +
        endpoints.map((ep) => `<option value="${UI.escapeHtml(ep.id)}">${UI.escapeHtml(ep.method)} ${UI.escapeHtml(ep.name)}</option>`).join('');
      if (prev && endpoints.some((e) => e.id === prev)) apiFilter.value = prev;
    }

    function render() {
      const all = Storage.history.getAll();
      const apiId = apiFilter.value;
      const result = resultFilter.value;
      const q = (searchInput.value || '').trim().toLowerCase();

      const filtered = all.filter((r) => {
        if (apiId && r.apiId !== apiId) return false;
        if (result === 'success' && !r.success) return false;
        if (result === 'failed' && r.success) return false;
        if (q) {
          const hay = `${r.appName} ${r.apiName} ${r.method} ${r.endpoint} ${r.statusCode || ''} ${r.errorMessage || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      currentFiltered = filtered;

      if (countBadge) countBadge.textContent = `${filtered.length} of ${all.length} record(s)`;

      const clearBtn = document.getElementById('clearAllHistoryBtn');
      if (clearBtn) clearBtn.disabled = all.length === 0;

      const exportBtn = document.getElementById('exportHistoryCsvBtn');
      if (exportBtn) exportBtn.disabled = filtered.length === 0;

      if (all.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="8">
              <div class="empty-state py-4">
                <div class="empty-state-icon"><i class="bi bi-clock-history"></i></div>
                <h5>No request history recorded yet</h5>
                <p>Run API tests from Applications or API Endpoints to start recording response times and status outcomes.</p>
                <a href="/apis" class="btn btn-primary btn-sm"><i class="bi bi-hdd-network"></i> Go to API Endpoints</a>
              </div>
            </td>
          </tr>
        `;
        return;
      }

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">No history entries match your filters.</td></tr>';
        return;
      }

      const endpointsSet = new Set(Storage.endpoints.getAll().map((e) => e.id));

      tbody.innerHTML = filtered
        .map((r) => {
          const exists = endpointsSet.has(r.apiId);
          return `
            <tr>
              <td class="small text-secondary">${UI.escapeHtml(r.appName || '—')}</td>
              <td>
                ${exists ? `<a href="/apis/${encodeURIComponent(r.apiId)}" class="fw-semibold text-decoration-none text-body">${UI.escapeHtml(r.apiName)}</a>` : `<span class="fw-semibold text-muted">${UI.escapeHtml(r.apiName)}</span>`}
                <div class="font-mono text-muted" style="font-size: 11px;">${UI.escapeHtml(r.endpoint)}</div>
              </td>
              <td>${UI.renderMethodBadge(r.method)}</td>
              <td>${UI.renderLatencyPill(r.responseTime)}</td>
              <td>
                ${UI.renderStatusBadge(r.statusCode, r.success, r.errorType)}
                ${r.errorMessage ? `<div class="small text-danger mt-1" style="max-width: 240px;">${UI.escapeHtml(r.errorMessage)}</div>` : ''}
              </td>
              <td class="small text-nowrap">${UI.escapeHtml(UI.formatTimestamp(r.timestamp))}</td>
              <td>
                ${r.success ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Success</span>' : '<span class="badge bg-danger-subtle text-danger border border-danger-subtle">Failed</span>'}
              </td>
              <td class="text-end text-nowrap">
                <div class="d-inline-flex gap-1">
                  ${exists ? `<button type="button" class="btn btn-outline-primary btn-sm btn-icon" data-action="retest" data-id="${UI.escapeHtml(r.apiId)}" title="Re-test endpoint"><i class="bi bi-play-fill"></i></button>` : ''}
                  <button type="button" class="btn btn-outline-danger btn-sm btn-icon" data-action="delete" data-id="${UI.escapeHtml(r.id)}" title="Delete record">
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    tbody.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'retest') {
        await Runner.execute(id, { button: btn });
        render();
      } else if (action === 'delete') {
        Storage.history.delete(id);
        UI.showToast('History record removed.', 'info');
        render();
      }
    });

    document.getElementById('exportHistoryCsvBtn')?.addEventListener('click', () => {
      if (currentFiltered.length === 0) {
        UI.showToast('No history rows to export.', 'warning');
        return;
      }

      const headers = [
        'Application',
        'API Name',
        'Method',
        'Endpoint',
        'Response Time (ms)',
        'HTTP Status',
        'Result',
        'Error Details',
        'Timestamp (ISO)'
      ];

      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...currentFiltered.map((r) => [
          r.appName || '',
          r.apiName || '',
          r.method || '',
          r.endpoint || '',
          r.responseTime ?? '',
          r.statusCode !== null && r.statusCode !== undefined ? r.statusCode : (r.errorType || ''),
          r.success ? 'Success' : 'Failed',
          r.errorMessage || '',
          r.timestamp || ''
        ].map(escapeCsvCell).join(','))
      ];

      const csvContent = lines.join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

      const link = document.createElement('a');
      link.href = url;
      link.download = `apilatency-history-${stamp}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      UI.showToast(`Exported ${currentFiltered.length} history record(s) to CSV.`, 'success');
    });

    document.getElementById('clearAllHistoryBtn')?.addEventListener('click', async () => {
      const confirmed = await UI.confirmAction({
        title: 'Clear All Monitoring History',
        message: 'Are you sure you want to permanently remove all recorded API request history from browser localStorage? Your applications and endpoints will remain intact.',
        confirmText: 'Clear History',
        confirmVariant: 'danger'
      });
      if (!confirmed) return;
      Storage.history.clear();
      UI.showToast('All monitoring history cleared.', 'info');
      render();
    });

    apiFilter.addEventListener('change', render);
    resultFilter.addEventListener('change', render);
    searchInput.addEventListener('input', render);
    window.addEventListener('apilatency:history-updated', render);
    window.addEventListener('apilatency:data-changed', () => {
      populateApiFilter();
      render();
    });

    populateApiFilter();
    render();
  });
})(window);
