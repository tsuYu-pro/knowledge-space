import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import type { LightboxEntry, MediaItem, UploadedAsset } from '../types';

export interface MediaContextValue {
  spaceId: string;
  pagePath: string;
  mediaItems: MediaItem[];
  theme: 'light' | 'dark';
  canUpdateContext: boolean;
  canSendMessage: boolean;
  getCachedImage: (rawSrc: string) => string | undefined;
  loadImage: (rawSrc: string) => Promise<string>;
  seedImageCache: (rawSrc: string, dataUri: string) => void;
  getCachedVideoUrl: (rawSrc: string) => string | undefined;
  loadVideo: (rawSrc: string, onProgress?: (pct: number) => void) => Promise<string>;
  openImageLightbox: (rawSrc: string, title?: string) => void;
  openVideoLightbox: (rawSrc: string, title?: string) => void;
  openMermaidLightbox: (svgMarkup: string, title?: string) => void;
  citeMedia: (item: { title: string; rawSrc?: string; kind: string; note?: string }) => void;
  captureVideoFrame: (dataUrl: string, fileName: string, timeLabel: string) => Promise<UploadedAsset | null>;
}

const MediaContext = createContext<MediaContextValue | null>(null);

export function useMedia(): MediaContextValue {
  const ctx = useContext(MediaContext);
  if (!ctx) throw new Error('useMedia must be used within MediaProvider');
  return ctx;
}

