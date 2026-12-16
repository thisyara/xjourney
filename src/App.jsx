
import React, { useState } from "react";
import {
  Plane, Sun, Moon, Download, Search, Image,
  Video, Link as LinkIcon, Loader2, Images,
  FileVideo, FileImage, AlertCircle
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "";

export default function App() {
  const [dark, setDark] = useState(true);
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [post, setPost] = useState(null);
  const [quality, setQuality] = useState("best");

  async function fetchMedia(e) {
    e.preventDefault();
    setError("");
    const base = API_URL.replace(/\/$/, "");

setPost({
  ...data,
  media: data.media.map((item) => ({
    ...item,
    preview_url: base + item.preview_url,
    download_url: base + item.download_url
  }))
});

    if (!/^https?:\/\/(www\.)?(x\.com|twitter\.com)\//i.test(url.trim())) {
      setError("Please enter a valid X or Twitter post URL.");
      return;
    }

    if (!API_URL) {
      setError("The downloader backend has not been connected yet. We'll configure it in Stage 3.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to retrieve this post.");
      }

      setPost(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function downloadItem(item) {
    if (!item.download_url) {
      setError("This media item does not have a download link.");
      return;
    }

    const link = document.createElement("a");
    link.href = item.download_url;
    link.download = item.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function downloadAll() {
    if (!post?.media?.length) return;
    post.media.forEach((item, index) => {
      setTimeout(() => downloadItem(item), index * 700);
    });
  }

  return (
    <div className={dark ? "app dark" : "app light"}>
      <header className="navbar">
        <a className="brand" href="#">
          <span className="brand-icon"><Plane size={23}/></span>
          <span>XJourney</span>
        </a>

        <button
          className="theme-button"
          onClick={() => setDark(!dark)}
          aria-label="Switch theme"
        >
          {dark ? <Sun size={19}/> : <Moon size={19}/>}
          <span>{dark ? "Light mode" : "Dark mode"}</span>
        </button>
      </header>

      <main className="container">
        <section className="hero">
          <div className="eyebrow">
            <span className="live-dot"></span>
            YOUR MEDIA, YOUR JOURNEY
          </div>

          <h1>
            Save your favorite
            <span> moments.</span>
          </h1>

          <p className="subtitle">
            Download photos and videos from X.
            Simple, organized, and ready to save.
          </p>
        </section>

        <section className="download-panel">
          <div className="panel-heading">
            <div className="heading-icon"><LinkIcon size={20}/></div>
            <div>
              <h2>Download media</h2>
              <p>Paste the link to a public X post.</p>
            </div>
          </div>

          <form onSubmit={fetchMedia}>
            <label htmlFor="post-url">X POST URL</label>

            <div className="url-input">
              <input
                id="post-url"
                type="url"
                placeholder="https://x.com/username/status/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />

              <button type="submit" disabled={loading}>
                {loading
                  ? <Loader2 className="spin" size={19}/>
                  : <Search size={19}/>}
                {loading ? "Fetching..." : "Fetch media"}
              </button>
            </div>
          </form>

          {error && (
            <div className="error-message">
              <AlertCircle size={18}/>
              {error}
            </div>
          )}

          <div className="supported">
            <span><Image size={15}/> Photos</span>
            <span><Video size={15}/> Videos</span>
            <span><Images size={15}/> Multiple media</span>
          </div>
        </section>

        {post && (
          <section className="results">
            <div className="results-heading">
              <div>
                <span className="section-label">YOUR RESULTS</span>
                <h2>Media preview</h2>
              </div>
              <span className="count">
                {post.media?.length || 0} files
              </span>
            </div>

            <div className="post-details">
              <strong>@{post.username}</strong>
              <span>{post.date_posted}</span>
              <p>{post.caption}</p>
            </div>

            <div className="quality-row">
              <label htmlFor="quality">Video quality</label>
              <select
                id="quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
              >
                <option value="best">Best available</option>
                <option value="1080">1080p</option>
                <option value="720">720p</option>
                <option value="480">480p</option>
              </select>
            </div>

            <div className="media-grid">
              {post.media?.map((item, index) => (
                <article className="media-card" key={item.id || index}>
                  <div className="media-preview">
                    {item.type === "video"
                      ? <video src={item.preview_url} controls/>
                      : <img src={item.preview_url} alt={`Media ${index + 1}`}/>
                    }
                    <span className="media-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="media-info">
                    <span className="media-type">
                      {item.type === "video"
                        ? <FileVideo size={15}/>
                        : <FileImage size={15}/>}
                      {item.type}
                    </span>
                    <p title={item.filename}>{item.filename}</p>
                    <button
                      className="individual-download"
                      onClick={() => downloadItem(item)}
                    >
                      <Download size={16}/> Download
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <button className="download-all" onClick={downloadAll}>
              <Download size={19}/> Download all media
            </button>
          </section>
        )}

        <footer>
          <div className="footer-brand">
            <Plane size={17}/> XJourney
          </div>
          <p>Made for your favorite moments.</p>
          <small>Only download content you have permission to use.</small>
        </footer>
      </main>
    </div>
  );
}
