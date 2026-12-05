import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, Eye, EyeOff, ArrowUp, ArrowDown, ImagePlus, Sparkles, X } from 'lucide-react';
import { getApiUrl } from '../../api/config.js';
import { shrinkImage } from '../../utils/imageShrink.js';
import DateField from '../ui/DateField.jsx';

/**
 * Super admin: curate "Events we have supported" on the public sponsorship page.
 * Add your own events (image, title, date, venue, caption), pick from approved requests and sponsorship events,
 * hide, reorder and remove. Nothing changes publicly until "Publish showcase" is pressed.
 */
const card = 'bg-white rounded-2xl border border-slate-200';
const btn = 'inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl font-bold text-[13.5px] disabled:opacity-40';
const inp = 'w-full px-3 py-2 rounded-xl border border-slate-300 text-[14px] focus:outline-none focus:border-[#CC1A22]';
const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');

export default function ShowcaseManager({ authFetch, showToast, onClose }) {
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const load = () => authFetch('/api/sponsor-showcase').then((r) => r.json()).then((d) => {
    setData(d);
    // First time: start from the events already shown automatically, so nothing disappears
    setItems(d.curated ? d.items.map((i) => ({ ...i, date: day(i.date) }))
      : d.suggestions.filter((x) => x.key.startsWith('request:')).slice(0, 8).map((x) => ({ id: '', title: x.title, venue: x.venue, date: day(x.date), caption: '', photo: x.photo, photoUrl: x.photoUrl, hidden: false })));
    setDirty(!d.curated);
  }).catch(() => showToast?.('The showcase could not be loaded.', 'error'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (fn) => { setItems(fn); setDirty(true); };
  const upd = (i, k, v) => change((x) => x.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const move = (i, d) => change((x) => { const y = [...x]; const t = y[i + d]; if (!t) return x; y[i + d] = y[i]; y[i] = t; return y; });
  const addSuggestion = (s) => change((x) => [...x, { id: '', title: s.title, venue: s.venue, date: day(s.date), caption: '', photo: s.photo, photoUrl: s.photoUrl, hidden: false }]);
  const addNew = async (files) => {
    for (const f of [...files].slice(0, 10)) {
      try { const p = await shrinkImage(f, 1600, 0.85); change((x) => [...x, { id: '', title: '', venue: '', date: '', caption: '', image: p.dataUrl, hidden: false }]); }
      catch { showToast?.('One image could not be processed. Please use JPG or PNG.', 'error'); }
    }
  };
  const replaceImage = async (i, f) => { try { const p = await shrinkImage(f, 1600, 0.85); upd(i, 'image', p.dataUrl); } catch { showToast?.('The image could not be processed.', 'error'); } };
  const publish = async () => {
    const bad = items.findIndex((it) => !it.title.trim());
    if (bad >= 0) { showToast?.(`Please enter a title for event ${bad + 1}.`, 'error'); return; }
    setBusy(true);
    try {
      const res = await authFetch('/api/sponsor-showcase', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: items.map(({ photoUrl, ...it }) => it) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'The showcase could not be published.');
      showToast?.('Showcase published to the public page');
      await load();
    } catch (e) { showToast?.(e.message, 'error'); }
    setBusy(false);
  };

  if (!data) return <div className={`${card} p-6 grid place-items-center`}><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  const usedPhotos = new Set(items.map((i) => i.photo).filter(Boolean));
  const suggestions = data.suggestions.filter((s) => !usedPhotos.has(s.photo));
  const visible = items.filter((i) => !i.hidden).length;

  return (
    <div className={`${card} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <h3 className="text-[16px] font-extrabold">Events we have supported</h3>
          <p className="text-[13px] text-slate-500">Curate the animated showcase on the public page. {items.length ? `${visible} of ${items.length} event${items.length === 1 ? '' : 's'} visible.` : 'Approved events are currently shown automatically. Review the selection below and publish it to take control.'}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close showcase manager" className="w-9 h-9 rounded-full hover:bg-slate-100 grid place-items-center"><X className="w-5 h-5" /></button>
      </div>

      <ul className="mt-4 space-y-3">
        {items.map((it, i) => (
          <li key={it.id || `new-${i}`} className={`grid grid-cols-[96px_1fr] sm:grid-cols-[132px_1fr_auto] gap-3 p-3 rounded-2xl border ${it.hidden ? 'border-dashed border-slate-300 bg-slate-50 opacity-70' : 'border-slate-200'}`}>
            <label className="relative aspect-[4/5] rounded-xl overflow-hidden bg-slate-100 cursor-pointer group" title="Replace image">
              {(it.image || it.photoUrl) && <img src={it.image || getApiUrl(it.photoUrl)} alt="" className="w-full h-full object-cover" />}
              <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity"><ImagePlus className="w-5 h-5" /></span>
              <input type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replaceImage(i, f); }} />
            </label>
            <div className="grid sm:grid-cols-2 gap-2 content-start min-w-0">
              <input className={`${inp} sm:col-span-2 font-semibold`} value={it.title} onChange={(e) => upd(i, 'title', e.target.value)} placeholder="Event title" aria-label={`Event ${i + 1} title`} />
              <input className={inp} value={it.venue} onChange={(e) => upd(i, 'venue', e.target.value)} placeholder="Venue, city" aria-label={`Event ${i + 1} venue`} />
              <DateField value={it.date || ''} onChange={(v) => upd(i, 'date', v)} allowClear aria-label={`Event ${i + 1} date`} />
              <input className={`${inp} sm:col-span-2`} value={it.caption || ''} onChange={(e) => upd(i, 'caption', e.target.value)} placeholder="Short caption (optional), e.g. Official packaging partner" aria-label={`Event ${i + 1} caption`} />
            </div>
            <div className="col-span-2 sm:col-span-1 flex sm:flex-col gap-1.5 justify-end">
              <button type="button" className={`${btn} border border-slate-200`} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
              <button type="button" className={`${btn} border border-slate-200`} onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
              <button type="button" className={`${btn} border border-slate-200`} onClick={() => upd(i, 'hidden', !it.hidden)} aria-label={it.hidden ? 'Show on public page' : 'Hide from public page'} title={it.hidden ? 'Show' : 'Hide'}>{it.hidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
              <button type="button" className={`${btn} border border-rose-200 text-rose-700`} onClick={() => change((x) => x.filter((_, j) => j !== i))} aria-label="Remove from showcase"><Trash2 className="w-4 h-4" /></button>
            </div>
          </li>
        ))}
      </ul>

      <label className={`${btn} mt-3 h-12 w-full border-2 border-dashed border-slate-300 text-slate-600 cursor-pointer hover:border-[#CC1A22] hover:text-[#CC1A22]`}>
        <Plus className="w-4 h-4" /> Add event with your own image
        <input type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { addNew(e.target.files); e.target.value = ''; }} />
      </label>

      {suggestions.length > 0 && (
        <div className="mt-5">
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600"><Sparkles className="w-4 h-4 text-amber-500" /> Suggested from approved requests and sponsorship events</p>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {suggestions.map((s) => (
              <button key={s.key} type="button" onClick={() => addSuggestion(s)} className="relative flex-none w-28 aspect-[4/5] rounded-xl overflow-hidden text-left group" aria-label={`Add ${s.title}`}>
                <img src={getApiUrl(s.photoUrl)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white text-slate-900 grid place-items-center shadow group-hover:scale-110 transition-transform"><Plus className="w-4 h-4" /></span>
                <span className="absolute bottom-1.5 left-2 right-2 text-white text-[11.5px] font-bold leading-tight line-clamp-2">{s.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 justify-end">
        {dirty && <span className="mr-auto text-[12.5px] font-semibold text-amber-700">Unpublished changes</span>}
        <a href="/sponsor" target="_blank" rel="noreferrer" className={`${btn} border border-slate-300`}>Preview public page</a>
        <button type="button" disabled={busy || (!dirty && data.curated)} onClick={publish} className={`${btn} bg-[#CC1A22] text-white`}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Publish showcase</button>
      </div>
    </div>
  );
}
