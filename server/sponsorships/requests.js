/**
 * Public sponsorship requests (crm.monipack.com/sponsor).
 * Organisers fill in their event, the amount they ask for and photos. The super admin reviews each request,
 * approves (a sponsorship event is made from it, ready for the MD and brand approvals) or rejects with a reason.
 * The organiser gets the super admin's own message text by WhatsApp and email; tags like {name} are filled in.
 */
import fs from 'fs';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { query } from '../db/pool.js';
import { notify } from '../notify/notify.js';
import { queue as queueWhatsApp } from '../notify/whatsapp.js';
import { decodeImage, write } from './photos.js';
import { DEFAULT_TERMS } from './terms.js';
import { afterContentChange } from './index.js';

const KEY = 'sponsorship_request_page';
const clean = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max = 4000) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const url = (k) => (k ? `/api/sponsorship-files/${k}` : null);
const iso = (v) => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

export const DEFAULT_PAGE = {
  heading: 'Sponsorship Request',
  intro: 'Monipack and its brands partner with event organisers across the Sultanate of Oman. Submit your event proposal and our partnerships team will review it for sponsorship and brand presence, including roll-up banners, video screening, kiosks and display counters.',
  terms: '1. Submission of this form does not constitute approval or a commitment to sponsor.\n2. All requests are subject to review by Monipack (Morooj Nizwa International LLC), which reserves the right to approve, amend or decline any request at its sole discretion.\n3. Upon approval, Monipack and its brands shall place the agreed marketing materials at the event, and a formal sponsorship agreement will be issued for signature.\n4. The organiser confirms that all information provided is accurate and that it holds the necessary permits for the event.\n5. Monipack may use event images for its own marketing and reporting purposes.',
  messages: {
    received: 'Dear {name}, thank you for your sponsorship proposal for "{event}". We confirm receipt under reference {ref}. Our partnerships team will review your request and respond shortly. Kind regards, Monipack Partnerships',
    approved: 'Dear {name}, we are pleased to confirm that Monipack has approved sponsorship of "{event}" (ref {ref}) in the amount of OMR {amount}. {note} The sponsorship agreement will be shared with you for signature shortly. Kind regards, Monipack Partnerships',
    rejected: 'Dear {name}, thank you for considering Monipack as a partner for "{event}" (ref {ref}). After careful review, we regret that we are unable to support this event on this occasion. {note} We wish you every success. Kind regards, Monipack Partnerships',
  },
  logos: [],
  banner: null,
  showcase: true,
};
const PUBLIC_URL = () => (process.env.PUBLIC_URL || 'https://crm.monipack.com').replace(/\/+$/, '');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** /sponsor with its own title and link preview (WhatsApp, LinkedIn, X) instead of the CRM's. */
export function sponsorPageHtml(indexFile) {
  return async (req, res, next) => {
    try {
      const s = await pageSettings();
      const img = s.banner || s.logos[0];
      const meta = [
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="Monipack" />`,
        `<meta property="og:title" content="${esc(s.heading)} | Monipack" />`,
        `<meta property="og:description" content="${esc(s.intro.slice(0, 200))}" />`,
        `<meta property="og:url" content="${PUBLIC_URL()}/sponsor" />`,
        img ? `<meta property="og:image" content="${PUBLIC_URL()}${url(img)}" />` : '',
        `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}" />`,
      ].join('\n    ');
      const html = fs.readFileSync(indexFile, 'utf8')
        .replace(/<title>[^<]*<\/title>/, `<title>${esc(s.heading)} | Monipack</title>`)
        .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(s.intro.slice(0, 200))}" />\n    ${meta}`);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  };
}

const SC_KEY = 'sponsorship_showcase';
async function showcaseList() {
  const { rows } = await query('SELECT value FROM settings WHERE key = $1', [SC_KEY]);
  const v = rows[0]?.value;
  return { curated: !!v?.curated, items: Array.isArray(v?.items) ? v.items : [] };
}

