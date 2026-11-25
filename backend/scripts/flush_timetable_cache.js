// Flushes the timetable cache directly inside the running server process
(async () => {
  try {
    console.log('Requesting server to flush timetable cache (timetable:*)...');
    const res = await fetch('http://127.0.0.1:8011/flush-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pattern: 'timetable:*' }),
    });

    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}: ${await res.text()}`);
    }

    const data = await res.json();
    console.log('Timetable cache flushed successfully by server:');
    console.log(`  Backend: ${data.backend} | Pattern: ${data.flushedPattern} | Time: ${data.timestamp}`);
  } catch (err) {
    console.error('Failed to flush timetable cache:', err.message);
    process.exitCode = 1;
  }
})();
