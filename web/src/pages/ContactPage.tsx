import { useId, useState, type FormEvent } from 'react';
import { Clock, Mail, MapPin } from 'lucide-react';
import { Field, inputClass, PrimaryButton } from '../components/ui/Field';
import { usePlaceholder } from '../components/ui/Toast';

/** Central Sydney. 123 Blockchain St is a made-up address, so the pin marks the CBD. */
const MAP_CENTRE = { lat: -33.8688, lon: 151.2093 };
const MAP_SPAN = 0.012;
const MAP_SRC =
  'https://www.openstreetmap.org/export/embed.html?layer=mapnik' +
  `&bbox=${MAP_CENTRE.lon - MAP_SPAN},${MAP_CENTRE.lat - MAP_SPAN * 0.6},${MAP_CENTRE.lon + MAP_SPAN},${MAP_CENTRE.lat + MAP_SPAN * 0.6}` +
  `&marker=${MAP_CENTRE.lat},${MAP_CENTRE.lon}`;
const MAP_LINK = `https://www.openstreetmap.org/?mlat=${MAP_CENTRE.lat}&mlon=${MAP_CENTRE.lon}#map=15/${MAP_CENTRE.lat}/${MAP_CENTRE.lon}`;

const TOPICS = ['General question', 'Data or a chart looks wrong', 'Bug report', 'Feature idea', 'Partnerships', 'Press'];

function Detail({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="h-9 w-9 shrink-0 rounded-lg bg-accent/15 text-accent-fg flex items-center justify-center">{icon}</span>
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        <div className="text-muted">{children}</div>
      </div>
    </div>
  );
}

export default function ContactPage() {
  const placeholder = usePlaceholder();
  const ids = { topic: useId(), message: useId() };
  const [form, setForm] = useState({ name: '', email: '', topic: TOPICS[0], message: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    placeholder('Sending enquiries');
  };

  return (
    <div className="container mx-auto px-6 py-12 max-w-5xl">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold text-accent-fg uppercase tracking-wide">Contact us</p>
        <h1 className="mt-2 text-4xl font-extrabold">Get in touch</h1>
        <p className="mt-4 text-lg text-muted">
          Questions about the data, something that looks wrong, or an idea for a feature? Send us a note.
          We can&apos;t give investment advice.
        </p>
      </header>

      <div className="mt-10 grid lg:grid-cols-5 gap-6">
        <form onSubmit={submit} className="lg:col-span-3 bg-surface rounded-xl border shadow-sm p-6 space-y-4" aria-label="Enquiry form">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Name" autoComplete="name" value={form.name} onChange={set('name')} placeholder="Your name" />
            <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} placeholder="you@example.com" />
          </div>
          <div>
            <label htmlFor={ids.topic} className="block text-sm font-medium mb-1">Topic</label>
            <select id={ids.topic} value={form.topic} onChange={set('topic')} className={`${inputClass} cursor-pointer`}>
              {TOPICS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={ids.message} className="block text-sm font-medium mb-1">Message</label>
            <textarea id={ids.message} rows={6} maxLength={2000} value={form.message} onChange={set('message')}
              placeholder="How can we help?" className={`${inputClass} resize-y`} />
            <p className="mt-1 text-xs text-muted text-right tabular-nums">{form.message.length}/2000</p>
          </div>
          <PrimaryButton type="submit">Send enquiry</PrimaryButton>
          <p className="text-xs text-muted text-center">This form is a prototype: nothing is sent or stored.</p>
        </form>

        <aside className="lg:col-span-2 space-y-6">
          <div className="bg-surface rounded-xl border shadow-sm p-6 space-y-5">
            <Detail icon={<MapPin size={18} aria-hidden="true" />} title="Office">
              <p>123 Blockchain St<br />Sydney NSW 2000, Australia</p>
              <p className="text-xs mt-1">Placeholder address.</p>
            </Detail>
            <Detail icon={<Mail size={18} aria-hidden="true" />} title="Email">
              <p>contact@tilt.ai</p>
              <p className="text-xs mt-1">Placeholder address.</p>
            </Detail>
            <Detail icon={<Clock size={18} aria-hidden="true" />} title="Hours">
              <p>Monday to Friday, 9am to 5pm AEST</p>
            </Detail>
          </div>
          <figure className="bg-surface rounded-xl border shadow-sm overflow-hidden">
            <iframe
              title="Map of central Sydney"
              src={MAP_SRC}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-64 border-0 dark:[filter:invert(0.9)_hue-rotate(180deg)_brightness(0.95)]"
            />
            <figcaption className="px-4 py-2 text-xs text-muted flex justify-between gap-2">
              <span>Central Sydney (the address above is fictional).</span>
              <a href={MAP_LINK} target="_blank" rel="noopener noreferrer" className="text-accent-fg hover:underline shrink-0">Larger map</a>
            </figcaption>
          </figure>
        </aside>
      </div>
    </div>
  );
}
