/**
 * Customer Data Collection - pure logic (no database, no packages).
 * Validation, completeness/status rules, CSV import parsing, and JPEG -> PDF.
 */

// Fields stored in their own columns; every other field lives in customers.data (JSONB)
export const COLUMN_FIELDS = { mobile: 'mobile', cr_number: 'crNumber', vat_number: 'vatNumber' };

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { OMAN_LOCATIONS } from '../../shared/omanLocations.js';

export const SALESMAN_TYPES = ['branch', 'route_b2b'];
export const FILE_LABELS = ['cr_certificate', 'vat_certificate', 'shop_front', 'other'];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const isBlank = (v) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');

// ---------------- Normalising & validating single values ----------------

/**
 * Oman mobile -> "+968XXXXXXXX". Other countries are accepted when written with "+" (8-15 digits).
 * Returns { value, error }.
 */
export function normalizeMobile(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const str = String(raw).trim();
  let digits = str.replace(/[^\d]/g, '');
  const hadPlus = str.startsWith('+') || str.startsWith('00');
  if (str.startsWith('00')) digits = digits.slice(2);

  if (digits.startsWith('968') && digits.length === 11) digits = digits.slice(3);
  if (digits.length === 9 && digits.startsWith('0')) digits = digits.slice(1);

  if (digits.length === 8) {
    if (!/^[79]/.test(digits)) {
      return { value: '', error: 'Omani mobile numbers have 8 digits and start with 7 or 9.' };
    }
    return { value: `+968${digits}`, error: null };
  }
  if (hadPlus && digits.length >= 8 && digits.length <= 15 && !digits.startsWith('968')) {
    return { value: `+${digits}`, error: null };
  }
  return { value: '', error: 'Enter a valid mobile number (8 digits for Oman, or with + for other countries).' };
}

/** Any phone (landline allowed): digits with optional +, 7-15 digits. */
export function normalizePhone(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const str = String(raw).trim();
  const digits = str.replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15) return { value: '', error: 'Enter a valid phone number.' };
  if (digits.length === 8) return { value: `+968${digits}`, error: null };
  return { value: `+${digits.replace(/^00/, '')}`, error: null };
}

export function normalizeCr(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const clean = String(raw).replace(/[\s\-/.]/g, '');
  if (!/^\d{4,12}$/.test(clean)) return { value: '', error: 'CR number must contain digits only (4 to 12 digits).' };
  return { value: clean, error: null };
}

export function normalizeVat(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const clean = String(raw).replace(/[\s\-]/g, '').toUpperCase();
  if (!/^OM\d{10}$/.test(clean)) return { value: '', error: 'Oman VAT numbers look like OM1100012345 (OM + 10 digits).' };
  return { value: clean, error: null };
}

export function normalizeEmail(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const clean = String(raw).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return { value: '', error: 'Enter a valid email address.' };
  return { value: clean, error: null };
}

/** Accepts a Google Maps link or "lat, lng". Stored as a Google Maps link. */
export function normalizeLocation(raw) {
  if (isBlank(raw)) return { value: '', error: null };
  const str = String(raw).trim();
  const m = str.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (m) {
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { value: `https://www.google.com/maps?q=${lat},${lng}`, error: null };
    }
  }
  if (/^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(str)) {
    return { value: str.slice(0, 500), error: null };
  }
  return { value: '', error: 'Use the location button, or paste a Google Maps link.' };
}

