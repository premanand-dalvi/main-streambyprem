import { useState } from 'react';
import { Film, Play, Bookmark, BookmarkCheck } from 'lucide-react';
import { formatViews, formatTimecode } from '../lib/api.js';

export default function MediaCard({ video, onSelect, onToggleWatchlist, showProgress = true }) {
  const [imgFailed, setImgFailed] = useState(false);

  const progress = video?.watchProgress;
  const pct =
    showProgress && progress && progress.durationSec > 0
      ? Math.min(100, Math.max(2, (progress.positionSec / progress.durationSec) * 100))
      : 0;

  const hasThumb = Boolean(video?.thumbnailUrl) && !imgFailed;

  return (
    <article className="group flex flex-col gap-3 min-w-0">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(video)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(video);
          }
        }}
        className="relative w-full aspect-video rounded-md overflow-hidden bg-[#16161b] border border-white/[0.08] group-hover:border-white/[0.22] transition-colors duration-300 cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#d9a441]"
      >
        {hasThumb ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1b1b22] to-[#111115] text-[#6b6862]">
            <Film className="w-7 h-7 stroke-[1.5]" />
            <span className="text-[11px] uppercase tracking-[0.14em]">No Artwork</span>
          </div>
        )}

        {/* Subtle hover vignette + centered play glyph */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors duration-300 flex items-center justify-center">
          <span className="w-12 h-12 rounded-full bg-[#0d0d0f]/80 border border-white/25 flex items-center justify-center text-[#f4f3ef] opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-300">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </div>

        {/* Duration bottom-right (minimal monospace) */}
        {video.duration && (
          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#0d0d0f]/80 text-[#f4f3ef] text-[11px] font-mono-num tracking-wide">
            {video.duration}
          </span>
        )}

        {/* Continue watching progress bar */}
        {pct > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
            <div className="h-full bg-[#c81e2c]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      {/* Unboxed editorial metadata */}
      <div className="flex items-start justify-between gap-3 px-0.5">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(video)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(video);
            }
          }}
          className="min-w-0 cursor-pointer"
        >
          <h3 className="font-display text-[17px] leading-snug font-semibold text-[#f4f3ef] group-hover:text-[#d9a441] transition-colors truncate">
            {video.title}
          </h3>
          <p className="text-[12.5px] text-[#9e9b95] mt-1 truncate">
            <span>{video.year}</span>
            <span className="mx-1.5 text-[#5a5853]">·</span>
            <span>{video.genre}</span>
            {video.maxResolution && (
              <>
                <span className="mx-1.5 text-[#5a5853]">·</span>
                <span className="font-mono-num text-[11.5px]">{video.maxResolution}</span>
              </>
            )}
          </p>
          <p className="text-[12px] text-[#6b6862] mt-0.5 truncate">
            <span>{video.channelName || video.ownerUsername}</span>
            <span className="mx-1.5 text-[#494743]">·</span>
            <span>{formatViews(video.views)}</span>
            {pct > 0 && (
              <>
                <span className="mx-1.5 text-[#494743]">·</span>
                <span className="text-[#d9a441] font-mono-num text-[11px]">
                  {formatTimecode(progress.positionSec)} watched
                </span>
              </>
            )}
          </p>
        </div>

        {onToggleWatchlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(video);
            }}
            title={video.inWatchlist ? 'Remove from My List' : 'Save to My List'}
            aria-label={video.inWatchlist ? 'Remove from My List' : 'Save to My List'}
            className={`mt-0.5 p-1.5 rounded-md transition-colors cursor-pointer shrink-0 ${
              video.inWatchlist
                ? 'text-[#d9a441] bg-[#d9a441]/10'
                : 'text-[#6b6862] hover:text-[#f4f3ef] hover:bg-white/[0.06]'
            }`}
          >
            {video.inWatchlist ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </button>
        )}
      </div>
    </article>
  );
}
