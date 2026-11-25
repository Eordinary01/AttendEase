/**
 * Request Trace Context and MongoDB Command Timing Instrumentation
 *
 * Uses Node.js AsyncLocalStorage to track per-request MongoDB commands.
 * Decouples connection checkout wait from raw database command wire duration.
 */

const { AsyncLocalStorage } = require('async_hooks');
const { performance } = require('perf_hooks');

const traceStorage = new AsyncLocalStorage();
let totalMongoCommandsStarted = 0;

function initMongoCommandTracing(client) {
  if (!client || !client.on) return;

  client.on('commandStarted', (event) => {
    totalMongoCommandsStarted++;
    const store = traceStorage.getStore();
    if (store) {
      store.commands.set(event.requestId, {
        commandName: event.commandName,
        databaseName: event.databaseName,
        startTime: performance.now(),
        duration: null,
      });
    }
  });

  client.on('commandSucceeded', (event) => {
    const store = traceStorage.getStore();
    if (store && store.commands.has(event.requestId)) {
      const record = store.commands.get(event.requestId);
      record.duration = typeof event.duration === 'number' ? event.duration : (performance.now() - record.startTime);
      record.succeeded = true;
    }
  });

  client.on('commandFailed', (event) => {
    const store = traceStorage.getStore();
    if (store && store.commands.has(event.requestId)) {
      const record = store.commands.get(event.requestId);
      record.duration = typeof event.duration === 'number' ? event.duration : (performance.now() - record.startTime);
      record.succeeded = false;
      record.failure = event.failure;
    }
  });
}

function traceMiddleware(req, res, next) {
  const traceId = req.headers['x-request-id'] || `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  req.traceId = traceId;
  res.setHeader('X-Trace-Id', traceId);

  const store = {
    traceId,
    startTime: performance.now(),
    commands: new Map(), // requestId -> { commandName, startTime, duration }
  };

  traceStorage.run(store, () => {
    next();
  });
}

function getLatestCommandDuration(commandName) {
  const store = traceStorage.getStore();
  if (!store || !store.commands) return null;

  // Search in reverse for latest completed command of given name
  const entries = Array.from(store.commands.values());
  for (let i = entries.length - 1; i >= 0; i--) {
    const cmd = entries[i];
    if (cmd.commandName === commandName && typeof cmd.duration === 'number') {
      return Math.round(cmd.duration * 100) / 100;
    }
  }
  return null;
}

function getMongoCommandCount() {
  return totalMongoCommandsStarted;
}

function resetMongoCommandCount() {
  totalMongoCommandsStarted = 0;
}

module.exports = {
  traceStorage,
  traceMiddleware,
  initMongoCommandTracing,
  getLatestCommandDuration,
  getMongoCommandCount,
  resetMongoCommandCount,
};