function normalizeByType(field, raw) {
  if (field.key === 'mobile') return normalizeMobile(raw);
  if (field.key === 'cr_number') return normalizeCr(raw);
  if (field.key === 'vat_number') return normalizeVat(raw);
  switch (field.type) {
    case 'phone': return normalizePhone(raw);
    case 'email': return normalizeEmail(raw);
    case 'location': return normalizeLocation(raw);
    case 'number': {
      if (isBlank(raw)) return { value: '', error: null };
      const s = String(raw).trim();
      return /^\d{1,12}$/.test(s) ? { value: s, error: null } : { value: '', error: 'Numbers only.' };
    }
    case 'date': {
      if (isBlank(raw)) return { value: '', error: null };
      const s = String(raw).trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? { value: s, error: null } : { value: '', error: 'Use a valid date.' };
    }
    case 'dropdown': {
      if (isBlank(raw)) return { value: '', error: null };
      const s = String(raw).trim().slice(0, 200);
      const options = Array.isArray(field.options) ? field.options : [];
      if (options.length && !options.includes(s)) return { value: '', error: 'Choose one of the listed options.' };
      return { value: s, error: null };
    }
    case 'multiselect': {
      const list = (Array.isArray(raw) ? raw : isBlank(raw) ? [] : String(raw).split(','))
        .map((x) => String(x).trim()).filter(Boolean);
      const unique = [...new Set(list)];
      if (!unique.length) return { value: '', error: null };
      const options = Array.isArray(field.options) ? field.options : [];
      if (options.length && unique.some((x) => !options.includes(x))) return { value: '', error: 'Choose from the listed options.' };
      return { value: unique.slice(0, 50), error: null };
    }
    case 'yesno': {
      if (isBlank(raw)) return { value: '', error: null };
      const s = String(raw).trim().toLowerCase();
      if (['yes', 'y', 'true', '1'].includes(s)) return { value: 'Yes', error: null };
      if (['no', 'n', 'false', '0'].includes(s)) return { value: 'No', error: null };
      return { value: '', error: 'Choose Yes or No.' };
    }
    case 'governorate': {
      if (isBlank(raw)) return { value: '', error: null };
      const s = String(raw).trim();
      const match = Object.keys(OMAN_LOCATIONS).find((g) => g.toLowerCase() === s.toLowerCase());
      return match ? { value: match, error: null } : { value: '', error: 'Choose a governorate from the list.' };
    }
    case 'city': {
      // Checked against the governorate in validateSubmission
      if (isBlank(raw)) return { value: '', error: null };
      return { value: String(raw).trim().slice(0, 100), error: null };
    }
    default: {
      if (isBlank(raw)) return { value: '', error: null };
      return { value: String(raw).trim().slice(0, 2000), error: null };
    }
  }
}

// ---------------- Field rules ----------------

export function isRequired(field, salesmanType) {
  if (field.is_hidden || field.isHidden) return false;
  return salesmanType === 'branch'
    ? Boolean(field.required_branch ?? field.requiredBranch)
    : Boolean(field.required_route_b2b ?? field.requiredRouteB2b);
}

const isAdminOnly = (f) => Boolean(f.admin_only ?? f.adminOnly);
const showIf = (f) => f.show_if ?? f.showIf ?? null;
const docLabel = (f) => f.doc_label ?? f.docLabel ?? null;

/** Value of a field on a customer object { mobile, crNumber, noCr, vatNumber, data, photoCount, fileLabels }. */
export function fieldValue(customer, key) {
  if (COLUMN_FIELDS[key]) return customer[COLUMN_FIELDS[key]];
  return customer.data ? customer.data[key] : undefined;
}

/** A field counts for this customer when it is shown and its condition (e.g. "VAT registered = Yes") is met. */
export function isApplicable(customer, field) {
  if (field.is_hidden || field.isHidden) return false;
  const cond = showIf(field);
  if (cond && cond.key) return fieldValue(customer, cond.key) === cond.equals;
  return true;
}

function isFilled(customer, field) {
  if (field.type === 'photo') return Number(customer.photoCount || 0) > 0;
  if (field.type === 'document') return (customer.fileLabels || []).includes(docLabel(field));
  if (field.key === 'cr_number' && customer.noCr) return true;
  return !isBlank(fieldValue(customer, field.key));
}

