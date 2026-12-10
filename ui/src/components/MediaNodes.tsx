import React, { useEffect, useRef, useState } from 'react';
import { Extension } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import Image from '@tiptap/extension-image';
import CodeBlock from '@tiptap/extension-code-block';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  ZoomIn,
  MessageSquarePlus,
  Copy,
  Check,
  Code2,
  Eye,
  AlertCircle,
  Loader2,
  Image as ImageIcon,
  Maximize2,
} from 'lucide-react';
import { formatBytes, isVideoPath, useMedia } from './MediaContext';
import { VideoPlayer } from './VideoPlayer';
import { useI18n } from '../i18n';

// Shared serialized Mermaid render queue to avoid global theme/ID races
let mermaidModPromise: Promise<any> | null = null;
let mermaidSeq = 0;
let mermaidQueue: Promise<void> = Promise.resolve();

async function renderMermaidSafe(code: string, theme: 'light' | 'dark'): Promise<string> {
  if (!mermaidModPromise) {
    mermaidModPromise = import('mermaid').then((m) => m.default || m);
  }
  const mermaid = await mermaidModPromise;
  const id = `ks_mmd_${++mermaidSeq}`;

  return new Promise<string>((resolve, reject) => {
    mermaidQueue = mermaidQueue.then(async () => {
      try {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'default',
          flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis' },
          class: { useMaxWidth: true },
          sequence: { useMaxWidth: true },
        });
        const result = await mermaid.render(id, code);
        resolve(result.svg);
      } catch (err) {
        try {
          document.getElementById(`d${id}`)?.remove();
          document.getElementById(id)?.remove();
        } catch {
          // ignore cleanup
        }
        reject(err);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// 1. RichImageNodeView — Lazy IntersectionObserver + Lightbox + Inline Video
// ---------------------------------------------------------------------------
const RichImageNodeView: React.FC<NodeViewProps> = ({ node, selected }) => {
  const { t } = useI18n();
  const rawSrc: string = node.attrs.src || '';
  const alt: string = node.attrs.alt || '';
  const {
    mediaItems,
    getCachedImage,
    loadImage,
    openImageLightbox,
    citeMedia,
    canUpdateContext,
  } = useMedia();

  const isVideo = isVideoPath(rawSrc);
  const meta = mediaItems.find((m) => m.rawSrc === rawSrc);

  const [imgUrl, setImgUrl] = useState<string | null>(() =>
    isVideo ? null : getCachedImage(rawSrc) || null,
  );
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isVideo || !rawSrc) return;
    const cached = getCachedImage(rawSrc);
    if (cached) {
      setImgUrl(cached);
      setErrMsg(null);
      return;
    }
    const el = hostRef.current;
    if (!el) return;

    let alive = true;
    const triggerLoad = () => {
      setLoading(true);
      setErrMsg(null);
      void loadImage(rawSrc)
        .then((u) => {
          if (alive) {
            setImgUrl(u);
            setLoading(false);
          }
        })
        .catch((e: any) => {
          if (alive) {
            setErrMsg(e?.message || 'Failed to load image');
            setLoading(false);
          }
        });
    };

    if (typeof IntersectionObserver === 'undefined') {
      triggerLoad();
      return () => {
        alive = false;
      };
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect();
          triggerLoad();
        }
      },
      { rootMargin: '320px' },
    );
    obs.observe(el);

    return () => {
      alive = false;
      obs.disconnect();
    };
  }, [getCachedImage, isVideo, loadImage, rawSrc]);

  if (isVideo) {
    return (
      <NodeViewWrapper className={`rich-media-node ${selected ? 'selected' : ''}`} contentEditable={false}>
        <VideoPlayer
          rawSrc={rawSrc}
          title={alt || meta?.fileName}
          fileName={meta?.fileName}
          sizeBytes={meta?.sizeBytes}
        />
      </NodeViewWrapper>
    );
  }

  const caption = alt || meta?.fileName || rawSrc.split('/').pop() || 'Image';

  return (
    <NodeViewWrapper
      ref={hostRef}
      className={`rich-figure-wrap ${selected ? 'selected' : ''}`}
      contentEditable={false}
    >
      <figure className="rich-figure">
        {errMsg ? (
          <div className="rich-img-error">
            <AlertCircle size={18} />
            <div>
              <div className="rich-img-error-title">{caption}</div>
              <div className="rich-img-error-sub">{errMsg}</div>
            </div>
          </div>
        ) : !imgUrl ? (
          <div className="rich-img-skeleton">
            <div className="rich-img-skeleton-inner">
              {loading ? <Loader2 size={18} className="spin" /> : <ImageIcon size={18} />}
              <span>{loading ? t('loadingImage', { name: caption }) : caption}</span>
            </div>
          </div>
        ) : (
          <div className="rich-img-frame" onClick={() => openImageLightbox(rawSrc, caption)}>
            <img
              src={imgUrl}
              alt={caption}
              loading="lazy"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth) setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
              }}
            />
            <div className="rich-img-overlay" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="rich-overlay-btn"
                title={t('zoomInspect')}
                onClick={() => openImageLightbox(rawSrc, caption)}
              >
                <ZoomIn size={13} />
                {t('zoomInspect')}
              </button>
              {canUpdateContext && (
                <button
                  type="button"
                  className="rich-overlay-btn"
                  title={t('cite')}
                  onClick={() => citeMedia({ title: caption, rawSrc, kind: 'image' })}
                >
                  <MessageSquarePlus size={13} />
                  {t('cite')}
                </button>
              )}
            </div>
          </div>
        )}

        <figcaption className="rich-figcaption">
          <span className="rich-caption-text" title={caption}>
            {caption}
          </span>
          <span className="rich-caption-meta">
            {naturalSize ? `${naturalSize.w}×${naturalSize.h}` : ''}
            {naturalSize && meta?.sizeBytes ? ' · ' : ''}
            {meta?.sizeBytes ? formatBytes(meta.sizeBytes) : ''}
          </span>
        </figcaption>
      </figure>
    </NodeViewWrapper>
  );
};

