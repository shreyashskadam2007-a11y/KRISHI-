// KRISHI.AI prototype server: Node built-ins only (http, crypto, fs, node:sqlite).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
try { for (const l of fs.readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim(); } } catch {}
const PORT = +process.env.PORT || 3000, ADMIN_USER = process.env.ADMIN_USER || 'admin', ADMIN_PASS = process.env.ADMIN_PASS || 'demo123';
const DATA = path.join(__dirname, 'data'), UP = path.join(__dirname, 'uploads'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(UP, { recursive: true });
const db = new DatabaseSync(process.env.DB_FILE || path.join(DATA, 'krishi.db'));
db.exec(`CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, name TEXT, mobile TEXT, village TEXT, taluka TEXT, district TEXT,
 crop TEXT, area REAL, disaster TEXT, event_date TEXT, damage INTEGER, lat REAL, lng REAL, loc_text TEXT, insured TEXT,
 status TEXT, is_sample INTEGER DEFAULT 0, photos TEXT DEFAULT '[]', ai_note TEXT, history TEXT, created_at TEXT, updated_at TEXT)`);
const STATUSES = ['submitted', 'verification', 'inspection', 'review', 'approved', 'rejected'];
const DISASTERS = ['heavy_rain', 'flood', 'drought', 'hailstorm', 'other'];
const clean = (s, n = 80) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, ' ').trim().slice(0, n);
const newId = () => { for (;;) { const id = `KRI-${new Date().getFullYear()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`; if (!db.prepare('SELECT 1 FROM reports WHERE id=?').get(id)) return id; } };
function insert(r) {
  db.prepare(`INSERT INTO reports VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(r.id, r.name, r.mobile, r.village, r.taluka, r.district, r.crop, r.area, r.disaster,
    r.event_date, r.damage, r.lat ?? null, r.lng ?? null, r.loc_text || '', r.insured || 'unsure', r.status, r.is_sample ? 1 : 0, JSON.stringify(r.photos || []), r.ai_note || '',
    JSON.stringify(r.history), r.created_at, r.created_at);
}
if (!db.prepare('SELECT COUNT(*) c FROM reports WHERE is_sample=1').get().c) { // clearly fictional demo data
  [['Sample Farmer A', 'Pune', 'Haveli', 'Hadapsar (sample)', 'Soybean', 3, 'heavy_rain', 60, 'submitted'], ['Sample Farmer B', 'Dharashiv', 'Tuljapur', 'Sample Wadi', 'Cotton', 5, 'flood', 80, 'inspection'],
   ['Sample Farmer C', 'Solapur', 'Barshi', 'Sample Gaon', 'Jowar', 4, 'drought', 70, 'approved'], ['Sample Farmer D', 'Nashik', 'Niphad', 'Sample Pimpri', 'Grapes', 2, 'hailstorm', 90, 'rejected'],
   ['Sample Farmer E', 'Pune', 'Baramati', 'Sample Wasti', 'Sugarcane', 6, 'drought', 40, 'verification']].forEach((s, i) => {
    const t = new Date(Date.now() - (i + 1) * 864e5 * 3).toISOString();
    insert({ id: `SAMPLE-${1001 + i}`, name: s[0], mobile: '9000000000', district: s[1], taluka: s[2], village: s[3], crop: s[4], area: s[5], disaster: s[6], damage: s[7], event_date: t.slice(0, 10),
      status: s[8], is_sample: 1, created_at: t, history: [{ status: 'submitted', at: t }, ...(s[8] !== 'submitted' ? [{ status: s[8], at: t }] : [])] });
  });
}
const rowOut = (r, full = true) => r && ({ ...r, photos: JSON.parse(r.photos || '[]'), history: JSON.parse(r.history || '[]'), is_sample: !!r.is_sample, ...(full ? {} : { name: undefined, lat: undefined, lng: undefined, loc_text: undefined }) });
const tokens = new Set();
function validate(b) {
  const e = {}, v = {};
  v.name = clean(b.name, 80); if (v.name.length < 2) e.name = 'Name required';
  v.mobile = String(b.mobile ?? '').replace(/\D/g, '').slice(-10); if (!/^[6-9]\d{9}$/.test(v.mobile)) e.mobile = 'Enter a valid 10-digit Indian mobile number';
  for (const k of ['village', 'taluka', 'district', 'crop']) { v[k] = clean(b[k], 60); if (!v[k]) e[k] = `${k} required`; }
  v.area = +b.area; if (!(v.area > 0 && v.area <= 1000)) e.area = 'Area must be between 0 and 1000 acres';
  v.damage = Math.round(+b.damage); if (!(v.damage >= 0 && v.damage <= 100)) e.damage = 'Damage must be 0-100%';
  v.disaster = DISASTERS.includes(b.disaster) ? b.disaster : (e.disaster = 'Choose a disaster type', null);
  v.event_date = clean(b.event_date, 10); const d = new Date(v.event_date); if (isNaN(d) || d > Date.now() || d < Date.now() - 4 * 365 * 864e5) e.event_date = 'Enter a valid past date';
  v.insured = ['yes', 'no', 'unsure'].includes(b.insured) ? b.insured : 'unsure';
  v.loc_text = clean(b.loc_text, 160); v.lat = b.lat === '' || b.lat == null ? null : +b.lat; v.lng = b.lng === '' || b.lng == null ? null : +b.lng;
  if ((v.lat != null && !(v.lat >= -90 && v.lat <= 90)) || (v.lng != null && !(v.lng >= -180 && v.lng <= 180))) e.location = 'Invalid coordinates';
  const ph = Array.isArray(b.photos) ? b.photos : []; if (ph.length > 3) e.photos = 'At most 3 photos';
  v.photoFiles = [];
  for (const p of ph.slice(0, 3)) {
    const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(p || ''); if (!m) { e.photos = 'Only JPEG, PNG or WebP images are allowed'; break; }
    const buf = Buffer.from(m[3], 'base64'); const ok = (m[2] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (m[2] === 'png' && buf.slice(1, 4).toString() === 'PNG') || (m[2] === 'webp' && buf.slice(8, 12).toString() === 'WEBP');
    if (buf.length > 4 * 1024 * 1024) { e.photos = 'Each photo must be under 4 MB'; break; } if (!ok) { e.photos = 'File content does not match an image type'; break; }
    v.photoFiles.push({ buf, ext: m[2] === 'jpeg' ? 'jpg' : m[2] });
  }
  return { e, v };
}
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
const readBody = (req) => new Promise((ok, no) => { let n = 0; const c = []; req.on('data', (d) => { n += d.length; if (n > 16e6) { no(Object.assign(new Error('Request too large'), { code: 413 })); req.destroy(); } else c.push(d); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString() || '{}')); } catch { no(Object.assign(new Error('Invalid JSON'), { code: 400 })); } }); });
const isAdmin = (req) => tokens.has(req.headers['x-admin-token']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname; console.log(req.method, p.replace(/KRI-[\w-]+/, 'KRI-…'));
  try {
    if (p.startsWith('/api/')) {
      if (req.method === 'POST' && p === '/api/reports') {
        const { e, v } = validate(await readBody(req)); if (Object.keys(e).length) return send(res, 422, { error: 'Validation failed', fields: e });
        const id = newId(), now = new Date().toISOString(), photos = v.photoFiles.map((f) => { const n = crypto.randomBytes(12).toString('hex') + '.' + f.ext; fs.writeFileSync(path.join(UP, n), f.buf); return '/uploads/' + n; });
        insert({ ...v, id, photos, status: 'submitted', created_at: now, history: [{ status: 'submitted', at: now }],
          ai_note: photos.length ? 'No AI model is configured. No automated photo observation was generated; photos await official review.' : '' });
        return send(res, 201, { id, created_at: now });
      }
      if (req.method === 'GET' && p === '/api/reports/track') {
        const q = clean(url.searchParams.get('q'), 40).toUpperCase().replace(/\s/g, ''); if (!q) return send(res, 400, { error: 'Enter a tracking ID or mobile number' });
        const rows = /^\d{10}$/.test(q) ? db.prepare('SELECT * FROM reports WHERE mobile=? AND is_sample=0 ORDER BY created_at DESC LIMIT 20').all(q) : db.prepare('SELECT * FROM reports WHERE id=?').all(q);
        return send(res, 200, { reports: rows.map((r) => rowOut(r)) });
      }
      if (req.method === 'GET' && p === '/api/schemes') return send(res, 200, { illustrative: true, schemes: require('./schemes.json') });
      if (req.method === 'POST' && p === '/api/admin/login') {
        const b = await readBody(req); const a = Buffer.from(String(b.password)), c = Buffer.from(ADMIN_PASS);
        if (b.username === ADMIN_USER && a.length === c.length && crypto.timingSafeEqual(a, c)) { const t = crypto.randomBytes(24).toString('hex'); tokens.add(t); return send(res, 200, { token: t }); }
        return send(res, 401, { error: 'Wrong username or password' });
      }
      if (p.startsWith('/api/admin/')) {
        if (!isAdmin(req)) return send(res, 401, { error: 'Admin login required' });
        if (p === '/api/admin/reports') return send(res, 200, { reports: db.prepare('SELECT * FROM reports ORDER BY created_at DESC').all().map((r) => rowOut(r)) });
        if (p === '/api/admin/stats') {
          const c = (w) => db.prepare(`SELECT COUNT(*) n FROM reports ${w}`).get().n, g = (col) => db.prepare(`SELECT ${col} k, COUNT(*) n FROM reports GROUP BY ${col}`).all();
          return send(res, 200, { total: c(''), pending: c("WHERE status IN ('submitted','verification')"), verified: c("WHERE status IN ('inspection','review')"), approved: c("WHERE status='approved'"), rejected: c("WHERE status='rejected'"), byDisaster: g('disaster'), byDistrict: g('district') });
        }
        const m = /^\/api\/admin\/reports\/([\w-]+)\/status$/.exec(p);
        if (m && req.method === 'PATCH') {
          const b = await readBody(req); if (!STATUSES.includes(b.status)) return send(res, 422, { error: 'Invalid status' });
          const r = db.prepare('SELECT * FROM reports WHERE id=?').get(m[1]); if (!r) return send(res, 404, { error: 'Report not found' });
          const now = new Date().toISOString(), h = JSON.parse(r.history); h.push({ status: b.status, at: now });
          db.prepare('UPDATE reports SET status=?, history=?, updated_at=? WHERE id=?').run(b.status, JSON.stringify(h), now, r.id);
          return send(res, 200, rowOut(db.prepare('SELECT * FROM reports WHERE id=?').get(r.id)));
        }
      }
      return send(res, 404, { error: 'Not found' });
    }
    let f = p === '/' ? 'index.html' : p.slice(1), base = PUB; if (f.startsWith('uploads/')) { base = UP; f = f.slice(8); }
    const fp = path.join(base, path.normalize(f)); if (!fp.startsWith(base) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' }); fs.createReadStream(fp).pipe(res);
  } catch (err) { send(res, err.code === 413 || err.code === 400 ? err.code : 500, { error: err.code ? err.message : 'Server error' }); if (!err.code) console.error(err.message); }
});
server.listen(PORT, () => console.log(`KRISHI.AI prototype on http://localhost:${PORT}  (demo admin: ${ADMIN_USER} / ${ADMIN_PASS})`));