/**
 * Which fields are still empty and how complete the customer is.
 * audience 'salesman' leaves out fields only the super admin fills (e.g. customer status).
 * @returns {{ missingRequired: string[], missing: string[], percent: number, filled: number, total: number }}
 */
export function completeness(customer, fields, salesmanType, { audience = 'admin' } = {}) {
  const missingRequired = [];
  const missing = [];
  let total = 0;
  let filled = 0;
  for (const f of fields) {
    if (!isApplicable(customer, f)) continue;
    if (audience === 'salesman' && isAdminOnly(f)) continue;
    total++;
    if (isFilled(customer, f)) {
      filled++;
    } else {
      missing.push(f.key);
      if (isRequired(f, salesmanType)) missingRequired.push(f.key);
    }
  }
  return { missingRequired, missing, filled, total, percent: total ? Math.round((filled / total) * 100) : 100 };
}

/**
 * The one status people see: Needs approval / Not started / In progress / Complete.
 * Based on the saved status (approval, started) and on how complete the details are right now,
 * so it never says "Complete" while fields are still missing.
 */
export function stageOf(customer, percent) {
  if (customer.status === 'pending_approval') return 'pending_approval';
  if (customer.status === 'not_started') return 'not_started';
  return percent >= 100 ? 'complete' : 'in_progress';
}

/** 'complete' when every field the salesman can fill is done, else 'submitted'. Caller handles pending approval. */
export function statusAfterSubmit(customer, fields, salesmanType) {
  return completeness(customer, fields, salesmanType, { audience: 'salesman' }).missing.length === 0 ? 'complete' : 'submitted';
}

/**
 * Validate a form submission.
 * input: { name?, mobile, crNumber, noCr, noCrReason, vatNumber, data: { key: value } }
 * options: { salesmanType, requireName, photoCount }
 * Returns { errors: { key: message }, clean: { name, mobile, crNumber, noCr, noCrReason, vatNumber, data } }
 */
export function validateSubmission(input = {}, fields = [], options = {}) {
  const { salesmanType = 'branch', requireName = false, photoCount = 0, fileLabels = [], audience = 'admin' } = options;
  const errors = {};
  const clean = { data: {} };

  const name = String(input.name ?? '').trim();
  if (requireName && name.length < 2) errors.name = 'Customer name is required.';
  clean.name = name.slice(0, 255);

  const noCr = Boolean(input.noCr);
  if (noCr && salesmanType !== 'branch') {
    errors.cr_number = 'Route / B2B customers must have a CR number.';
  }
  clean.noCr = noCr && salesmanType === 'branch';
  clean.noCrReason = clean.noCr ? String(input.noCrReason ?? '').trim().slice(0, 500) : '';
  if (clean.noCr && clean.noCrReason.length < 3) {
    errors.no_cr_reason = 'Please give a short reason why there is no CR.';
  }

  const inputData = input.data && typeof input.data === 'object' ? input.data : {};
  const raw = (key) => {
    if (key === 'mobile') return input.mobile;
    if (key === 'cr_number') return input.crNumber;
    if (key === 'vat_number') return input.vatNumber;
    return inputData[key];
  };

  for (const f of fields) {
    if (f.is_hidden || f.isHidden || f.type === 'photo' || f.type === 'document') continue;
    if (audience === 'salesman' && isAdminOnly(f)) continue;
    // Conditional field whose condition is not met (e.g. VAT number when "VAT registered" is No): not stored
    if (!isApplicable(clean, f)) {
      if (COLUMN_FIELDS[f.key]) clean[COLUMN_FIELDS[f.key]] = '';
      continue;
    }
    if (f.key === 'cr_number' && clean.noCr) {
      clean.crNumber = '';
      continue;
    }
    const { value, error } = normalizeByType(f, raw(f.key));
    if (error) errors[f.key] = error;
    if (COLUMN_FIELDS[f.key]) clean[COLUMN_FIELDS[f.key]] = value;
    else if (value !== '') clean.data[f.key] = value;
  }

  // City must belong to the chosen governorate
  const cityField = fields.find((f) => f.type === 'city' && !(f.is_hidden || f.isHidden));
  const govField = fields.find((f) => f.type === 'governorate' && !(f.is_hidden || f.isHidden));
  if (cityField && clean.data[cityField.key]) {
    const gov = govField ? clean.data[govField.key] : '';
    const cities = gov ? OMAN_LOCATIONS[gov] || [] : [];
    const match = cities.find((c) => c.toLowerCase() === String(clean.data[cityField.key]).toLowerCase());
    if (!gov) errors[cityField.key] = 'Choose the governorate first.';
    else if (!match) errors[cityField.key] = `Choose a wilayat of ${gov}.`;
    else clean.data[cityField.key] = match;
  }

  // Required checks (only when the value itself was valid)
  const candidate = { ...clean, photoCount, fileLabels };
  for (const f of fields) {
    if (!isRequired(f, salesmanType) || errors[f.key] || !isApplicable(candidate, f)) continue;
    if (audience === 'salesman' && isAdminOnly(f)) continue;
    if (!isFilled(candidate, f)) {
      errors[f.key] = f.type === 'photo' ? 'Please add at least one photo.'
        : f.type === 'document' ? `Please upload the ${f.label}.` : `${f.label} is required.`;
    }
  }

  return { errors, clean };
}

