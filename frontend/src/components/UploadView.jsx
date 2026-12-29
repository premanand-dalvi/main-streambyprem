import { useEffect, useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Film, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { uploadWithProgress } from '../lib/api.js';

const GENRES = ['Sci-Fi', 'Drama', 'Fantasy', 'Animation', 'Documentary', 'Thriller', 'Comedy', 'Independent'];
const MATURITY_RATINGS = ['U', 'U/A 13+', 'U/A 16+', 'A'];

export default function UploadView({ user, onUploaded, setView }) {
  const [file, setFile] = useState(null);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbPreview, setThumbPreview] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [formatType, setFormatType] = useState('NETFLIX');
  const [genre, setGenre] = useState('Drama');
  const [maturity, setMaturity] = useState('U');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [duration, setDuration] = useState('');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const videoInputRef = useRef(null);
  const thumbInputRef = useRef(null);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbPreview('');
      return;
    }
    const url = URL.createObjectURL(thumbnailFile);
    setThumbPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);

  if (!user) {
    return (
      <div className="max-w-[760px] mx-auto px-5 sm:px-8 pt-32 pb-24 text-center animate-cinema-fade-up">
        <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-4">
          Creator Studio
        </p>
        <h1 className="font-display text-4xl font-semibold text-[#f4f3ef]">
          Sign in to publish your film
        </h1>
        <p className="text-[15px] text-[#9e9b95] mt-4 max-w-md mx-auto leading-relaxed">
          Upload original videos alongside custom cover artwork from your device, choose public or private visibility, and grow your channel.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => setView('auth')}
            className="px-6 py-2.5 rounded-md bg-[#f4f3ef] hover:bg-white text-[#0d0d0f] text-[14px] font-medium cursor-pointer transition-colors"
          >
            Sign In or Create Account
          </button>
          <button
            type="button"
            onClick={() => setView('plans')}
            className="px-6 py-2.5 rounded-md border border-white/[0.16] hover:border-white/[0.3] text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
          >
            View Upload Limits
          </button>
        </div>
      </div>
    );
  }

  const maxUploadMb = user.maxUploadMb || 200;

  const handleVideoPick = (selected) => {
    if (!selected) return;
    setError('');
    setSuccess('');
    const sizeMb = selected.size / (1024 * 1024);
    if (sizeMb > maxUploadMb) {
      setError(`This file is ${sizeMb.toFixed(1)} MB. Your ${user.planName} plan supports up to ${maxUploadMb} MB per upload.`);
      return;
    }
    setFile(selected);
    if (!title.trim()) {
      const cleaned = selected.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleaned.slice(0, 80));
    }
  };

  const handleThumbPick = (selected) => {
    if (!selected) return;
    setError('');
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const extOk = /\.(jpe?g|png|webp)$/i.test(selected.name || '');
    if (!allowed.includes(selected.type) && !extOk) {
      setError('Thumbnail must be a JPG, PNG, or WebP image.');
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError('Thumbnail image must be 10 MB or smaller.');
      return;
    }
    setThumbnailFile(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!file) {
      setError('Please select a video file to upload.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a title for your video.');
      return;
    }

    const fd = new FormData();
    fd.append('file', file);
    if (thumbnailFile) {
      fd.append('thumbnail', thumbnailFile);
    }
    fd.append('title', title.trim());
    fd.append('description', description.trim());
    fd.append('formatType', formatType);
    fd.append('genre', genre);
    fd.append('maturity', maturity);
    fd.append('visibility', visibility);
    if (duration.trim()) fd.append('duration', duration.trim());

    setUploading(true);
    setProgress(0);
    try {
      const created = await uploadWithProgress('/api/videos/upload', fd, setProgress);
      setSuccess(`"${created.title}" has been published to your library.`);
      setFile(null);
      setThumbnailFile(null);
      setTitle('');
      setDescription('');
      setDuration('');
      setProgress(0);
      if (videoInputRef.current) videoInputRef.current.value = '';
      if (thumbInputRef.current) thumbInputRef.current.value = '';
      onUploaded?.(created);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 pt-28 pb-24 animate-cinema-fade-up">
      <header className="pb-10 border-b border-white/[0.08] flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[12px] uppercase tracking-[0.18em] text-[#d9a441] mb-3">
            Creator Studio
          </p>
          <h1 className="font-display text-4xl font-semibold text-[#f4f3ef]">
            Publish a new title
          </h1>
          <p className="text-[14.5px] text-[#9e9b95] mt-2">
            Upload your video and pair it with custom cover artwork directly from your device.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b6862]">Current Plan Allowance</p>
          <p className="font-mono-num text-[15px] text-[#f4f3ef] mt-1">
            {user.planName} · {maxUploadMb} MB max · {user.maxResolution}
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="mt-10 grid lg:grid-cols-12 gap-10">
        {/* Left: Video + Thumbnail Uploaders */}
        <div className="lg:col-span-5 space-y-6">
          {/* Video File Picker */}
          <div>
            <label className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2.5">
              Video File *
            </label>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-matroska,.mp4,.webm,.mov,.m4v,.mkv"
              className="hidden"
              onChange={(e) => handleVideoPick(e.target.files?.[0])}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => videoInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') videoInputRef.current?.click();
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleVideoPick(e.dataTransfer.files?.[0]);
              }}
              className="rounded-lg border border-dashed border-white/[0.18] hover:border-[#d9a441]/60 bg-[#141418] p-7 text-center cursor-pointer transition-colors"
            >
              {file ? (
                <div className="flex items-center gap-3 text-left">
                  <span className="w-10 h-10 rounded-md bg-[#d9a441]/12 text-[#d9a441] flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-[#f4f3ef] truncate">{file.name}</p>
                    <p className="text-[12px] text-[#9e9b95] font-mono-num mt-0.5">
                      {(file.size / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                      if (videoInputRef.current) videoInputRef.current.value = '';
                    }}
                    className="p-1.5 rounded hover:bg-white/[0.08] text-[#9e9b95] hover:text-[#f4f3ef] cursor-pointer"
                    aria-label="Remove video file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  <Upload className="w-6 h-6 text-[#d9a441] stroke-[1.6]" />
                  <p className="text-[14px] text-[#f4f3ef]">Click or drop a video file</p>
                  <p className="text-[12px] text-[#6b6862]">MP4, WebM, MOV, M4V, MKV · up to {maxUploadMb} MB</p>
                </div>
              )}
            </div>
          </div>

          {/* Custom Thumbnail Picker */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95]">
                Custom Thumbnail Artwork
              </label>
              <span className="text-[11px] text-[#6b6862]">16:9 recommended</span>
            </div>
            <input
              ref={thumbInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => handleThumbPick(e.target.files?.[0])}
            />

            {thumbPreview ? (
              <div className="relative rounded-lg overflow-hidden border border-white/[0.14] aspect-video bg-[#141418] group">
                <img
                  src={thumbPreview}
                  alt="Thumbnail preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-md bg-[#f4f3ef] text-[#0d0d0f] text-[12.5px] font-medium cursor-pointer"
                  >
                    Replace Image
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setThumbnailFile(null);
                      if (thumbInputRef.current) thumbInputRef.current.value = '';
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-[#1c1c22] text-[#f4f3ef] border border-white/20 text-[12.5px] font-medium cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => thumbInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') thumbInputRef.current?.click();
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleThumbPick(e.dataTransfer.files?.[0]);
                }}
                className="aspect-video rounded-lg border border-dashed border-white/[0.18] hover:border-[#d9a441]/60 bg-[#141418] flex flex-col items-center justify-center gap-2 text-center p-6 cursor-pointer transition-colors"
              >
                <ImageIcon className="w-6 h-6 text-[#9e9b95] stroke-[1.6]" />
                <p className="text-[14px] text-[#f4f3ef]">Upload thumbnail from your device</p>
                <p className="text-[12px] text-[#6b6862]">JPG, PNG, or WebP · up to 10 MB</p>
              </div>
            )}
            {thumbnailFile && (
              <p className="text-[12px] text-[#9e9b95] mt-2 truncate font-mono-num">
                {thumbnailFile.name} · {(thumbnailFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            )}
          </div>
        </div>

        {/* Right: Metadata Fields */}
        <div className="lg:col-span-7 space-y-5">
          <div>
            <label htmlFor="sv-title" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
              Title *
            </label>
            <input
              id="sv-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Enter film or video title"
              className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14.5px] text-[#f4f3ef] placeholder:text-[#5c5a55]"
            />
          </div>

          <div>
            <label htmlFor="sv-desc" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
              Synopsis / Description
            </label>
            <textarea
              id="sv-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1500}
              placeholder="Summarize the story, context, or production notes for viewers…"
              className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14.5px] text-[#f4f3ef] placeholder:text-[#5c5a55] resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sv-format" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Format
              </label>
              <select
                id="sv-format"
                value={formatType}
                onChange={(e) => setFormatType(e.target.value)}
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef]"
              >
                <option value="NETFLIX">Feature Film</option>
                <option value="YOUTUBE">Long-form Video</option>
                <option value="REEL">Short Film / Clip</option>
              </select>
            </div>
            <div>
              <label htmlFor="sv-genre" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Genre
              </label>
              <select
                id="sv-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef]"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="sv-maturity" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Rating
              </label>
              <select
                id="sv-maturity"
                value={maturity}
                onChange={(e) => setMaturity(e.target.value)}
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef]"
              >
                {MATURITY_RATINGS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sv-vis" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Visibility
              </label>
              <select
                id="sv-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef]"
              >
                <option value="PUBLIC">Public</option>
                <option value="PRIVATE">Private (Only me)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sv-dur" className="block text-[12px] uppercase tracking-[0.14em] text-[#9e9b95] mb-2">
                Duration
              </label>
              <input
                id="sv-dur"
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                maxLength={16}
                placeholder="e.g. 12:30"
                className="w-full rounded-md bg-[#141418] border border-white/[0.12] focus:border-[#d9a441]/60 focus:outline-none px-4 py-3 text-[14px] text-[#f4f3ef] font-mono-num placeholder:text-[#5c5a55] placeholder:font-sans"
              />
            </div>
          </div>

          {uploading && (
            <div className="pt-2">
              <div className="flex justify-between text-[12.5px] text-[#9e9b95] mb-1.5 font-mono-num">
                <span>Uploading video & artwork…</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-[#d9a441] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#c81e2c]/40 bg-[#c81e2c]/10 px-4 py-3 text-[13.5px] text-[#f5b4ba] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e05260]" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="rounded-md border border-[#d9a441]/40 bg-[#d9a441]/10 px-4 py-3 text-[13.5px] text-[#f3dfb1] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#d9a441]" />
              <span>{success}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={uploading}
              className="px-7 py-3 rounded-md bg-[#c81e2c] hover:bg-[#dc2636] disabled:opacity-50 text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
            >
              {uploading ? 'Publishing…' : 'Publish Title'}
            </button>
            <button
              type="button"
              onClick={() => setView('profile')}
              className="px-5 py-3 rounded-md border border-white/[0.14] hover:border-white/[0.3] text-[#f4f3ef] text-[14px] font-medium cursor-pointer transition-colors"
            >
              My Library
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
