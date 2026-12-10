import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Loader2,
  Film,
  Sun,
  Moon,
  AlertCircle,
} from 'lucide-react';
import type { LightboxEntry } from '../types';
import { formatBytes, useMedia } from './MediaContext';
import { VideoPlayer } from './VideoPlayer';
import { useI18n } from '../i18n';

interface MediaLightboxProps {
  entries: LightboxEntry[];
  initialIndex: number;
  onClose: () => void;
}

const ThumbnailItem: React.FC<{
  entry: LightboxEntry;
  active: boolean;
  onClick: () => void;
}> = ({ entry, active, onClick }) => {
  const { getCachedImage, loadImage } = useMedia();
  const [url, setUrl] = useState<string | null>(() =>
    entry.srcUrl || (entry.rawSrc && entry.kind === 'image' ? getCachedImage(entry.rawSrc) || null : null),
  );
  const elRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (entry.kind !== 'image' || url || !entry.rawSrc) return;
    const el = elRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (recs) => {
        if (recs.some((r) => r.isIntersecting)) {
          obs.disconnect();
          void loadImage(entry.rawSrc!).then(setUrl).catch(() => {});
        }
      },
      { rootMargin: '120px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [entry.kind, entry.rawSrc, loadImage, url]);

  return (
    <button
      ref={elRef}
      type="button"
      className={`lb-thumb ${active ? 'active' : ''}`}
      onClick={onClick}
      title={entry.title}
    >
      {entry.kind === 'video' ? (
        <div className="lb-thumb-video">
          <Film size={16} />
        </div>
      ) : url ? (
        <img src={url} alt={entry.title} />
      ) : (
        <div className="lb-thumb-placeholder" />
      )}
    </button>
  );
};

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  entries,
  initialIndex,
  onClose,
}) => {
  const { t } = useI18n();
  const { getCachedImage, loadImage, citeMedia, canUpdateContext } = useMedia();
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, entries.length - 1)));
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [svgBgLight, setSvgBgLight] = useState(true);

  const current = entries[index];

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const goPrev = useCallback(() => {
    if (entries.length <= 1) return;
    setIndex((i) => (i - 1 + entries.length) % entries.length);
    resetView();
  }, [entries.length, resetView]);

  const goNext = useCallback(() => {
    if (entries.length <= 1) return;
    setIndex((i) => (i + 1) % entries.length);
    resetView();
  }, [entries.length, resetView]);

  useEffect(() => {
    setNaturalSize(null);
    setImgError(null);
    if (!current || current.kind !== 'image') {
      setImgUrl(null);
      setImgLoading(false);
      return;
    }
    const preset = current.srcUrl || (current.rawSrc ? getCachedImage(current.rawSrc) : null);
    if (preset) {
      setImgUrl(preset);
      setImgLoading(false);
      return;
    }
    if (!current.rawSrc) return;
    let alive = true;
    setImgUrl(null);
    setImgLoading(true);
    void loadImage(current.rawSrc)
      .then((u) => {
        if (alive) {
          setImgUrl(u);
          setImgLoading(false);
        }
      })
      .catch((e: any) => {
        if (alive) {
          setImgError(e?.message || t('loadFailed'));
          setImgLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [current, getCachedImage, loadImage, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && current?.kind !== 'video') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight' && current?.kind !== 'video') {
        e.preventDefault();
        goNext();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setScale((s) => Math.min(5, +(s * 1.25).toFixed(2)));
      } else if (e.key === '-') {
        e.preventDefault();
        setScale((s) => Math.max(0.4, +(s / 1.25).toFixed(2)));
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current?.kind, goNext, goPrev, onClose, resetView]);

  const handleWheel = (e: React.WheelEvent) => {
    if (current?.kind === 'video') return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
    setScale((s) => {
      const next = Math.max(0.4, Math.min(5, +(s * factor).toFixed(3)));
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (current?.kind === 'video') return;
    if (e.button !== 0) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setOffset({
      x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  if (!current) return null;

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <div className="lightbox-topbar" onClick={(e) => e.stopPropagation()}>
        <div className="lb-meta">
          {entries.length > 1 && (
            <span className="lb-counter">
              {index + 1} / {entries.length}
            </span>
          )}
          <span className="lb-title" title={current.title}>
            {current.title}
          </span>
          {naturalSize && (
            <span className="lb-pill">
              {naturalSize.w} × {naturalSize.h}
            </span>
          )}
          {current.sizeBytes ? <span className="lb-pill">{formatBytes(current.sizeBytes)}</span> : null}
        </div>

        <div className="lb-actions">
          {current.kind !== 'video' && (
            <>
              <button
                type="button"
                className="lb-btn"
                onClick={() => setScale((s) => Math.max(0.4, +(s / 1.25).toFixed(2)))}
              >
                <ZoomOut size={15} />
              </button>
              <button type="button" className="lb-btn lb-zoom-label" onClick={resetView}>
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                className="lb-btn"
                onClick={() => setScale((s) => Math.min(5, +(s * 1.25).toFixed(2)))}
              >
                <ZoomIn size={15} />
              </button>
              <button type="button" className="lb-btn" onClick={resetView}>
                <Maximize size={14} />
              </button>
            </>
          )}

          {current.kind === 'mermaid' && (
            <button type="button" className="lb-btn" onClick={() => setSvgBgLight((v) => !v)}>
              {svgBgLight ? <Moon size={14} /> : <Sun size={14} />}
            </button>
          )}

          {canUpdateContext && (
            <button
              type="button"
              className="lb-btn primary"
              onClick={() => {
                citeMedia({
                  title: current.title,
                  rawSrc: current.rawSrc,
                  kind: current.kind,
                });
              }}
            >
              <MessageSquarePlus size={14} />
              {t('cite')}
            </button>
          )}

          <button type="button" className="lb-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      </div>

      <div
        className={`lightbox-stage ${dragging ? 'dragging' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => {
          if (current.kind === 'video') return;
          if (scale > 1.05) resetView();
          else setScale(2);
        }}
      >
        {entries.length > 1 && (
          <button
            type="button"
            className="lb-nav lb-nav-prev"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
          >
            <ChevronLeft size={22} />
          </button>
        )}

        {current.kind === 'video' && current.rawSrc ? (
          <div className="lb-video-wrap" onPointerDown={(e) => e.stopPropagation()}>
            <VideoPlayer
              rawSrc={current.rawSrc}
              title={current.title}
              fileName={current.fileName}
              sizeBytes={current.sizeBytes}
              inLightbox
              autoLoad
            />
          </div>
        ) : current.kind === 'mermaid' && current.svgMarkup ? (
          <div
            className={`lb-mermaid-canvas ${svgBgLight ? 'light' : 'dark'}`}
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            }}
            dangerouslySetInnerHTML={{ __html: current.svgMarkup }}
          />
        ) : imgLoading ? (
          <div className="lb-loading">
            <Loader2 size={28} className="spin" />
            <span>{t('lbLoadingImg')}</span>
          </div>
        ) : imgError ? (
          <div className="lb-loading">
            <AlertCircle size={28} style={{ color: '#f87171' }} />
            <span>{imgError}</span>
          </div>
        ) : imgUrl ? (
          <img
            className="lb-image"
            src={imgUrl}
            alt={current.title}
            draggable={false}
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            }}
            onLoad={(e) => {
              const el = e.currentTarget;
              setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
            }}
          />
        ) : null}

        {entries.length > 1 && (
          <button
            type="button"
            className="lb-nav lb-nav-next"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      <div className="lightbox-bottom" onClick={(e) => e.stopPropagation()}>
        {entries.length > 1 && (
          <div className="lb-filmstrip">
            {entries.map((entry, idx) => (
              <ThumbnailItem
                key={`${entry.id}-${idx}`}
                entry={entry}
                active={idx === index}
                onClick={() => {
                  setIndex(idx);
                  resetView();
                }}
              />
            ))}
          </div>
        )}
        {current.kind !== 'video' && <div className="lb-hint">{t('lbHint')}</div>}
      </div>
    </div>
  );
};