/**
 * Merge a validated submission into the customer's existing data.
 * Keys this form did not handle (hidden fields, admin-only fields for a salesman) are kept as they were.
 * onlyFillEmpty: the salesman may add missing details but not change saved ones.
 */
export function mergeData(existingData, cleanData, fields, { audience = 'admin', onlyFillEmpty = false } = {}) {
  const out = { ...(existingData || {}) };
  for (const f of fields) {
    if (COLUMN_FIELDS[f.key] || f.is_hidden || f.isHidden || f.type === 'photo' || f.type === 'document') continue;
    if (audience === 'salesman' && isAdminOnly(f)) continue;
    const has = !isBlank(out[f.key]);
    if (onlyFillEmpty && has) continue;
    if (!isBlank(cleanData[f.key])) out[f.key] = cleanData[f.key];
    else if (!onlyFillEmpty) delete out[f.key];
  }
  return out;
}

// ---------------- CSV import ----------------

/** RFC-4180 CSV parser; detects comma / semicolon / tab and strips the Excel BOM. */
export function parseCsv(text) {
  let src = String(text || '');
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let q = false;
  for (const ch of firstLine) {
    if (ch === '"') q = !q;
    else if (!q && ch in counts) counts[ch]++;
  }
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"') {
      if (inQuotes && n === '"') { field += '"'; i++; } else inQuotes = !inQuotes;
    } else if (c === delim && !inQuotes) {
      row.push(field); field = '';
    } else if ((c === '\n' || c === '\r') && !inQuotes) {
      if (c === '\r' && n === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
}

const HEADER_ALIASES = {
  name: ['customer name', 'customer', 'name', 'company', 'company name', 'shop name', 'business name', 'client', 'client name'],
  salesman: ['salesman', 'sales man', 'salesman name', 'sales rep', 'rep', 'representative', 'assigned to', 'assigned salesman'],
  mobile: ['mobile', 'mobile number', 'mobile no', 'phone', 'phone number', 'contact mobile', 'gsm'],
  cr_number: ['cr', 'cr number', 'cr no', 'commercial registration', 'commercial registration number'],
  vat_number: ['vat', 'vat number', 'vat no', 'vatin', 'tax number', 'trn'],
  whatsapp: ['whatsapp', 'whatsapp number', 'whatsapp no'],
  contact_number: ['contact number', 'landline', 'telephone', 'tel'],
  email: ['email', 'e-mail', 'email address'],
  route: ['route', 'route name'],
  segment: ['segment', 'customer segment'],
  customer_type: ['customer type', 'type'],
  categories: ['categories', 'category', 'customer categories', 'customer category'],
  shop_name: ['building', 'building name', 'building / shop name', 'building/shop name', 'shop building'],
  governorate: ['governorate', 'region'],
  city: ['city', 'wilayat', 'town', 'city (wilayat)'],
  vat_registered: ['vat registered', 'vat registration', 'vat reg'],
  customer_status: ['status', 'customer status'],
  address: ['address', 'full address', 'area', 'area address', 'area / address'],
  postal_code: ['postal code', 'postcode', 'po box', 'zip'],
  location: ['location', 'google map', 'google maps', 'maps link', 'map link', 'gps'],
};

export function mapHeaders(headerRow, extraFieldKeys = []) {
  const map = {};
  headerRow.forEach((h, idx) => {
    const k = String(h || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[*:]/g, '').trim();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (map[field] === undefined && aliases.includes(k)) { map[field] = idx; return; }
    }
    for (const key of extraFieldKeys) {
      if (map[key] === undefined && (k === key || k === key.replace(/_/g, ' '))) { map[key] = idx; return; }
    }
  });
  return map;
}

