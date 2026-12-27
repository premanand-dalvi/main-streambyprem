import React, { useEffect, useState } from 'react';

const STORIES = [
  { name: 'premanand', tag: 'EKS Live' },
  { name: 'cyber_art', tag: '4K Reel' },
  { name: 'devops_hub', tag: 'RDS Tips' },
  { name: 'anime_cuts', tag: 'Shorts' },
  { name: 'cinema_x', tag: 'Premiere' },
  { name: 'cloud_pune', tag: 'Deploy' }
];

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('sv_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [activeTab, setActiveTab] = useState('HOME');
  const [videos, setVideos] = useState([]);
  const [myVideos, setMyVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [selectedQuality, setSelectedQuality] = useState('720p');
  const [commentText, setCommentText] = useState('');
  const [alertMsg, setAlertMsg] = useState('');

  // Auth form
  const [isSignup, setIsSignup] = useState(false);
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' });

  // Upload form
  const [uploadForm, setUploadForm] = useState({
    title: '', description: '', formatType: 'YOUTUBE', visibility: 'PUBLIC', file: null
  });
  const [uploading, setUploading] = useState(false);

  const loadVideos = async () => {
    try {
      const res = await fetch('/api/videos');
      const data = await res.json();
      if (Array.isArray(data)) setVideos(data);
    } catch {
      setAlertMsg('Video Microservice unreachable — verify video-service on port 8082.');
    }
  };

  const loadMyVideos = async (uid) => {
    if (!uid) return;
    try {
      const res = await fetch(`/api/videos/user/${uid}`);
      const data = await res.json();
      if (Array.isArray(data)) setMyVideos(data);
    } catch {}
  };

  useEffect(() => {
    loadVideos();
    if (user?.id) loadMyVideos(user.id);
  }, [user]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAlertMsg('');
    const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm)
      });
      const data = await res.json();
      if (!res.ok) {
        setAlertMsg(data.error || 'Authentication failed');
        return;
      }
      setUser(data);
      localStorage.setItem('sv_user', JSON.stringify(data));
      setActiveTab('HOME');
    } catch {
      setAlertMsg('Auth Microservice unreachable — verify auth-service on port 8081.');
    }
  };

  const handleUpgradePremium = async () => {
    if (!user) { setActiveTab('AUTH'); return; }
    try {
      const res = await fetch(`/api/auth/premium/${user.id}`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setUser(data);
        localStorage.setItem('sv_user', JSON.stringify(data));
        setAlertMsg('🎉 Premium Activated (₹100/month)! 1080p, 4K Ultra HD, and >200 MB uploads unlocked.');
      }
    } catch {
      setAlertMsg('Unable to reach auth-service for subscription upgrade.');
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!user) { setActiveTab('AUTH'); return; }
    if (!uploadForm.file) { setAlertMsg('Please select a video file.'); return; }

    const sizeMb = uploadForm.file.size / (1024 * 1024);
    if (sizeMb > 200 && !user.premium) {
      setAlertMsg(`Selected file is ${sizeMb.toFixed(1)} MB. Free plan limit is 200 MB — upgrade to Premium (₹100/month) to upload!`);
      return;
    }

    setUploading(true);
    setAlertMsg('');
    try {
      const fd = new FormData();
      fd.append('file', uploadForm.file);
      fd.append('title', uploadForm.title);
      fd.append('description', uploadForm.description);
      fd.append('formatType', uploadForm.formatType);
      fd.append('visibility', uploadForm.visibility);
      fd.append('ownerId', user.id);
      fd.append('ownerUsername', user.username);
      fd.append('isPremium', String(!!user.premium));

      const res = await fetch('/api/videos/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setAlertMsg(data.error || 'Upload failed.');
      } else {
        setAlertMsg(`Uploaded "${data.title}" (${data.visibility}) to AWS RDS + Storage!`);
        setUploadForm({ title: '', description: '', formatType: 'YOUTUBE', visibility: 'PUBLIC', file: null });
        loadVideos();
        loadMyVideos(user.id);
        setActiveTab('PROFILE');
      }
    } catch {
      setAlertMsg('Upload failed — check video-service connection.');
    } finally {
      setUploading(false);
    }
  };

  const handleQualityChange = (q) => {
    if ((q === '1080p' || q === '4K') && !user?.premium) {
      setAlertMsg(`🔒 ${q} playback requires StreamVerse Premium (₹100/month). Playing in 720p.`);
      setSelectedQuality('720p');
      return;
    }
    setAlertMsg('');
    setSelectedQuality(q);
  };

  const handleDownload = (video) => {
    if ((selectedQuality === '1080p' || selectedQuality === '4K') && !user?.premium) {
      setAlertMsg(`🔒 ${selectedQuality} downloads require StreamVerse Premium (₹100/month).`);
      return;
    }
    const url = `/api/videos/download/${video.id}?quality=${selectedQuality}&isPremium=${!!user?.premium}`;
    window.open(url, '_blank');
  };

  const handleLike = async (id) => {
    const res = await fetch(`/api/videos/${id}/like`, { method: 'POST' });
    if (res.ok) {
      const updated = await res.json();
      setVideos(videos.map(v => v.id === id ? updated : v));
      if (selectedVideo?.id === id) setSelectedVideo(updated);
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!selectedVideo || !commentText.trim()) return;
    const res = await fetch(`/api/videos/${selectedVideo.id}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: user?.username || 'guest', text: commentText })
    });
    if (res.ok) {
      const updated = await res.json();
      setSelectedVideo(updated);
      setVideos(videos.map(v => v.id === updated.id ? updated : v));
      setCommentText('');
    }
  };

  const toggleVisibility = async (video) => {
    const nextVis = video.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC';
    const res = await fetch(`/api/videos/${video.id}/visibility`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: nextVis })
    });
    if (res.ok) {
      loadVideos();
      loadMyVideos(user.id);
    }
  };

  const filteredVideos = activeTab === 'NETFLIX'
    ? videos.filter(v => v.formatType === 'NETFLIX')
    : activeTab === 'REELS'
      ? videos.filter(v => v.formatType === 'REEL')
      : videos;

  return (
    <>
      <header className="topbar">
        <div className="logo">StreamVerse ∞</div>
        <div className="nav-tabs">
          <button className={`tab-btn ${activeTab === 'HOME' ? 'active' : ''}`} onClick={() => setActiveTab('HOME')}>All Feed</button>
          <button className={`tab-btn ${activeTab === 'NETFLIX' ? 'active' : ''}`} onClick={() => setActiveTab('NETFLIX')}>Netflix Originals</button>
          <button className={`tab-btn ${activeTab === 'REELS' ? 'active' : ''}`} onClick={() => setActiveTab('REELS')}>Insta Reels</button>
          <button className={`tab-btn ${activeTab === 'UPLOAD' ? 'active' : ''}`} onClick={() => setActiveTab('UPLOAD')}>+ Upload</button>
          <button className={`tab-btn ${activeTab === 'PREMIUM' ? 'active' : ''}`} onClick={() => setActiveTab('PREMIUM')}>₹100 Premium</button>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          {user ? (
            <>
              <button className="btn-blue" onClick={() => setActiveTab('PROFILE')}>
                @{user.username} {user.premium ? '👑 4K' : '(Free)'}
              </button>
              <button className="tab-btn" onClick={() => { localStorage.removeItem('sv_user'); setUser(null); }}>Logout</button>
            </>
          ) : (
            <button className="btn-grad" onClick={() => setActiveTab('AUTH')}>Login / Signup</button>
          )}
        </div>
      </header>

      <main className="container">
        {alertMsg && <div className="alert-banner">{alertMsg}</div>}

        {/* INSTAGRAM STORIES */}
        <div className="stories-bar">
          {STORIES.map(s => (
            <div className="story-item" key={s.name}>
              <div className="story-ring"><div className="story-inner">{s.name[0].toUpperCase()}</div></div>
              <span style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>@{s.name}</span>
            </div>
          ))}
        </div>

        {/* NETFLIX FEATURED HERO */}
        {(activeTab === 'HOME' || activeTab === 'NETFLIX') && (
          <section className="netflix-hero">
            <div>
              <span className="badge-pill mono">NETFLIX × YOUTUBE × INSTAGRAM MICROSERVICES</span>
              <h1 style={{ fontSize: '2.2rem', fontWeight: 800, marginBottom: '0.7rem' }}>
                Stream, Share &amp; Publish in Ultra 4K
              </h1>
              <p style={{ color: '#cbd5e1', marginBottom: '1.3rem' }}>
                Separate AWS RDS databases for Auth &amp; Video Metadata. Upload up to 200 MB free, or unlock 1080p/4K streaming, downloads, and &gt;200 MB uploads at ₹100/month.
              </p>
              <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                <button className="btn-grad" onClick={() => setActiveTab('UPLOAD')}>Upload Video</button>
                {!user?.premium && (
                  <button className="btn-blue" onClick={handleUpgradePremium}>Unlock 4K Premium • ₹100/mo</button>
                )}
              </div>
            </div>
            <div className="mono" style={{ background: 'rgba(7,7,12,0.8)', padding: '1.3rem', borderRadius: '14px', border: '1px solid rgba(192,132,252,0.3)', fontSize: '0.85rem' }}>
              <div style={{ color: '#f97316', marginBottom: '0.4rem' }}>● Microservice Architecture Status</div>
              <div>auth-service (8081) → RDS: streamverse_auth_db</div>
              <div>video-service (8082) → RDS: streamverse_video_db</div>
              <div style={{ color: '#38bdf8', marginTop: '0.5rem' }}>
                Active Plan: {user?.premium ? 'PREMIUM (₹100/mo — 4K + Unlimited Size)' : 'FREE (Max 720p + Max 200MB Upload)'}
              </div>
            </div>
          </section>
        )}

        {/* AUTH VIEW */}
        {activeTab === 'AUTH' && (
          <div style={{ maxWidth: '460px', margin: '2rem auto', background: '#0f101b', padding: '2rem', borderRadius: '18px', border: '1px solid #c084fc' }}>
            <h2 style={{ marginBottom: '1rem' }}>{isSignup ? 'Create StreamVerse Account' : 'Sign In to StreamVerse'}</h2>
            <form onSubmit={handleAuth}>
              {isSignup && (
                <input
                  type="text" placeholder="Username (e.g., premanand_dalvi)" required
                  value={authForm.username} onChange={e => setAuthForm({ ...authForm, username: e.target.value })}
                />
              )}
              <input
                type="email" placeholder="Email Address" required
                value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })}
              />
              <input
                type="password" placeholder="Password" required
                value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
              />
              <button type="submit" className="btn-grad" style={{ width: '100%', marginBottom: '0.8rem' }}>
                {isSignup ? 'Create Account (Saves to Auth RDS)' : 'Login'}
              </button>
            </form>
            <button className="tab-btn" style={{ width: '100%' }} onClick={() => setIsSignup(!isSignup)}>
              {isSignup ? 'Already have an account? Login' : 'New creator? Create an account'}
            </button>
          </div>
        )}

        {/* UPLOAD VIEW */}
        {activeTab === 'UPLOAD' && (
          <div style={{ maxWidth: '580px', margin: '1rem auto', background: '#0f101b', padding: '2rem', borderRadius: '18px', border: '1px solid #ec4899' }}>
            <h2 style={{ marginBottom: '0.4rem' }}>Publish or Private Video Upload</h2>
            <p style={{ color: '#cbd5e1', fontSize: '0.9rem', marginBottom: '1.2rem' }}>
              {user?.premium
                ? '👑 Premium Active: Upload files larger than 200 MB in 1080p/4K.'
                : 'Free Tier: Max 200 MB upload size. Upgrade to ₹100/month Premium for >200 MB files.'}
            </p>
            <form onSubmit={handleUpload}>
              <input
                type="text" placeholder="Video Title" required
                value={uploadForm.title} onChange={e => setUploadForm({ ...uploadForm, title: e.target.value })}
              />
              <textarea
                rows="3" placeholder="Description & #hashtags"
                value={uploadForm.description} onChange={e => setUploadForm({ ...uploadForm, description: e.target.value })}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <select value={uploadForm.formatType} onChange={e => setUploadForm({ ...uploadForm, formatType: e.target.value })}>
                  <option value="YOUTUBE">YouTube Long Video</option>
                  <option value="REEL">Instagram Short Reel</option>
                  <option value="NETFLIX">Netflix Feature Show</option>
                </select>
                <select value={uploadForm.visibility} onChange={e => setUploadForm({ ...uploadForm, visibility: e.target.value })}>
                  <option value="PUBLIC">🌍 Public (Everyone can watch)</option>
                  <option value="PRIVATE">🔒 Private (Only You in Profile)</option>
                </select>
              </div>
              <input
                type="file" accept="video/*" required
                onChange={e => setUploadForm({ ...uploadForm, file: e.target.files[0] })}
              />
              <button type="submit" className="btn-grad" style={{ width: '100%' }} disabled={uploading}>
                {uploading ? 'Uploading to Video Microservice...' : 'Publish Video'}
              </button>
            </form>
          </div>
        )}

        {/* PREMIUM ₹100/MONTH VIEW */}
        {activeTab === 'PREMIUM' && (
          <div style={{ maxWidth: '640px', margin: '1rem auto', background: 'linear-gradient(145deg, #2b091c, #0f101b)', padding: '2.2rem', borderRadius: '20px', border: '1px solid #f97316', textAlign: 'center' }}>
            <span className="badge-pill">STREAMVERSE ULTRA MEMBERSHIP</span>
            <h2 style={{ fontSize: '2.2rem', marginBottom: '0.5rem' }}>₹100 / month</h2>
            <p style={{ color: '#cbd5e1', marginBottom: '1.5rem' }}>One subscription across Cinema, Long Videos, and Creator Uploads.</p>
            <ul style={{ textAlign: 'left', maxWidth: '420px', margin: '0 auto 1.8rem', lineHeight: '2', color: '#e2e8f0' }}>
              <li>✅ Stream &amp; Download in crisp <strong>1080p Full HD &amp; 4K Ultra HD</strong></li>
              <li>✅ Upload videos <strong>larger than 200 MB</strong> (up to 2 GB)</li>
              <li>✅ Public &amp; Private creator vault with instant visibility toggle</li>
              <li>✅ Ad-free Netflix Originals &amp; Insta Reels playback</li>
            </ul>
            <button className="btn-grad" onClick={handleUpgradePremium}>
              {user?.premium ? '👑 You are already a Premium Member' : 'Activate Premium for ₹100/month'}
            </button>
          </div>
        )}

        {/* PROFILE SECTION (Public + Private Videos Manager) */}
        {activeTab === 'PROFILE' && user && (
          <div>
            <div style={{ background: '#0f101b', padding: '1.8rem', borderRadius: '18px', border: '1px solid #38bdf8', marginBottom: '1.8rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2>@{user.username} {user.premium && '👑'}</h2>
                <p style={{ color: '#c084fc' }}>{user.email}</p>
                <p style={{ color: '#cbd5e1', marginTop: '0.4rem' }}>{user.bio}</p>
                <div className="mono" style={{ marginTop: '0.7rem', fontSize: '0.85rem', color: '#38bdf8' }}>
                  Followers: {user.followersCount} • Following: {user.followingCount} • My Videos: {myVideos.length}
                </div>
              </div>
              <div>
                {!user.premium && (
                  <button className="btn-grad" onClick={handleUpgradePremium}>Upgrade to ₹100/mo Premium</button>
                )}
              </div>
            </div>

            <h3 style={{ marginBottom: '1rem' }}>My Studio Vault (Public &amp; Private Videos)</h3>
            <div className="video-grid">
              {myVideos.map(v => (
                <div className="video-card" key={v.id}>
                  <div className="thumb-box" style={{ background: v.bannerGradient }} onClick={() => { setSelectedVideo(v); setSelectedQuality('720p'); }}>
                    <span className="badge-pill mono">{v.visibility} • {v.formatType}</span>
                    <strong>{v.title}</strong>
                  </div>
                  <div className="card-body">
                    <div className="mono" style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>Size: {v.fileSizeMb} MB • Max: {v.maxResolution}</div>
                    <button className="btn-blue" onClick={() => toggleVisibility(v)}>
                      Switch to {v.visibility === 'PUBLIC' ? 'PRIVATE 🔒' : 'PUBLIC 🌍'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FEED GRID */}
        {(activeTab === 'HOME' || activeTab === 'NETFLIX' || activeTab === 'REELS') && (
          <div className="video-grid">
            {filteredVideos.map(v => (
              <div className="video-card" key={v.id}>
                <div
                  className="thumb-box"
                  style={{ background: v.bannerGradient }}
                  onClick={() => {
                    setSelectedVideo(v);
                    setSelectedQuality('720p');
                    fetch(`/api/videos/${v.id}/view`, { method: 'POST' });
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="badge-pill mono">{v.formatType}</span>
                    <span className="badge-pill mono">{v.maxResolution}</span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>▶ {v.title}</div>
                </div>
                <div className="card-body">
                  <div style={{ fontSize: '0.85rem', color: '#c084fc', fontWeight: 700 }}>@{v.ownerUsername}</div>
                  <p style={{ fontSize: '0.88rem', color: '#cbd5e1' }}>{v.description}</p>
                  <div className="tag-row mono">
                    <span className="mini-tag">👁 {v.views}</span>
                    <span className="mini-tag">❤ {v.likes}</span>
                    <span className="mini-tag">{v.fileSizeMb} MB</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                    <button className="btn-grad" style={{ flex: 1 }} onClick={() => { setSelectedVideo(v); setSelectedQuality('720p'); }}>Watch</button>
                    <button className="btn-blue" onClick={() => handleLike(v.id)}>❤ Like</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* VIDEO PLAYER MODAL (480p / 720p Free + 1080p / 4K Premium Gating + Download + Comments) */}
      {selectedVideo && (
        <div className="modal-backdrop" onClick={() => setSelectedVideo(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
              <h3>{selectedVideo.title}</h3>
              <button className="tab-btn" onClick={() => setSelectedVideo(null)}>✕ Close</button>
            </div>

            <video
              key={`${selectedVideo.id}-${selectedQuality}`}
              controls
              autoPlay
              style={{ width: '100%', borderRadius: '12px', background: '#000', maxHeight: '400px' }}
              src={selectedVideo.videoUrl.startsWith('http')
                ? selectedVideo.videoUrl
                : `${selectedVideo.videoUrl}?quality=${selectedQuality}&isPremium=${!!user?.premium}`}
            />

            <div className="quality-bar mono">
              <span style={{ alignSelf: 'center', fontSize: '0.85rem' }}>Quality:</span>
              {['480p', '720p', '1080p', '4K'].map(q => (
                <button
                  key={q}
                  className={`q-btn ${selectedQuality === q ? 'selected' : ''}`}
                  onClick={() => handleQualityChange(q)}
                >
                  {q} {(q === '1080p' || q === '4K') && !user?.premium ? '🔒 ₹100' : ''}
                </button>
              ))}
              <button className="btn-blue" onClick={() => handleDownload(selectedVideo)}>
                ⬇ Download ({selectedQuality})
              </button>
              <button className="btn-grad" onClick={() => handleLike(selectedVideo.id)}>
                ❤ {selectedVideo.likes}
              </button>
            </div>

            <p style={{ color: '#cbd5e1', fontSize: '0.92rem', margin: '0.8rem 0' }}>{selectedVideo.description}</p>

            {/* COMMENTS */}
            <div style={{ marginTop: '1rem', borderTop: '1px solid rgba(192,132,252,0.25)', paddingTop: '1rem' }}>
              <h4 style={{ marginBottom: '0.6rem' }}>Comments ({selectedVideo.comments?.length || 0})</h4>
              <form onSubmit={handleComment} style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text" placeholder="Add a public comment..."
                  value={commentText} onChange={e => setCommentText(e.target.value)}
                />
                <button type="submit" className="btn-grad" style={{ height: '44px' }}>Post</button>
              </form>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {(selectedVideo.comments || []).map((c, idx) => (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.04)', padding: '0.55rem 0.8rem', borderRadius: '8px', fontSize: '0.88rem' }}>
                    {c}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
