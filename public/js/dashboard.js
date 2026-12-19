/**
 * ApiLatency — Dashboard Page Controller
 * Aggregates real metrics exclusively from browser localStorage (no mock data).
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;
  const Runner = window.ApiLatencyRunner;

  let perfChart = null;

  document.addEventListener('DOMContentLoaded', () => {
    const topbarActions = document.getElementById('topbarActions');
    if (topbarActions) {
      topbarActions.innerHTML = `
        <a href="/applications" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg"></i> Add Application
        </a>
        <a href="/apis" class="btn btn-outline-secondary btn-sm">
          <i class="bi bi-hdd-network"></i> View APIs
        </a>
      `;
    }

    function renderPerfChart(endpointStats) {
      const container = document.getElementById('dashboardChartContainer');
      if (!container) return;

      if (perfChart) {
        perfChart.destroy();
        perfChart = null;
      }

      const withData = endpointStats.filter((item) => item.stats.total > 0).slice(0, 12);
      if (withData.length === 0) {
        container.innerHTML = `
          <div class="empty-state py-5">
            <div class="empty-state-icon"><i class="bi bi-bar-chart-line"></i></div>
            <h5>No performance data yet</h5>
            <p class="mb-0">Execute API requests to visualize real response times here.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = '<div class="chart-wrapper"><canvas id="dashboardPerfChart"></canvas></div>';
      const canvas = document.getElementById('dashboardPerfChart');
      if (!canvas || typeof window.Chart === 'undefined') return;

      const labels = withData.map((item) => `${item.ep.method} ${item.ep.name}`);
      const avgData = withData.map((item) => item.stats.avgMs);
      const colors = avgData.map((v) => UI.getLatencyColorHex(v));
      const chartTheme = UI.getChartTheme();

      perfChart = new window.Chart(canvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Average Response Time (ms)',
              data: avgData,
              backgroundColor: colors,
              borderRadius: 6,
              maxBarThickness: 46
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
                  const st = withData[ctx.dataIndex].stats;
                  return `Min: ${UI.formatMs(st.minMs)} | Max: ${UI.formatMs(st.maxMs)} | Runs: ${st.total}`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: { display: true, text: 'Response Time (ms)', color: chartTheme.titleColor },
              ticks: { color: chartTheme.tickColor },
              grid: { color: chartTheme.gridColor }
            },
            x: {
              grid: { display: false },
              ticks: { maxRotation: 30, minRotation: 0, color: chartTheme.tickColor }
            }
          }
        }
      });
    }

    function render() {
      const apps = Storage.apps.getAll();
      const endpoints = Storage.endpoints.getAll();
      const history = Storage.history.getAll();
      const globalStats = Storage.history.computeMetrics(history);

      const appsMap = Object.fromEntries(apps.map((a) => [a.id, a]));
      const endpointStats = endpoints.map((ep) => ({
        ep,
        app: appsMap[ep.appId] || null,
        stats: Storage.history.getStatsForApi(ep.id, history)
      }));

      const tested = endpointStats.filter((x) => x.stats.total > 0 && x.stats.avgMs !== null);
      const sortedFastest = [...tested].sort((a, b) => a.stats.avgMs - b.stats.avgMs);
      const sortedSlowest = [...tested].sort((a, b) => b.stats.avgMs - a.stats.avgMs);

      const fastest = sortedFastest[0] || null;
      const slowest = sortedSlowest[0] || null;

      // Update KPI cards
      document.getElementById('kpiTotalApps').textContent = apps.length;
      document.getElementById('kpiTotalEndpoints').textContent = endpoints.length;
      document.getElementById('kpiTotalRequests').textContent = globalStats.total;
      document.getElementById('kpiAvgLatency').innerHTML = globalStats.avgMs !== null
        ? UI.renderLatencyPill(globalStats.avgMs)
        : '<span class="text-muted fs-5">—</span>';

      document.getElementById('kpiFastestVal').textContent = fastest ? UI.formatMs(fastest.stats.avgMs) : '—';
      document.getElementById('kpiFastestName').textContent = fastest ? `${fastest.ep.name} (${fastest.ep.method})` : 'No requests yet';

      document.getElementById('kpiSlowestVal').textContent = slowest ? UI.formatMs(slowest.stats.avgMs) : '—';
      document.getElementById('kpiSlowestName').textContent = slowest ? `${slowest.ep.name} (${slowest.ep.method})` : 'No requests yet';

      document.getElementById('kpiSuccessCount').textContent = globalStats.successCount;
      document.getElementById('kpiSuccessRate').textContent = globalStats.total ? `${globalStats.successRate}% success rate` : '—';

      document.getElementById('kpiFailCount').textContent = globalStats.failCount;
      const failRate = globalStats.total ? Math.round((globalStats.failCount / globalStats.total) * 1000) / 10 : 0;
      document.getElementById('kpiFailRate').textContent = globalStats.total ? `${failRate}% failure rate` : '—';

      // Threshold legend
      const legendEl = document.getElementById('dashboardLegend');
      if (legendEl) legendEl.innerHTML = UI.renderThresholdLegend();

      // Performance chart
      renderPerfChart(sortedSlowest);

      // Slowest APIs list
      const slowestListEl = document.getElementById('slowestApisList');
      if (slowestListEl) {
        if (sortedSlowest.length === 0) {
          slowestListEl.innerHTML = '<div class="empty-state py-4"><p class="mb-0">No tested APIs yet.</p></div>';
        } else {
          slowestListEl.innerHTML = sortedSlowest
            .slice(0, 6)
            .map(
              (item) => `
                <div class="quick-list-item">
                  <div class="min-w-0">
                    <div class="d-flex align-items-center gap-2">
                      ${UI.renderMethodBadge(item.ep.method)}
                      <a href="/apis/${encodeURIComponent(item.ep.id)}" class="fw-semibold text-decoration-none text-body text-truncate">
                        ${UI.escapeHtml(item.ep.name)}
                      </a>
                    </div>
                    <div class="small text-muted text-truncate mt-1">
                      ${UI.escapeHtml(item.app?.name || 'Unknown')} &middot; <span class="font-mono">${UI.escapeHtml(item.ep.path)}</span>
                    </div>
                  </div>
                  <div class="text-end flex-shrink-0">
                    ${UI.renderLatencyPill(item.stats.avgMs)}
                    <div class="text-muted" style="font-size: 11px;">${item.stats.total} run(s)</div>
                  </div>
                </div>
              `
            )
            .join('');
        }
      }

      // Recently tested APIs list
      const recentEl = document.getElementById('recentTestsList');
      if (recentEl) {
        if (history.length === 0) {
          recentEl.innerHTML = '<div class="empty-state py-4"><p class="mb-0">No requests executed yet. Add an application and test an endpoint to get started.</p></div>';
        } else {
          recentEl.innerHTML = history
            .slice(0, 8)
            .map(
              (r) => `
                <div class="quick-list-item">
                  <div class="min-w-0">
                    <div class="d-flex align-items-center gap-2">
                      ${UI.renderMethodBadge(r.method)}
                      <a href="/apis/${encodeURIComponent(r.apiId)}" class="fw-semibold text-decoration-none text-body text-truncate">
                        ${UI.escapeHtml(r.apiName)}
                      </a>
                    </div>
                    <div class="small text-muted text-truncate mt-1">
                      ${UI.escapeHtml(r.appName)} &middot; ${UI.escapeHtml(UI.formatRelativeTime(r.timestamp))}
                    </div>
                  </div>
                  <div class="d-flex align-items-center gap-2 flex-shrink-0">
                    ${UI.renderStatusBadge(r.statusCode, r.success, r.errorType)}
                    ${UI.renderLatencyPill(r.responseTime)}
                    <button type="button" class="btn btn-outline-primary btn-sm btn-icon" data-retest="${UI.escapeHtml(r.apiId)}" title="Test again">
                      <i class="bi bi-play-fill"></i>
                    </button>
                  </div>
                </div>
              `
            )
            .join('');

          recentEl.querySelectorAll('[data-retest]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              await Runner.execute(btn.dataset.retest, { button: btn });
              render();
            });
          });
        }
      }

      // Welcome onboarding banner if zero applications
      const onboardingEl = document.getElementById('dashboardOnboarding');
      if (onboardingEl) {
        onboardingEl.classList.toggle('d-none', apps.length > 0);
      }
    }

    window.addEventListener('apilatency:data-changed', render);
    window.addEventListener('apilatency:history-updated', render);
    window.addEventListener('apilatency:settings-updated', render);
    window.addEventListener('apilatency:theme-changed', render);
    render();
  });
})(window);
