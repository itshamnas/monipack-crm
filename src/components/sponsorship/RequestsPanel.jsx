import React, { useEffect, useState } from 'react';
import { Loader2, Check, X, Copy, MapPin, CalendarDays, Phone, Mail, Users, Settings2, ImagePlus, ExternalLink, QrCode, Share2, Building2, GalleryHorizontalEnd } from 'lucide-react';
import { getApiUrl } from '../../api/config.js';
import { shrinkImage } from '../../utils/imageShrink.js';
import ShowcaseManager from './ShowcaseManager.jsx';

/** Super admin: sponsorship requests from the public page (/sponsor), and that page's text, terms, logos and messages. */
const card = 'bg-white rounded-2xl border border-slate-200';
const btn = 'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl font-bold text-[14px] disabled:opacity-50';
const inp = 'w-full px-3 py-2.5 rounded-xl border border-slate-300 text-[14.5px] focus:outline-none focus:border-[#CC1A22]';
const omr = (n) => `OMR ${Number(n || 0).toFixed(3)}`;
const when = (s, e) => { if (!s) return ''; const o = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Muscat' }; return new Date(s).toLocaleString('en-GB', o) + (e ? ` to ${new Date(e).toLocaleString('en-GB', o)}` : ''); };
const BADGE = { new: ['Pending review', 'bg-amber-100 text-amber-800'], approved: ['Approved', 'bg-emerald-100 text-emerald-800'], rejected: ['Rejected', 'bg-rose-100 text-rose-800'] };

export default function RequestsPanel({ authFetch, showToast, onOpenEvent, onCount }) {
  const [list, setList] = useState(null);
  const [settings, setSettings] = useState(false);
  const [showcase, setShowcase] = useState(false);
  const load = () => authFetch('/api/sponsor-requests').then((r) => r.json()).then((d) => { setList(d); onCount?.(d.filter((x) => x.status === 'new').length); }).catch(() => setList([]));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const link = `${window.location.origin}/sponsor`;
  const downloadQr = async () => {
    try {
      const r = await authFetch('/api/sponsor-page/qr');
      if (!r.ok) throw new Error('The QR code could not be generated.');
      const u = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement('a'), { href: u, download: 'monipack-sponsorship-request-qr.png' });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
    } catch (e) { showToast?.(e.message, 'error'); }
  };

  return (
    <div className="space-y-3">
      <div className={`${card} p-4 flex flex-wrap items-center gap-3`}>
        <div className="mr-auto min-w-0">
          <p className="text-[13px] text-slate-500">Public sponsorship request page</p>
          <a href={link} target="_blank" rel="noreferrer" className="font-bold text-[#CC1A22] break-all">{link}</a>
        </div>
        <button type="button" className={`${btn} border border-slate-300`} onClick={() => { navigator.clipboard?.writeText(link); showToast?.('Link copied'); }}><Copy className="w-4 h-4" /> Copy link</button>
        <button type="button" className={`${btn} border border-slate-300`} onClick={downloadQr}><QrCode className="w-4 h-4" /> QR code</button>
        <a className={`${btn} border border-slate-300`} href={`https://wa.me/?text=${encodeURIComponent(`Planning an event in Oman? Submit your sponsorship proposal to Monipack: ${link}`)}`} target="_blank" rel="noreferrer"><Share2 className="w-4 h-4" /> Share on WhatsApp</a>
        <button type="button" className={`${btn} border border-slate-300`} onClick={() => { setShowcase(!showcase); setSettings(false); }}><GalleryHorizontalEnd className="w-4 h-4" /> Events showcase</button>
        <button type="button" className={`${btn} border border-slate-300`} onClick={() => { setSettings(!settings); setShowcase(false); }}><Settings2 className="w-4 h-4" /> Page & message settings</button>
      </div>
      {showcase && <ShowcaseManager authFetch={authFetch} showToast={showToast} onClose={() => setShowcase(false)} />}
      {settings && <PageSettings authFetch={authFetch} showToast={showToast} onClose={() => setSettings(false)} />}
      {!list ? <div className="py-12 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
        : !list.length ? <div className={`${card} p-8 text-center text-slate-500`}>No sponsorship requests received yet. Share the public link with event organisers to begin receiving proposals.</div>
          : list.map((r) => <RequestCard key={r.id} r={r} authFetch={authFetch} showToast={showToast} onDone={load} onOpenEvent={onOpenEvent} />)}
    </div>
  );
}