export function isVideoPath(src: string): boolean {
  const clean = String(src || '').split('?')[0].split('#')[0].toLowerCase();
  return /\.(mp4|webm|mov|ogg|ogv|m4v|mkv)$/.test(clean);
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const len = bin.length;
  const out = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

interface MediaProviderProps {
  spaceId: string;
  pagePath: string;
  mediaItems: MediaItem[];
  theme: 'light' | 'dark';
  canUpdateContext: boolean;
  canSendMessage: boolean;
  callTool: (name: string, args: Record<string, unknown>) => Promise<any>;
  onOpenLightbox: (entries: LightboxEntry[], startIndex: number) => void;
  onCiteMedia: (item: { title: string; rawSrc?: string; kind: string; note?: string }) => void;
  onCaptureVideoFrame: (dataUrl: string, fileName: string, timeLabel: string) => Promise<UploadedAsset | null>;
  children: React.ReactNode;
}

export const MediaProvider: React.FC<MediaProviderProps> = ({
  spaceId,
  pagePath,
  mediaItems,
  theme,
  canUpdateContext,
  canSendMessage,
  callTool,
  onOpenLightbox,
  onCiteMedia,
  onCaptureVideoFrame,
  children,
}) => {
  const imageCacheRef = useRef<Map<string, string>>(new Map());
  const imageInFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const videoBlobCacheRef = useRef<Map<string, string>>(new Map());
  const videoInFlightRef = useRef<Map<string, Promise<string>>>(new Map());

  // Clean up object URLs on unmount
  useEffect(() => {
    const blobs = videoBlobCacheRef.current;
    return () => {
      for (const u of blobs.values()) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
      blobs.clear();
    };
  }, []);

  const makeKey = useCallback(
    (rawSrc: string) => `${spaceId}|${pagePath}|${rawSrc}`,
    [spaceId, pagePath],
  );

  const getCachedImage = useCallback(
    (rawSrc: string) => {
      if (!rawSrc) return undefined;
      if (rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) return rawSrc;
      return imageCacheRef.current.get(makeKey(rawSrc));
    },
    [makeKey],
  );

  const seedImageCache = useCallback(
    (rawSrc: string, dataUri: string) => {
      if (!rawSrc || !dataUri) return;
      imageCacheRef.current.set(makeKey(rawSrc), dataUri);
    },
    [makeKey],
  );

  const loadImage = useCallback(
    async (rawSrc: string): Promise<string> => {
      if (!rawSrc) throw new Error('Empty image source');
      if (rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) return rawSrc;
      if (/^https?:\/\//i.test(rawSrc)) return rawSrc;

      const key = makeKey(rawSrc);
      const cached = imageCacheRef.current.get(key);
      if (cached) return cached;

      const existing = imageInFlightRef.current.get(key);
      if (existing) return existing;

      const p = (async () => {
        const res = await callTool('app_load_media', {
          spaceId,
          pagePath,
          src: rawSrc,
        });
        if (!res?.dataUri) {
          throw new Error('Failed to load image data');
        }
        // Cap in-memory browser cache at 120 images
        if (imageCacheRef.current.size > 120) {
          const oldest = imageCacheRef.current.keys().next().value;
          if (oldest) imageCacheRef.current.delete(oldest);
        }
        imageCacheRef.current.set(key, res.dataUri);
        return res.dataUri as string;
      })();

      imageInFlightRef.current.set(key, p);
      try {
        return await p;
      } finally {
        imageInFlightRef.current.delete(key);
      }
    },
    [callTool, makeKey, pagePath, spaceId],
  );

  const getCachedVideoUrl = useCallback(
    (rawSrc: string) => {
      if (!rawSrc) return undefined;
      if (rawSrc.startsWith('blob:') || rawSrc.startsWith('data:')) return rawSrc;
      return videoBlobCacheRef.current.get(makeKey(rawSrc));
    },
    [makeKey],
  );

  const loadVideo = useCallback(
    async (rawSrc: string, onProgress?: (pct: number) => void): Promise<string> => {
      if (!rawSrc) throw new Error('Empty video source');
      if (rawSrc.startsWith('blob:') || rawSrc.startsWith('data:')) return rawSrc;
      if (/^https?:\/\//i.test(rawSrc)) return rawSrc;

      const key = makeKey(rawSrc);
      const cached = videoBlobCacheRef.current.get(key);
      if (cached) {
        onProgress?.(100);
        return cached;
      }

      const existing = videoInFlightRef.current.get(key);
      if (existing) return existing;

      const p = (async () => {
        const chunks: BlobPart[] = [];
        let offset = 0;
        let mimeType = 'video/mp4';
        const chunkLen = 1200000; // 1.2 MB per MCP call
        let guard = 0;

        while (guard < 200) {
          guard++;
          const res = await callTool('app_load_media_chunk', {
            spaceId,
            pagePath,
            src: rawSrc,
            offset,
            length: chunkLen,
          });
          if (res?.mimeType) mimeType = res.mimeType;
          if (res?.chunkBase64) {
            chunks.push(base64ToBytes(res.chunkBase64));
          }
          offset += Number(res?.bytesRead || 0);
          const total = Number(res?.totalBytes || 0);
          if (total > 0) {
            onProgress?.(Math.min(99, Math.round((offset / total) * 100)));
          }
          if (res?.done || !res?.bytesRead) break;
        }

        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        videoBlobCacheRef.current.set(key, url);
        onProgress?.(100);
        return url;
      })();

      videoInFlightRef.current.set(key, p);
      try {
        return await p;
      } finally {
        videoInFlightRef.current.delete(key);
      }
    },
    [callTool, makeKey, pagePath, spaceId],
  );

  const buildGalleryEntries = useCallback((): LightboxEntry[] => {
    return (mediaItems || [])
      .filter((m) => m.exists)
      .map((m) => ({
        id: m.rawSrc,
        kind: m.kind,
        title: m.alt || m.fileName,
        rawSrc: m.rawSrc,
        srcUrl: m.kind === 'image' ? getCachedImage(m.rawSrc) : getCachedVideoUrl(m.rawSrc),
        sizeBytes: m.sizeBytes,
        mimeType: m.mimeType,
        fileName: m.fileName,
      }));
  }, [getCachedImage, getCachedVideoUrl, mediaItems]);

  const openImageLightbox = useCallback(
    (rawSrc: string, title?: string) => {
      const entries = buildGalleryEntries();
      let idx = entries.findIndex((e) => e.rawSrc === rawSrc);
      if (idx === -1) {
        entries.push({
          id: rawSrc,
          kind: 'image',
          title: title || rawSrc.split('/').pop() || 'Image',
          rawSrc,
          srcUrl: getCachedImage(rawSrc),
        });
        idx = entries.length - 1;
      }
      onOpenLightbox(entries, idx);
    },
    [buildGalleryEntries, getCachedImage, onOpenLightbox],
  );

  const openVideoLightbox = useCallback(
    (rawSrc: string, title?: string) => {
      const entries = buildGalleryEntries();
      let idx = entries.findIndex((e) => e.rawSrc === rawSrc);
      if (idx === -1) {
        entries.push({
          id: rawSrc,
          kind: 'video',
          title: title || rawSrc.split('/').pop() || 'Video',
          rawSrc,
          srcUrl: getCachedVideoUrl(rawSrc),
        });
        idx = entries.length - 1;
      }
      onOpenLightbox(entries, idx);
    },
    [buildGalleryEntries, getCachedVideoUrl, onOpenLightbox],
  );

  const openMermaidLightbox = useCallback(
    (svgMarkup: string, title?: string) => {
      onOpenLightbox(
        [
          {
            id: `mermaid-${Date.now()}`,
            kind: 'mermaid',
            title: title || 'Mermaid Diagram',
            svgMarkup,
          },
        ],
        0,
      );
    },
    [onOpenLightbox],
  );

  const value = useMemo<MediaContextValue>(
    () => ({
      spaceId,
      pagePath,
      mediaItems,
      theme,
      canUpdateContext,
      canSendMessage,
      getCachedImage,
      loadImage,
      seedImageCache,
      getCachedVideoUrl,
      loadVideo,
      openImageLightbox,
      openVideoLightbox,
      openMermaidLightbox,
      citeMedia: onCiteMedia,
      captureVideoFrame: onCaptureVideoFrame,
    }),
    [
      spaceId,
      pagePath,
      mediaItems,
      theme,
      canUpdateContext,
      canSendMessage,
      getCachedImage,
      loadImage,
      seedImageCache,
      getCachedVideoUrl,
      loadVideo,
      openImageLightbox,
      openVideoLightbox,
      openMermaidLightbox,
      onCiteMedia,
      onCaptureVideoFrame,
    ],
  );

  return <MediaContext.Provider value={value}>{children}</MediaContext.Provider>;
};
