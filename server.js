const path = require('path');
const express = require('express');
const config = require('./config/app.config');
const pageRoutes = require('./routes/page.routes');

const app = express();

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static assets
app.use(express.static(path.join(__dirname, 'public')));

// Serve frontend libraries locally from node_modules for reliable offline execution
app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules/bootstrap/dist')));
app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules/bootstrap-icons/font')));
app.use('/vendor/chartjs', express.static(path.join(__dirname, 'node_modules/chart.js/dist')));

// Disable X-Powered-By header
app.disable('x-powered-by');

// Routes
app.use('/', pageRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).render('not-found', {
    appName: config.appName,
    pageTitle: 'Page Not Found',
    pageSubtitle: 'The page you requested does not exist',
    activeNav: '',
    includeChartJs: false,
    pageScript: null,
    routeParams: {}
  });
});

// Error handler
app.use((err, req, res, _next) => {
  console.error('Server error:', err.message);
  res.status(500).send('Internal Server Error');
});

app.listen(config.port, () => {
  console.log(`${config.appName} is running at http://localhost:${config.port}`);
});