export const RichImageExtension = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(RichImageNodeView);
  },
});

// ---------------------------------------------------------------------------
// 2. RichCodeBlockNodeView — Copy Button + Live Mermaid SVG Renderer
// ---------------------------------------------------------------------------
const RichCodeBlockNodeView: React.FC<NodeViewProps> = ({ node, selected }) => {
  const { t } = useI18n();
  const { theme, openMermaidLightbox } = useMedia();
  const language: string = (node.attrs.language || '').trim();
  const isMermaid = language.toLowerCase() === 'mermaid';
  const codeText = node.textContent || '';

  const [copied, setCopied] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [svg, setSvg] = useState<string>('');
  const [mmdErr, setMmdErr] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (!isMermaid) return;
    const trimmed = codeText.trim();
    if (!trimmed) {
      setSvg('');
      setMmdErr(null);
      return;
    }
    let alive = true;
    setRendering(true);
    const timer = window.setTimeout(() => {
      void renderMermaidSafe(trimmed, theme)
        .then((renderedSvg) => {
          if (alive) {
            setSvg(renderedSvg);
            setMmdErr(null);
            setRendering(false);
          }
        })
        .catch((e: any) => {
          if (alive) {
            setMmdErr(e?.message || 'Mermaid render error');
            setRendering(false);
          }
        });
    }, 180);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [codeText, isMermaid, theme]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = codeText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      } finally {
        ta.remove();
      }
    }
  };

  return (
    <NodeViewWrapper className={`rich-code-card ${isMermaid ? 'is-mermaid' : ''} ${selected ? 'selected' : ''}`}>
      <div className="rich-code-header" contentEditable={false}>
        <span className="rich-code-lang">
          {isMermaid ? 'MERMAID DIAGRAM' : (language || 'TEXT').toUpperCase()}
        </span>
        <div className="rich-code-actions">
          {isMermaid && svg && (
            <button
              type="button"
              className="rich-code-btn"
              title={t('mermaidZoom')}
              onClick={() => openMermaidLightbox(svg, 'Mermaid Diagram')}
            >
              <Maximize2 size={12} />
              {t('mermaidZoom')}
            </button>
          )}
          {isMermaid && (
            <button
              type="button"
              className="rich-code-btn"
              onClick={() => setShowSource((v) => !v)}
            >
              {showSource ? <Eye size={12} /> : <Code2 size={12} />}
              {showSource ? t('mermaidHideSource') : t('mermaidEditSource')}
            </button>
          )}
          <button type="button" className="rich-code-btn" onClick={() => void handleCopy()}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? t('copied') : t('copy')}
          </button>
        </div>
      </div>

      {isMermaid && (
        <div className="mermaid-preview-box" contentEditable={false}>
          {svg ? (
            <div
              className="mermaid-svg-host"
              title={t('mermaidZoom')}
              onClick={() => openMermaidLightbox(svg, 'Mermaid Diagram')}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : rendering ? (
            <div className="mermaid-status">
              <Loader2 size={16} className="spin" /> {t('mermaidRendering')}
            </div>
          ) : mmdErr ? (
            <div className="mermaid-status error">
              <AlertCircle size={15} />
              <span>{t('mermaidSyntaxErr', { err: mmdErr.slice(0, 120) })}</span>
            </div>
          ) : (
            <div className="mermaid-status">{t('mermaidEmptyHint')}</div>
          )}
        </div>
      )}

      <pre
        className="rich-code-pre"
        style={isMermaid && !showSource && !mmdErr && svg ? { display: 'none' } : undefined}
      >
        <NodeViewContent as="code" />
      </pre>
    </NodeViewWrapper>
  );
};

export const RichCodeBlockExtension = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(RichCodeBlockNodeView);
  },
});

// ---------------------------------------------------------------------------
// 3. CalloutExtension — Styles GitHub/Notion `[!NOTE]` `[!WARNING]` quotes
//    via lossless ProseMirror Decorations (zero Markdown mutation)
// ---------------------------------------------------------------------------
const CALLOUT_KEY = new PluginKey('ks-callout-decorations');
const CALLOUT_RE = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i;

export const CalloutExtension = Extension.create({
  name: 'ksCalloutDecorations',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: CALLOUT_KEY,
        props: {
          decorations(state) {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name === 'blockquote') {
                const m = node.textContent.match(CALLOUT_RE);
                if (m) {
                  const kind = m[1].toLowerCase();
                  decos.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      class: `callout callout-${kind}`,
                      'data-callout': kind,
                    }),
                  );
                }
              }
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});