async function pageSettings() {
  const { rows } = await query('SELECT value FROM settings WHERE key = $1', [KEY]);
  const v = rows[0]?.value || {};
  return { ...DEFAULT_PAGE, ...v, messages: { ...DEFAULT_PAGE.messages, ...(v.messages || {}) }, logos: Array.isArray(v.logos) ? v.logos : [], showcase: v.showcase !== false };
}
const fill = (tpl, r, extra = {}) => String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => ({
  name: r.coordinator_name, event: r.title, ref: r.ref, amount: Number(extra.amount ?? r.approved_amount ?? r.amount).toFixed(3), note: extra.note ?? r.admin_note ?? '',
})[k] ?? '').replace(/\s{2,}/g, ' ').trim();

async function sendEmail(to, subject, body) {
  if (!to || !process.env.SMTP_HOST || !process.env.SMTP_USER) return false;
  const port = Number(process.env.SMTP_PORT || 465);
  const tx = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await tx.sendMail({ from: `"Monipack Partnerships" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`, to, subject, text: `${body}\n\nMonipack · www.monipack.com · www.shop.monipack.com` });
  return true;
}
async function tell(r, kind, extra, createdBy) {
  const s = await pageSettings();
  const body = fill(s.messages[kind], r, extra);
  await queueWhatsApp({ phone: r.phone, name: r.coordinator_name, kind: 'sponsor_request', body, createdBy }).catch(() => {});
  const subject = { received: 'Sponsorship request received', approved: 'Sponsorship request approved', rejected: 'Sponsorship request outcome' }[kind];
  return sendEmail(r.email, `${subject} (${r.ref})`, body).catch((e) => { console.error('[sponsor email]', e.message); return false; });
}

const hits = new Map();
const formLimiter = (req, res, next) => { // 10 requests an hour per connection
  const ip = req.ip || 'x'; const now = Date.now(); const h = hits.get(ip);
  if (!h || now > h.reset) hits.set(ip, { n: 1, reset: now + 3600000 });
  else if (++h.n > 10) return res.status(429).json({ error: 'Too many submissions from this network. Please try again later.' });
  if (hits.size > 5000) hits.clear();
  next();
};

const out = (r) => ({
  id: String(r.id), ref: r.ref, title: r.title, description: r.description || '', startsAt: r.starts_at, endsAt: r.ends_at, venue: r.venue || '',
  mapUrl: r.map_url || '', audience: r.audience || '', amount: Number(r.amount), offer: r.offer || '', coordinatorName: r.coordinator_name,
  phone: r.phone, email: r.email || '', organisation: r.organisation || '', crNumber: r.cr_number || '', photos: (r.photo_keys || []).map(url), status: r.status, adminNote: r.admin_note || '',
  approvedAmount: r.approved_amount != null ? Number(r.approved_amount) : null, eventId: r.event_id ? String(r.event_id) : null,
  decidedAt: r.decided_at, createdAt: r.created_at,
});

