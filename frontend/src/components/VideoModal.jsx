import { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  ThumbsUp,
  ThumbsDown,
  Bookmark,
  BookmarkCheck,
  Download,
  Share2,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Volume2,
  VolumeX,
  Bell,
  BellRing,
  Check,
  Send,
  AlertCircle,
  Film,
} from 'lucide-react';
import { apiFetch, formatSubscribers, formatTimecode, formatViews } from '../lib/api.js';

const QUALITIES = ['480p', '720p', '1080p', '4K'];
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export default function VideoModal({
  video,
  relatedVideos = [],
  user,
  onClose,
  onSelectVideo,
  onVideoUpdated,
  onOpenAuth,
  onOpenPlans,
}) {
  const [activeVideo, setActiveVideo] = useState(video);
  const [quality, setQuality] = useState('720p');
  const [streamSrc, setStreamSrc] = useState('');
  const [streamError, setStreamError] = useState('');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [theaterMode, setTheaterMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');
  const [resumedFrom, setResumedFrom] = useState(0);

  const videoElRef = useRef(null);
  const lastSavedAtRef = useRef(0);
  const viewCountedRef = useRef(null);
  const resumedOnceRef = useRef(false);

  useEffect(() => {
    setActiveVideo(video);
    setStreamError('');
    setNotice('');
    setResumedFrom(0);
    resumedOnceRef.current = false;
  }, [video?.id]);

  // Refresh full enriched video metadata (like/dislike/subscribe/progress)
  useEffect(() => {
    if (!video?.id) return;
    let cancelled = false;
    apiFetch(`/api/videos/${video.id}`)
      .then((fresh) => {
        if (!cancelled) {
          setActiveVideo(fresh);
          onVideoUpdated?.(fresh);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [video?.id, user?.id]);

  // Fetch playback URL (supports signed URLs & plan gating)
  useEffect(() => {
    if (!video?.id) return;
    let cancelled = false;
    setStreamError('');
    apiFetch(`/api/videos/${video.id}/playback?quality=${encodeURIComponent(quality)}`)
      .then((data) => {
        if (!cancelled) setStreamSrc(data.url || '');
      })
      .catch((err) => {
        if (!cancelled) {
          setStreamSrc('');
          setStreamError(err.message || 'Unable to load playback stream.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [video?.id, quality, user?.plan]);

  // Count view once per opened video
  useEffect(() => {
    if (!video?.id || viewCountedRef.current === video.id) return;
    viewCountedRef.current = video.id;
    apiFetch(`/api/videos/${video.id}/view`, { method: 'POST' })
      .then((data) => {
        setActiveVideo((prev) => (prev && prev.id === video.id ? { ...prev, views: data.views } : prev));
      })
      .catch(() => {});
  }, [video?.id]);

  // Sync playback rate
  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, streamSrc]);

  const saveProgress = useCallback(
    (force = false) => {
      const el = videoElRef.current;
      if (!user || !el || !activeVideo?.id || !Number.isFinite(el.duration) || el.duration <= 0) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 8000) return;
      lastSavedAtRef.current = now;
      const payload = {
        positionSec: el.currentTime,
        durationSec: el.duration,
      };
      apiFetch(`/api/videos/${activeVideo.id}/progress`, {
        method: 'POST',
        body: JSON.stringify(payload),
      })
        .then((res) => {
          if (res?.watchProgress) {
            onVideoUpdated?.({ ...activeVideo, watchProgress: res.watchProgress });
          }
        })
        .catch(() => {});
    },
    [user, activeVideo, onVideoUpdated]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        if (e.key === 'Escape') onClose();
        return;
      }
      const el = videoElRef.current;
      if (e.key === 'Escape') {
        saveProgress(true);
        onClose();
      } else if (e.key === ' ' && el) {
        e.preventDefault();
        if (el.paused) el.play().catch(() => {});
        else el.pause();
      } else if ((e.key === 'm' || e.key === 'M') && el) {
        el.muted = !el.muted;
        setMuted(el.muted);
      } else if ((e.key === 'f' || e.key === 'F') && el) {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else el.requestFullscreen?.().catch(() => {});
      } else if (e.key === 'ArrowRight' && el) {
        el.currentTime = Math.min(el.duration || el.currentTime + 10, el.currentTime + 10);
      } else if (e.key === 'ArrowLeft' && el) {
        el.currentTime = Math.max(0, el.currentTime - 10);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saveProgress]);

  const handleClose = () => {
    saveProgress(true);
    onClose();
  };

  const handleLoadedMetadata = () => {
    const el = videoElRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    const saved = activeVideo?.watchProgress;
    if (
      !resumedOnceRef.current &&
      saved &&
      saved.positionSec > 5 &&
      Number.isFinite(el.duration) &&
      saved.positionSec < el.duration - 10
    ) {
      resumedOnceRef.current = true;
      el.currentTime = saved.positionSec;
      setResumedFrom(saved.positionSec);
    }
  };

  const handlePiP = async () => {
    const el = videoElRef.current;
    if (!el || !document.pictureInPictureEnabled) {
      setNotice('Picture-in-Picture is not supported in this browser.');
      return;
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await el.requestPictureInPicture();
    } catch {
      setNotice('Unable to enter Picture-in-Picture right now.');
    }
  };

  const handleLike = async () => {
    if (!user) return onOpenAuth?.();
    try {
      const updated = await apiFetch(`/api/videos/${activeVideo.id}/like`, { method: 'POST' });
      setActiveVideo(updated);
      onVideoUpdated?.(updated);
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleDislike = async () => {
    if (!user) return onOpenAuth?.();
    try {
      const updated = await apiFetch(`/api/videos/${activeVideo.id}/dislike`, { method: 'POST' });
      setActiveVideo(updated);
      onVideoUpdated?.(updated);
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleWatchlist = async () => {
    if (!user) return onOpenAuth?.();
    try {
      const updated = await apiFetch(`/api/videos/${activeVideo.id}/watchlist`, { method: 'POST' });
      setActiveVideo(updated);
      onVideoUpdated?.(updated);
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleSubscribe = async () => {
    if (!user) return onOpenAuth?.();
    try {
      const handle = encodeURIComponent(activeVideo.ownerUsername);
      const res = await apiFetch(`/api/channels/${handle}/subscribe`, { method: 'POST' });
      const updated = {
        ...activeVideo,
        subscribedToChannel: res.subscribed,
        channelSubscribers: res.subscribersCount,
      };
      setActiveVideo(updated);
      onVideoUpdated?.(updated);
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleDownload = async () => {
    try {
      if (activeVideo.videoUrl?.startsWith('http')) {
        const res = await apiFetch(
          `/api/videos/download/${activeVideo.id}?quality=${encodeURIComponent(quality)}`
        );
        if (res?.downloadUrl) {
          const a = document.createElement('a');
          a.href = res.downloadUrl;
          a.download = `${activeVideo.title}.mp4`;
          a.rel = 'noopener';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      } else {
        setNotice(`Opening ${quality} download…`);
        const link = document.createElement('a');
        link.href = `/api/videos/download/${activeVideo.id}?quality=${encodeURIComponent(quality)}`;
        link.download = `${activeVideo.title}.mp4`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice('Copy link from your browser address bar.');
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!user) return onOpenAuth?.();
    const text = commentText.trim();
    if (!text) return;
    setCommentBusy(true);
    try {
      const updated = await apiFetch(`/api/videos/${activeVideo.id}/comment`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setActiveVideo(updated);
      onVideoUpdated?.(updated);
      setCommentText('');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setCommentBusy(false);
    }
  };

  if (!activeVideo) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm overflow-y-auto animate-cinema-fade-in"
      onClick={handleClose}
    >
      <div
        className={`mx-auto my-6 sm:my-10 px-4 sm:px-6 ${theaterMode ? 'max-w-[1440px]' : 'max-w-[1220px]'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#111115] border border-white/[0.1] rounded-xl overflow-hidden shadow-2xl">
          {/* Top Bar */}
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3">
              <h2 className="font-display text-lg font-semibold text-[#f4f3ef] truncate">
                {activeVideo.title}
              </h2>
              <span className="hidden sm:inline text-[12px] text-[#6b6862] font-mono-num shrink-0">
                {activeVideo.year} · {activeVideo.maturity}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTheaterMode((prev) => !prev)}
                title={theaterMode ? 'Standard view' : 'Theater mode'}
                className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[#9e9b95] hover:text-[#f4f3ef] px-2.5 py-1.5 rounded-md border border-white/[0.1] hover:border-white/[0.24] cursor-pointer transition-colors"
              >
                {theaterMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{theaterMode ? 'Standard' : 'Theater'}</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close player"
                className="w-8 h-8 rounded-md text-[#9e9b95] hover:text-[#f4f3ef] hover:bg-white/[0.08] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className={`grid ${theaterMode ? 'grid-cols-1' : 'lg:grid-cols-12'}`}>
            {/* Main Player + Info */}
            <div className={theaterMode ? 'col-span-1' : 'lg:col-span-8 border-r border-white/[0.08]'}>
              {/* Video Frame */}
              <div className="relative w-full aspect-video bg-black">
                {streamError ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-4 px-6 text-center bg-[#0d0d0f]">
                    <AlertCircle className="w-8 h-8 text-[#d9a441]" />
                    <p className="text-[15px] text-[#f4f3ef] max-w-md">{streamError}</p>
                    <div className="flex flex-wrap gap-2.5 justify-center">
                      <button
                        type="button"
                        onClick={() => setQuality('720p')}
                        className="px-4 py-2 rounded-md border border-white/[0.16] text-[13px] text-[#f4f3ef] cursor-pointer"
                      >
                        Switch to 720p
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          onOpenPlans?.();
                        }}
                        className="px-4 py-2 rounded-md bg-[#d9a441] text-[#0d0d0f] text-[13px] font-medium cursor-pointer"
                      >
                        Upgrade Plan
                      </button>
                    </div>
                  </div>
                ) : (
                  <video
                    key={streamSrc}
                    ref={videoElRef}
                    src={streamSrc || undefined}
                    poster={activeVideo.thumbnailUrl || undefined}
                    controls
                    playsInline
                    muted={muted}
                    onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
                    onLoadedMetadata={handleLoadedMetadata}
                    onTimeUpdate={() => saveProgress(false)}
                    onPause={() => saveProgress(true)}
                    onEnded={() => saveProgress(true)}
                    className="w-full h-full object-contain bg-black"
                  />
                )}
              </div>

              {/* Player Utility Bar */}
              <div className="px-5 py-3 border-b border-white/[0.08] bg-[#0e0e12] flex flex-wrap items-center justify-between gap-3">
                {/* Quality selector */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] uppercase tracking-[0.12em] text-[#6b6862] mr-1">Quality</span>
                  {QUALITIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuality(q)}
                      className={`px-2.5 py-1 rounded text-[11.5px] font-mono-num cursor-pointer transition-colors ${
                        quality === q
                          ? 'bg-[#d9a441] text-[#0d0d0f] font-medium'
                          : 'text-[#9e9b95] hover:text-[#f4f3ef] bg-white/[0.04]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Speed, Mute, PiP */}
                <div className="flex items-center gap-2">
                  <label className="text-[11px] uppercase tracking-[0.12em] text-[#6b6862]">
                    Speed
                    <select
                      value={playbackRate}
                      onChange={(e) => setPlaybackRate(Number(e.target.value))}
                      className="ml-1.5 bg-[#18181e] border border-white/[0.1] rounded px-2 py-1 text-[11.5px] font-mono-num text-[#f4f3ef] focus:outline-none"
                    >
                      {SPEEDS.map((s) => (
                        <option key={s} value={s}>{s}x</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !muted;
                      setMuted(next);
                      if (videoElRef.current) videoElRef.current.muted = next;
                    }}
                    title={muted ? 'Unmute (M)' : 'Mute (M)'}
                    className="p-1.5 rounded text-[#9e9b95] hover:text-[#f4f3ef] hover:bg-white/[0.06] cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={handlePiP}
                    title="Picture-in-Picture"
                    className="p-1.5 rounded text-[#9e9b95] hover:text-[#f4f3ef] hover:bg-white/[0.06] cursor-pointer"
                  >
                    <PictureInPicture2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {resumedFrom > 5 && (
                <div className="px-5 py-2 bg-[#d9a441]/[0.08] border-b border-[#d9a441]/20 text-[12px] text-[#e8c67d] flex items-center justify-between">
                  <span>Resumed playback from {formatTimecode(resumedFrom)}.</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (videoElRef.current) videoElRef.current.currentTime = 0;
                      setResumedFrom(0);
                    }}
                    className="underline cursor-pointer"
                  >
                    Restart from beginning
                  </button>
                </div>
              )}

              {notice && (
                <div className="px-5 py-2.5 bg-[#1b1b22] border-b border-white/[0.08] text-[12.5px] text-[#f4f3ef] flex items-center justify-between gap-3">
                  <span>{notice}</span>
                  <button type="button" onClick={() => setNotice('')} className="text-[#9e9b95] hover:text-[#f4f3ef] cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Title, Channel, Actions & Synopsis */}
              <div className="p-6 space-y-6">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f4f3ef]">
                    {activeVideo.title}
                  </h1>
                  <p className="text-[13px] text-[#9e9b95] mt-2">
                    <span>{formatViews(activeVideo.views)}</span>
                    <span className="mx-2 text-[#5a5853]">·</span>
                    <span>{activeVideo.genre}</span>
                    <span className="mx-2 text-[#5a5853]">·</span>
                    <span className="font-mono-num">{activeVideo.duration}</span>
                    {activeVideo.director && (
                      <>
                        <span className="mx-2 text-[#5a5853]">·</span>
                        <span>Directed by {activeVideo.director}</span>
                      </>
                    )}
                  </p>
                </div>

                {/* Channel Row + Action Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#1e1e26] border border-white/[0.12] flex items-center justify-center font-display text-[15px] text-[#d9a441]">
                      {(activeVideo.channelName || activeVideo.ownerUsername || 'C').slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-[14px] font-medium text-[#f4f3ef]">
                        {activeVideo.channelName || activeVideo.ownerUsername}
                      </p>
                      <p className="text-[12px] text-[#6b6862]">
                        {formatSubscribers(activeVideo.channelSubscribers || 0)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSubscribe}
                      className={`ml-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-medium cursor-pointer transition-colors ${
                        activeVideo.subscribedToChannel
                          ? 'bg-white/[0.08] text-[#f4f3ef] border border-white/[0.18]'
                          : 'bg-[#f4f3ef] hover:bg-white text-[#0d0d0f]'
                      }`}
                    >
                      {activeVideo.subscribedToChannel ? (
                        <>
                          <BellRing className="w-3.5 h-3.5 text-[#d9a441]" />
                          <span>Subscribed</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3.5 h-3.5" />
                          <span>Subscribe</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Like / Dislike / Watchlist / Download / Share */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-md border border-white/[0.12] overflow-hidden bg-white/[0.03]">
                      <button
                        type="button"
                        onClick={handleLike}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] cursor-pointer transition-colors ${
                          activeVideo.likedByMe ? 'text-[#d9a441] bg-[#d9a441]/12' : 'text-[#d5d2cc] hover:bg-white/[0.05]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span className="font-mono-num">{activeVideo.likes}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDislike}
                        aria-label="Dislike"
                        className={`px-2.5 py-1.5 border-l border-white/[0.1] cursor-pointer transition-colors ${
                          activeVideo.dislikedByMe ? 'text-[#e05260] bg-[#c81e2c]/12' : 'text-[#9e9b95] hover:bg-white/[0.05]'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleWatchlist}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[12.5px] cursor-pointer transition-colors ${
                        activeVideo.inWatchlist
                          ? 'border-[#d9a441]/50 text-[#d9a441] bg-[#d9a441]/10'
                          : 'border-white/[0.12] text-[#d5d2cc] hover:bg-white/[0.05]'
                      }`}
                    >
                      {activeVideo.inWatchlist ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      <span>{activeVideo.inWatchlist ? 'Saved' : 'My List'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownload}
                      title="Download"
                      className="p-2 rounded-md border border-white/[0.12] text-[#d5d2cc] hover:bg-white/[0.05] cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleShare}
                      title="Copy link"
                      className="p-2 rounded-md border border-white/[0.12] text-[#d5d2cc] hover:bg-white/[0.05] cursor-pointer transition-colors"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-[#d9a441]" /> : <Share2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <p className="text-[14.5px] leading-relaxed text-[#c9c6c0]">
                  {activeVideo.description || 'No synopsis provided.'}
                </p>

                <p className="text-[11.5px] text-[#6b6862]">
                  Shortcuts: <span className="font-mono-num text-[#9e9b95]">Space</span> play/pause ·{' '}
                  <span className="font-mono-num text-[#9e9b95]">F</span> fullscreen ·{' '}
                  <span className="font-mono-num text-[#9e9b95]">M</span> mute ·{' '}
                  <span className="font-mono-num text-[#9e9b95]">← / →</span> seek 10s
                </p>

                {/* Comments */}
                <section className="pt-5 border-t border-white/[0.08]">
                  <h3 className="font-display text-lg font-semibold text-[#f4f3ef] mb-4">
                    Viewer Notes ({activeVideo.comments?.length || 0})
                  </h3>

                  <form onSubmit={handleComment} className="flex gap-2.5 mb-6">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      maxLength={500}
                      placeholder={user ? 'Share a thoughtful note about this film…' : 'Sign in to add a comment'}
                      className="flex-1 rounded-md bg-[#18181e] border border-white/[0.1] focus:border-[#d9a441]/60 focus:outline-none px-4 py-2.5 text-[13.5px] text-[#f4f3ef] placeholder:text-[#6b6862]"
                    />
                    <button
                      type="submit"
                      disabled={commentBusy}
                      className="px-4 py-2.5 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Post</span>
                    </button>
                  </form>

                  <div className="space-y-4">
                    {(activeVideo.comments || []).length === 0 ? (
                      <p className="text-[13.5px] text-[#6b6862]">No notes yet. Be the first to share a perspective.</p>
                    ) : (
                      (activeVideo.comments || []).map((c) => (
                        <div key={c.id} className="border-b border-white/[0.06] pb-3.5">
                          <p className="text-[13px] font-medium text-[#d9a441]">{c.username}</p>
                          <p className="text-[14px] text-[#d5d2cc] mt-1 leading-relaxed">{c.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>

            {/* Up Next Sidebar */}
            <aside className={theaterMode ? 'p-6 border-t border-white/[0.08]' : 'lg:col-span-4 p-5'}>
              <h3 className="text-[12px] uppercase tracking-[0.16em] text-[#9e9b95] mb-4">
                Up Next
              </h3>
              <div className={theaterMode ? 'grid sm:grid-cols-2 lg:grid-cols-3 gap-4' : 'space-y-3.5'}>
                {relatedVideos
                  .filter((item) => item.id !== activeVideo.id)
                  .slice(0, 6)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        saveProgress(true);
                        onSelectVideo(item);
                      }}
                      className="w-full text-left flex gap-3 group cursor-pointer rounded-md p-1.5 hover:bg-white/[0.04] transition-colors"
                    >
                      <div className="w-28 aspect-video rounded overflow-hidden bg-[#18181f] border border-white/[0.08] shrink-0 flex items-center justify-center">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <Film className="w-4 h-4 text-[#6b6862]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 py-0.5">
                        <p className="font-display text-[14.5px] font-medium text-[#f4f3ef] group-hover:text-[#d9a441] truncate transition-colors">
                          {item.title}
                        </p>
                        <p className="text-[12px] text-[#9e9b95] mt-0.5 truncate">
                          {item.genre} · {item.duration}
                        </p>
                        <p className="text-[11.5px] text-[#6b6862] mt-0.5 truncate">
                          {formatViews(item.views)}
                        </p>
                      </div>
                    </button>
                  ))}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
