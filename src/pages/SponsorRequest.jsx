import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ImagePlus, X, ArrowLeft, ArrowRight, Send } from 'lucide-react';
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
  const [f, setF] = useState({ title: '', description: '', startsAt: '', endsAt: '', venue: '', mapUrl: '', audience: '', amount: '', offer: '', coordinatorName: '', phone: '', email: '', agree: false, website: '' });
  const [photos, setPhotos] = useState([]); // data URLs
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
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
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-[#0F172A] text-white overflow-hidden">
        <div className="max-w-3xl mx-auto px-5 pt-8 pb-5 text-center">
          <p className="text-[12px] tracking-[0.2em] uppercase text-slate-400 mp-sr-rise">Monipack Partnerships</p>
          <h1 className="mt-2 text-[28px] sm:text-[38px] font-extrabold leading-tight mp-sr-rise" style={{ animationDelay: '.1s' }}>{page?.heading || 'Sponsorship Request'}</h1>
          {page?.intro && <p className="mt-3 text-[15px] text-slate-300 max-w-xl mx-auto mp-sr-rise" style={{ animationDelay: '.2s' }}>{page.intro}</p>}
        </div>
        {logos.length > 0 && (
          <div className="py-4 border-t border-white/10 mp-sr-mask" aria-label="Monipack brands">
            <div className="mp-sr-track">
              {[...logos, ...logos, ...logos, ...logos].slice(0, Math.max(12, logos.length * 2)).concat([...logos, ...logos, ...logos, ...logos].slice(0, Math.max(12, logos.length * 2))).map((u, i) => (
                <span key={i} className="mp-sr-logo"><img src={getApiUrl(u)} alt="" loading="lazy" /></span>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 sm:py-10">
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
        <p className="mt-6 text-center text-[12.5px] text-slate-500">Morooj Nizwa International LLC · www.monipack.com · www.shop.monipack.com</p>
      </main>
    </div>
  );
}
