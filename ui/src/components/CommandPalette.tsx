import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  FileText,
  Star,
  Clock,
  Plus,
  Settings2,
  Maximize2,
  Globe,
  FolderOpen,
  X,
  CornerDownLeft,
} from 'lucide-react';
import type { PinItem, RecentItem, SearchHit } from '../types';
import { useI18n } from '../i18n';

interface CommandPaletteProps {
  activeSpaceId: string;
  activeSpaceName: string;
  pinned: PinItem[];
  recent: RecentItem[];
  wideMode: boolean;
  onSearch: (query: string, allSpaces: boolean) => Promise<SearchHit[]>;
  onSelectPage: (pagePath: string, spaceId?: string) => void;
  onNewPage: () => void;
  onManageSpaces: () => void;
  onToggleWide: () => void;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  snippet?: string;
  badge?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  activeSpaceName,
  pinned,
  recent,
  wideMode,
  onSearch,
  onSelectPage,
  onNewPage,
  onManageSpaces,
  onToggleWide,
  onClose,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [allSpaces, setAllSpaces] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setHits([]);
      setLoading(false);
      setActiveIdx(0);
      return;
    }
    let alive = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void onSearch(q, allSpaces)
        .then((res) => {
          if (alive) {
            setHits(res || []);
            setActiveIdx(0);
          }
        })
        .catch(() => {
          if (alive) setHits([]);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 90);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [allSpaces, onSearch, query]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim();
    if (q) {
      return hits.map((h) => ({
        id: `hit:${h.spaceId}:${h.pagePath}`,
        group: allSpaces ? t('groupAllResults') : t('groupSpaceResults', { name: activeSpaceName }),
        title: h.title,
        subtitle: h.pagePath,
        snippet: h.snippet,
        badge: allSpaces ? h.spaceName : undefined,
        icon: <FileText size={15} />,
        run: () => {
          onSelectPage(h.pagePath, h.spaceId);
          onClose();
        },
      }));
    }

    const out: PaletteItem[] = [];
    for (const p of pinned) {
      out.push({
        id: `pin:${p.pagePath}`,
        group: t('pinnedSec'),
        title: p.title,
        subtitle: p.pagePath,
        icon: <Star size={14} style={{ color: '#eab308' }} />,
        run: () => {
          onSelectPage(p.pagePath);
          onClose();
        },
      });
    }
    for (const r of recent.slice(0, 6)) {
      if (pinned.some((p) => p.pagePath === r.pagePath)) continue;
      out.push({
        id: `rec:${r.pagePath}`,
        group: t('recentSec'),
        title: r.title,
        subtitle: r.pagePath,
        icon: <Clock size={14} />,
        run: () => {
          onSelectPage(r.pagePath);
          onClose();
        },
      });
    }
    out.push(
      {
        id: 'act:new',
        group: t('groupQuickActions'),
        title: t('newPage'),
        subtitle: t('actNewPageDesc', { name: activeSpaceName }),
        icon: <Plus size={14} />,
        run: () => {
          onClose();
          onNewPage();
        },
      },
      {
        id: 'act:wide',
        group: t('groupQuickActions'),
        title: wideMode ? t('actWideOn') : t('actWideOff'),
        subtitle: t('actWideDesc'),
        icon: <Maximize2 size={14} />,
        run: () => {
          onToggleWide();
          onClose();
        },
      },
      {
        id: 'act:spaces',
        group: t('groupQuickActions'),
        title: t('actManageSpaces'),
        subtitle: t('actManageSpacesDesc'),
        icon: <Settings2 size={14} />,
        run: () => {
          onClose();
          onManageSpaces();
        },
      },
    );
    return out;
  }, [
    activeSpaceName,
    allSpaces,
    hits,
    onClose,
    onManageSpaces,
    onNewPage,
    onSelectPage,
    onToggleWide,
    pinned,
    query,
    recent,
    t,
    wideMode,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items.length > 0) {
        e.preventDefault();
        const item = items[activeIdx] || items[0];
        item?.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, items, onClose]);

  let lastGroup = '';

  return (
    <div className="spotlight-backdrop" onClick={onClose}>
      <div className="spotlight-card" onClick={(e) => e.stopPropagation()}>
        <div className="spotlight-input-row">
          <Search size={17} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            className="spotlight-input"
            placeholder={t('spotlightPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className={`spotlight-scope-btn ${allSpaces ? 'active' : ''}`}
            onClick={() => setAllSpaces((v) => !v)}
          >
            {allSpaces ? <Globe size={13} /> : <FolderOpen size={13} />}
            <span>{allSpaces ? t('scopeAll') : t('scopeCurrent')}</span>
          </button>
          {query && (
            <button type="button" className="icon-btn" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="spotlight-list">
          {loading && query.trim() && (
            <div className="spotlight-empty">{t('searchingIndex')}</div>
          )}
          {!loading && query.trim() && items.length === 0 && (
            <div className="spotlight-empty">{t('noSearchHits', { q: query.trim() })}</div>
          )}
          {items.map((item, idx) => {
            const showHeader = item.group !== lastGroup;
            lastGroup = item.group;
            return (
              <React.Fragment key={item.id}>
                {showHeader && <div className="spotlight-group">{item.group}</div>}
                <button
                  type="button"
                  className={`spotlight-row ${idx === activeIdx ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => item.run()}
                >
                  <span className="spotlight-row-icon">{item.icon}</span>
                  <span className="spotlight-row-main">
                    <span className="spotlight-row-head">
                      <span className="spotlight-row-title">{item.title}</span>
                      {item.badge && <span className="spotlight-badge">{item.badge}</span>}
                    </span>
                    {item.subtitle && (
                      <span className="spotlight-row-path">{item.subtitle}</span>
                    )}
                    {item.snippet && (
                      <span className="spotlight-row-snippet">{item.snippet}</span>
                    )}
                  </span>
                  {idx === activeIdx && (
                    <span className="spotlight-enter-hint">
                      <CornerDownLeft size={12} />
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="spotlight-footer">
          <span>{t('hintNav')}</span>
          <span>{t('hintOpen')}</span>
          <span>{t('hintClose')}</span>
          <span style={{ marginLeft: 'auto' }}>{t('hintShortcut')}</span>
        </div>
      </div>
    </div>
  );
};
