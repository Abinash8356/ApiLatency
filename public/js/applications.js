/**
 * ApiLatency — Applications Page Controller
 * Handles Application CRUD and application-level authentication configuration.
 */
(function (window) {
  'use strict';

  const Storage = window.ApiLatencyStorage;
  const UI = window.ApiLatencyUI;

  document.addEventListener('DOMContentLoaded', () => {
    const gridEl = document.getElementById('applicationsGrid');
    const searchInput = document.getElementById('appSearchInput');
    const envFilter = document.getElementById('appEnvFilter');
    const topbarActions = document.getElementById('topbarActions');

    if (topbarActions) {
      topbarActions.innerHTML = `
        <button type="button" class="btn btn-primary" id="addAppBtn">
          <i class="bi bi-plus-lg"></i> Add Application
        </button>
      `;
    }

    const appModal = UI.initAppFormModal(render);
    const authModal = UI.initAuthModal();

    document.getElementById('addAppBtn')?.addEventListener('click', () => appModal?.openCreate());

    function render() {
      const apps = Storage.apps.getAll();
      const query = (searchInput?.value || '').trim().toLowerCase();
      const env = envFilter?.value || '';

      const filtered = apps.filter((app) => {
        if (env && app.environment !== env) return false;
        if (query) {
          const hay = `${app.name} ${app.baseUrl} ${app.description || ''}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      });

      if (apps.length === 0) {
        gridEl.innerHTML = `
          <div class="col-12">
            <div class="al-card">
              <div class="empty-state">
                <div class="empty-state-icon"><i class="bi bi-layers"></i></div>
                <h5>No applications registered yet</h5>
                <p>Register your first backend service (e.g., SAM Backend) with its base URL and environment to start adding and monitoring API endpoints.</p>
                <button type="button" class="btn btn-primary" id="emptyAddAppBtn">
                  <i class="bi bi-plus-lg"></i> Create First Application
                </button>
              </div>
            </div>
          </div>
        `;
        document.getElementById('emptyAddAppBtn')?.addEventListener('click', () => appModal?.openCreate());
        return;
      }

      if (filtered.length === 0) {
        gridEl.innerHTML = `
          <div class="col-12">
            <div class="al-card">
              <div class="empty-state">
                <div class="empty-state-icon"><i class="bi bi-search"></i></div>
                <h5>No matching applications</h5>
                <p>Try clearing your search or environment filter.</p>
              </div>
            </div>
          </div>
        `;
        return;
      }

      const allEndpoints = Storage.endpoints.getAll();
      const allHistory = Storage.history.getAll();

      gridEl.innerHTML = filtered
        .map((app) => {
          const eps = allEndpoints.filter((e) => e.appId === app.id);
          const appHist = allHistory.filter((h) => h.appId === app.id);
          const stats = Storage.history.computeMetrics(appHist);

          return `
            <div class="col-md-6 col-xl-4">
              <div class="app-grid-card">
                <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                  <div class="min-w-0">
                    <a href="/applications/${encodeURIComponent(app.id)}" class="text-decoration-none text-body fw-semibold fs-6 text-truncate d-block">
                      ${UI.escapeHtml(app.name)}
                    </a>
                    <div class="font-mono small text-muted text-truncate" title="${UI.escapeHtml(app.baseUrl)}">
                      ${UI.escapeHtml(app.baseUrl)}
                    </div>
                  </div>
                  ${UI.renderEnvBadge(app.environment)}
                </div>

                ${app.description ? `<p class="small text-muted text-truncate-2 mb-3">${UI.escapeHtml(app.description)}</p>` : `<p class="small text-muted fst-italic mb-3">No description</p>`}

                <div class="mb-3">
                  ${UI.renderAuthBadge(app.id)}
                </div>

                <div class="row g-2 text-center bg-body-tertiary rounded-2 p-2 mb-3 mt-auto border">
                  <div class="col-4">
                    <div class="fw-bold">${eps.length}</div>
                    <div class="text-muted" style="font-size: 11px;">Endpoints</div>
                  </div>
                  <div class="col-4 border-start border-end">
                    <div class="fw-bold">${stats.total}</div>
                    <div class="text-muted" style="font-size: 11px;">Tests</div>
                  </div>
                  <div class="col-4">
                    <div class="fw-bold">${stats.avgMs !== null ? UI.escapeHtml(UI.formatMs(stats.avgMs)) : '—'}</div>
                    <div class="text-muted" style="font-size: 11px;">Avg Latency</div>
                  </div>
                </div>

                <div class="d-flex align-items-center justify-content-between gap-2">
                  <a href="/applications/${encodeURIComponent(app.id)}" class="btn btn-primary btn-sm">
                    <i class="bi bi-hdd-network"></i> View APIs
                  </a>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-outline-secondary btn-sm btn-icon" data-action="auth" data-id="${UI.escapeHtml(app.id)}" title="Configure Authentication">
                      <i class="bi bi-shield-lock"></i>
                    </button>
                    <button type="button" class="btn btn-outline-secondary btn-sm btn-icon" data-action="edit" data-id="${UI.escapeHtml(app.id)}" title="Edit Application">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button type="button" class="btn btn-outline-danger btn-sm btn-icon" data-action="delete" data-id="${UI.escapeHtml(app.id)}" title="Delete Application">
                      <i class="bi bi-trash"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    gridEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'edit') {
        appModal?.openEdit(id);
      } else if (action === 'auth') {
        authModal?.open(id);
      } else if (action === 'delete') {
        const app = Storage.apps.getById(id);
        if (!app) return;
        const epCount = Storage.endpoints.getByApp(id).length;
        const confirmed = await UI.confirmAction({
          title: 'Delete Application',
          message: `
            Are you sure you want to delete <strong>${UI.escapeHtml(app.name)}</strong>?
            ${epCount > 0 ? `<div class="alert alert-warning py-2 px-3 mt-2 mb-0 small">This will also delete <strong>${epCount}</strong> registered API endpoint(s), its authentication config, and related history.</div>` : ''}
          `,
          confirmText: 'Delete Application',
          confirmVariant: 'danger'
        });
        if (!confirmed) return;
        Storage.apps.delete(id);
        UI.showToast(`Deleted "${app.name}".`, 'info');
        render();
      }
    });

    searchInput?.addEventListener('input', render);
    envFilter?.addEventListener('change', render);
    window.addEventListener('apilatency:data-changed', render);
    window.addEventListener('apilatency:history-updated', render);

    render();
  });
})(window);
