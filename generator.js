/**
 * Simulated high-throughput server log generator for LogStream 50K (Lite).
 * Generates 50,000 initial historical logs and supports streaming 25 logs/sec.
 */
(function (global) {
  const LEVELS = ["INFO", "INFO", "INFO", "INFO", "WARN", "WARN", "ERROR", "DEBUG", "DEBUG"];
  const SERVICES = [
    "api-gateway",
    "auth-service",
    "billing-worker",
    "cache-redis",
    "db-primary",
    "search-indexer",
    "ws-broker"
  ];
  const MESSAGES = [
    "GET /api/v1/users 200 OK (18ms)",
    "POST /api/v1/checkout 201 Created (142ms)",
    "Connection pool health check passed (active=14 idle=6)",
    "Rate limit approaching threshold for client 10.24.1.88",
    "Upstream timeout while contacting billing-worker (retry 2/3)",
    "502 Bad Gateway from edge-pop-del-01",
    "Cache miss for key session:u_98421, fetching from db-primary",
    "JWT token verified for subject user_40291",
    "Deadlock detected on transaction #88319, rolling back",
    "Disk usage at 78% on /var/log/stream",
    "WebSocket client disconnected unexpectedly (code=1006)",
    "Batch index flush completed (250 docs in 31ms)"
  ];

  let nextId = 1;

  function createLog(timestampMs) {
    const level = LEVELS[Math.floor(Math.random() * LEVELS.length)];
    const service = SERVICES[Math.floor(Math.random() * SERVICES.length)];
    const message = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
    const d = new Date(timestampMs);
    const ts = d.toISOString().replace("T", " ").slice(0, 23);
    return {
      id: nextId++,
      ts,
      level,
      service,
      message
    };
  }

  function generateInitialLogs(count = 50000) {
    const logs = new Array(count);
    const now = Date.now();
    const start = now - count * 40;
    for (let i = 0; i < count; i++) {
      logs[i] = createLog(start + i * 40);
    }
    return logs;
  }

  function generateBatch(size = 25) {
    const now = Date.now();
    const batch = new Array(size);
    for (let i = 0; i < size; i++) {
      batch[i] = createLog(now + i * 10);
    }
    return batch;
  }

  global.LogGenerator = {
    generateInitialLogs,
    generateBatch
  };
})(window);
