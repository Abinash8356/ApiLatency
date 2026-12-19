/**
 * ApiLatency Browser API Runner
 * Executes HTTP requests directly from the browser using the native Fetch API,
 * measures high-resolution response time via performance.now(), handles timeouts,
 * HTTP errors, and CORS failures, and saves metadata ONLY (never response bodies or tokens).
 */
(function (window) {
  'use strict';

  const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

  function describeHttpError(status) {
    if (status === 401) return 'Unauthorized (401): Check your authentication token or API key.';
    if (status === 403) return 'Forbidden (403): Credentials do not have permission for this endpoint.';
    if (status === 404) return 'Not Found (404): Verify the base URL and endpoint path.';
    if (status === 408) return 'Request Timeout (408): The server timed out waiting for the request.';
    if (status === 429) return 'Too Many Requests (429): Rate limit reached.';
    if (status >= 500) return `Server Error (${status}): The target API returned a server-side error.`;
    if (status >= 400) return `Client Error (${status}): Check request method, headers, or payload.`;
    return `HTTP status ${status}`;
  }

  function hasHeaderIgnoreCase(headersObj, targetName) {
    const lower = targetName.toLowerCase();
    return Object.keys(headersObj).some((k) => k.toLowerCase() === lower);
  }

  function setButtonLoading(btn, isLoading) {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.originalHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('btn-testing');
      btn.innerHTML = '<span class="spinner-border" role="status" aria-hidden="true"></span> Testing...';
    } else {
      btn.disabled = false;
      btn.classList.remove('btn-testing');
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
        delete btn.dataset.originalHtml;
      }
    }
  }

  async function execute(apiId, options = {}) {
    const Storage = window.ApiLatencyStorage;
    const UI = window.ApiLatencyUI;

    const endpoint = Storage.endpoints.getById(apiId);
    if (!endpoint) {
      UI.showToast('API endpoint not found in localStorage.', 'danger');
      return null;
    }

    const app = Storage.apps.getById(endpoint.appId);
    if (!app) {
      UI.showToast('Parent application not found.', 'danger');
      return null;
    }

    const settings = Storage.settings.get();
    const method = String(endpoint.method || 'GET').toUpperCase();

    // Warn user before executing state-changing requests (POST, PUT, PATCH, DELETE)
    if (!options.skipConfirm && settings.confirmMutatingRequests && MUTATING_METHODS.includes(method)) {
      const displayUrl = Storage.buildFullUrl(app, endpoint);
      const confirmed = await UI.confirmAction({
        title: `Confirm ${method} Request`,
        message: `
          <div class="mb-2">
            You are about to send a state-changing <strong>${UI.escapeHtml(method)}</strong> request to:
          </div>
          <div class="full-url-preview mb-2">${UI.escapeHtml(displayUrl)}</div>
          <div class="small text-muted">
            This may create, modify, or delete data on the target server. You can toggle this warning in Settings.
          </div>
        `,
        confirmText: `Send ${method}`,
        confirmVariant: method === 'DELETE' ? 'danger' : 'warning'
      });
      if (!confirmed) return null;
    }

    // Read application-level authentication configuration
    const authConfig = Storage.auth.getByApp(app.id);
    const headers = {};
    let apiKeyQueryParam = null;

    // Attach custom headers first
    (Array.isArray(endpoint.headers) ? endpoint.headers : []).forEach((h) => {
      const key = String(h.key || '').trim();
      if (key) {
        headers[key] = String(h.value ?? '');
      }
    });

    // Attach authentication credentials ONLY when endpoint requires auth
    // IMPORTANT: Never log headers, tokens, or API keys to console or history.
    if (endpoint.authRequired) {
      if (authConfig.type === 'bearer' && authConfig.token) {
        headers.Authorization = `Bearer ${authConfig.token}`;
      } else if (authConfig.type === 'apikey' && authConfig.apiKeyName && authConfig.apiKeyValue) {
        if (authConfig.apiKeyPlacement === 'query') {
          apiKeyQueryParam = { name: authConfig.apiKeyName, value: authConfig.apiKeyValue };
        } else {
          headers[authConfig.apiKeyName] = authConfig.apiKeyValue;
        }
      }
    }

    // Construct full URL (never persisted with secret query key)
    const fullUrl = Storage.buildFullUrl(app, endpoint, { apiKeyQueryParam });

    // Prepare request body for POST, PUT, PATCH
    const fetchOptions = {
      method,
      headers,
      mode: 'cors',
      cache: 'no-store'
    };

    if (['POST', 'PUT', 'PATCH'].includes(method) && endpoint.body && endpoint.body.trim() !== '') {
      fetchOptions.body = endpoint.body;
      if (!hasHeaderIgnoreCase(headers, 'content-type')) {
        try {
          JSON.parse(endpoint.body);
          headers['Content-Type'] = 'application/json';
        } catch (_err) {
          headers['Content-Type'] = 'text/plain;charset=UTF-8';
        }
      }
    }

    // Configure timeout with AbortController
    const timeoutMs = Number(settings.requestTimeoutMs) || 10000;
    const controller = new AbortController();
    fetchOptions.signal = controller.signal;
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    setButtonLoading(options.button, true);

    const startTime = performance.now();
    let resultEntry;

    try {
      const response = await fetch(fullUrl, fetchOptions);

      // Consume and immediately discard response stream so total transfer latency is measured
      // without storing or inspecting full API response bodies.
      if (response.status !== 204 && response.status !== 304) {
        try {
          await response.arrayBuffer();
        } catch (_streamErr) {
          // Ignore body stream abort/empty read issues after headers succeeded
        }
      }

      const endTime = performance.now();
      const responseTime = Math.round((endTime - startTime) * 100) / 100;
      const statusCode = response.status;
      const success = response.ok;

      resultEntry = Storage.history.add({
        apiId: endpoint.id,
        appId: app.id,
        appName: app.name,
        apiName: endpoint.name,
        method,
        endpoint: endpoint.path,
        responseTime,
        statusCode,
        statusText: response.statusText || '',
        success,
        errorType: success ? null : (statusCode >= 500 ? 'server_error' : statusCode === 401 || statusCode === 403 ? 'auth_error' : 'http_error'),
        errorMessage: success ? null : describeHttpError(statusCode),
        timestamp: new Date().toISOString()
      });

      if (success) {
        UI.showToast(
          `${endpoint.name} responded with HTTP ${statusCode} in ${UI.formatMs(responseTime)}.`,
          'success',
          'Test Passed'
        );
      } else {
        UI.showToast(
          `${endpoint.name}: ${resultEntry.errorMessage} (${UI.formatMs(responseTime)})`,
          statusCode >= 500 ? 'danger' : 'warning',
          `HTTP ${statusCode}`
        );
      }
    } catch (err) {
      const endTime = performance.now();
      const responseTime = Math.round((endTime - startTime) * 100) / 100;

      const isTimeout = err && err.name === 'AbortError';
      const errorType = isTimeout ? 'timeout' : 'cors_or_network';
      const errorMessage = isTimeout
        ? `Request timed out after ${timeoutMs / 1000}s.`
        : 'Network or CORS error. Ensure the target server is reachable and allows CORS requests from this origin.';

      resultEntry = Storage.history.add({
        apiId: endpoint.id,
        appId: app.id,
        appName: app.name,
        apiName: endpoint.name,
        method,
        endpoint: endpoint.path,
        responseTime,
        statusCode: null,
        statusText: isTimeout ? 'Timeout' : 'Network/CORS Error',
        success: false,
        errorType,
        errorMessage,
        timestamp: new Date().toISOString()
      });

      UI.showToast(
        `${endpoint.name}: ${errorMessage}`,
        'danger',
        isTimeout ? 'Request Timeout' : 'Network / CORS Error'
      );
    } finally {
      clearTimeout(timeoutHandle);
      setButtonLoading(options.button, false);
    }

    return resultEntry;
  }

  window.ApiLatencyRunner = {
    execute
  };
})(window);
