if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}
const path = require('path');
const express = require('express');
const session = require('express-session');
const exphbs = require('express-handlebars');
const bodyParser = require('body-parser');
const { connectToDatabase } = require('./routes/db');

const app = express();
const port = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-key';

// Trust proxy for Render (required for secure cookies)
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1); // Render uses a reverse proxy
}

// Session Management
app.use(session({
  secret: SESSION_SECRET, // MUST be set in Render env vars
  resave: false,
  saveUninitialized: false,
  cookie: { 
    httpOnly: true,               // Prevent XSS access to cookies
    secure: process.env.NODE_ENV === 'production', // Only HTTPS in production
    sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'strict',
    maxAge: 24 * 60 * 60 * 1000   // 1 day
  }
}));

// Static files and body parsing
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Handlebars configuration
const hbs = exphbs.create({
  extname: '.hbs',
  defaultLayout: 'main',
  layoutsDir: path.join(__dirname, 'views', 'layouts'),
  helpers: {
    capitalize: function(str) {
      if (typeof str !== 'string') return '';
      return str.charAt(0).toUpperCase() + str.slice(1);
    },
    eq: function (v1, v2) {
      return v1 === v2;
    },
    json: obj => JSON.stringify(obj),
    formatDate: function(date) {
      return date ? new Date(date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      }) : '';
    },
    formatDateForInput: function(date) {
      if (!date) return '';
      const d = new Date(date);
      const year = d.getFullYear();
      const month = `${d.getMonth() + 1}`.padStart(2, '0');
      const day = `${d.getDate()}`.padStart(2, '0');
      return `${year}-${month}-${day}`;
    },
    now: function() {
      return new Date();
    }
  },
  runtimeOptions: {
    allowProtoPropertiesByDefault: true,
    allowProtoMethodsByDefault: true
  }
});

app.engine('hbs', hbs.engine);
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));
app.use(bodyParser.urlencoded({ extended: true }));

async function initializeApp() {
  try {
    await connectToDatabase();
    console.log('Database connected successfully');

    const indexRoutes = require('./routes/index');
    const adminRoutes = require('./routes/admin');
    const bookingRoutes = require('./routes/booking');

    app.use('/', indexRoutes);
    app.use('/', adminRoutes); 
    app.use('/booking', bookingRoutes);

    // Error handling
    app.use((req, res) => {
      res.status(404).render('404', {
        title: 'Page Not Found',
        layout: 'main'
      });
    });

    app.use((err, req, res, next) => {
      console.error(err.stack);
      
      if (err.message.includes('Missing helper')) {
        console.error('Handlebars helper error:', err.message);
        return res.status(500).render('500', {
          title: 'Template Error',
          message: 'We\'re experiencing technical difficulties. Please try again later.',
          layout: 'main'
        });
      }
      
      res.status(500).render('500', {
        title: 'Server Error',
        message: 'Something went wrong on our end. Please try again later.',
        layout: 'main'
      });
    });

    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
    });

  } catch (error) {
    console.error('Failed to initialize application:', error);
    process.exit(1);
  }
}

initializeApp();