function RequestCard({ r, authFetch, showToast, onDone, onOpenEvent }) {
  const [amount, setAmount] = useState(String(r.amount));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const decide = async (decision) => {
    if (decision === 'rejected' && !window.confirm(`Decline "${r.title}"? The organiser will be notified automatically.`)) return;
    setBusy(decision);
    try {
      const res = await authFetch(`/api/sponsor-requests/${r.id}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, amount, note }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Unable to save. Please try again.');
      showToast?.(`${decision === 'approved' ? 'Request approved and sponsorship event created' : 'Request declined'}. WhatsApp notification queued${d.emailed ? '; email sent' : ''}.`);
      onDone();
    } catch (e) { showToast?.(e.message, 'error'); }
    setBusy('');
  };
  const [l, c] = BADGE[r.status];
  return (
    <article className={`${card} overflow-hidden`}>
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-2">
          <div className="mr-auto min-w-0">
            <p className="text-[12px] text-slate-500">{r.ref} · Submitted {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
            <h3 className="text-[17px] font-extrabold">{r.title}</h3>
          </div>
          <span className={`px-3 py-1 rounded-full text-[12px] font-bold ${c}`}>{l}</span>
        </div>
        <div className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[14px] text-slate-700">
          <span className="flex gap-2"><CalendarDays className="w-4 h-4 mt-0.5 text-slate-400 flex-none" />{when(r.startsAt, r.endsAt)}</span>
          <span className="flex gap-2"><MapPin className="w-4 h-4 mt-0.5 text-slate-400 flex-none" />{r.venue}{r.mapUrl && <a href={r.mapUrl} target="_blank" rel="noreferrer" className="text-[#CC1A22] font-semibold inline-flex items-center gap-1">Map <ExternalLink className="w-3 h-3" /></a>}</span>
          <span className="flex gap-2"><Users className="w-4 h-4 mt-0.5 text-slate-400 flex-none" />{r.audience || 'Attendance not specified'}</span>
          <span className="flex gap-2"><Phone className="w-4 h-4 mt-0.5 text-slate-400 flex-none" />{r.coordinatorName} · <a href={`tel:${r.phone}`} className="font-semibold">{r.phone}</a></span>
          {r.organisation && <span className="flex gap-2"><Building2 className="w-4 h-4 mt-0.5 text-slate-400 flex-none" /><span>{r.organisation}{r.crNumber && <span className="ml-1.5 inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-[12px] font-bold tabular-nums">CR {r.crNumber}</span>}</span></span>}
          {r.email && <span className="flex gap-2"><Mail className="w-4 h-4 mt-0.5 text-slate-400 flex-none" /><a href={`mailto:${r.email}`}>{r.email}</a></span>}
        </div>
        {r.description && <p className="mt-3 text-[14px] text-slate-600 whitespace-pre-line">{r.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"><span className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Requested amount</span><b className="text-[16px] tabular-nums">{omr(r.amount)}</b></span>
          {r.approvedAmount != null && <span className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200"><span className="block text-[11px] uppercase tracking-wider text-emerald-700 font-semibold">Approved amount</span><b className="text-[16px] tabular-nums text-emerald-800">{omr(r.approvedAmount)}</b></span>}
        </div>
        {r.offer && <p className="mt-1 text-[14px] text-slate-600 whitespace-pre-line"><b className="text-slate-800">Proposed sponsor benefits:</b> {r.offer}</p>}
        {r.photos.length > 0 && <div className="mt-3 flex gap-2 overflow-x-auto">{r.photos.map((p) => <a key={p} href={getApiUrl(p)} target="_blank" rel="noreferrer"><img src={getApiUrl(p)} alt="" loading="lazy" className="w-24 h-24 rounded-xl object-cover flex-none" /></a>)}</div>}
        {r.adminNote && <p className="mt-3 text-[13.5px] text-slate-500">Note to organiser: {r.adminNote}</p>}
      </div>
      {r.status === 'new' ? (
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 grid sm:grid-cols-[160px_1fr_auto] gap-2 items-end">
          <label className="text-[12.5px] font-bold text-slate-600">Approved amount (OMR)<input className={`${inp} mt-1 tabular-nums`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} /></label>
          <label className="text-[12.5px] font-bold text-slate-600">Note to organiser (optional, inserted as {'{note}'})<input className={`${inp} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="flex gap-2">
            <button type="button" disabled={!!busy} onClick={() => decide('rejected')} className={`${btn} border border-rose-300 text-rose-700`}>{busy === 'rejected' ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />} Decline</button>
            <button type="button" disabled={!!busy || !(Number(amount) > 0)} onClick={() => decide('approved')} className={`${btn} bg-emerald-600 text-white`}>{busy === 'approved' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Approve</button>
          </div>
        </div>
      ) : r.eventId && (
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200"><button type="button" className="font-bold text-[#CC1A22]" onClick={() => onOpenEvent(r.eventId)}>View sponsorship event →</button></div>
      )}
    </article>
  );
}

function PageSettings({ authFetch, showToast, onClose }) {
  const [s, setS] = useState(null);
  const [newLogos, setNewLogos] = useState([]);
  const [newBanner, setNewBanner] = useState(null);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { authFetch('/api/sponsor-page/settings').then((r) => r.json()).then(setS).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <div className={`${card} p-6 grid place-items-center`}><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const setMsg = (k, v) => setS((x) => ({ ...x, messages: { ...x.messages, [k]: v } }));
  const save = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/sponsor-page/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ heading: s.heading, intro: s.intro, terms: s.terms, messages: s.messages, keepLogos: s.logos, newLogos, newBanner, removeBanner, showcase: s.showcase }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Unable to save. Please try again.');
      setS(d); setNewLogos([]); setNewBanner(null); setRemoveBanner(false); showToast?.('Settings saved');
    } catch (e) { showToast?.(e.message, 'error'); }
    setBusy(false);
  };
  const addLogos = async (files) => { for (const f of [...files].slice(0, 10)) { try { const p = await shrinkImage(f, 600, 0.9); setNewLogos((x) => [...x, p.dataUrl]); } catch { /* skip unreadable */ } } };
  const lab = 'block text-[12.5px] font-bold text-slate-600 mt-3 mb-1';
  return (
    <div className={`${card} p-4 sm:p-5`}>
      <h3 className="text-[16px] font-extrabold">Public page & automated notifications</h3>
      <label className={lab} htmlFor="sp-h">Heading</label><input id="sp-h" className={inp} value={s.heading} onChange={(e) => set('heading', e.target.value)} />
      <label className={lab} htmlFor="sp-i">Introduction text</label><textarea id="sp-i" rows={3} className={inp} value={s.intro} onChange={(e) => set('intro', e.target.value)} />
      <label className={lab} htmlFor="sp-t">Terms and conditions</label><textarea id="sp-t" rows={6} className={inp} value={s.terms} onChange={(e) => set('terms', e.target.value)} />
      <span className={lab}>Header banner image (wide landscape photo, at least 1600 px across)</span>
      <div className="flex flex-wrap items-center gap-3">
        {(newBanner || (!removeBanner && s.bannerUrl)) && <img src={newBanner || getApiUrl(s.bannerUrl)} alt="" className="w-56 h-24 rounded-xl object-cover border border-slate-200" />}
        <label className={`${btn} border border-slate-300 cursor-pointer`}><ImagePlus className="w-4 h-4" /> {s.bannerUrl || newBanner ? 'Replace banner' : 'Upload banner'}
          <input type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const p = await shrinkImage(f, 2200, 0.85); setNewBanner(p.dataUrl); setRemoveBanner(false); } catch { showToast?.('The image could not be processed.', 'error'); } }} />
        </label>
        {(newBanner || (!removeBanner && s.bannerUrl)) && <button type="button" className="text-[13px] font-semibold text-rose-700" onClick={() => { setNewBanner(null); setRemoveBanner(true); }}>Remove banner</button>}
      </div>
      <label className="mt-4 flex items-center gap-3 text-[14px] font-semibold cursor-pointer">
        <input type="checkbox" className="w-5 h-5 accent-[#CC1A22]" checked={s.showcase !== false} onChange={(e) => set('showcase', e.target.checked)} />
        Show the "Events we have supported" showcase on the public page (manage it under Events showcase)
      </label>
      <span className={lab}>Brand logos for the animated showcase (transparent PNG recommended)</span>
      <div className="flex flex-wrap gap-2">
        {s.logos.map((k, i) => <span key={k} className="relative w-28 h-16 rounded-xl border border-slate-200 grid place-items-center p-2"><img src={getApiUrl(s.logoUrls[i])} alt="" className="max-h-full max-w-full object-contain" /><button type="button" aria-label="Remove logo" onClick={() => setS((x) => ({ ...x, logos: x.logos.filter((_, j) => j !== i), logoUrls: x.logoUrls.filter((_, j) => j !== i) }))} className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-slate-800 text-white grid place-items-center"><X className="w-3.5 h-3.5" /></button></span>)}
        {newLogos.map((d, i) => <span key={`n${i}`} className="w-28 h-16 rounded-xl border-2 border-dashed border-emerald-400 grid place-items-center p-2"><img src={d} alt="" className="max-h-full max-w-full object-contain" /></span>)}
        <label className="w-28 h-16 rounded-xl border-2 border-dashed border-slate-300 grid place-items-center text-slate-400 cursor-pointer"><ImagePlus className="w-6 h-6" /><input type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { addLogos(e.target.files); e.target.value = ''; }} /></label>
      </div>
      <p className="mt-4 text-[13px] text-slate-500">Notifications are sent by WhatsApp and email. Available placeholders: {'{name} {event} {ref} {amount} {note}'}</p>
      {[['received', 'Acknowledgement (on submission)'], ['approved', 'Approval notification'], ['rejected', 'Decline notification']].map(([k, t]) => (
        <div key={k}><label className={lab} htmlFor={`sp-m-${k}`}>{t}</label><textarea id={`sp-m-${k}`} rows={3} className={inp} value={s.messages[k]} onChange={(e) => setMsg(k, e.target.value)} /></div>
      ))}
      <div className="mt-4 flex gap-2 justify-end">
        <button type="button" className={`${btn} border border-slate-300`} onClick={onClose}>Close</button>
        <button type="button" disabled={busy} className={`${btn} bg-[#CC1A22] text-white`} onClick={save}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save settings</button>
      </div>
    </div>
  );
}
