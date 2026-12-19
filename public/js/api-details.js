/**
 * ApiLatency — API Details & Endpoint History Controller
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;
  const Runner = window.ApiLatencyRunner;

  let historyChart = null;

  document.addEventListener('DOMContentLoaded', () => {
    const apiId = document.body.dataset.apiId || '';
    const container = document.getElementById('apiDetailsContainer');
    const topbarActions = document.getElementById('topbarActions');

    function renderNotFound() {
      document.getElementById('topbarTitle').textContent = 'API Not Found';
      container.innerHTML = `
        <div class="al-card">
          <div class="empty-state">
            <div class="empty-state-icon"><i class="bi bi-exclamation-triangle"></i></div>
            <h5>API endpoint not found</h5>
            <p>This endpoint may have been deleted from localStorage.</p>
            <a href="/apis" class="btn btn-primary btn-sm">Back to API Endpoints</a>
          </div>
        </div>
      `;
    }

    function renderChart(records) {
      const canvas = document.getElementById('apiLatencyHistoryChart');
      if (!canvas || typeof window.Chart === 'undefined') return;

      const sorted = [...records].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)).slice(-30);

      if (historyChart) {
        historyChart.destroy();
        historyChart = null;
      }

      if (sorted.length === 0) return;

      const labels = sorted.map((r) =>
        new Date(r.timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      const values = sorted.map((r) => r.responseTime);
      const pointColors = sorted.map((r) => (r.success ? UI.getLatencyColorHex(r.responseTime) : '#ef4444'));
      const chartTheme = UI.getChartTheme();

      historyChart = new window.Chart(canvas, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Response Time (ms)',
              data: values,
              borderColor: '#3b82f6',
              backgroundColor: 'rgba(59, 130, 246, 0.12)',
              borderWidth: 2,
              fill: true,
              tension: 0.25,
              pointRadius: 4.5,
              pointHoverRadius: 6,
              pointBackgroundColor: pointColors,
              pointBorderColor: chartTheme.surfaceColor,
              pointBorderWidth: 1.5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                afterLabel(ctx) {
                  const rec = sorted[ctx.dataIndex];
                  const status = rec.statusCode ? `HTTP ${rec.statusCode}` : (rec.errorType || 'Error');
                  return `${status} · ${rec.success ? 'Success' : 'Failed'}`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: { display: true, text: 'ms', color: chartTheme.titleColor },
              ticks: { color: chartTheme.tickColor },
              grid: { color: chartTheme.gridColor }
            },
            x: {
              grid: { display: false },
              ticks: { color: chartTheme.tickColor }
            }
          }
        }
      });
    }

    function render(lastRunResult = null) {
      const endpoint = Storage.endpoints.getById(apiId);
      if (!endpoint) {
        renderNotFound();
        return;
      }
      const app = Storage.apps.getById(endpoint.appId);
      const records = Storage.history.getByApi(apiId);
      const stats = Storage.history.computeMetrics(records);
      const fullUrl = app ? Storage.buildFullUrl(app, endpoint) : endpoint.path;

      document.getElementById('topbarTitle').textContent = endpoint.name;
      const sub = document.getElementById('topbarSubtitle');
      if (sub) sub.textContent = `${app?.name || 'Unknown App'} · ${endpoint.method} ${endpoint.path}`;

      if (topbarActions) {
        topbarActions.innerHTML = `
          <a href="/applications/${encodeURIComponent(endpoint.appId)}" class="btn btn-outline-secondary btn-sm">
            <i class="bi bi-arrow-left"></i> Back to App
          </a>
          <button type="button" class="btn btn-primary btn-sm" id="topbarTestBtn">
            <i class="bi bi-play-fill"></i> Test API
          </button>
        `;
      }

      const headersHtml = (endpoint.headers || []).length
        ? endpoint.headers.map((h) => `<div class="font-mono small"><span class="text-primary">${UI.escapeHtml(h.key)}:</span> ${UI.escapeHtml(h.value)}</div>`).join('')
        : '<span class="text-muted small">None configured</span>';

      const paramsHtml = (endpoint.queryParams || []).length
        ? endpoint.queryParams.map((p) => `<div class="font-mono small"><span class="text-primary">${UI.escapeHtml(p.key)}</span> = ${UI.escapeHtml(p.value)}</div>`).join('')
        : '<span class="text-muted small">None configured</span>';

      const bannerRecord = lastRunResult || stats.last;
      const lastBannerHtml = bannerRecord
        ? `
          <div class="alert ${bannerRecord.success ? 'alert-success' : 'alert-danger'} d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-4">
            <div class="d-flex flex-wrap align-items-center gap-2 small">
              <strong>${bannerRecord.success ? 'Latest Request Succeeded' : 'Latest Request Failed'}</strong>
              ${UI.renderStatusBadge(bannerRecord.statusCode, bannerRecord.success, bannerRecord.errorType)}
              ${UI.renderLatencyPill(bannerRecord.responseTime)}
              <span class="text-muted">${UI.escapeHtml(UI.formatTimestamp(bannerRecord.timestamp))}</span>
            </div>
            ${bannerRecord.errorMessage ? `<div class="small w-100 mt-1"><i class="bi bi-info-circle"></i> ${UI.escapeHtml(bannerRecord.errorMessage)}</div>` : ''}
          </div>
        `
        : '';

      container.innerHTML = `
        <div class="al-card mb-4">
          <div class="al-card-body">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <div class="d-flex flex-wrap align-items-center gap-2">
                ${UI.renderMethodBadge(endpoint.method)}
                <span class="fw-bold fs-6">${UI.escapeHtml(endpoint.name)}</span>
                ${endpoint.authRequired ? '<span class="auth-badge auth-configured"><i class="bi bi-shield-lock-fill"></i> Auth Required</span>' : '<span class="auth-badge auth-none"><i class="bi bi-unlock"></i> Public</span>'}
                ${app ? UI.renderEnvBadge(app.environment) : ''}
              </div>
              <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-outline-secondary btn-sm" id="copyCurlBtn" title="Copy request as cURL (secrets redacted)">
                  <i class="bi bi-terminal"></i> Copy cURL
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="cardTestBtn">
                  <i class="bi bi-play-fill"></i> Run Test Now
                </button>
              </div>
            </div>
            <div class="full-url-preview full-url-preview-copyable mb-2">
              <span class="min-w-0 flex-grow-1">${UI.escapeHtml(fullUrl)}</span>
              <button type="button" class="copy-inline-btn" id="copyFullUrlBtn" title="Copy URL" aria-label="Copy full URL">
                <i class="bi bi-clipboard"></i>
              </button>
            </div>
            ${endpoint.description ? `<p class="small text-muted mb-0 mt-2">${UI.escapeHtml(endpoint.description)}</p>` : ''}
          </div>
        </div>

        ${lastBannerHtml}

        <div class="row g-3 mb-4">
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Total Tests</div>
              <div class="kpi-value">${stats.total}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Last Latency</div>
              <div class="mt-1">${UI.renderLatencyPill(stats.last?.responseTime ?? null)}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Average</div>
              <div class="mt-1">${UI.renderLatencyPill(stats.avgMs)}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Minimum</div>
              <div class="kpi-value font-mono" style="font-size: 19px;">${stats.minMs !== null ? UI.escapeHtml(UI.formatMs(stats.minMs)) : '—'}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Maximum</div>
              <div class="kpi-value font-mono" style="font-size: 19px;">${stats.maxMs !== null ? UI.escapeHtml(UI.formatMs(stats.maxMs)) : '—'}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="kpi-card">
              <div class="kpi-label mb-1">Success Rate</div>
              <div class="kpi-value">${stats.total ? `${stats.successRate}%` : '—'}</div>
            </div>
          </div>
        </div>

        <div class="row g-3 mb-4">
          <div class="col-lg-8">
            <div class="al-card h-100">
              <div class="al-card-header">
                <h2 class="al-card-title"><i class="bi bi-graph-up text-primary"></i> Response Time History</h2>
                <span class="small text-muted">Latest 30 runs</span>
              </div>
              <div class="al-card-body">
                ${
                  records.length
                    ? '<div class="chart-wrapper-sm"><canvas id="apiLatencyHistoryChart"></canvas></div>'
                    : '<div class="empty-state py-4"><p class="mb-0">Run a test to generate latency chart data for this endpoint.</p></div>'
                }
              </div>
            </div>
          </div>
          <div class="col-lg-4">
            <div class="al-card h-100">
              <div class="al-card-header">
                <h2 class="al-card-title"><i class="bi bi-gear text-secondary"></i> Request Configuration</h2>
              </div>
              <div class="al-card-body d-flex flex-column gap-3">
                <div>
                  <div class="small fw-semibold text-muted mb-1">Application Auth</div>
                  ${app ? UI.renderAuthBadge(app.id) : '<span class="text-muted small">—</span>'}
                </div>
                <div>
                  <div class="small fw-semibold text-muted mb-1">Query Parameters</div>
                  ${paramsHtml}
                </div>
                <div>
                  <div class="small fw-semibold text-muted mb-1">Custom Headers</div>
                  ${headersHtml}
                </div>
                ${
                  ['POST', 'PUT', 'PATCH'].includes(endpoint.method)
                    ? `<div>
                        <div class="small fw-semibold text-muted mb-1">Request Body</div>
                        <pre class="code-block">${UI.escapeHtml(endpoint.body || '(empty)')}</pre>
                      </div>`
                    : ''
                }
              </div>
            </div>
          </div>
        </div>

        <div class="al-card">
          <div class="al-card-header">
            <h2 class="al-card-title"><i class="bi bi-clock-history text-secondary"></i> Endpoint Execution History</h2>
            <span class="badge bg-body-tertiary text-body border">${records.length} record(s)</span>
          </div>
          <div class="table-responsive">
            <table class="al-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Response Time</th>
                  <th>Status</th>
                  <th>Result</th>
                  <th>Error Details</th>
                  <th class="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                ${
                  records.length
                    ? records
                        .map(
                          (r) => `
                            <tr>
                              <td class="small text-nowrap">${UI.escapeHtml(UI.formatTimestamp(r.timestamp))}</td>
                              <td>${UI.renderLatencyPill(r.responseTime)}</td>
                              <td>${UI.renderStatusBadge(r.statusCode, r.success, r.errorType)}</td>
                              <td>${r.success ? '<span class="badge bg-success-subtle text-success">Success</span>' : '<span class="badge bg-danger-subtle text-danger">Failed</span>'}</td>
                              <td class="small text-muted">${r.errorMessage ? UI.escapeHtml(r.errorMessage) : '—'}</td>
                              <td class="text-end">
                                <button type="button" class="btn btn-outline-danger btn-sm btn-icon" data-delete-history="${UI.escapeHtml(r.id)}" title="Remove record">
                                  <i class="bi bi-trash"></i>
                                </button>
                              </td>
                            </tr>
                          `
                        )
                        .join('')
                    : '<tr><td colspan="6" class="text-center text-muted py-4">No requests executed for this endpoint yet.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      const bindTest = async (btn) => {
        const res = await Runner.execute(apiId, { button: btn });
        if (res) render(res);
      };

      document.getElementById('topbarTestBtn')?.addEventListener('click', (e) => bindTest(e.currentTarget));
      document.getElementById('cardTestBtn')?.addEventListener('click', (e) => bindTest(e.currentTarget));
      document.getElementById('copyCurlBtn')?.addEventListener('click', (e) => UI.copyAsCurl(apiId, e.currentTarget));
      document.getElementById('copyFullUrlBtn')?.addEventListener('click', (e) =>
        UI.copyText(fullUrl, {
          button: e.currentTarget,
          successMessage: 'Full endpoint URL copied to clipboard.',
          title: 'URL Copied'
        })
      );

      container.querySelectorAll('[data-delete-history]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Storage.history.delete(btn.dataset.deleteHistory);
          render();
        });
      });

      renderChart(records);
    }

    window.addEventListener('apilatency:theme-changed', () => {
      renderChart(Storage.history.getByApi(apiId));
    });

    render();
  });
})(window);
