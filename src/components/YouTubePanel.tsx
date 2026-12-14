import { useState } from 'react';
import type { VideoNote } from '../core/types';
import { parseYouTubeVideoId } from '../core/share';

interface Props {
  videos: VideoNote[];
  onAdd: (input: { videoId: string; title: string; notes: string }) => void;
  onDelete: (id: string) => void;
}

/**
 * YouTube-notes tab (prototype's #youtubePanel): save video URLs with
 * titles and free-form notes into a local watchlist.
 */
export default function YouTubePanel({ videos, onAdd, onDelete }: Props) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Please enter a YouTube video URL');
      return;
    }
    const videoId = parseYouTubeVideoId(trimmed);
    if (!videoId) {
      setError('That does not look like a YouTube video URL');
      return;
    }
    onAdd({ videoId, title: title.trim(), notes: notes.trim() });
    setUrl('');
    setTitle('');
    setNotes('');
    setError(null);
  };

  return (
    <div className="youtube-panel" data-testid="youtube-panel">
      <h2>Food inspiration library</h2>
      <p className="paneldesc">Save YouTube food videos, recommendations, timestamps, and your own notes.</p>

      <label className="fieldlabel" htmlFor="yt-url">YouTube video URL</label>
      <input
        id="yt-url"
        className="field"
        type="text"
        placeholder="https://youtube.com/watch?v=…"
        value={url}
        data-testid="yt-url"
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }}
      />

      <label className="fieldlabel" htmlFor="yt-title">What caught your attention?</label>
      <input
        id="yt-title"
        className="field"
        type="text"
        placeholder="e.g. 7 hidden ramen spots in Jakarta"
        value={title}
        data-testid="yt-title"
        onChange={(e) => setTitle(e.target.value)}
      />

      <label className="fieldlabel" htmlFor="yt-notes">Your notes / places mentioned</label>
      <textarea
        id="yt-notes"
        className="field"
        rows={3}
        placeholder="Restaurant names, dishes, timestamps, price…"
        value={notes}
        data-testid="yt-notes"
        onChange={(e) => setNotes(e.target.value)}
      />

      {error && (
        <p className="error small" role="alert" data-testid="yt-error">
          {error}
        </p>
      )}

      <button type="button" className="btn primary block" data-testid="add-video" onClick={submit}>
        ＋ Save video &amp; notes
      </button>

      <div className="divider" aria-hidden="true" />

      <div className="videohead">
        <b>Your watchlist</b>
        <span className="tiny" data-testid="video-count">
          {videos.length} saved
        </span>
      </div>

      <div data-testid="video-list">
        {videos.length === 0 ? (
          <div className="empty">
            <p>Your food inspiration collection is empty.</p>
          </div>
        ) : (
          videos.map((video) => (
            <article key={video.id} className="videoitem" data-testid={`video-${video.id}`}>
              <div className="videohead">
                <strong>{video.title || 'Saved YouTube video'}</strong>
                <button
                  type="button"
                  className="save"
                  data-testid={`video-remove-${video.id}`}
                  onClick={() => onDelete(video.id)}
                >
                  Remove
                </button>
              </div>
              <p>{video.notes || 'No notes yet.'}</p>
              <a href={video.url} target="_blank" rel="noreferrer">
                ▶ Open video ↗
              </a>
            </article>
          ))
        )}
      </div>
    </div>
  );
}