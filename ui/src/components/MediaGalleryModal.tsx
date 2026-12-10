import React, { useEffect, useRef, useState } from 'react';
import { X, Film, Image as ImageIcon, ZoomIn, MessageSquarePlus, AlertCircle } from 'lucide-react';
import type { MediaItem } from '../types';
import { formatBytes, useMedia } from './MediaContext';
import { useI18n } from '../i18n';

interface MediaGalleryModalProps {
  pageTitle: string;
  items: MediaItem[];
  onClose: () => void;
}

const GalleryCard: React.FC<{
  item: MediaItem;
  onOpen: () => void;
}> = ({ item, onOpen }) => {
  const { t } = useI18n();
  const { getCachedImage, loadImage, citeMedia, canUpdateContext } = useMedia();
  const [url, setUrl] = useState<string | null>(() =>
    item.kind === 'image' ? getCachedImage(item.rawSrc) || null : null,
  );
  const [err, setErr] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (item.kind !== 'image' || !item.exists || url) return;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (recs) => {
        if (recs.some((r) => r.isIntersecting)) {
          obs.disconnect();
          void loadImage(item.rawSrc)
            .then(setUrl)
            .catch(() => setErr(true));
        }
      },
      { rootMargin: '160px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [item.exists, item.kind, item.rawSrc, loadImage, url]);

  return (
    <div ref={ref} className="gallery-card" onClick={onOpen}>
      <div className="gallery-thumb">
        {!item.exists || err ? (
          <div className="gallery-fallback">
            <AlertCircle size={20} />
            <span>{t('fileMissing')}</span>
          </div>
        ) : item.kind === 'video' ? (
          <div className="gallery-video-badge">
            <Film size={28} />
            <span>{t('clickPlayVideo')}</span>
          </div>
        ) : url ? (
          <img src={url} alt={item.alt} loading="lazy" />
        ) : (
          <div className="gallery-shimmer" />
        )}
        <div className="gallery-card-hover">
          <ZoomIn size={16} />
          <span>{item.kind === 'video' ? t('fullscreenPlay') : t('zoomInspect')}</span>
        </div>
      </div>

      <div className="gallery-card-footer">
        <div className="gallery-card-title" title={item.alt || item.fileName}>
          {item.alt || item.fileName}
        </div>
        <div className="gallery-card-meta">
          <span>{item.kind === 'video' ? t('videoBadge') : 'IMG'}</span>
          {item.sizeBytes ? <span>· {formatBytes(item.sizeBytes)}</span> : null}
          {canUpdateContext && (
            <button
              type="button"
              className="tree-mini-btn"
              style={{ marginLeft: 'auto' }}
              title={t('cite')}
              onClick={(e) => {
                e.stopPropagation();
                citeMedia({ title: item.alt || item.fileName, rawSrc: item.rawSrc, kind: item.kind });
              }}
            >
              <MessageSquarePlus size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const MediaGalleryModal: React.FC<MediaGalleryModalProps> = ({
  pageTitle,
  items,
  onClose,
}) => {
  const { t } = useI18n();
  const { openImageLightbox, openVideoLightbox } = useMedia();
  const [filter, setFilter] = useState<'all' | 'image' | 'video'>('all');

  const imgCount = items.filter((i) => i.kind === 'image').length;
  const vidCount = items.filter((i) => i.kind === 'video').length;
  const filtered = items.filter((i) => filter === 'all' || i.kind === filter);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card gallery-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">{t('galleryTitle')}</h3>
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>
              {t('gallerySummary', { title: pageTitle, imgs: imgCount })}
              {vidCount > 0 ? t('gallerySummaryVid', { vids: vidCount }) : ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="gallery-filter-pills">
              <button
                type="button"
                className={`pill-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                {t('galleryAll', { n: items.length })}
              </button>
              <button
                type="button"
                className={`pill-btn ${filter === 'image' ? 'active' : ''}`}
                onClick={() => setFilter('image')}
              >
                <ImageIcon size={13} /> {t('galleryImgs', { n: imgCount })}
              </button>
              {vidCount > 0 && (
                <button
                  type="button"
                  className={`pill-btn ${filter === 'video' ? 'active' : ''}`}
                  onClick={() => setFilter('video')}
                >
                  <Film size={13} /> {t('galleryVids', { n: vidCount })}
                </button>
              )}
            </div>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="gallery-grid">
          {filtered.map((item, idx) => (
            <GalleryCard
              key={`${item.rawSrc}-${idx}`}
              item={item}
              onOpen={() => {
                onClose();
                if (item.kind === 'video') {
                  openVideoLightbox(item.rawSrc, item.alt || item.fileName);
                } else {
                  openImageLightbox(item.rawSrc, item.alt || item.fileName);
                }
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
