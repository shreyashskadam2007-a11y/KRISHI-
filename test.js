// End-to-end API test: spawns the server on a temp DB and walks the full journey.
const { spawn } = require('child_process'), assert = require('assert'), os = require('os'), path = require('path');
const PORT = 3999, B = `http://localhost:${PORT}`, db = path.join(os.tmpdir(), `krishi-test-${Date.now()}.db`);
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const j = async (p, o = {}) => { const r = await fetch(B + p, { ...o, headers: { 'Content-Type': 'application/json', ...o.headers } }); return [r.status, await r.json()]; };
(async () => {
  const s = spawn('node', ['--disable-warning=ExperimentalWarning', 'server.js'], { env: { ...process.env, PORT, DB_FILE: db }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  try {
    const rep = { name: 'चाचणी शेतकरी', mobile: '9876543210', village: 'Hadapsar', taluka: 'Haveli', district: 'Pune', crop: 'सोयाबीन', area: 2.5, disaster: 'heavy_rain', event_date: new Date().toISOString().slice(0, 10), damage: 60, insured: 'unsure', photos: [png] };
    let [c, r] = await j('/api/reports', { method: 'POST', body: JSON.stringify({ ...rep, mobile: '123' }) }); assert.equal(c, 422); assert(r.fields.mobile);
    [c, r] = await j('/api/reports', { method: 'POST', body: JSON.stringify({ ...rep, photos: ['data:image/png;base64,AAAA'] }) }); assert.equal(c, 422);
    [c, r] = await j('/api/reports', { method: 'POST', body: JSON.stringify(rep) }); assert.equal(c, 201); const id = r.id; assert(/^KRI-\d{4}-[0-9A-F]{8}$/.test(id));
    [c, r] = await j('/api/reports/track?q=' + id); assert.equal(r.reports[0].status, 'submitted'); assert.equal(r.reports[0].photos.length, 1);
    [c, r] = await j('/api/reports/track?q=9876543210'); assert.equal(r.reports.length, 1);
    assert.equal((await fetch(B + r.reports[0].photos[0])).status, 200);
    [c] = await j('/api/admin/reports'); assert.equal(c, 401);
    [c, r] = await j('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'bad' }) }); assert.equal(c, 401);
    [c, r] = await j('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'demo123' }) }); const h = { 'x-admin-token': r.token };
    [c, r] = await j('/api/admin/stats', { headers: h }); assert.equal(r.total, 6); assert(r.byDistrict.length >= 4);
    [c, r] = await j(`/api/admin/reports/${id}/status`, { method: 'PATCH', headers: h, body: JSON.stringify({ status: 'inspection' }) }); assert.equal(r.status, 'inspection');
    [c] = await j(`/api/admin/reports/${id}/status`, { method: 'PATCH', headers: h, body: JSON.stringify({ status: 'bogus' }) }); assert.equal(c, 422);
    [c, r] = await j('/api/reports/track?q=' + id); assert.equal(r.reports[0].status, 'inspection'); assert.equal(r.reports[0].history.length, 2);
    console.log('ALL API TESTS PASSED');
  } catch (e) { console.error('FAIL', e); process.exitCode = 1; } finally { s.kill(); }
})();
