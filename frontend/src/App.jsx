import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Bookmark,
  BookmarkCheck,
  Search,
  MessageSquareText,
  ArrowRight,
  Film,
} from 'lucide-react';
import { apiFetch, formatViews } from './lib/api.js';
import TopBar from './components/TopBar.jsx';
import MediaCard from './components/MediaCard.jsx';
import VideoModal from './components/VideoModal.jsx';
import ConciergeChat from './components/ConciergeChat.jsx';
import PlansView from './components/PlansView.jsx';
import PaymentModal from './components/PaymentModal.jsx';
import UploadView from './components/UploadView.jsx';
import ProfileView from './components/ProfileView.jsx';
import AuthView from './components/AuthView.jsx';
import AboutView from './components/AboutView.jsx';

export default function App() {
  const [view, setView] = useState('home');
  const [user, setUser] = useState(null);
  const [videos, setVideos] = useState([]);
  const [history, setHistory] = useState([]);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);

  // Catalog filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [sortBy, setSortBy] = useState('newest');

  const fetchVideos = useCallback(async () => {
    try {
      const data = await apiFetch('/api/videos');
      setVideos(Array.isArray(data) ? data : []);
    } catch {
      setVideos([]);
    }
  }, []);

  const fetchHistory = useCallback(async (signedIn) => {
    if (!signedIn) {
      setHistory([]);
      return;
    }
    try {
      const data = await apiFetch('/api/videos/history');
      setHistory(Array.isArray(data) ? data : []);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    fetchVideos();
    apiFetch('/api/payments/config')
      .then((cfg) => setPaymentConfig(cfg))
      .catch(() => {});
  }, [fetchVideos]);

  useEffect(() => {
    fetchHistory(Boolean(user));
  }, [user?.id, fetchHistory]);

  const handleVideoUpdated = useCallback((updated) => {
    if (!updated?.id) return;
    setVideos((prev) => prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
    setHistory((prev) => {
      const exists = prev.some((v) => v.id === updated.id);
      if (exists) return prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v));
      if (updated.watchProgress && updated.watchProgress.positionSec > 0) {
        return [updated, ...prev];
      }
      return prev;
    });
  }, []);

  const handleToggleWatchlist = async (video) => {
    if (!user) {
      setView('auth');
      return;
    }
    try {
      const updated = await apiFetch(`/api/videos/${video.id}/watchlist`, { method: 'POST' });
      handleVideoUpdated(updated);
      if (selectedVideo?.id === updated.id) setSelectedVideo(updated);
    } catch {
      // silent
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setHistory([]);
    fetchVideos();
    setView('home');
  };

  const handleChoosePlan = (plan) => {
    if (!user) {
      setView('auth');
      return;
    }
    setCheckoutPlan(plan);
  };

  const heroVideo = useMemo(() => {
    return videos.find((v) => v.featured) || videos[0] || null;
  }, [videos]);

  const genres = useMemo(() => {
    const set = new Set(['All']);
    for (const v of videos) {
      if (v.genre) set.add(v.genre);
    }
    return Array.from(set);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    let list = [...videos];
    if (selectedGenre !== 'All') {
      list = list.filter((v) => v.genre === selectedGenre);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((v) =>
        `${v.title} ${v.description} ${v.genre} ${v.director || ''} ${v.channelName || v.ownerUsername}`
          .toLowerCase()
          .includes(q)
      );
    }
    if (sortBy === 'views') list.sort((a, b) => b.views - a.views);
    else if (sortBy === 'likes') list.sort((a, b) => b.likes - a.likes);
    else list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }, [videos, selectedGenre, searchQuery, sortBy]);

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-[#f4f3ef] flex flex-col">
      <TopBar
        view={view}
        setView={setView}
        user={user}
        onOpenChat={() => setChatOpen(true)}
      />

      <main className="flex-1">
        {view === 'home' && (
          <div className="animate-cinema-fade-in">
            {/* Commanding Widescreen Editorial Hero */}
            {heroVideo ? (
              <section className="relative w-full min-h-[78vh] max-h-[820px] flex items-end overflow-hidden bg-[#0a0a0c]">
                <img
                  src={heroVideo.backdropUrl || heroVideo.thumbnailUrl}
                  alt={heroVideo.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                {/* Atmospheric dark scrims for crisp serif readability */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#0d0d0f] via-[#0d0d0f]/72 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/25 to-[#0d0d0f]/45" />

                <div className="relative z-10 max-w-[1440px] w-full mx-auto px-5 sm:px-8 lg:px-12 pb-16 sm:pb-20 pt-32">
                  <div className="max-w-xl animate-cinema-fade-up">
                    <p className="text-[12px] uppercase tracking-[0.2em] text-[#d9a441] font-medium mb-4">
                      Featured Presentation
                    </p>
                    <h1 className="font-display text-5xl sm:text-6xl lg:text-[66px] font-semibold leading-[1.06] tracking-[-0.02em] text-[#f4f3ef]">
                      {heroVideo.title}
                    </h1>
                    <p className="text-[13.5px] text-[#c9c6c0] mt-4 font-medium">
                      <span>{heroVideo.year}</span>
                      <span className="mx-2 text-[#6b6862]">·</span>
                      <span>{heroVideo.genre}</span>
                      <span className="mx-2 text-[#6b6862]">·</span>
                      <span className="font-mono-num">{heroVideo.duration}</span>
                      <span className="mx-2 text-[#6b6862]">·</span>
                      <span className="font-mono-num">{heroVideo.maxResolution}</span>
                      <span className="mx-2 text-[#6b6862]">·</span>
                      <span>{heroVideo.maturity}</span>
                    </p>
                    <p className="text-[15.5px] leading-relaxed text-[#d5d2cc] mt-5 max-w-[540px]">
                      {heroVideo.description}
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(heroVideo)}
                        className="inline-flex items-center gap-2.5 px-7 py-3 rounded-md bg-[#c81e2c] hover:bg-[#dc2636] text-[#f4f3ef] text-[14.5px] font-medium cursor-pointer transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Watch Film</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleWatchlist(heroVideo)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-white/[0.22] hover:border-white/[0.45] bg-[#0d0d0f]/55 backdrop-blur-sm text-[#f4f3ef] text-[14.5px] font-medium cursor-pointer transition-colors"
                      >
                        {heroVideo.inWatchlist ? (
                          <>
                            <BookmarkCheck className="w-4 h-4 text-[#d9a441]" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-4 h-4" />
                            <span>My List</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-36 pb-20 text-center">
                <Film className="w-10 h-10 text-[#6b6862] mx-auto mb-4" />
                <h1 className="font-display text-4xl text-[#f4f3ef]">StreamVerse Cinema</h1>
                <p className="text-[#9e9b95] mt-3">No films available yet.</p>
              </section>
            )}

            {/* Continue Watching (signed-in members with progress) */}
            {history.length > 0 && (
              <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-14">
                <div className="flex items-baseline justify-between gap-4 mb-6">
                  <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#f4f3ef]">
                    Continue Watching
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView('profile')}
                    className="text-[13px] text-[#9e9b95] hover:text-[#d9a441] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>History</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {history.slice(0, 4).map((v) => (
                    <MediaCard
                      key={v.id}
                      video={v}
                      onSelect={setSelectedVideo}
                      onToggleWatchlist={handleToggleWatchlist}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Curated Open Cinema Shelf */}
            <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-16 pb-20">
              <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-white/[0.08] mb-8">
                <div>
                  <h2 className="font-display text-2xl sm:text-[30px] font-semibold text-[#f4f3ef]">
                    The Open Cinema Collection
                  </h2>
                  <p className="text-[14px] text-[#9e9b95] mt-1">
                    Full-length independent open-license films — no trailers or filler clips.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('catalog')}
                  className="text-[13px] text-[#d9a441] hover:text-[#ecc06b] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <span>Browse all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
                {videos.map((v) => (
                  <MediaCard
                    key={v.id}
                    video={v}
                    onSelect={setSelectedVideo}
                    onToggleWatchlist={handleToggleWatchlist}
                  />
                ))}
              </div>
            </section>

            {/* Quiet Editorial Invitation */}
            <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-24">
              <div className="border-t border-white/[0.08] pt-16 grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-7">
                  <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-3">
                    For Filmmakers & Creators
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f4f3ef] leading-tight">
                    Share your own film with custom theatrical artwork.
                  </h2>
                  <p className="text-[15px] text-[#9e9b95] mt-4 max-w-xl leading-relaxed">
                    Upload original videos directly from your device, attach your own 16:9 cover thumbnail, manage public or private visibility, and build a lasting subscriber base.
                  </p>
                </div>
                <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setView('upload')}
                    className="px-6 py-3 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[14px] font-medium cursor-pointer transition-colors"
                  >
                    Open Upload Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[#d9a441]/40 text-[#d9a441] hover:bg-[#d9a441]/10 text-[14px] font-medium cursor-pointer transition-colors"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Ask Concierge</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {view === 'catalog' && (
          <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 pb-24 animate-cinema-fade-up">
            <header className="pb-8 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-3">
                  Library
                </p>
                <h1 className="font-display text-4xl font-semibold text-[#f4f3ef]">
                  Full Catalog
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6b6862] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, director, genre…"
                    className="w-64 sm:w-72 rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none pl-10 pr-4 py-2 text-[13.5px] text-[#f4f3ef] placeholder:text-[#6b6862]"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-3.5 py-2 text-[13.5px] text-[#f4f3ef]"
                >
                  <option value="newest">Recently Added</option>
                  <option value="views">Most Viewed</option>
                  <option value="likes">Most Liked</option>
                </select>
              </div>
            </header>

            <div className="flex flex-wrap gap-2 py-6">
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGenre(g)}
                  className={`px-3.5 py-1.5 rounded-md text-[13px] border cursor-pointer transition-colors ${
                    selectedGenre === g
                      ? 'bg-[#f4f3ef] text-[#0d0d0f] border-[#f4f3ef] font-medium'
                      : 'bg-transparent text-[#9e9b95] border-white/[0.12] hover:border-white/[0.28] hover:text-[#f4f3ef]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            {filteredVideos.length === 0 ? (
              <div className="py-20 text-center text-[#6b6862]">
                <p className="text-[15px]">No titles match your current search or filter.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10 pt-2">
                {filteredVideos.map((v) => (
                  <MediaCard
                    key={v.id}
                    video={v}
                    onSelect={setSelectedVideo}
                    onToggleWatchlist={handleToggleWatchlist}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'upload' && (
          <UploadView
            user={user}
            setView={setView}
            onUploaded={(created) => {
              if (created.visibility === 'PUBLIC') {
                setVideos((prev) => [created, ...prev]);
              }
            }}
          />
        )}

        {view === 'plans' && (
          <PlansView
            plans={paymentConfig?.plans || []}
            user={user}
            onChoosePlan={handleChoosePlan}
          />
        )}

        {view === 'about' && <AboutView setView={setView} />}

        {view === 'auth' && (
          <AuthView
            onAuthSuccess={(signedInUser) => {
              setUser(signedInUser);
              fetchVideos();
              setView('home');
            }}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            user={user}
            setUser={setUser}
            onLogout={handleLogout}
            onSelectVideo={setSelectedVideo}
            onToggleWatchlist={handleToggleWatchlist}
            setView={setView}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      {view !== 'auth' && (
        <footer className="border-t border-white/[0.08] bg-[#0a0a0c]">
          <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-10 flex flex-wrap items-center justify-between gap-6 text-[13px] text-[#6b6862]">
            <div className="flex items-center gap-4">
              <span className="font-display text-[17px] text-[#f4f3ef]">StreamVerse</span>
              <span>© {new Date().getFullYear()}</span>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <button type="button" onClick={() => setView('catalog')} className="hover:text-[#f4f3ef] cursor-pointer">
                Catalog
              </button>
              <button type="button" onClick={() => setView('upload')} className="hover:text-[#f4f3ef] cursor-pointer">
                Upload
              </button>
              <button type="button" onClick={() => setView('plans')} className="hover:text-[#f4f3ef] cursor-pointer">
                Plans
              </button>
              <button type="button" onClick={() => setView('about')} className="hover:text-[#f4f3ef] cursor-pointer">
                About
              </button>
              <button type="button" onClick={() => setChatOpen(true)} className="text-[#d9a441] hover:text-[#ecc06b] cursor-pointer">
                Cinema Concierge
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Subtle Floating Concierge Trigger (when drawer closed) */}
      {!chatOpen && !selectedVideo && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Open Cinema Concierge"
          className="fixed bottom-6 right-6 z-40 sm:hidden w-12 h-12 rounded-full bg-[#d9a441] text-[#0d0d0f] shadow-xl flex items-center justify-center cursor-pointer"
        >
          <MessageSquareText className="w-5 h-5" />
        </button>
      )}

      {/* Video Player Theater Modal */}
      {selectedVideo && (
        <VideoModal
          video={selectedVideo}
          relatedVideos={videos}
          user={user}
          onClose={() => setSelectedVideo(null)}
          onSelectVideo={(next) => setSelectedVideo(next)}
          onVideoUpdated={handleVideoUpdated}
          onOpenAuth={() => {
            setSelectedVideo(null);
            setView('auth');
          }}
          onOpenPlans={() => {
            setSelectedVideo(null);
            setView('plans');
          }}
        />
      )}

      {/* Payment Modal */}
      {checkoutPlan && (
        <PaymentModal
          plan={checkoutPlan}
          user={user}
          config={paymentConfig}
          onClose={() => setCheckoutPlan(null)}
          onSuccess={(updatedUser) => setUser(updatedUser)}
        />
      )}

      {/* AI Cinema Concierge Slide-Over Drawer */}
      <ConciergeChat open={chatOpen} onClose={() => setChatOpen(false)} />
    </div>
  );
}
