/**
 * AuraOS — Error Handling Middleware
 */

/**
 * 404 handler — catches unmatched routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: "Not Found",
    message: `Route ${req.method} ${req.url} does not exist.`,
    available_endpoints: [
      "POST   /api/chat                — Send a prompt to AuraOS",
      "GET    /api/health              — Gateway health check",
      "GET    /api/orchestrator/health — Python orchestrator health",
      "GET    /api/tasks/:id           — Get task status",
      "POST   /api/tasks/:id/approve   — Approve a HIGH-risk action",
      "POST   /api/tasks/:id/deny      — Deny a HIGH-risk action",
      "WS     /ws                      — Real-time event stream",
    ],
  });
}

/**
 * Global error handler — catches unhandled errors from route handlers.
 */
function errorHandler(err, _req, res, _next) {
  console.error(`[ERROR] ${err.message}`);
  console.error(err.stack);

  res.status(err.status || 500).json({
    error: "Internal Server Error",
    message: err.message || "An unexpected error occurred.",
    // Only include stack in development
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
  });
}

module.exports = { notFoundHandler, errorHandler };
