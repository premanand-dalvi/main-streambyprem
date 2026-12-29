import { useEffect, useState } from 'react';
import { MessageSquareText, Menu, X } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'upload', label: 'Upload' },
  { id: 'plans', label: 'Plans' },
  { id: 'about', label: 'About' },
];

export default function TopBar({ view, setView, user, onOpenChat }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id) => {
    setView(id);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const solid = scrolled || view !== 'home' || mobileOpen;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${
        solid
          ? 'bg-[#0d0d0f]/95 backdrop-blur-md border-b border-white/[0.08]'
          : 'bg-gradient-to-b from-[#0d0d0f]/85 via-[#0d0d0f]/35 to-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-6">
        {/* Left: Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-display text-xl sm:text-[22px] font-semibold tracking-[-0.015em] text-[#f4f3ef] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 focus:outline-none"
          aria-label="StreamVerse home"
        >
          <span>StreamVerse</span>
        </button>

        {/* Center: Primary navigation */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`relative text-[13.5px] font-medium whitespace-nowrap shrink-0 py-1 cursor-pointer transition-colors ${
                  active ? 'text-[#f4f3ef]' : 'text-[#9e9b95] hover:text-[#f4f3ef]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#d9a441]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Concierge + Account */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenChat}
            className="hidden sm:inline-flex items-center gap-1.5 text-[13px] font-medium text-[#d9a441] hover:text-[#ecc06b] px-3 py-1.5 rounded-md border border-[#d9a441]/30 hover:border-[#d9a441]/60 bg-[#d9a441]/[0.06] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>Concierge</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => go('profile')}
              className={`inline-flex items-center gap-2 text-[13px] font-medium px-3 py-1.5 rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                view === 'profile'
                  ? 'border-[#d9a441]/50 text-[#f4f3ef] bg-white/[0.06]'
                  : 'border-white/[0.12] text-[#f4f3ef] hover:border-white/[0.28] bg-white/[0.03]'
              }`}
            >
              <span
                className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-semibold text-[#0d0d0f] shrink-0"
                style={{ backgroundColor: user.avatarColor || '#d9a441' }}
              >
                {(user.displayName || user.username || 'U').slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[120px] truncate">{user.displayName || user.username}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go('auth')}
              className="text-[13px] font-medium text-[#0d0d0f] bg-[#f4f3ef] hover:bg-white px-4 py-1.5 rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-white/[0.12] text-[#f4f3ef] cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/[0.08] bg-[#0d0d0f] px-5 py-4 flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`text-left text-[15px] py-2.5 px-2 rounded-md cursor-pointer transition-colors ${
                  active ? 'text-[#d9a441] font-medium bg-white/[0.04]' : 'text-[#f4f3ef]/85 hover:bg-white/[0.03]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenChat();
            }}
            className="text-left text-[15px] py-2.5 px-2 rounded-md text-[#d9a441] font-medium flex items-center gap-2 cursor-pointer mt-1 border-t border-white/[0.08] pt-3"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Cinema Concierge</span>
          </button>
        </div>
      )}
    </header>
  );
}
