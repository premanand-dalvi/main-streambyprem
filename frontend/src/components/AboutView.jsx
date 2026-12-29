import { Film, MonitorPlay, Upload, ShieldCheck } from 'lucide-react';

const PILLARS = [
  {
    icon: Film,
    title: 'Authentic Open Cinema',
    body: 'Every featured film in the StreamVerse collection is a genuine, full-length open-license release — selected for craft, storytelling, and picture quality rather than filler clips.',
  },
  {
    icon: MonitorPlay,
    title: 'Built for Focused Viewing',
    body: 'Theater mode, picture-in-picture playback, adjustable speed, keyboard shortcuts, and automatic resume keep long viewing sessions effortless across desktop, tablet, and mobile.',
  },
  {
    icon: Upload,
    title: 'Publish Your Own Work',
    body: 'Independent filmmakers can upload high-definition videos directly alongside custom artwork from their device, toggle public or private access, and build a subscriber following.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent Membership',
    body: 'Browse and stream open titles at no cost, or upgrade monthly whenever you need Full HD, 4K Ultra HD, multi-screen viewing, downloads, and larger studio upload limits.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Can I watch without a paid membership?',
    a: 'Yes. Free accounts and guests can watch the full open-license catalog up to 720p. Paid plans unlock 1080p Full HD, 4K Ultra HD, multiple simultaneous screens, downloads, and larger upload limits.',
  },
  {
    q: 'How do I add my own thumbnail image when uploading?',
    a: 'Open the Upload studio, select your video file, and choose any JPG, PNG, or WebP cover image directly from your device. You will see a live widescreen preview before publishing.',
  },
  {
    q: 'Does StreamVerse remember where I paused?',
    a: 'When signed in, your playback position is saved automatically as you watch. Return to any film later or open the History tab in your Profile to resume where you left off.',
  },
  {
    q: 'Can I cancel or change my plan later?',
    a: 'Yes. Memberships are billed monthly with no long-term lock-in. You can switch tiers anytime from the Plans page and view receipts inside your Profile.',
  },
];

export default function AboutView({ setView }) {
  return (
    <div className="max-w-[1160px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 pb-24 animate-cinema-fade-up">
      {/* Editorial Intro */}
      <header className="max-w-2xl pb-14 border-b border-white/[0.08]">
        <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-4">
          About StreamVerse
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.12] tracking-[-0.02em] text-[#f4f3ef]">
          A quieter home for curated film and independent video.
        </h1>
        <p className="text-[16px] leading-relaxed text-[#9e9b95] mt-6">
          StreamVerse brings the poise of a repertory cinema together with the openness of a creator platform. Discover authentic short features, follow the studios and directors behind them, and share your own films without clutter.
        </p>
      </header>

      {/* Four Pillars */}
      <section className="py-16 grid sm:grid-cols-2 gap-x-12 gap-y-12 border-b border-white/[0.08]">
        {PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="flex flex-col gap-3">
              <span className="w-10 h-10 rounded-md border border-white/[0.1] bg-[#141418] flex items-center justify-center text-[#d9a441]">
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <h2 className="font-display text-[22px] font-semibold text-[#f4f3ef] mt-1">
                {item.title}
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[#9e9b95]">
                {item.body}
              </p>
            </div>
          );
        })}
      </section>

      {/* FAQ */}
      <section className="py-16 max-w-3xl">
        <h2 className="font-display text-3xl font-semibold text-[#f4f3ef] mb-10">
          Frequently asked questions
        </h2>
        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {FAQ_ITEMS.map((item) => (
            <div key={item.q} className="py-6">
              <h3 className="text-[16px] font-medium text-[#f4f3ef]">{item.q}</h3>
              <p className="text-[14.5px] leading-relaxed text-[#9e9b95] mt-2">{item.a}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="px-6 py-3 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[14px] font-medium cursor-pointer transition-colors"
          >
            Browse Catalog
          </button>
          <button
            type="button"
            onClick={() => setView('plans')}
            className="px-6 py-3 rounded-md border border-white/[0.16] hover:border-white/[0.34] text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
          >
            View Membership Plans
          </button>
        </div>
      </section>
    </div>
  );
}