/**
 * Turn CSV text into import rows. Salesmen are matched by name (case-insensitive).
 * Values are NOT validated strictly here: prefilled details are only hints for the salesman.
 * @returns {{ rows: object[], headerMap: object, errors: string[] }}
 */
export function parseCustomerImport(csvText, { salesmen = [], fieldKeys = [] } = {}) {
  const table = parseCsv(csvText);
  if (table.length < 2) return { rows: [], headerMap: {}, errors: ['The file needs a header row and at least one customer.'] };
  const headerMap = mapHeaders(table[0], fieldKeys);
  const errors = [];
  if (headerMap.name === undefined) errors.push('No "Customer name" column found.');
  if (headerMap.salesman === undefined) errors.push('No "Salesman" column found.');
  if (errors.length) return { rows: [], headerMap, errors };

  const byName = new Map(salesmen.map((s) => [String(s.name).trim().toLowerCase(), s]));
  const rows = table.slice(1).map((cells, i) => {
    const get = (key) => (headerMap[key] !== undefined ? String(cells[headerMap[key]] ?? '').trim() : '');
    const salesmanName = get('salesman');
    const sm = byName.get(salesmanName.toLowerCase());
    const problems = [];
    const name = get('name');
    if (name.length < 2) problems.push('Customer name missing');
    if (!sm) problems.push(salesmanName ? `Salesman "${salesmanName}" not found` : 'Salesman missing');

    const data = {};
    for (const key of Object.keys(headerMap)) {
      if (['name', 'salesman', 'mobile', 'cr_number', 'vat_number'].includes(key)) continue;
      const v = get(key);
      if (v) data[key] = v;
    }
    const mobile = normalizeMobile(get('mobile'));
    const cr = normalizeCr(get('cr_number'));
    const vat = normalizeVat(get('vat_number'));
    return {
      line: i + 2,
      name,
      salesmanName,
      salesmanId: sm ? String(sm.id) : null,
      mobile: mobile.error ? '' : mobile.value,
      crNumber: cr.error ? '' : cr.value,
      vatNumber: vat.error ? '' : vat.value,
      data,
      valid: problems.length === 0,
      problems,
    };
  });
  return { rows, headerMap, errors };
}

// ---------------- Files ----------------

/** Detect file type by its first bytes (never trust the browser's name or type). */
export function detectFileType(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'pdf';
  return null;
}

/** Width, height and colour components of a JPEG (from its SOF marker). */
export function jpegInfo(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    // SOF0..SOF15 except DHT(C4), JPG(C8), DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return {
        height: buf.readUInt16BE(i + 5),
        width: buf.readUInt16BE(i + 7),
        components: buf[i + 9],
        adobe: buf.includes(Buffer.from('Adobe')),
      };
    }
    i += 2 + len;
  }
  throw new Error('Not a readable JPEG image');
}

