const config = require('../config/app.config');

const renderPage = (res, view, options) => {
  res.render(view, {
    appName: config.appName,
    pageTitle: options.pageTitle,
    pageSubtitle: options.pageSubtitle || '',
    activeNav: options.activeNav,
    pageScript: options.pageScript || null,
    extraScripts: options.extraScripts || [],
    includeChartJs: Boolean(options.includeChartJs),
    routeParams: options.routeParams || {}
  });
};

exports.getDashboard = (req, res) => {
  renderPage(res, 'dashboard', {
    pageTitle: 'Dashboard',
    pageSubtitle: 'Overview of your registered APIs and latest response times',
    activeNav: 'dashboard',
    includeChartJs: true,
    pageScript: 'dashboard.js'
  });
};

exports.getApplications = (req, res) => {
  renderPage(res, 'applications', {
    pageTitle: 'Applications',
    pageSubtitle: 'Manage applications, base URLs, environments, and authentication',
    activeNav: 'applications',
    pageScript: 'applications.js'
  });
};

exports.getApplicationDetails = (req, res) => {
  renderPage(res, 'application-details', {
    pageTitle: 'Application Details',
    pageSubtitle: 'Monitor endpoints and manage authentication for this application',
    activeNav: 'applications',
    pageScript: 'api-endpoints.js',
    routeParams: { appId: req.params.id }
  });
};

exports.getApiEndpoints = (req, res) => {
  renderPage(res, 'api-endpoints', {
    pageTitle: 'API Endpoints',
    pageSubtitle: 'Browse, test, and configure endpoints across all applications',
    activeNav: 'apis',
    pageScript: 'api-endpoints.js'
  });
};

exports.getApiDetails = (req, res) => {
  renderPage(res, 'api-details', {
    pageTitle: 'API Details',
    pageSubtitle: 'Inspect configuration, run live tests, and analyze endpoint history',
    activeNav: 'apis',
    includeChartJs: true,
    pageScript: 'api-details.js',
    routeParams: { apiId: req.params.id }
  });
};

exports.getAnalytics = (req, res) => {
  renderPage(res, 'analytics', {
    pageTitle: 'Performance Analysis',
    pageSubtitle: 'Compare latency, track trends, and evaluate endpoint reliability',
    activeNav: 'analytics',
    includeChartJs: true,
    pageScript: 'analytics.js'
  });
};

exports.getHistory = (req, res) => {
  renderPage(res, 'history', {
    pageTitle: 'Request History',
    pageSubtitle: 'Audit executed requests, response times, and HTTP status outcomes',
    activeNav: 'history',
    pageScript: 'history.js'
  });
};

exports.getSettings = (req, res) => {
  renderPage(res, 'settings', {
    pageTitle: 'Settings',
    pageSubtitle: 'Configure latency thresholds, timeouts, safety prompts, and local storage',
    activeNav: 'settings',
    pageScript: 'settings.js'
  });
};

exports.getHealth = (req, res) => {
  res.json({
    status: 'ok',
    service: config.appName,
    timestamp: new Date().toISOString()
  });
};
