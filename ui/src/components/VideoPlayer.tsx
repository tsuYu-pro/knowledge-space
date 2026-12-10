import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Film,
  Maximize2,
  Camera,
  MessageSquarePlus,
  Loader2,
  RotateCcw,
  FastForward,
  AlertCircle,
} from 'lucide-react';
import { formatBytes, useMedia } from './MediaContext';
import { useI18n } from '../i18n';

interface VideoPlayerProps {
  rawSrc: string;
  title?: string;
  fileName?: string;
  sizeBytes?: number;
  inLightbox?: boolean;
  autoLoad?: boolean;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  rawSrc,
  title,
  fileName,
  sizeBytes,
  inLightbox = false,
  autoLoad = false,
}) => {
  const { t } = useI18n();
  const {
    getCachedVideoUrl,
    loadVideo,
    openVideoLightbox,
    citeMedia,
    captureVideoFrame,
    canUpdateContext,
  } = useMedia();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(() => getCachedVideoUrl(rawSrc) || null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [rate, setRate] = useState(1);
  const [capturing, setCapturing] = useState(false);

  const label = title || fileName || rawSrc.split('/').pop() || t('videoBadge');

  const startLoad = useCallback(async () => {
    if (blobUrl || loading) return;
    setLoading(true);
    setError(null);
    setProgress(5);
    try {
      const url = await loadVideo(rawSrc, (pct) => setProgress(pct));
      setBlobUrl(url);
    } catch (e: any) {
      setError(e?.message || t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [blobUrl, loadVideo, loading, rawSrc, t]);

  useEffect(() => {
    const cached = getCachedVideoUrl(rawSrc);
    if (cached) {
      setBlobUrl(cached);
      return;
    }
    if (autoLoad) {
      void startLoad();
    }
  }, [autoLoad, getCachedVideoUrl, rawSrc, startLoad]);

  const applyRate = (nextRate: number) => {
    setRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
    }
  };

  const stepSeconds = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + delta));
  };

  const handleCaptureFrame = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    setCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      const timeLabel = formatTime(v.currentTime);
      const safeBase = (fileName || label).replace(/\.[^.]+$/, '').slice(0, 40);
      await captureVideoFrame(dataUrl, `${safeBase}_${timeLabel.replace(':', 'm')}s.png`, timeLabel);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className={`video-card ${inLightbox ? 'in-lightbox' : ''}`}>
      {!blobUrl ? (
        <div className="video-poster" onClick={() => !loading && void startLoad()}>
          <div className="video-poster-badge">
            <Film size={13} />
            <span>{t('videoBadge')}</span>
            {sizeBytes ? <span>· {formatBytes(sizeBytes)}</span> : null}
          </div>

          {error ? (
            <div className="video-poster-center">
              <AlertCircle size={26} style={{ color: 'var(--danger)' }} />
              <div className="video-poster-title">{label}</div>
              <div className="video-poster-err">{error}</div>
              <button
                className="pill-btn bordered"
                onClick={(e) => {
                  e.stopPropagation();
                  void startLoad();
                }}
              >
                {t('videoRetry')}
              </button>
            </div>
          ) : loading ? (
            <div className="video-poster-center">
              <Loader2 size={28} className="spin" style={{ color: 'var(--accent)' }} />
              <div className="video-poster-title">{t('videoBuffering', { pct: progress })}</div>
              <div className="video-progress-track">
                <div className="video-progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          ) : (
            <div className="video-poster-center">
              <button className="video-play-orb" type="button" title={t('clickPlayVideo')}>
                <Play size={24} fill="currentColor" style={{ marginLeft: 2 }} />
              </button>
              <div className="video-poster-title">{label}</div>
              <div className="video-poster-sub">{t('videoPosterSub')}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="video-stage">
          <video
            ref={videoRef}
            className="video-element"
            src={blobUrl}
            controls
            playsInline
            autoPlay={inLightbox || autoLoad}
            onLoadedMetadata={() => {
              if (videoRef.current) videoRef.current.playbackRate = rate;
            }}
          />
        </div>
      )}

      <div className="video-toolbar">
        <div className="video-toolbar-left">
          <span className="video-title-chip" title={label}>
            <Film size={13} />
            <span>{label}</span>
          </span>
          {blobUrl && (
            <>
              <div className="video-step-group">
                <button type="button" className="video-mini-btn" onClick={() => stepSeconds(-5)}>
                  <RotateCcw size={11} /> -5s
                </button>
                <button type="button" className="video-mini-btn" onClick={() => stepSeconds(-1)}>
                  -1s
                </button>
                <button type="button" className="video-mini-btn" onClick={() => stepSeconds(1)}>
                  +1s
                </button>
                <button type="button" className="video-mini-btn" onClick={() => stepSeconds(5)}>
                  +5s <FastForward size={11} />
                </button>
              </div>
              <div className="video-speed-group">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`video-speed-btn ${rate === s ? 'active' : ''}`}
                    onClick={() => applyRate(s)}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="video-toolbar-right">
          {blobUrl && (
            <button
              type="button"
              className="video-mini-btn accent"
              disabled={capturing}
              title={t('videoCapture')}
              onClick={() => void handleCaptureFrame()}
            >
              <Camera size={12} />
              {capturing ? t('videoCapturing') : t('videoCapture')}
            </button>
          )}
          {canUpdateContext && (
            <button
              type="button"
              className="video-mini-btn"
              title={t('cite')}
              onClick={() => citeMedia({ title: label, rawSrc, kind: 'video' })}
            >
              <MessageSquarePlus size={12} />
              {t('cite')}
            </button>
          )}
          {!inLightbox && (
            <button
              type="button"
              className="video-mini-btn"
              title={t('fullscreenPlay')}
              onClick={() => openVideoLightbox(rawSrc, label)}
            >
              <Maximize2 size={12} />
              {t('videoFullscreen')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