/**
 * Build a PDF with one A4 page per JPEG, each image scaled to fit with a margin.
 * The JPEG bytes are embedded unchanged (no re-compression).
 */
/** PDF text: keep characters a standard PDF font can show (Latin-1), escape the rest. */
export function pdfText(str) {
  return String(str ?? '')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/·|•/g, '|')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Build a PDF from JPEG pages, each with an optional document header and a footer (standard Helvetica fonts).
 * pages: [{ jpeg: Buffer, header?: { title, lines: [{ text, bold? }] } }]
 * options: { title, company, footerNote }
 */
let WATERMARK_JPEG; // pale Monipack logo, drawn with Multiply so it never hides the page underneath
function watermarkJpeg() {
  if (WATERMARK_JPEG === undefined) {
    try {
      WATERMARK_JPEG = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'watermark.jpg'));
    } catch {
      WATERMARK_JPEG = null;
    }
  }
  return WATERMARK_JPEG;
}

export function documentPdf(pages, { title = 'Customer documents', company = '', footerNote = '', watermark = true } = {}) {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 36;
  const objects = []; // index = object number - 1
  const add = (content) => { objects.push(content); return objects.length; };

  const catalogNo = add(null);
  const pagesNo = add(null);
  const fontNo = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldNo = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pageNos = [];
  const total = pages.length;
  const wmBytes = watermark ? watermarkJpeg() : null;
  let wmNo = null;
  let wmGsNo = null;
  let wmInfo = null;
  if (wmBytes) {
    wmInfo = jpegInfo(wmBytes);
    wmNo = add({
      dict: `<< /Type /XObject /Subtype /Image /Width ${wmInfo.width} /Height ${wmInfo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${wmBytes.length} >>`,
      stream: wmBytes,
    });
    wmGsNo = add('<< /Type /ExtGState /BM /Multiply >>');
  }

  pages.forEach((pg, idx) => {
    const ops = [];
    const text = (x, y, size, str, bold = false, gray = 0) => {
      const t = pdfText(str);
      if (t) ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${gray} g ${x.toFixed(2)} ${y.toFixed(2)} Td (${t}) Tj ET`);
    };
    const approxWidth = (str, size) => pdfText(str).length * size * 0.52;
    let imageTop = PAGE_H - MARGIN;
    let imageBottom = MARGIN;

    if (pg.header) {
      // Letterhead line
      text(MARGIN, PAGE_H - 34, 11, company, true);
      const label = 'CUSTOMER DOCUMENT';
      text(PAGE_W - MARGIN - approxWidth(label, 10), PAGE_H - 34, 10, label, true, 0.3);
      ops.push(`q 0.8 0.102 0.133 RG 1.6 w ${MARGIN} ${PAGE_H - 44} m ${PAGE_W - MARGIN} ${PAGE_H - 44} l S Q`);
      // Document block
      let y = PAGE_H - 66;
      text(MARGIN, y, 14, pg.header.title, true);
      y -= 16;
      for (const line of pg.header.lines || []) {
        text(MARGIN, y, line.bold ? 10.5 : 9, line.text, Boolean(line.bold), line.bold ? 0 : 0.35);
        y -= 13;
      }
      imageTop = y - 6;
      // Footer
      ops.push(`q 0.85 G 0.6 w ${MARGIN} 34 m ${PAGE_W - MARGIN} 34 l S Q`);
      text(MARGIN, 22, 7.5, footerNote, false, 0.45);
      const pageLabel = `Page ${idx + 1} of ${total}`;
      text(PAGE_W - MARGIN - approxWidth(pageLabel, 7.5), 22, 7.5, pageLabel, false, 0.45);
      imageBottom = 44;
    }

    let xobj = '';
    if (pg.jpeg) {
      const info = jpegInfo(pg.jpeg);
      const colorSpace = info.components === 1 ? '/DeviceGray' : info.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
      const decode = info.components === 4 && info.adobe ? ' /Decode [1 0 1 0 1 0 1 0]' : '';
      const imgNo = add({
        dict: `<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${colorSpace} /BitsPerComponent 8 /Filter /DCTDecode${decode} /Length ${pg.jpeg.length} >>`,
        stream: pg.jpeg,
      });
      const boxW = PAGE_W - 2 * MARGIN;
      const boxH = imageTop - imageBottom;
      const scale = Math.min(boxW / info.width, boxH / info.height);
      const w = info.width * scale;
      const h = info.height * scale;
      const x = (PAGE_W - w) / 2;
      const yImg = pg.header ? imageTop - h : (PAGE_H - h) / 2;
      ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${yImg.toFixed(2)} cm /Im${idx} Do Q`);
      if (pg.header) ops.push(`q 0.85 G 0.6 w ${x.toFixed(2)} ${yImg.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`);
      xobj = `/XObject << /Im${idx} ${imgNo} 0 R >>`;
    } else if (pg.note) {
      text(MARGIN, imageTop - 20, 11, pg.note, false, 0.3);
    }

    // Monipack watermark: centred, multiplied over the page (white = invisible, so nothing is covered)
    let wmRes = '';
    if (wmNo) {
      const ww = 300;
      const wh = (wmInfo.height / wmInfo.width) * ww;
      ops.push(`q /GSwm gs ${ww.toFixed(2)} 0 0 ${wh.toFixed(2)} ${((PAGE_W - ww) / 2).toFixed(2)} ${((PAGE_H - wh) / 2).toFixed(2)} cm /Wm Do Q`);
      wmRes = ` /ExtGState << /GSwm ${wmGsNo} 0 R >>`;
      xobj = xobj ? xobj.replace('/XObject <<', `/XObject << /Wm ${wmNo} 0 R`) : `/XObject << /Wm ${wmNo} 0 R >>`;
    }

    const content = Buffer.from(ops.join('\n'), 'latin1');
    const contentNo = add({ dict: `<< /Length ${content.length} >>`, stream: content });
    const pageNo = add(
      `<< /Type /Page /Parent ${pagesNo} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontNo} 0 R /F2 ${fontBoldNo} 0 R >> ${xobj}${wmRes} >> /Contents ${contentNo} 0 R >>`
    );
    pageNos.push(pageNo);
  });

  objects[catalogNo - 1] = `<< /Type /Catalog /Pages ${pagesNo} 0 R >>`;
  objects[pagesNo - 1] = `<< /Type /Pages /Kids [${pageNos.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNos.length} >>`;
  const infoNo = add(`<< /Title (${pdfText(title)}) /Producer (Monipack CRM) >>`);

  const chunks = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  let offset = chunks[0].length;
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(offset);
    let part;
    if (obj && typeof obj === 'object' && obj.stream) {
      part = Buffer.concat([
        Buffer.from(`${i + 1} 0 obj\n${obj.dict}\nstream\n`, 'latin1'),
        obj.stream,
        Buffer.from('\nendstream\nendobj\n', 'latin1'),
      ]);
    } else {
      part = Buffer.from(`${i + 1} 0 obj\n${obj}\nendobj\n`, 'latin1');
    }
    chunks.push(part);
    offset += part.length;
  });
  const xref = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n', ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
  chunks.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root ${catalogNo} 0 R /Info ${infoNo} 0 R >>\nstartxref\n${offset}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(chunks);
}

/** Plain photo PDF (no header), kept for older callers. */
export function jpegsToPdf(jpegBuffers, { title = 'Customer documents' } = {}) {
  return documentPdf(jpegBuffers.map((jpeg) => ({ jpeg })), { title, watermark: false });
}