export function registerSponsorRequestRoutes(app, { authMiddleware, superAdminOnly, largeJsonParser, superAdmins }) {
  const admin = [authMiddleware, superAdminOnly];
  const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => (e?.status ? res.status(e.status).json({ error: e.message }) : next(e)));
  const fail = (s, m) => Object.assign(new Error(m), { status: s });

  // Public: page text, terms and logos
  app.get('/api/sponsor-page', h(async (req, res) => {
    const s = await pageSettings();
    let showcase = [];
    if (s.showcase) {
      const sc = await showcaseList();
      if (sc.curated) showcase = sc.items.filter((i) => !i.hidden && i.photo).slice(0, 24).map((i) => ({ title: i.title, startsAt: i.date, venue: i.venue, photo: url(i.photo), caption: i.caption || '' }));
      else {
        const { rows } = await query(`SELECT title, starts_at, venue, photo_keys->>0 AS photo FROM sponsorship_requests
          WHERE status = 'approved' AND jsonb_array_length(photo_keys) > 0 ORDER BY starts_at DESC NULLS LAST LIMIT 8`);
        showcase = rows.map((r) => ({ title: r.title, startsAt: r.starts_at, venue: r.venue, photo: url(r.photo), caption: '' }));
      }
    }
    res.set('Cache-Control', 'no-cache');
    res.json({ heading: s.heading, intro: s.intro, terms: s.terms, logos: s.logos.map(url), banner: url(s.banner), showcase });
  }));

  // Public: an organiser checks the status of a request with the reference and the phone number used
  app.post('/api/sponsor-requests/status', formLimiter, h(async (req, res) => {
    const ref = clean(req.body?.ref, 30).toUpperCase();
    const digits = String(req.body?.phone || '').replace(/\D/g, '').slice(-8);
    if (!ref || digits.length < 8) throw fail(400, 'Please enter your reference number and the WhatsApp number used in the request.');
    const { rows: [r] } = await query('SELECT * FROM sponsorship_requests WHERE upper(ref) = $1', [ref]);
    if (!r || String(r.phone).replace(/\D/g, '').slice(-8) !== digits) throw fail(404, 'No request matches this reference number and phone number.');
    res.json({ ref: r.ref, title: r.title, status: r.status, submittedAt: r.created_at, decidedAt: r.decided_at,
      approvedAmount: r.status === 'approved' && r.approved_amount != null ? Number(r.approved_amount) : null, note: r.status === 'new' ? '' : (r.admin_note || '') });
  }));

  // Super admin: "Events we have supported" — curated list (add, edit, hide, reorder, remove)
  const scOut = (i) => ({ ...i, photoUrl: url(i.photo) });
  app.get('/api/sponsor-showcase', ...admin, h(async (req, res) => {
    const sc = await showcaseList();
    const used = new Set(sc.items.map((i) => i.photo));
    const { rows } = await query(`
      SELECT 'request' AS source, id, title, starts_at, venue, photo_keys->>0 AS photo FROM sponsorship_requests WHERE status = 'approved' AND jsonb_array_length(photo_keys) > 0
      UNION ALL
      SELECT 'event' AS source, id, title, starts_at, venue, poster_key AS photo FROM sponsorship_events WHERE poster_key IS NOT NULL
      ORDER BY starts_at DESC NULLS LAST LIMIT 60`);
    const seen = new Set();
    const suggestions = rows.filter((r) => r.photo && !used.has(r.photo) && !seen.has(r.photo) && seen.add(r.photo))
      .map((r) => ({ key: `${r.source}:${r.id}`, title: r.title, date: r.starts_at, venue: r.venue || '', photo: r.photo, photoUrl: url(r.photo) }));
    res.json({ curated: sc.curated, items: sc.items.map(scOut), suggestions });
  }));
  app.put('/api/sponsor-showcase', ...admin, largeJsonParser, h(async (req, res) => {
    const cur = await showcaseList();
    const known = new Map(cur.items.map((i) => [i.id, i]));
    const { rows: sug } = await query(`SELECT photo_keys->>0 AS photo FROM sponsorship_requests WHERE status = 'approved'
      UNION SELECT poster_key FROM sponsorship_events WHERE poster_key IS NOT NULL`);
    const allowed = new Set(sug.map((r) => r.photo).filter(Boolean));
    const items = [];
    for (const it of (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 40)) {
      const prev = known.get(String(it.id || ''));
      let photo = prev?.photo || null;
      if (it.image) { const img = decodeImage(it.image, 6 * 1024 * 1024); if (!img) throw fail(400, 'One of the images could not be processed. Please upload JPG or PNG files.'); photo = write(img); }
      else if (!prev && it.photo && allowed.has(it.photo)) photo = it.photo;
      const title = clean(it.title, 120);
      if (!title) throw fail(400, 'Each showcased event needs a title.');
      if (!photo) throw fail(400, `Please add an image for "${title}".`);
      items.push({ id: prev?.id || Math.random().toString(36).slice(2, 10), title, venue: clean(it.venue, 120), caption: clean(it.caption, 160), date: iso(it.date), photo, hidden: it.hidden === true });
    }
    await query(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [SC_KEY, JSON.stringify({ curated: true, items })]);
    res.json({ curated: true, items: items.map(scOut) });
  }));

  // Super admin: QR code of the public link, for posters and flyers
  app.get('/api/sponsor-page/qr', ...admin, h(async (req, res) => {
    const png = await QRCode.toBuffer(`${PUBLIC_URL()}/sponsor`, { margin: 2, width: 1024, errorCorrectionLevel: 'H', color: { dark: '#0F172A', light: '#FFFFFF' } });
    res.set('Content-Disposition', 'attachment; filename="monipack-sponsorship-request-qr.png"').type('png').send(png);
  }));

  // Public: send a request
  app.post('/api/sponsor-requests', formLimiter, largeJsonParser, h(async (req, res) => {
    const b = req.body || {};
    if (b.website) return res.status(201).json({ ref: 'SR-OK' }); // hidden field only robots fill in
    const r = {
      title: clean(b.title), description: text(b.description, 3000), starts_at: iso(b.startsAt), ends_at: iso(b.endsAt), venue: clean(b.venue),
      map_url: clean(b.mapUrl, 600), audience: clean(b.audience, 120), amount: Math.max(0, Math.round((Number(b.amount) || 0) * 1000) / 1000),
      offer: text(b.offer, 3000), coordinator_name: clean(b.coordinatorName, 120), phone: clean(b.phone, 40), email: clean(b.email, 200).toLowerCase(),
      organisation: clean(b.organisation, 200), cr_number: String(b.crNumber ?? '').replace(/[\s-]/g, '').slice(0, 20),
    };
    if (r.title.length < 3) throw fail(400, 'Please enter the event name.');
    if (!r.starts_at) throw fail(400, 'Please select the event start date and time.');
    if (r.venue.length < 2) throw fail(400, 'Please enter the event venue.');
    if (r.map_url && !/^https:\/\//i.test(r.map_url)) throw fail(400, 'Please enter a valid Google Maps link (beginning with https://).');
    if (!(r.amount > 0)) throw fail(400, 'Please enter the requested sponsorship amount.');
    if (r.coordinator_name.length < 2) throw fail(400, 'Please enter the coordinator’s full name.');
    if (r.phone.replace(/\D/g, '').length < 8) throw fail(400, 'Please enter a valid WhatsApp contact number.');
    if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email)) throw fail(400, 'Please enter a valid email address.');
    if (r.cr_number && !/^\d{4,12}$/.test(r.cr_number)) throw fail(400, 'Please enter a valid Commercial Registration (CR) number (digits only).');
    if (r.cr_number && r.organisation.length < 2) throw fail(400, 'Please enter the registered name of the organising entity for this CR number.');
    if (b.agree !== true) throw fail(400, 'Please review and accept the terms and conditions to continue.');
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 6).map((d) => decodeImage(d, 8 * 1024 * 1024));
    if (photos.some((p) => !p)) throw fail(400, 'One image could not be processed. Please upload JPG or PNG files.');
    const keys = photos.map(write);
    const { rows: [{ n }] } = await query("SELECT count(*)::int + 1 AS n FROM sponsorship_requests WHERE created_at >= date_trunc('year', now())");
    const ref = `SR-${new Date().getFullYear()}-${String(n).padStart(3, '0')}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
    const { rows: [row] } = await query(
      `INSERT INTO sponsorship_requests (ref, title, description, starts_at, ends_at, venue, map_url, audience, amount, offer, coordinator_name, phone, email, photo_keys, ip, organisation, cr_number)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
      [ref, r.title, r.description, r.starts_at, r.ends_at, r.venue, r.map_url, r.audience, r.amount, r.offer, r.coordinator_name, r.phone, r.email, JSON.stringify(keys), String(req.ip || '').slice(0, 64), r.organisation, r.cr_number]);
    const admins = await superAdmins();
    notify(admins, { kind: 'sponsorship', title: `New sponsorship request received: ${r.title}`, body: `Requested amount: OMR ${r.amount.toFixed(3)} · ${r.organisation ? `${r.organisation}${r.cr_number ? ` (CR ${r.cr_number})` : ''} · ` : ''}Coordinator: ${r.coordinator_name}`, link: 'sponsorships' });
    tell(row, 'received', {}, admins[0] || null);
    res.status(201).json({ ref });
  }));

  // Super admin: page settings (text, terms, message templates, logos)
  app.get('/api/sponsor-page/settings', ...admin, h(async (req, res) => {
    const s = await pageSettings();
    res.json({ ...s, logoUrls: s.logos.map(url), bannerUrl: url(s.banner), defaults: DEFAULT_PAGE });
  }));
  app.put('/api/sponsor-page/settings', ...admin, largeJsonParser, h(async (req, res) => {
    const cur = await pageSettings(); const b = req.body || {};
    const logos = (Array.isArray(b.keepLogos) ? b.keepLogos.filter((k) => cur.logos.includes(k)) : cur.logos).slice(0, 20);
    for (const d of (Array.isArray(b.newLogos) ? b.newLogos : []).slice(0, 10)) { const img = decodeImage(d, 3 * 1024 * 1024); if (img) logos.push(write(img)); }
    const next = {
      heading: clean(b.heading ?? cur.heading, 120) || DEFAULT_PAGE.heading,
      intro: text(b.intro ?? cur.intro, 1500), terms: text(b.terms ?? cur.terms, 8000),
      messages: Object.fromEntries(['received', 'approved', 'rejected'].map((k) => [k, text(b.messages?.[k] ?? cur.messages[k], 1000) || DEFAULT_PAGE.messages[k]])),
      logos: logos.slice(0, 20),
      banner: b.removeBanner ? null : cur.banner,
      showcase: b.showcase !== undefined ? b.showcase !== false : cur.showcase,
    };
    if (b.newBanner) { const img = decodeImage(b.newBanner, 6 * 1024 * 1024); if (!img) throw fail(400, 'The banner image could not be processed. Please upload a JPG or PNG.'); next.banner = write(img); }
    await query(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [KEY, JSON.stringify(next)]);
    res.json({ ...next, logoUrls: next.logos.map(url), bannerUrl: url(next.banner), defaults: DEFAULT_PAGE });
  }));

  // Super admin: the requests
  app.get('/api/sponsor-requests', ...admin, h(async (req, res) => {
    const { rows } = await query('SELECT * FROM sponsorship_requests ORDER BY (status = \'new\') DESC, created_at DESC LIMIT 500');
    res.json(rows.map(out));
  }));

  app.post('/api/sponsor-requests/:id(\\d+)/decide', ...admin, h(async (req, res) => {
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const note = text(req.body?.note, 1000);
    const { rows: [r] } = await query('SELECT * FROM sponsorship_requests WHERE id = $1', [parseInt(req.params.id, 10)]);
    if (!r) throw fail(404, 'Sponsorship request not found.');
    if (r.status !== 'new') throw fail(409, 'A decision has already been recorded for this request.');
    const amount = req.body?.amount !== undefined && req.body.amount !== '' ? Math.max(0, Number(req.body.amount) || 0) : Number(r.amount);
    let eventId = null;
    if (decision === 'approved') {
      // Make the sponsorship event from the request; it then goes through MD and brand approval as usual
      const { rows: [e] } = await query(
        `INSERT INTO sponsorship_events (title, poster_key, audience, venue, map_url, coordinator_name, coordinator_phone, starts_at, ends_at, promotion, total_amount, terms, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE((SELECT value->>'text' FROM settings WHERE key = 'sponsorship_terms_default'), $13),$12) RETURNING id`,
        [r.title, (r.photo_keys || [])[0] || null, r.audience, r.venue, r.map_url, r.coordinator_name, r.phone, r.starts_at, r.ends_at, r.offer, amount, req.user.id, DEFAULT_TERMS]);
      eventId = e.id;
      await query("INSERT INTO sponsorship_parties (event_id, kind, company, share_pct, sort) VALUES ($1, 'monipack', 'Monipack (Morooj Nizwa International LLC)', 100, 0)", [eventId]);
      await afterContentChange({ query }, eventId, req.user.name).catch((e) => console.error('[sponsor request fingerprint]', e.message));
      await query('INSERT INTO sponsorship_activity (event_id, actor, action) VALUES ($1, $2, $3)', [eventId, `${req.user.name} (super admin)`, `Created from approved sponsorship request ${r.ref}${r.organisation ? ` · Organiser: ${r.organisation}${r.cr_number ? ` (CR ${r.cr_number})` : ''}` : ''}`]);
    }
    const { rows: [row] } = await query(
      `UPDATE sponsorship_requests SET status = $1, admin_note = $2, approved_amount = $3, event_id = $4, decided_by = $5, decided_at = now() WHERE id = $6 RETURNING *`,
      [decision, note, decision === 'approved' ? amount : null, eventId, req.user.id, r.id]);
    const emailed = await tell(row, decision, { amount, note }, req.user.id);
    res.json({ ...out(row), emailed });
  }));
}
