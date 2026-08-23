const express = require('express');
const session = require('express-session');

const app = express();

// Session middleware configuration
app.use(session({
  secret: 'your-secret-key-change-in-production', // Change this in production!
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true if using HTTPS
    maxAge: 1000 * 60 * 60 * 24 // 24 hours
  }
}));

// Middleware to parse JSON bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Counter route - increments on each visit
app.get('/counter', (req, res) => {
  // Initialize counter in session if it doesn't exist
  if (!req.session.counter) {
    req.session.counter = 0;
  }
  
  // Increment counter
  req.session.counter++;
  
  res.json({
    message: 'Counter incremented',
    counter: req.session.counter,
    sessionID: req.sessionID
  });
});

// Reset counter route
app.post('/counter/reset', (req, res) => {
  req.session.counter = 0;
  res.json({
    message: 'Counter reset',
    counter: req.session.counter
  });
});

// Get current counter without incrementing
app.get('/counter/view', (req, res) => {
  const counter = req.session.counter || 0;
  res.json({
    counter: counter,
    sessionID: req.sessionID
  });
});

// Example: Protected route that requires session
app.get('/profile', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  res.json({ user: req.session.user });
});

// Example: Login route to set user in session
app.post('/login', (req, res) => {
  const { username } = req.body;
  if (!username) {
    return res.status(400).json({ error: 'Username required' });
  }
  req.session.user = { username, loginTime: new Date() };
  res.json({ message: 'Logged in', user: req.session.user });
});

// Example: Logout route to destroy session
app.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Could not log out' });
    }
    res.clearCookie('connect.sid'); // Default session cookie name
    res.json({ message: 'Logged out successfully' });
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Endpoints:');
  console.log('  GET  /counter      - Increment and view counter');
  console.log('  GET  /counter/view - View counter without incrementing');
  console.log('  POST /counter/reset - Reset counter to 0');
  console.log('  POST /login        - Login (set user in session)');
  console.log('  GET  /profile      - View profile (requires login)');
  console.log('  POST /logout       - Logout (destroy session)');
});

module.exports = app;
