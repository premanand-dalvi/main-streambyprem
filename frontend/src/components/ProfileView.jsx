import { useEffect, useState } from 'react';
import { LogOut, Trash2, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { apiFetch, formatShortDate, formatSubscribers } from '../lib/api.js';
import MediaCard from './MediaCard.jsx';

const TABS = [
  { id: 'history', label: 'Watch History' },
  { id: 'watchlist', label: 'My List' },
  { id: 'uploads', label: 'My Uploads' },
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'billing', label: 'Billing' },
  { id: 'settings', label: 'Edit Profile' },
];

export default function ProfileView({
  user,
  setUser,
  onLogout,
  onSelectVideo,
  onToggleWatchlist,
  setView,
}) {
  const [tab, setTab] = useState('history');
  const [uploads, setUploads] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [history, setHistory] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savedMsg, setSavedMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || user.username);
    setBio(user.bio || '');
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    Promise.all([
      apiFetch('/api/videos/mine').catch(() => []),
      apiFetch('/api/videos/watchlist').catch(() => []),
      apiFetch('/api/videos/history').catch(() => []),
      apiFetch('/api/videos/subscriptions').catch(() => []),
      apiFetch('/api/payments/history').catch(() => []),
    ])
      .then(([mine, list, hist, subs, pay]) => {
        if (!active) return;
        setUploads(mine);
        setWatchlist(list);
        setHistory(hist);
        setSubscriptions(subs);
        setReceipts(pay);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id, tab]);

  if (!user) {
    return (
      <div className="max-w-[680px] mx-auto px-5 pt-32 pb-24 text-center">
        <h1 className="font-display text-3xl text-[#f4f3ef]">Sign in to view your profile</h1>
        <button
          type="button"
          onClick={() => setView('auth')}
          className="mt-6 px-6 py-2.5 rounded-md bg-[#f4f3ef] text-[#0d0d0f] text-[14px] font-medium cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleToggleVisibility = async (video) => {
    const nextVis = video.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC';
    const updated = await apiFetch(`/api/videos/${video.id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: nextVis }),
    });
    setUploads((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
  };

  const handleDelete = async (video) => {
    await apiFetch(`/api/videos/${video.id}`, { method: 'DELETE' });
    setUploads((prev) => prev.filter((v) => v.id !== video.id));
  };

  const handleUnsubscribe = async (handle) => {
    await apiFetch(`/api/channels/${encodeURIComponent(handle)}/subscribe`, { method: 'POST' });
    setSubscriptions((prev) => prev.filter((s) => s.handle !== handle));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    const data = await apiFetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ displayName, bio }),
    });
    setUser(data.user);
    setSavedMsg('Profile updated.');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 pb-24 animate-cinema-fade-up">
      {/* Header */}
      <header className="pb-10 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center font-display text-2xl font-semibold text-[#0d0d0f] shrink-0"
            style={{ backgroundColor: user.avatarColor || '#d9a441' }}
          >
            {(user.displayName || user.username).slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold text-[#f4f3ef]">
              {user.displayName || user.username}
            </h1>
            <p className="text-[13.5px] text-[#9e9b95] mt-0.5">
              @{user.username}
              <span className="mx-2 text-[#5a5853]">·</span>
              <span className="text-[#d9a441]">{user.planName} Plan</span>
              <span className="mx-2 text-[#5a5853]">·</span>
              <span className="font-mono-num">{user.maxResolution}</span>
            </p>
            {user.bio && <p className="text-[14px] text-[#c9c6c0] mt-2 max-w-xl">{user.bio}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setView('plans')}
            className="px-4 py-2 rounded-md border border-[#d9a441]/40 text-[#d9a441] hover:bg-[#d9a441]/10 text-[13px] font-medium cursor-pointer transition-colors"
          >
            Manage Plan
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-white/[0.14] text-[#d5d2cc] hover:text-[#f4f3ef] hover:border-white/[0.28] text-[13px] font-medium cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-white/[0.08] mt-6 mb-10">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`pb-3.5 text-[13.5px] font-medium whitespace-nowrap shrink-0 border-b-2 cursor-pointer transition-colors ${
              tab === item.id
                ? 'border-[#d9a441] text-[#f4f3ef]'
                : 'border-transparent text-[#6b6862] hover:text-[#d5d2cc]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && <p className="text-[14px] text-[#9e9b95]">Loading library…</p>}

      {!loading && tab === 'history' && (
        history.length === 0 ? (
          <p className="text-[14.5px] text-[#6b6862]">
            Films you play while signed in will appear here so you can resume anytime.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {history.map((v) => (
              <MediaCard
                key={v.id}
                video={v}
                onSelect={onSelectVideo}
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </div>
        )
      )}

      {!loading && tab === 'watchlist' && (
        watchlist.length === 0 ? (
          <p className="text-[14.5px] text-[#6b6862]">
            Your list is empty. Use the bookmark icon on any title to save it for later.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {watchlist.map((v) => (
              <MediaCard
                key={v.id}
                video={v}
                onSelect={onSelectVideo}
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </div>
        )
      )}

      {!loading && tab === 'uploads' && (
        uploads.length === 0 ? (
          <div className="space-y-4">
            <p className="text-[14.5px] text-[#6b6862]">You haven&apos;t uploaded any videos yet.</p>
            <button
              type="button"
              onClick={() => setView('upload')}
              className="px-5 py-2.5 rounded-md bg-[#f4f3ef] text-[#0d0d0f] text-[13.5px] font-medium cursor-pointer"
            >
              Open Upload Studio
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {uploads.map((v) => (
              <div key={v.id} className="space-y-3">
                <MediaCard video={v} onSelect={onSelectVideo} showProgress={false} />
                <div className="flex items-center justify-between pt-2 border-t border-white/[0.08] text-[12.5px]">
                  <span className="text-[#9e9b95]">
                    {v.visibility === 'PUBLIC' ? 'Public' : 'Private'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/[0.12] text-[#d5d2cc] hover:text-[#f4f3ef] cursor-pointer"
                    >
                      {v.visibility === 'PUBLIC' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{v.visibility === 'PUBLIC' ? 'Make Private' : 'Make Public'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      className="p-1.5 rounded border border-white/[0.12] text-[#e05260] hover:bg-[#c81e2c]/12 cursor-pointer"
                      aria-label={`Delete ${v.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {!loading && tab === 'subscriptions' && (
        subscriptions.length === 0 ? (
          <p className="text-[14.5px] text-[#6b6862]">
            You haven&apos;t subscribed to any channels yet. Open a film to follow its studio or creator.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {subscriptions.map((ch) => (
              <div
                key={ch.handle}
                className="rounded-lg bg-[#141418] border border-white/[0.09] p-5 flex items-start justify-between gap-4"
              >
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#f4f3ef]">
                    {ch.displayName}
                  </h3>
                  <p className="text-[12.5px] text-[#9e9b95] mt-0.5">
                    {formatSubscribers(ch.subscribersCount)} · {ch.videoCount} titles
                  </p>
                  <p className="text-[13px] text-[#6b6862] mt-2 leading-relaxed">{ch.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUnsubscribe(ch.handle)}
                  className="text-[12px] text-[#9e9b95] hover:text-[#f4f3ef] px-3 py-1.5 rounded border border-white/[0.12] cursor-pointer shrink-0"
                >
                  Following
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {!loading && tab === 'billing' && (
        receipts.length === 0 ? (
          <p className="text-[14.5px] text-[#6b6862]">No billing receipts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-white/[0.1] text-left text-[11.5px] uppercase tracking-[0.12em] text-[#9e9b95]">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Receipt ID</th>
                  <th className="py-3 pl-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {receipts.map((r) => (
                  <tr key={r.id} className="text-[#d5d2cc]">
                    <td className="py-3.5 pr-4">{formatShortDate(r.createdAt)}</td>
                    <td className="py-3.5 px-4 text-[#f4f3ef] font-medium">{r.planName}</td>
                    <td className="py-3.5 px-4">{r.method}</td>
                    <td className="py-3.5 px-4 font-mono-num text-[12px] text-[#9e9b95]">{r.paymentId}</td>
                    <td className="py-3.5 pl-4 text-right font-mono-num text-[#f4f3ef]">₹{r.amountInr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {!loading && tab === 'settings' && (
        <form onSubmit={handleSaveProfile} className="max-w-lg space-y-5">
          <div>
            <label className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
              className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef]"
            />
          </div>
          <div>
            <label className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
              Bio
            </label>
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={300}
              className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] resize-none"
            />
          </div>
          {savedMsg && (
            <p className="text-[13px] text-[#d9a441] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{savedMsg}</span>
            </p>
          )}
          <button
            type="submit"
            className="px-6 py-2.5 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[14px] font-medium cursor-pointer transition-colors"
          >
            Save Changes
          </button>
        </form>
      )}
    </div>
  );
}
