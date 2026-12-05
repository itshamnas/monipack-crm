import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ImagePlus, X, ArrowLeft, ArrowRight, Send, Search, CalendarDays, MapPin, Clock, XCircle } from 'lucide-react';
import { getApiUrl } from '../api/config.js';
import DateField from '../components/ui/DateField.jsx';
import { shrinkImage } from '../utils/imageShrink.js';

/**
 * crm.monipack.com/sponsor: public sponsorship request form for event organisers.
 * Animated logo strip, 4 short steps, photos shrunk on the phone, reference number at the end.
 */
const STEPS = ['Event overview', 'Schedule & venue', 'Sponsorship proposal', 'Contact & submission'];
const AUDIENCE = ['Up to 500 attendees', '500 – 2,000 attendees', '2,000 – 10,000 attendees', '10,000+ attendees'];
const inp = 'w-full h-12 px-4 rounded-2xl border border-slate-300 bg-white text-[16px] focus:outline-none focus:border-[#CC1A22]';
const lbl = 'block text-[13px] font-bold text-slate-700 mb-1.5 mt-4';

export default function SponsorRequest() {
  const [page, setPage] = useState(null);
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ title: '', description: '', startsAt: '', endsAt: '', venue: '', mapUrl: '', audience: '', amount: '', offer: '', coordinatorName: '', phone: '', email: '', organisation: '', crNumber: '', agree: false, website: '' });
  const [photos, setPhotos] = useState([]); // data URLs
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [track, setTrack] = useState(false);
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr(''); };
  useEffect(() => {
    document.title = 'Sponsorship Request · Monipack';
    fetch(getApiUrl('/api/sponsor-page')).then((r) => r.json()).then(setPage).catch(() => setPage({ heading: 'Sponsorship Request', intro: '', terms: '', logos: [] }));
  }, []);
  const local = (v) => (v ? new Date(`${v}:00+04:00`).toISOString() : '');

  const check = (s) => {
    if (s === 0 && f.title.trim().length < 3) return 'Please enter the event name.';
    if (s === 1 && !f.startsAt) return 'Please select the event start date and time.';
    if (s === 1 && f.venue.trim().length < 2) return 'Please enter the event venue.';
    if (s === 1 && f.mapUrl && !/^https:\/\//i.test(f.mapUrl)) return 'Please enter a valid Google Maps link (beginning with https://).';
    if (s === 2 && !(Number(f.amount) > 0)) return 'Please enter the requested sponsorship amount.';
    if (s === 3 && f.coordinatorName.trim().length < 2) return 'Please enter the coordinator’s full name.';
    if (s === 3 && f.phone.replace(/\D/g, '').length < 8) return 'Please enter a valid WhatsApp contact number.';
    if (s === 3 && f.crNumber && !/^\d{4,12}$/.test(f.crNumber)) return 'Please enter a valid Commercial Registration (CR) number (digits only).';
    if (s === 3 && f.crNumber && f.organisation.trim().length < 2) return 'Please enter the registered name of the organising entity for this CR number.';
    if (s === 3 && !f.agree) return 'Please review and accept the terms and conditions to continue.';
    return '';
  };
  const next = () => { const e = check(step); if (e) { setErr(e); return; } setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const addPhotos = async (files) => {
    const list = [...files].slice(0, 6 - photos.length);
    for (const file of list) { try { const p = await shrinkImage(file, 1800, 0.85); setPhotos((x) => [...x, p.dataUrl].slice(0, 6)); } catch { setErr('One image could not be processed. Please upload JPG or PNG files.'); } }
  };
  const submit = async () => {
    const e = check(3); if (e) { setErr(e); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch(getApiUrl('/api/sponsor-requests'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, startsAt: local(f.startsAt), endsAt: local(f.endsAt), amount: Number(f.amount), photos }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Your request could not be submitted. Please try again.');
      setDone(d.ref);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };

  const logos = page?.logos || [];
  const strip = logos.length ? Array.from({ length: Math.ceil(8 / logos.length) }).flatMap(() => logos) : [];
  return (
    <div className="min-h-screen bg-slate-50 overflow-x-clip">
      <header className="relative bg-[#0B1120] text-white overflow-hidden isolate">
        {page?.banner && <img src={getApiUrl(page.banner)} alt="" className="absolute inset-0 -z-10 w-full h-full object-cover mp-sr-kenburns" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0B1120]/45 via-[#0B1120]/60 to-[#0B1120]/95" />
        <div className="absolute -z-10 -top-24 -left-24 w-80 h-80 rounded-full bg-[#CC1A22]/30 blur-3xl mp-sr-glow" aria-hidden="true" />
        <div className="max-w-3xl mx-auto px-5 pt-10 sm:pt-16 pb-6 text-center">
          <p className="text-[12px] tracking-[0.25em] uppercase text-slate-300 mp-sr-rise">Monipack Partnerships</p>
          <h1 className="mt-3 text-[30px] sm:text-[44px] font-extrabold leading-[1.1] mp-sr-rise" style={{ animationDelay: '.12s' }}>{page?.heading || 'Sponsorship Request'}</h1>
          {page?.intro && <p className="mt-4 text-[15px] sm:text-[16.5px] text-slate-300 max-w-xl mx-auto mp-sr-rise" style={{ animationDelay: '.24s' }}>{page.intro}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2 mp-sr-rise" style={{ animationDelay: '.36s' }}>
            <a href="#sr-form" className="h-12 px-6 rounded-full bg-[#CC1A22] text-white font-bold inline-flex items-center gap-2 shadow-lg shadow-[#CC1A22]/30">Submit a proposal <ArrowRight className="w-4 h-4" /></a>
            <button type="button" onClick={() => setTrack(!track)} className="h-12 px-6 rounded-full border border-white/30 text-white font-bold inline-flex items-center gap-2 backdrop-blur hover:bg-white/10"><Search className="w-4 h-4" /> Track a request</button>
          </div>
        </div>
        {logos.length > 0 && (
          <div className="pb-6 space-y-3 mp-sr-mask" aria-label="Monipack brands">
            {[false, true].map((rev) => (
              <div key={String(rev)} className={`mp-sr-track ${rev ? 'mp-sr-rev' : ''}`}>
                {Array.from({ length: 2 }).flatMap((_, h) => strip.map((u, i) => <span key={`${h}-${i}`} className="mp-sr-logo"><img src={getApiUrl(u)} alt="" loading="lazy" /></span>))}
              </div>
            ))}
          </div>
        )}
      </header>

      <main id="sr-form" className="max-w-2xl mx-auto px-4 py-6 sm:py-10 scroll-mt-4">
        {track && <TrackRequest onClose={() => setTrack(false)} />}
        {done ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center mp-sr-rise">
            <CheckCircle2 className="w-16 h-16 mx-auto text-emerald-600" />
            <h2 className="mt-3 text-[24px] font-extrabold">Request submitted successfully</h2>
            <p className="mt-2 text-slate-600">Your reference number is <b className="text-slate-900">{done}</b>. Our partnerships team will review your proposal and respond via WhatsApp{f.email ? ' and email' : ''}. Please quote this reference in any correspondence.</p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7">
            <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
              {STEPS.map((s, i) => (
                <li key={s} aria-current={i === step ? 'step' : undefined}>
                  <span className={`block h-1.5 rounded-full transition-colors ${i <= step ? 'bg-[#CC1A22]' : 'bg-slate-200'}`} />
                  <span className={`hidden sm:block mt-1.5 text-[12px] font-semibold ${i === step ? 'text-slate-900' : 'text-slate-400'}`}>{s}</span>
                </li>
              ))}
            </ol>
            <p className="sm:hidden mt-2 text-[12px] text-slate-500">Step {step + 1} of 4 · {STEPS[step]}</p>

            <div key={step} className="mp-sr-rise">
              {step === 0 && (<>
                <label className={lbl} htmlFor="sr-title">Event title</label>
                <input id="sr-title" className={inp} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Nizwa Winter Festival 2026" />
                <label className={lbl} htmlFor="sr-desc">Event description</label>
                <textarea id="sr-desc" rows={4} className={`${inp} h-auto py-3`} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Event format, target audience, key activities and previous editions" />
                <span className={lbl}>Event images or official poster (maximum 6)</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {photos.map((p, i) => (
                    <span key={i} className="relative aspect-square rounded-xl overflow-hidden bg-slate-100">
                      <img src={p} alt="" className="w-full h-full object-cover" />
                      <button type="button" aria-label="Remove photo" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white grid place-items-center"><X className="w-4 h-4" /></button>
                    </span>
                  ))}
                  {photos.length < 6 && (
                    <label className="aspect-square rounded-xl border-2 border-dashed border-slate-300 grid place-items-center text-slate-400 cursor-pointer hover:border-[#CC1A22] hover:text-[#CC1A22]">
                      <ImagePlus className="w-7 h-7" /><input type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
              </>)}
              {step === 1 && (<>
                <span className={lbl}>Start date & time</span>
                <DateField withTime value={f.startsAt} onChange={(v) => set('startsAt', v)} aria-label="Start date and time" className="h-12 rounded-2xl text-[16px]" />
                <span className={lbl}>End date & time (optional)</span>
                <DateField withTime value={f.endsAt} min={f.startsAt} onChange={(v) => set('endsAt', v)} aria-label="End date and time" className="h-12 rounded-2xl text-[16px]" />
                <label className={lbl} htmlFor="sr-venue">Venue</label>
                <input id="sr-venue" className={inp} value={f.venue} onChange={(e) => set('venue', e.target.value)} placeholder="Nizwa Fort Grounds, Nizwa" />
                <label className={lbl} htmlFor="sr-map">Google Maps link (optional)</label>
                <input id="sr-map" className={inp} value={f.mapUrl} onChange={(e) => set('mapUrl', e.target.value.trim())} placeholder="https://maps.app.goo.gl/…" inputMode="url" />
                <span className={lbl}>Expected attendance</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Expected attendance">
                  {AUDIENCE.map((a) => <button key={a} type="button" role="radio" aria-checked={f.audience === a} onClick={() => set('audience', a)} className={`min-h-[44px] px-4 rounded-full border text-[14px] font-semibold ${f.audience === a ? 'bg-[#CC1A22] border-[#CC1A22] text-white' : 'border-slate-300 bg-white'}`}>{a}</button>)}
                </div>
              </>)}
              {step === 2 && (<>
                <label className={lbl} htmlFor="sr-amount">Requested sponsorship amount (OMR)</label>
                <input id="sr-amount" className={`${inp} text-[20px] font-bold tabular-nums`} inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} placeholder="300" />
                <label className={lbl} htmlFor="sr-offer">Proposed sponsor benefits</label>
                <textarea id="sr-offer" rows={5} className={`${inp} h-auto py-3`} value={f.offer} onChange={(e) => set('offer', e.target.value)} placeholder="e.g. brand visibility at entrances, logo on stage screens, MC announcements, exhibition kiosk, social media coverage" />
              </>)}
              {step === 3 && (<>
                <fieldset className="mt-4 p-4 rounded-2xl border border-slate-200 bg-slate-50/60">
                  <legend className="px-1 text-[13px] font-bold text-slate-700">Organising entity <span className="font-medium text-slate-500">(optional)</span></legend>
                  <p className="text-[12.5px] text-slate-500 -mt-0.5">For registered companies, institutions and associations. Individuals may leave this section blank.</p>
                  <div className="grid sm:grid-cols-[1fr_200px] gap-x-3">
                    <div>
                      <label className={lbl} htmlFor="sr-org">Registered name</label>
                      <input id="sr-org" className={inp} value={f.organisation} onChange={(e) => set('organisation', e.target.value)} autoComplete="organization" placeholder="e.g. Nizwa Events & Exhibitions LLC" />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="sr-cr">CR number</label>
                      <input id="sr-cr" className={`${inp} tabular-nums tracking-wide`} value={f.crNumber} onChange={(e) => set('crNumber', e.target.value.replace(/\D/g, '').slice(0, 12))} inputMode="numeric" autoComplete="off" placeholder="1234567" aria-describedby="sr-cr-help" />
                    </div>
                  </div>
                  <p id="sr-cr-help" className="mt-1.5 text-[12px] text-slate-500">Commercial Registration number as shown on the CR certificate, digits only.</p>
                </fieldset>
                <label className={lbl} htmlFor="sr-name">Event coordinator (full name)</label>
                <input id="sr-name" className={inp} value={f.coordinatorName} onChange={(e) => set('coordinatorName', e.target.value)} autoComplete="name" />
                <label className={lbl} htmlFor="sr-phone">WhatsApp contact number</label>
                <input id="sr-phone" className={inp} value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" placeholder="+968 9…" />
                <label className={lbl} htmlFor="sr-email">Email address (optional)</label>
                <input id="sr-email" className={inp} value={f.email} onChange={(e) => set('email', e.target.value)} inputMode="email" autoComplete="email" placeholder="name@company.com" />
                <input className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={(e) => set('website', e.target.value)} />
                {page?.terms && <div className="mt-5 p-4 rounded-2xl bg-slate-50 text-[13.5px] text-slate-600 whitespace-pre-line max-h-56 overflow-y-auto">{page.terms}</div>}
                <label className="mt-3 flex items-start gap-3 text-[14.5px] cursor-pointer">
                  <input type="checkbox" className="mt-0.5 w-6 h-6 accent-[#CC1A22]" checked={f.agree} onChange={(e) => set('agree', e.target.checked)} />
                  I confirm that the information provided is accurate and I accept the terms and conditions.
                </label>
              </>)}
            </div>

            {err && <p role="alert" className="mt-4 text-[14px] font-semibold text-rose-700">{err}</p>}
            <div className="mt-6 flex gap-2">
              {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="h-14 px-5 rounded-2xl border border-slate-300 font-bold inline-flex items-center gap-2"><ArrowLeft className="w-5 h-5" /> Previous</button>}
              {step < 3
                ? <button type="button" onClick={next} className="flex-1 h-14 rounded-2xl bg-[#CC1A22] text-white font-extrabold text-[16px] inline-flex items-center justify-center gap-2">Continue: {STEPS[step + 1]} <ArrowRight className="w-5 h-5" /></button>
                : <button type="button" onClick={submit} disabled={busy} className="flex-1 h-14 rounded-2xl bg-[#CC1A22] text-white font-extrabold text-[16px] inline-flex items-center justify-center gap-2 disabled:opacity-60">{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />} Submit request</button>}
            </div>
          </div>
        )}
        {page?.showcase?.length > 0 && <Showcase items={page.showcase} />}
        <p className="mt-8 text-center text-[12.5px] text-slate-500">Morooj Nizwa International LLC · www.monipack.com · www.shop.monipack.com</p>
      </main>
    </div>
  );
}

/** Organisers check a request with the reference number and the WhatsApp number they used. */
function TrackRequest({ onClose }) {
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr(''); setRes(null);
    try {
      const r = await fetch(getApiUrl('/api/sponsor-requests/status'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref, phone }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'The status could not be retrieved. Please try again.');
      setRes(d);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const ST = {
    new: [Clock, 'Under review', 'Your proposal has been received and is being reviewed by our partnerships team.', 'bg-amber-50 border-amber-200 text-amber-900'],
    approved: [CheckCircle2, 'Approved', 'Your sponsorship request has been approved. The sponsorship agreement will be shared with you for signature.', 'bg-emerald-50 border-emerald-200 text-emerald-900'],
    rejected: [XCircle, 'Not approved', 'We are unable to support this event on this occasion. Thank you for considering Monipack.', 'bg-slate-50 border-slate-200 text-slate-800'],
  };
  const st = res && ST[res.status];
  return (
    <div className="mb-6 bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 mp-sr-rise">
      <div className="flex items-start gap-3">
        <div className="mr-auto"><h2 className="text-[19px] font-extrabold">Track a request</h2><p className="text-[13.5px] text-slate-500">Enter the reference number you received and the WhatsApp number used in the request.</p></div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full hover:bg-slate-100 grid place-items-center"><X className="w-5 h-5" /></button>
      </div>
      <form onSubmit={go} className="mt-4 grid sm:grid-cols-[1fr_1fr_auto] gap-2">
        <input className={inp} value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="SR-2026-001-AB" aria-label="Reference number" autoCapitalize="characters" />
        <input className={inp} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+968 9…" inputMode="tel" aria-label="WhatsApp number" />
        <button type="submit" disabled={busy || !ref || !phone} className="h-12 px-6 rounded-2xl bg-[#0F172A] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Check status</button>
      </form>
      {err && <p role="alert" className="mt-3 text-[14px] font-semibold text-rose-700">{err}</p>}
      {st && (() => { const [Icon, label, text, cls] = st; return (
        <div className={`mt-4 p-4 rounded-2xl border ${cls}`} role="status">
          <p className="flex items-center gap-2 font-extrabold text-[16px]"><Icon className="w-5 h-5" /> {label}</p>
          <p className="mt-1 text-[14px] font-semibold">{res.title} · {res.ref}</p>
          <p className="mt-1 text-[14px]">{text}</p>
          {res.approvedAmount != null && <p className="mt-1 text-[14px]">Approved amount: <b>OMR {res.approvedAmount.toFixed(3)}</b></p>}
          {res.note && <p className="mt-1 text-[14px]">Note from Monipack: {res.note}</p>}
          <p className="mt-2 text-[12.5px] opacity-75">Submitted {new Date(res.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}{res.decidedAt ? ` · Decided ${new Date(res.decidedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>
        </div>); })()}
    </div>
  );
}

/** "Events we have supported": a full-width cinematic band that keeps moving; pauses on hover or touch. */
function Showcase({ items }) {
  const moving = items.length >= 3;
  const set = moving ? Array.from({ length: Math.ceil(6 / items.length) }).flatMap(() => items) : items;
  const when = (e) => [e.startsAt && new Date(e.startsAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), e.venue].filter(Boolean).join(' · ');
  const Card = ({ e, i, dup }) => (
    <li className="mp-sc-card" aria-hidden={dup || undefined} style={{ '--d': `${(i % 6) * -3.5}s` }}>
      <img src={getApiUrl(e.photo)} alt={dup ? '' : e.title} loading="lazy" className="mp-sc-img" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/0" />
      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#CC1A22] text-white text-[10.5px] font-bold tracking-wider uppercase shadow">Sponsored by Monipack</span>
      <span className="absolute bottom-0 left-0 right-0 p-4 text-white">
        <b className="block text-[17px] leading-snug">{e.title}</b>
        {e.caption && <span className="block mt-0.5 text-[13px] text-white/90">{e.caption}</span>}
        {when(e) && <span className="block mt-1 text-[12px] text-white/70">{when(e)}</span>}
      </span>
    </li>
  );
  return (
    <section className="mt-12 relative left-1/2 -translate-x-1/2 w-[100vw] bg-[#0B1120] text-white py-10 sm:py-14 overflow-hidden isolate" aria-labelledby="sr-showcase">
      <div className="absolute -z-10 -bottom-32 right-0 w-96 h-96 rounded-full bg-[#CC1A22]/25 blur-3xl mp-sr-glow" aria-hidden="true" />
      <div className="max-w-5xl mx-auto px-5 text-center">
        <p className="text-[12px] tracking-[0.25em] uppercase text-slate-400">Our partnerships</p>
        <h2 id="sr-showcase" className="mt-2 text-[26px] sm:text-[34px] font-extrabold">Events we have supported</h2>
        <p className="mt-2 text-[14.5px] text-slate-300">A selection of events sponsored by Monipack and its brands across the Sultanate of Oman.</p>
      </div>
      {moving ? (
        <div className="mt-8 mp-sr-mask mp-sc-wrap">
          <ul className="mp-sc-track" style={{ '--sc-dur': `${set.length * 7}s` }}>
            {set.map((e, i) => <Card key={`a${i}`} e={e} i={i} dup={i >= items.length} />)}
            {set.map((e, i) => <Card key={`b${i}`} e={e} i={i} dup />)}
          </ul>
        </div>
      ) : (
        <ul className="mt-8 px-5 flex flex-wrap justify-center gap-5">
          {items.map((e, i) => <Card key={i} e={e} i={i} />)}
        </ul>
      )}
    </section>
  );
}
