/**
 * ApiLatency — API Endpoints & Application Details Controller
 * Shared cleanly between /applications/:id and /apis views.
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;
  const Runner = window.ApiLatencyRunner;

  function createKvRow(container, key = '', value = '', keyPlaceholder = 'Key', valuePlaceholder = 'Value') {
    const row = document.createElement('div');
    row.className = 'kv-row';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm font-mono kv-key" placeholder="${UI.escapeHtml(keyPlaceholder)}" value="${UI.escapeHtml(key)}" />
      <input type="text" class="form-control form-control-sm font-mono kv-value" placeholder="${UI.escapeHtml(valuePlaceholder)}" value="${UI.escapeHtml(value)}" />
      <button type="button" class="btn btn-outline-danger btn-sm btn-icon kv-remove" title="Remove row">
        <i class="bi bi-x-lg"></i>
      </button>
    `;
    row.querySelector('.kv-remove').addEventListener('click', () => row.remove());
    container.appendChild(row);
  }

  function readKvRows(container) {
    const pairs = [];
    container.querySelectorAll('.kv-row').forEach((row) => {
      const key = row.querySelector('.kv-key').value.trim();
      const value = row.querySelector('.kv-value').value;
      if (key) pairs.push({ key, value });
    });
    return pairs;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const scopedAppId = document.body.dataset.appId || '';
    const isAppDetails = Boolean(scopedAppId);

    const tableBody = document.getElementById('endpointsTableBody');
    const searchInput = document.getElementById('epSearchInput');
    const methodFilter = document.getElementById('epMethodFilter');
    const appFilter = document.getElementById('epAppFilter');
    const legendContainer = document.getElementById('thresholdLegendContainer');
    const topbarActions = document.getElementById('topbarActions');

    // Modals
    const epModalEl = document.getElementById('endpointModal');
    const epForm = document.getElementById('endpointForm');
    const epModal = epModalEl ? window.bootstrap.Modal.getOrCreateInstance(epModalEl) : null;
    const epModalTitle = document.getElementById('endpointModalLabel');
    const epFormId = document.getElementById('epFormId');
    const epFormAppId = document.getElementById('epFormAppId');
    const epFormName = document.getElementById('epFormName');
    const epFormMethod = document.getElementById('epFormMethod');
    const epFormPath = document.getElementById('epFormPath');
    const epFormAuthRequired = document.getElementById('epFormAuthRequired');
    const epFormDescription = document.getElementById('epFormDescription');
    const epFormBody = document.getElementById('epFormBody');
    const epBodyGroup = document.getElementById('epBodyGroup');
    const epBodyFeedback = document.getElementById('epBodyFeedback');
    const epFullUrlPreview = document.getElementById('epFullUrlPreview');
    const epQueryParamsContainer = document.getElementById('epQueryParamsContainer');
    const epHeadersContainer = document.getElementById('epHeadersContainer');

    const appModal = isAppDetails ? UI.initAppFormModal(() => render()) : null;
    const authModal = isAppDetails ? UI.initAuthModal() : null;

    if (legendContainer) {
      legendContainer.innerHTML = UI.renderThresholdLegend();
    }

    function updateUrlPreview() {
      const app = Storage.apps.getById(epFormAppId.value);
      const path = epFormPath.value.trim();
      const params = readKvRows(epQueryParamsContainer);
      if (!app) {
        epFullUrlPreview.textContent = 'Select an application to preview the full URL';
        return;
      }
      if (!path) {
        epFullUrlPreview.textContent = Storage.normalizeBaseUrl(app.baseUrl);
        return;
      }
      epFullUrlPreview.textContent = Storage.buildFullUrl(app, { path, queryParams: params });
    }

    function toggleBodyVisibility() {
      const supportsBody = ['POST', 'PUT', 'PATCH'].includes(epFormMethod.value);
      epBodyGroup.classList.toggle('d-none', !supportsBody);
    }

    function populateAppDropdowns() {
      const apps = Storage.apps.getAll();
      if (epFormAppId) {
        const currentVal = epFormAppId.value || scopedAppId;
        epFormAppId.innerHTML = apps.length
          ? apps.map((a) => `<option value="${UI.escapeHtml(a.id)}">${UI.escapeHtml(a.name)} (${UI.escapeHtml(a.environment)})</option>`).join('')
          : '<option value="">No applications available</option>';
        if (currentVal && apps.some((a) => a.id === currentVal)) {
          epFormAppId.value = currentVal;
        }
        epFormAppId.disabled = isAppDetails;
      }

      if (appFilter) {
        const prev = appFilter.value;
        appFilter.innerHTML =
          '<option value="">All Applications</option>' +
          apps.map((a) => `<option value="${UI.escapeHtml(a.id)}">${UI.escapeHtml(a.name)}</option>`).join('');
        if (prev && apps.some((a) => a.id === prev)) {
          appFilter.value = prev;
        }
      }
    }

    function openCreateEndpointModal() {
      const apps = Storage.apps.getAll();
      if (apps.length === 0) {
        UI.showToast('Create an application first before adding API endpoints.', 'warning');
        return;
      }
      populateAppDropdowns();
      epModalTitle.textContent = 'Add API Endpoint';
      epFormId.value = '';
      epForm.reset();
      epFormAppId.value = isAppDetails ? scopedAppId : apps[0].id;
      epFormMethod.value = 'GET';
      epFormAuthRequired.value = 'true';
      epQueryParamsContainer.innerHTML = '';
      epHeadersContainer.innerHTML = '';
      epFormName.classList.remove('is-invalid');
      epFormPath.classList.remove('is-invalid');
      epFormBody.classList.remove('is-invalid');
      toggleBodyVisibility();
      updateUrlPreview();
      epModal?.show();
    }

    function openEditEndpointModal(id) {
      const ep = Storage.endpoints.getById(id);
      if (!ep) return;
      populateAppDropdowns();
      epModalTitle.textContent = 'Edit API Endpoint';
      epFormId.value = ep.id;
      epFormAppId.value = ep.appId;
      epFormName.value = ep.name || '';
      epFormMethod.value = ep.method || 'GET';
      epFormPath.value = ep.path || '';
      epFormAuthRequired.value = ep.authRequired ? 'true' : 'false';
      epFormDescription.value = ep.description || '';
      epFormBody.value = ep.body || '';
      epQueryParamsContainer.innerHTML = '';
      epHeadersContainer.innerHTML = '';
      (ep.queryParams || []).forEach((p) => createKvRow(epQueryParamsContainer, p.key, p.value, 'param', 'value'));
      (ep.headers || []).forEach((h) => createKvRow(epHeadersContainer, h.key, h.value, 'Header-Name', 'value'));
      epFormName.classList.remove('is-invalid');
      epFormPath.classList.remove('is-invalid');
      epFormBody.classList.remove('is-invalid');
      toggleBodyVisibility();
      updateUrlPreview();
      epModal?.show();
    }

    // Wire modal controls
    document.getElementById('addQueryParamBtn')?.addEventListener('click', () => {
      createKvRow(epQueryParamsContainer, '', '', 'param', 'value');
      updateUrlPreview();
    });
    document.getElementById('addHeaderBtn')?.addEventListener('click', () => {
      createKvRow(epHeadersContainer, '', '', 'Header-Name', 'value');
    });
    epQueryParamsContainer?.addEventListener('input', updateUrlPreview);
    epQueryParamsContainer?.addEventListener('click', (e) => {
      if (e.target.closest('.kv-remove')) setTimeout(updateUrlPreview, 0);
    });
    epFormAppId?.addEventListener('change', updateUrlPreview);
    epFormPath?.addEventListener('input', updateUrlPreview);
    epFormMethod?.addEventListener('change', toggleBodyVisibility);

    document.getElementById('formatJsonBodyBtn')?.addEventListener('click', () => {
      const raw = epFormBody.value.trim();
      if (!raw) return;
      try {
        epFormBody.value = JSON.stringify(JSON.parse(raw), null, 2);
        epFormBody.classList.remove('is-invalid');
      } catch (_err) {
        epBodyFeedback.textContent = 'Cannot format: invalid JSON syntax.';
        epFormBody.classList.add('is-invalid');
      }
    });

    epForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;

      if (!epFormAppId.value || !Storage.apps.getById(epFormAppId.value)) {
        valid = false;
      }
      if (!epFormName.value.trim()) {
        epFormName.classList.add('is-invalid');
        valid = false;
      } else {
        epFormName.classList.remove('is-invalid');
      }
      if (!epFormPath.value.trim()) {
        epFormPath.classList.add('is-invalid');
        valid = false;
      } else {
        epFormPath.classList.remove('is-invalid');
      }

      const method = epFormMethod.value;
      const bodyStr = epFormBody.value.trim();
      epFormBody.classList.remove('is-invalid');
      if (['POST', 'PUT', 'PATCH'].includes(method) && bodyStr) {
        // Warn only if looks like JSON object/array with syntax error
        if (bodyStr.startsWith('{') || bodyStr.startsWith('[')) {
          try {
            JSON.parse(bodyStr);
          } catch (_err) {
            epBodyFeedback.textContent = 'Invalid JSON in request body.';
            epFormBody.classList.add('is-invalid');
            valid = false;
          }
        }
      }

      if (!valid) return;

      const payload = {
        appId: epFormAppId.value,
        name: epFormName.value,
        method,
        path: epFormPath.value,
        authRequired: epFormAuthRequired.value === 'true',
        description: epFormDescription.value,
        queryParams: readKvRows(epQueryParamsContainer),
        headers: readKvRows(epHeadersContainer),
        body: epFormBody.value
      };

      try {
        if (epFormId.value) {
          const updated = Storage.endpoints.update(epFormId.value, payload);
          UI.showToast(`Updated "${updated.name}".`, 'success');
        } else {
          const created = Storage.endpoints.create(payload);
          UI.showToast(`Endpoint "${created.name}" added.`, 'success');
        }
        epModal?.hide();
        render();
      } catch (err) {
        UI.showToast(err.message, 'danger', 'Storage Error');
      }
    });

    function renderAppHeader(app) {
      const card = document.getElementById('appDetailsHeaderCard');
      if (!card) return;

      if (!app) {
        document.getElementById('topbarTitle').textContent = 'Application Not Found';
        card.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon"><i class="bi bi-exclamation-triangle"></i></div>
            <h5>Application not found</h5>
            <p>This application may have been deleted from your browser localStorage.</p>
            <a href="/applications" class="btn btn-primary btn-sm">Back to Applications</a>
          </div>
        `;
        return;
      }

      document.getElementById('topbarTitle').textContent = app.name;
      const sub = document.getElementById('topbarSubtitle');
      if (sub) sub.textContent = `${app.environment} · ${app.baseUrl}`;

      const eps = Storage.endpoints.getByApp(app.id);
      const hist = Storage.history.getByApp(app.id);
      const stats = Storage.history.computeMetrics(hist);

      card.innerHTML = `
        <div class="al-card-body">
          <div class="d-flex flex-wrap align-items-start justify-content-between gap-3">
            <div class="min-w-0">
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <a href="/applications" class="text-muted text-decoration-none small"><i class="bi bi-arrow-left"></i> Applications</a>
                <span class="text-muted small">/</span>
                ${UI.renderEnvBadge(app.environment)}
                ${UI.renderAuthBadge(app.id)}
              </div>
              <h2 class="h5 fw-bold mb-1">${UI.escapeHtml(app.name)}</h2>
              <div class="font-mono small text-secondary mb-2">${UI.escapeHtml(app.baseUrl)}</div>
              ${app.description ? `<p class="small text-muted mb-0">${UI.escapeHtml(app.description)}</p>` : ''}
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-outline-secondary btn-sm" id="appAuthConfigBtn">
                <i class="bi bi-shield-lock"></i> Configure Auth
              </button>
              <button type="button" class="btn btn-outline-secondary btn-sm" id="appEditBtn">
                <i class="bi bi-pencil"></i> Edit App
              </button>
              <button type="button" class="btn btn-outline-danger btn-sm" id="appDeleteBtn">
                <i class="bi bi-trash"></i> Delete
              </button>
            </div>
          </div>

          <hr class="my-3" />

          <div class="row g-3">
            <div class="col-6 col-md-3">
              <div class="small text-muted">Endpoints</div>
              <div class="fw-bold fs-5">${eps.length}</div>
            </div>
            <div class="col-6 col-md-3">
              <div class="small text-muted">Total Requests</div>
              <div class="fw-bold fs-5">${stats.total}</div>
            </div>
            <div class="col-6 col-md-3">
              <div class="small text-muted">Average Latency</div>
              <div class="mt-1">${UI.renderLatencyPill(stats.avgMs)}</div>
            </div>
            <div class="col-6 col-md-3">
              <div class="small text-muted">Success Rate</div>
              <div class="fw-bold fs-5">${stats.total ? `${stats.successRate}%` : '—'}</div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('appAuthConfigBtn')?.addEventListener('click', () => authModal?.open(app.id));
      document.getElementById('appEditBtn')?.addEventListener('click', () => appModal?.openEdit(app.id));
      document.getElementById('appDeleteBtn')?.addEventListener('click', async () => {
        const confirmed = await UI.confirmAction({
          title: 'Delete Application',
          message: `Delete <strong>${UI.escapeHtml(app.name)}</strong> along with all ${eps.length} endpoint(s), auth config, and history?`,
          confirmText: 'Delete Application',
          confirmVariant: 'danger'
        });
        if (!confirmed) return;
        Storage.apps.delete(app.id);
        window.location.href = '/applications';
      });
    }

    function renderTopbar() {
      if (!topbarActions) return;
      if (isAppDetails) {
        const app = Storage.apps.getById(scopedAppId);
        topbarActions.innerHTML = app
          ? `
            <button type="button" class="btn btn-outline-secondary btn-sm" id="topbarAuthBtn">
              <i class="bi bi-shield-lock"></i> Auth
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="addEndpointBtn">
              <i class="bi bi-plus-lg"></i> Add API
            </button>
          `
          : '';
        document.getElementById('topbarAuthBtn')?.addEventListener('click', () => authModal?.open(scopedAppId));
        document.getElementById('addEndpointBtn')?.addEventListener('click', openCreateEndpointModal);
      } else {
        topbarActions.innerHTML = `
          <button type="button" class="btn btn-primary btn-sm" id="addEndpointBtn">
            <i class="bi bi-plus-lg"></i> Add API
          </button>
        `;
        document.getElementById('addEndpointBtn')?.addEventListener('click', openCreateEndpointModal);
      }
    }

    function render() {
      populateAppDropdowns();
      renderTopbar();

      if (isAppDetails) {
        const app = Storage.apps.getById(scopedAppId);
        renderAppHeader(app);
        if (!app) {
          const tableCard = document.getElementById('endpointsTableCard');
          if (tableCard) tableCard.classList.add('d-none');
          return;
        }
      }

      const appsMap = Object.fromEntries(Storage.apps.getAll().map((a) => [a.id, a]));
      const allHistory = Storage.history.getAll();
      let endpoints = isAppDetails ? Storage.endpoints.getByApp(scopedAppId) : Storage.endpoints.getAll();

      const query = (searchInput?.value || '').trim().toLowerCase();
      const method = methodFilter?.value || '';
      const selectedApp = appFilter?.value || '';

      const filtered = endpoints.filter((ep) => {
        if (!isAppDetails && selectedApp && ep.appId !== selectedApp) return false;
        if (method && ep.method !== method) return false;
        if (query) {
          const appName = appsMap[ep.appId]?.name || '';
          const hay = `${ep.name} ${ep.path} ${appName} ${ep.description || ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });

      const colSpan = isAppDetails ? 9 : 10;

      if (endpoints.length === 0) {
        const hasApps = Storage.apps.getAll().length > 0;
        tableBody.innerHTML = `
          <tr>
            <td colspan="${colSpan}">
              <div class="empty-state py-4">
                <div class="empty-state-icon"><i class="bi bi-hdd-network"></i></div>
                <h5>No API endpoints registered yet</h5>
                <p>${hasApps ? 'Add an endpoint such as <code>/api/jobs</code> to test and measure its response time.' : 'Create an application first, then add API endpoints under it.'}</p>
                ${
                  hasApps
                    ? '<button type="button" class="btn btn-primary btn-sm" id="emptyAddApiBtn"><i class="bi bi-plus-lg"></i> Add First API</button>'
                    : '<a href="/applications" class="btn btn-primary btn-sm"><i class="bi bi-layers"></i> Go to Applications</a>'
                }
              </div>
            </td>
          </tr>
        `;
        document.getElementById('emptyAddApiBtn')?.addEventListener('click', openCreateEndpointModal);
        return;
      }

      if (filtered.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="${colSpan}" class="text-center text-muted py-4">
              No endpoints match your current filters.
            </td>
          </tr>
        `;
        return;
      }

      tableBody.innerHTML = filtered
        .map((ep) => {
          const app = appsMap[ep.appId];
          const stats = Storage.history.getStatsForApi(ep.id, allHistory);
          const last = stats.last;

          return `
            <tr>
              <td>
                <a href="/apis/${encodeURIComponent(ep.id)}" class="fw-semibold text-decoration-none text-body">
                  ${UI.escapeHtml(ep.name)}
                </a>
                ${ep.authRequired ? '<i class="bi bi-shield-lock text-primary ms-1" title="Authentication Required"></i>' : ''}
              </td>
              ${!isAppDetails ? `<td><a href="/applications/${encodeURIComponent(ep.appId)}" class="text-decoration-none small text-secondary">${UI.escapeHtml(app?.name || 'Unknown')}</a></td>` : ''}
              <td>${UI.renderMethodBadge(ep.method)}</td>
              <td><span class="endpoint-path" title="${UI.escapeHtml(ep.path)}">${UI.escapeHtml(ep.path)}</span></td>
              <td>${last ? UI.renderLatencyPill(last.responseTime) : UI.renderLatencyPill(null)}</td>
              <td>${UI.renderLatencyPill(stats.avgMs)}</td>
              <td class="font-mono small">${stats.minMs !== null ? UI.escapeHtml(UI.formatMs(stats.minMs)) : '—'}</td>
              <td class="font-mono small">${stats.maxMs !== null ? UI.escapeHtml(UI.formatMs(stats.maxMs)) : '—'}</td>
              <td>${last ? UI.renderStatusBadge(last.statusCode, last.success, last.errorType) : '<span class="status-badge status-none">Untested</span>'}</td>
              <td class="text-end text-nowrap">
                <div class="d-inline-flex gap-1">
                  <button type="button" class="btn btn-primary btn-sm" data-action="test" data-id="${UI.escapeHtml(ep.id)}" title="Test API now">
                    <i class="bi bi-play-fill"></i> Test
                  </button>
                  <button type="button" class="btn btn-outline-secondary btn-sm btn-icon" data-action="curl" data-id="${UI.escapeHtml(ep.id)}" title="Copy as cURL" aria-label="Copy as cURL">
                    <i class="bi bi-terminal"></i>
                  </button>
                  <button type="button" class="btn btn-outline-secondary btn-sm btn-icon" data-action="edit" data-id="${UI.escapeHtml(ep.id)}" title="Edit endpoint">
                    <i class="bi bi-pencil"></i>
                  </button>
                  <a href="/apis/${encodeURIComponent(ep.id)}" class="btn btn-outline-secondary btn-sm btn-icon" title="Details &amp; History">
                    <i class="bi bi-clock-history"></i>
                  </a>
                  <button type="button" class="btn btn-outline-danger btn-sm btn-icon" data-action="delete" data-id="${UI.escapeHtml(ep.id)}" title="Delete endpoint">
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    tableBody?.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'test') {
        await Runner.execute(id, { button: btn });
        render();
      } else if (action === 'curl') {
        await UI.copyAsCurl(id, btn);
      } else if (action === 'edit') {
        openEditEndpointModal(id);
      } else if (action === 'delete') {
        const ep = Storage.endpoints.getById(id);
        if (!ep) return;
        const confirmed = await UI.confirmAction({
          title: 'Delete API Endpoint',
          message: `Are you sure you want to delete <strong>${UI.escapeHtml(ep.name)}</strong> (<code>${UI.escapeHtml(ep.method)} ${UI.escapeHtml(ep.path)}</code>) and its history?`,
          confirmText: 'Delete Endpoint',
          confirmVariant: 'danger'
        });
        if (!confirmed) return;
        Storage.endpoints.delete(id);
        UI.showToast(`Deleted "${ep.name}".`, 'info');
        render();
      }
    });

    searchInput?.addEventListener('input', render);
    methodFilter?.addEventListener('change', render);
    appFilter?.addEventListener('change', render);
    window.addEventListener('apilatency:data-changed', render);
    window.addEventListener('apilatency:history-updated', render);
    window.addEventListener('apilatency:settings-updated', () => {
      if (legendContainer) legendContainer.innerHTML = UI.renderThresholdLegend();
      render();
    });

    render();
  });
})(window);
