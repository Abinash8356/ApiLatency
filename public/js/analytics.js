/**
 * ApiLatency — Performance Analysis Controller
 * Four interactive Chart.js charts + multi-facet filtering + summary metrics & breakdown table.
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;

  const charts = {
    comparison: null,
    history: null,
    successFail: null,
    distribution: null
  };

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const appFilter = document.getElementById('anaAppFilter');
    const apiFilter = document.getElementById('anaApiFilter');
    const methodFilter = document.getElementById('anaMethodFilter');
    const rangeFilter = document.getElementById('anaRangeFilter');
    const customDateGroup = document.getElementById('anaCustomDateGroup');
    const startDateInput = document.getElementById('anaStartDate');
    const endDateInput = document.getElementById('anaEndDate');
    const trendApiSelect = document.getElementById('trendApiSelect');
    const resetFiltersBtn = document.getElementById('anaResetFiltersBtn');

    function populateFilters() {
      const apps = Storage.apps.getAll();
      const endpoints = Storage.endpoints.getAll();

      const prevApp = appFilter.value;
      appFilter.innerHTML =
        '<option value="">All Applications</option>' +
        apps.map((a) => `<option value="${UI.escapeHtml(a.id)}">${UI.escapeHtml(a.name)}</option>`).join('');
      if (prevApp && apps.some((a) => a.id === prevApp)) appFilter.value = prevApp;

      const selectedApp = appFilter.value;
      const scopedEps = selectedApp ? endpoints.filter((e) => e.appId === selectedApp) : endpoints;

      const prevApi = apiFilter.value;
      apiFilter.innerHTML =
        '<option value="">All API Endpoints</option>' +
        scopedEps.map((e) => `<option value="${UI.escapeHtml(e.id)}">${UI.escapeHtml(e.method)} ${UI.escapeHtml(e.name)}</option>`).join('');
      if (prevApi && scopedEps.some((e) => e.id === prevApi)) apiFilter.value = prevApi;

      const prevTrend = trendApiSelect.value;
      trendApiSelect.innerHTML = scopedEps.length
        ? scopedEps.map((e) => `<option value="${UI.escapeHtml(e.id)}">${UI.escapeHtml(e.method)} ${UI.escapeHtml(e.name)}</option>`).join('')
        : '<option value="">No endpoints</option>';
      if (prevTrend && scopedEps.some((e) => e.id === prevTrend)) {
        trendApiSelect.value = prevTrend;
      } else if (apiFilter.value) {
        trendApiSelect.value = apiFilter.value;
      }
    }

    function getDateBounds() {
      const range = rangeFilter.value;
      const now = new Date();
      let start = null;
      let end = null;

      if (range === 'today') {
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      } else if (range === '7d') {
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (range === '30d') {
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      } else if (range === 'custom') {
        if (startDateInput.value) start = new Date(`${startDateInput.value}T00:00:00`);
        if (endDateInput.value) end = new Date(`${endDateInput.value}T23:59:59.999`);
      }

      return { start, end };
    }

    function getFilteredHistory() {
      const all = Storage.history.getAll();
      const selectedApp = appFilter.value;
      const selectedApi = apiFilter.value;
      const selectedMethod = methodFilter.value;
      const { start, end } = getDateBounds();

      return all.filter((r) => {
        if (selectedApp && r.appId !== selectedApp) return false;
        if (selectedApi && r.apiId !== selectedApi) return false;
        if (selectedMethod && r.method !== selectedMethod) return false;
        const ts = new Date(r.timestamp);
        if (start && ts < start) return false;
        if (end && ts > end) return false;
        return true;
      });
    }

    function renderComparisonChart(apiRows) {
      destroyChart('comparison');
      const canvas = document.getElementById('chartComparison');
      const empty = document.getElementById('emptyComparison');
      if (!canvas || !empty) return;

      if (apiRows.length === 0) {
        canvas.parentElement.classList.add('d-none');
        empty.classList.remove('d-none');
        return;
      }
      canvas.parentElement.classList.remove('d-none');
      empty.classList.add('d-none');

      const top = apiRows.slice(0, 12);
      const chartTheme = UI.getChartTheme();
      charts.comparison = new window.Chart(canvas, {
        type: 'bar',
        data: {
          labels: top.map((r) => `${r.method} ${r.apiName}`),
          datasets: [
            {
              label: 'Avg (ms)',
              data: top.map((r) => r.avgMs),
              backgroundColor: top.map((r) => UI.getLatencyColorHex(r.avgMs)),
              borderRadius: 5
            },
            {
              label: 'Min (ms)',
              data: top.map((r) => r.minMs),
              backgroundColor: 'rgba(148, 163, 184, 0.45)',
              borderRadius: 5
            },
            {
              label: 'Max (ms)',
              data: top.map((r) => r.maxMs),
              backgroundColor: 'rgba(239, 68, 68, 0.35)',
              borderRadius: 5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: chartTheme.legendColor } } },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'ms', color: chartTheme.titleColor }, ticks: { color: chartTheme.tickColor }, grid: { color: chartTheme.gridColor } },
            x: { grid: { display: false }, ticks: { color: chartTheme.tickColor } }
          }
        }
      });
    }

    function renderTrendChart(filtered) {
      destroyChart('history');
      const canvas = document.getElementById('chartApiHistory');
      const empty = document.getElementById('emptyApiHistory');
      if (!canvas || !empty) return;

      const selectedId = trendApiSelect.value;
      const series = filtered
        .filter((r) => r.apiId === selectedId)
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
        .slice(-40);

      if (series.length === 0) {
        canvas.parentElement.classList.add('d-none');
        empty.classList.remove('d-none');
        return;
      }

      canvas.parentElement.classList.remove('d-none');
      empty.classList.add('d-none');

      const chartTheme = UI.getChartTheme();
      charts.history = new window.Chart(canvas, {
        type: 'line',
        data: {
          labels: series.map((r) =>
            new Date(r.timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          ),
          datasets: [
            {
              label: 'Response Time (ms)',
              data: series.map((r) => r.responseTime),
              borderColor: '#3b82f6',
              backgroundColor: 'rgba(59, 130, 246, 0.12)',
              fill: true,
              tension: 0.25,
              borderWidth: 2,
              pointBackgroundColor: series.map((r) => (r.success ? UI.getLatencyColorHex(r.responseTime) : '#ef4444')),
              pointBorderColor: chartTheme.surfaceColor,
              pointRadius: 4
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
                  const rec = series[ctx.dataIndex];
                  return `${rec.statusCode ? `HTTP ${rec.statusCode}` : (rec.errorType || 'Error')} · ${rec.success ? 'Success' : 'Failed'}`;
                }
              }
            }
          },
          scales: {
            y: { beginAtZero: true, title: { display: true, text: 'ms', color: chartTheme.titleColor }, ticks: { color: chartTheme.tickColor }, grid: { color: chartTheme.gridColor } },
            x: { grid: { display: false }, ticks: { color: chartTheme.tickColor } }
          }
        }
      });
    }

    function renderSuccessFailChart(metrics) {
      destroyChart('successFail');
      const canvas = document.getElementById('chartSuccessFail');
      const empty = document.getElementById('emptySuccessFail');
      if (!canvas || !empty) return;

      if (metrics.total === 0) {
        canvas.parentElement.classList.add('d-none');
        empty.classList.remove('d-none');
        return;
      }

      canvas.parentElement.classList.remove('d-none');
      empty.classList.add('d-none');

      const chartTheme = UI.getChartTheme();
      charts.successFail = new window.Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: ['Successful Requests', 'Failed Requests'],
          datasets: [
            {
              data: [metrics.successCount, metrics.failCount],
              backgroundColor: ['#10b981', '#ef4444'],
              borderWidth: 2,
              borderColor: chartTheme.surfaceColor
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: { position: 'bottom', labels: { color: chartTheme.legendColor } }
          }
        }
      });
    }

    function renderDistributionChart(filtered) {
      destroyChart('distribution');
      const canvas = document.getElementById('chartDistribution');
      const empty = document.getElementById('emptyDistribution');
      if (!canvas || !empty) return;

      if (filtered.length === 0) {
        canvas.parentElement.classList.add('d-none');
        empty.classList.remove('d-none');
        return;
      }

      canvas.parentElement.classList.remove('d-none');
      empty.classList.add('d-none');

      const { fastThresholdMs, slowThresholdMs } = Storage.settings.get();
      let fast = 0;
      let moderate = 0;
      let slow = 0;
      let failed = 0;

      filtered.forEach((r) => {
        if (!r.success && r.statusCode === null) {
          failed += 1;
        } else if (r.responseTime < fastThresholdMs) {
          fast += 1;
        } else if (r.responseTime <= slowThresholdMs) {
          moderate += 1;
        } else {
          slow += 1;
        }
      });

      const chartTheme = UI.getChartTheme();
      charts.distribution = new window.Chart(canvas, {
        type: 'bar',
        data: {
          labels: [`Fast (<${fastThresholdMs} ms)`, `Moderate (${fastThresholdMs}–${slowThresholdMs} ms)`, `Slow (>${slowThresholdMs} ms)`, 'Timeout / Network'],
          datasets: [
            {
              label: 'Requests',
              data: [fast, moderate, slow, failed],
              backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#64748b'],
              borderRadius: 6,
              maxBarThickness: 54
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0, color: chartTheme.tickColor }, grid: { color: chartTheme.gridColor } },
            x: { grid: { display: false }, ticks: { color: chartTheme.tickColor } }
          }
        }
      });
    }

    function render() {
      customDateGroup.classList.toggle('d-none', rangeFilter.value !== 'custom');

      const filtered = getFilteredHistory();
      const overall = Storage.history.computeMetrics(filtered);
      const appsMap = Object.fromEntries(Storage.apps.getAll().map((a) => [a.id, a]));
      const epsMap = Object.fromEntries(Storage.endpoints.getAll().map((e) => [e.id, e]));

      // Group filtered records by API
      const grouped = {};
      filtered.forEach((r) => {
        if (!grouped[r.apiId]) grouped[r.apiId] = [];
        grouped[r.apiId].push(r);
      });

      const apiRows = Object.entries(grouped)
        .map(([apiId, records]) => {
          const stats = Storage.history.computeMetrics(records);
          const ep = epsMap[apiId];
          const app = ep ? appsMap[ep.appId] : appsMap[records[0].appId];
          return {
            apiId,
            apiName: ep?.name || records[0].apiName || 'Deleted API',
            appName: app?.name || records[0].appName || 'Unknown',
            method: ep?.method || records[0].method || 'GET',
            endpoint: ep?.path || records[0].endpoint || '',
            ...stats
          };
        })
        .sort((a, b) => (b.avgMs ?? 0) - (a.avgMs ?? 0));

      const fastest = [...apiRows].sort((a, b) => (a.avgMs ?? Infinity) - (b.avgMs ?? Infinity))[0] || null;
      const slowest = apiRows[0] || null;

      document.getElementById('anaTotalReq').textContent = overall.total;
      document.getElementById('anaSuccessReq').textContent = overall.successCount;
      document.getElementById('anaFailReq').textContent = overall.failCount;
      document.getElementById('anaSuccessPct').textContent = overall.total ? `${overall.successRate}%` : '—';
      document.getElementById('anaFastestVal').textContent = fastest ? UI.formatMs(fastest.avgMs) : '—';
      document.getElementById('anaFastestMeta').textContent = fastest ? fastest.apiName : 'No data';
      document.getElementById('anaSlowestVal').textContent = slowest ? UI.formatMs(slowest.avgMs) : '—';
      document.getElementById('anaSlowestMeta').textContent = slowest ? slowest.apiName : 'No data';

      renderComparisonChart(apiRows);
      renderTrendChart(filtered);
      renderSuccessFailChart(overall);
      renderDistributionChart(filtered);

      const tbody = document.getElementById('anaTableBody');
      if (apiRows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted py-4">No monitoring records match the selected filters.</td></tr>';
      } else {
        tbody.innerHTML = apiRows
          .map(
            (r) => `
              <tr>
                <td>
                  <a href="/apis/${encodeURIComponent(r.apiId)}" class="fw-semibold text-decoration-none text-body">
                    ${UI.escapeHtml(r.apiName)}
                  </a>
                </td>
                <td class="small text-secondary">${UI.escapeHtml(r.appName)}</td>
                <td>${UI.renderMethodBadge(r.method)}</td>
                <td class="fw-semibold">${r.total}</td>
                <td class="text-success fw-semibold">${r.successCount}</td>
                <td class="text-danger fw-semibold">${r.failCount}</td>
                <td>${r.successRate}%</td>
                <td>${UI.renderLatencyPill(r.avgMs)}</td>
                <td class="font-mono small">${UI.escapeHtml(UI.formatMs(r.minMs))}</td>
                <td class="font-mono small">${UI.escapeHtml(UI.formatMs(r.maxMs))}</td>
              </tr>
            `
          )
          .join('');
      }
    }

    appFilter.addEventListener('change', () => {
      populateFilters();
      render();
    });
    apiFilter.addEventListener('change', () => {
      if (apiFilter.value) trendApiSelect.value = apiFilter.value;
      render();
    });
    methodFilter.addEventListener('change', render);
    rangeFilter.addEventListener('change', render);
    startDateInput.addEventListener('change', render);
    endDateInput.addEventListener('change', render);
    trendApiSelect.addEventListener('change', () => renderTrendChart(getFilteredHistory()));

    resetFiltersBtn?.addEventListener('click', () => {
      appFilter.value = '';
      populateFilters();
      apiFilter.value = '';
      methodFilter.value = '';
      rangeFilter.value = 'all';
      startDateInput.value = '';
      endDateInput.value = '';
      render();
    });

    window.addEventListener('apilatency:history-updated', render);
    window.addEventListener('apilatency:settings-updated', render);
    window.addEventListener('apilatency:theme-changed', render);

    populateFilters();
    render();
  });
})(window);
