import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import {
  PanelLeft,
  PanelLeftClose,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  FileText,
  Folder,
  FolderOpen,
  Layers,
  Search,
  Plus,
  RefreshCw,
  Code2,
  Eye,
  MessageSquarePlus,
  Send,
  Settings2,
  Trash2,
  Pencil,
  Check,
  Loader2,
  ListTree,
  X,
  BookOpen,
  Star,
  Clock,
  Images,
  ImagePlus,
  Maximize2,
  Minimize2,
  Film,
  MoreHorizontal,
  AlertTriangle,
  Cloud,
} from 'lucide-react';
import { SpaceEditor, type SpaceEditorHandle } from './components/SpaceEditor';
import { SpaceModal } from './components/SpaceModal';
import { MediaProvider } from './components/MediaContext';
import { MediaLightbox } from './components/MediaLightbox';
import { MediaGalleryModal } from './components/MediaGalleryModal';
import { CommandPalette } from './components/CommandPalette';
import { VideoPlayer } from './components/VideoPlayer';
import { PageContextMenu, type ContextMenuTarget } from './components/PageContextMenu';
import { I18nProvider, LANG_OPTIONS, resolveLang, useI18n } from './i18n';
import type {
  BootstrapPayload,
  CloudDriveInfo,
  CloudSpaceCandidate,
  FolderOption,
  LangCode,
  LightboxEntry,
  PageData,
  PinItem,
  RecentItem,
  SearchHit,
  SpaceInfo,
  TreeNode,
  UploadedAsset,
} from './types';

function collectAncestorFolders(pagePath: string | null): string[] {
  if (!pagePath) return [];
  const parts = pagePath.split('/');
  const out: string[] = [];
  let acc = '';
  for (let i = 0; i < parts.length - 1; i++) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    out.push(acc);
  }
  return out;
}

function detectInitialTheme(): 'light' | 'dark' {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

interface NavEntry {
  spaceId: string;
  pagePath: string;
}

const SpaceWorkbench: React.FC = () => {
  const { lang, setLang, t } = useI18n();
  const appRef = useRef<App | null>(null);
  const editorHandleRef = useRef<SpaceEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docScrollRef = useRef<HTMLDivElement | null>(null);

  const [connected, setConnected] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(detectInitialTheme);
  const [canUpdateContext, setCanUpdateContext] = useState(false);
  const [canSendMessage, setCanSendMessage] = useState(false);
  const [canOpenLinks, setCanOpenLinks] = useState(false);

  const [spaces, setSpaces] = useState<SpaceInfo[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState<string>('');
  const activeSpaceIdRef = useRef<string>('');
  const [activeSpaceName, setActiveSpaceName] = useState<string>('Knowledge Space');
  const [activeCloudProvider, setActiveCloudProvider] = useState<
    'google_drive' | 'onedrive' | 'icloud' | 'dropbox' | null
  >(null);
  const [cloudDriveRoot, setCloudDriveRoot] = useState<string | null>(null);
  const [cloudDrives, setCloudDrives] = useState<CloudDriveInfo[]>([]);
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [folders, setFolders] = useState<FolderOption[]>([]);
  const [pinned, setPinned] = useState<PinItem[]>([]);
  const [recent, setRecent] = useState<RecentItem[]>([]);

  const [page, setPage] = useState<PageData | null>(null);
  const [pageVersion, setPageVersion] = useState(0);
  const [titleDraft, setTitleDraft] = useState('');
  const [bodyDraft, setBodyDraft] = useState('');
  const [rawDraft, setRawDraft] = useState('');
  const [viewMode, setViewMode] = useState<'visual' | 'raw'>('visual');
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved'>('idle');

  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 780);
  const [isNarrow, setIsNarrow] = useState(() => window.innerWidth < 780);
  const [outlineOpen, setOutlineOpen] = useState(() => window.innerWidth >= 1120);
  const [wideMode, setWideMode] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showPinnedSec, setShowPinnedSec] = useState(true);
  const [showRecentSec, setShowRecentSec] = useState(false);

  // Navigation history stack (Back / Forward)
  const [navStack, setNavStack] = useState<{ items: NavEntry[]; idx: number }>({
    items: [],
    idx: -1,
  });

  // Modals & Overlays
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ entries: LightboxEntry[]; index: number } | null>(null);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [spaceModalTab, setSpaceModalTab] = useState<'list' | 'cloud'>('list');
  const [newPageModal, setNewPageModal] = useState<{ open: boolean; parentFolder: string }>({
    open: false,
    parentFolder: '',
  });
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageAsFolder, setNewPageAsFolder] = useState(false);

  // Custom Context Menu, Rename/Move Modal & Delete Confirm Modal (no native prompt/confirm)
  const [ctxMenu, setCtxMenu] = useState<ContextMenuTarget | null>(null);
  const [renameModal, setRenameModal] = useState<{
    open: boolean;
    pagePath: string | null;
    folderPath: string;
    kind: 'page' | 'folder-page' | 'folder';
    title: string;
    targetFolder: string;
    busy: boolean;
  }>({
    open: false,
    pagePath: null,
    folderPath: '',
    kind: 'page',
    title: '',
    targetFolder: '',
    busy: false,
  });
  const [deleteModal, setDeleteModal] = useState<{
    open: boolean;
    title: string;
    pagePath: string | null;
    folderPath: string;
    kind: 'page' | 'folder-page' | 'folder';
    permanent: boolean;
    busy: boolean;
  }>({
    open: false,
    title: '',
    pagePath: null,
    folderPath: '',
    kind: 'page',
    permanent: false,
    busy: false,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const gotToolEventRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef({
    spaceId: '',
    pagePath: '',
    title: '',
    body: '',
    raw: '',
    frontmatterRaw: '',
    viewMode: 'visual' as 'visual' | 'raw',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2400);
  }, []);

  useEffect(() => {
    const onResize = () => {
      setIsNarrow(window.innerWidth < 780);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const callTool = useCallback(async (name: string, args: Record<string, unknown> = {}) => {
    const app = appRef.current;
    if (!app) throw new Error('MCP App not connected');
    const res = await app.callServerTool({ name, arguments: args });
    if (res.isError) {
      const firstText = (res.content || []).find((c: any) => c.type === 'text') as any;
      throw new Error(firstText?.text || `Tool ${name} failed`);
    }
    return (res.structuredContent || {}) as any;
  }, []);

  const pushHistory = useCallback((spaceId: string, pagePath: string) => {
    setNavStack((prev) => {
      const cur = prev.items[prev.idx];
      if (cur && cur.spaceId === spaceId && cur.pagePath === pagePath) return prev;
      const sliced = prev.items.slice(0, prev.idx + 1);
      sliced.push({ spaceId, pagePath });
      const capped = sliced.length > 50 ? sliced.slice(sliced.length - 50) : sliced;
      return { items: capped, idx: capped.length - 1 };
    });
  }, []);

  const applyPage = useCallback(
    (nextPage: PageData | null, bumpVersion = true, recordHistory = true) => {
      setPage(nextPage);
      dirtyRef.current = false;
      setSaveState('idle');
      if (nextPage) {
        setTitleDraft(nextPage.title);
        setBodyDraft(nextPage.body);
        setRawDraft(nextPage.raw || `# ${nextPage.title}\n\n${nextPage.body}\n`);
        latestDraftRef.current = {
          spaceId: nextPage.spaceId,
          pagePath: nextPage.pagePath,
          title: nextPage.title,
          body: nextPage.body,
          raw: nextPage.raw || `# ${nextPage.title}\n\n${nextPage.body}\n`,
          frontmatterRaw: nextPage.frontmatterRaw || '',
          viewMode: 'visual',
        };
        if (bumpVersion) {
          setPageVersion((v) => v + 1);
          docScrollRef.current?.scrollTo({ top: 0 });
        }
        if (recordHistory) {
          pushHistory(nextPage.spaceId, nextPage.pagePath);
        }
        const ancestors = collectAncestorFolders(nextPage.pagePath);
        if (ancestors.length) {
          setExpanded((prev) => {
            const next = { ...prev };
            for (const a of ancestors) next[a] = true;
            return next;
          });
        }
      }
    },
    [pushHistory],
  );

  const applyBootstrap = useCallback(
    (payload: BootstrapPayload) => {
      if (payload.spaces) setSpaces(payload.spaces);
      if (payload.activeSpaceId) {
        setActiveSpaceId(payload.activeSpaceId);
        activeSpaceIdRef.current = payload.activeSpaceId;
      }
      if (payload.activeSpaceName) setActiveSpaceName(payload.activeSpaceName);
      if (payload.activeCloudProvider !== undefined) {
        setActiveCloudProvider(payload.activeCloudProvider || null);
      }
      if (payload.cloudDriveRoot !== undefined) setCloudDriveRoot(payload.cloudDriveRoot);
      if (payload.cloudDrives) setCloudDrives(payload.cloudDrives);
      if (payload.language) setLang(resolveLang(payload.language));
      if (payload.tree) setTree(payload.tree);
      if (typeof payload.pageCount === 'number') setPageCount(payload.pageCount);
      if (payload.folders) setFolders(payload.folders);
      if (payload.pinned) setPinned(payload.pinned);
      if (payload.recent) setRecent(payload.recent);
      applyPage(payload.page || null, true, true);
      setLoading(false);
      setErrorMsg(null);
    },
    [applyPage, setLang],
  );

  const flushSave = useCallback(async () => {
    if (!dirtyRef.current) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const d = latestDraftRef.current;
    if (!d.spaceId || !d.pagePath) return;
    dirtyRef.current = false;
    setSaveState('saving');
    try {
      const payload =
        d.viewMode === 'raw'
          ? { spaceId: d.spaceId, pagePath: d.pagePath, rawFullMarkdown: d.raw }
          : {
              spaceId: d.spaceId,
              pagePath: d.pagePath,
              title: d.title,
              bodyMarkdown: d.body,
              frontmatterRaw: d.frontmatterRaw,
            };
      const res = await callTool('app_save_page', payload);
      if (res?.page) {
        setPage((cur) =>
          cur && cur.pagePath === res.page.pagePath
            ? {
                ...cur,
                title: res.page.title,
                headings: res.page.headings,
                mediaItems: res.page.mediaItems || cur.mediaItems,
                wordCount: res.page.wordCount,
                readingMinutes: res.page.readingMinutes,
                updatedAt: res.page.updatedAt,
                mtimeMs: res.page.mtimeMs,
                raw: res.page.raw,
                frontmatterRaw: res.page.frontmatterRaw,
              }
            : cur,
        );
        latestDraftRef.current.frontmatterRaw = res.page.frontmatterRaw || '';
        latestDraftRef.current.raw = res.page.raw || latestDraftRef.current.raw;
      }
      setSaveState('saved');
    } catch (e: any) {
      dirtyRef.current = true;
      setSaveState('dirty');
      showToast(e?.message || String(e));
    }
  }, [callTool, showToast]);

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    setSaveState('dirty');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void flushSave();
    }, 800);
  }, [flushSave]);

  const openPage = useCallback(
    async (pagePath: string, spaceIdOverride?: string, recordHistory = true) => {
      await flushSave();
      const sid = spaceIdOverride || activeSpaceIdRef.current;
      if (spaceIdOverride && spaceIdOverride !== activeSpaceIdRef.current) {
        try {
          const res = await callTool('app_bootstrap', { spaceId: spaceIdOverride, pagePath });
          applyBootstrap(res as BootstrapPayload);
          if (isNarrow) setSidebarOpen(false);
        } catch (e: any) {
          showToast(e?.message || String(e));
        }
        return;
      }
      try {
        const res = await callTool('app_read_page', { spaceId: sid, pagePath });
        if (res?.recent) setRecent(res.recent);
        if (res?.page) {
          setViewMode('visual');
          applyPage(res.page, true, recordHistory);
          if (isNarrow) setSidebarOpen(false);
        }
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [applyBootstrap, applyPage, callTool, flushSave, isNarrow, showToast],
  );

  const goBack = useCallback(() => {
    if (navStack.idx <= 0) return;
    const nextIdx = navStack.idx - 1;
    const target = navStack.items[nextIdx];
    if (!target) return;
    setNavStack((prev) => ({ ...prev, idx: nextIdx }));
    void openPage(target.pagePath, target.spaceId, false);
  }, [navStack, openPage]);

  const goForward = useCallback(() => {
    if (navStack.idx < 0 || navStack.idx >= navStack.items.length - 1) return;
    const nextIdx = navStack.idx + 1;
    const target = navStack.items[nextIdx];
    if (!target) return;
    setNavStack((prev) => ({ ...prev, idx: nextIdx }));
    void openPage(target.pagePath, target.spaceId, false);
  }, [navStack, openPage]);

  const switchSpace = useCallback(
    async (spaceId: string) => {
      await flushSave();
      setLoading(true);
      try {
        const res = await callTool('app_bootstrap', { spaceId });
        applyBootstrap(res as BootstrapPayload);
      } catch (e: any) {
        setErrorMsg(e?.message || String(e));
        setLoading(false);
      }
    },
    [applyBootstrap, callTool, flushSave],
  );

  const refreshCurrent = useCallback(async () => {
    await flushSave();
    setRefreshing(true);
    try {
      const res = await callTool('app_bootstrap', {
        spaceId: activeSpaceIdRef.current || undefined,
        pagePath: page?.pagePath || undefined,
        forceRefresh: true,
      });
      applyBootstrap(res as BootstrapPayload);
      showToast(t('toastRefreshed'));
    } catch (e: any) {
      showToast(e?.message || String(e));
    } finally {
      setRefreshing(false);
    }
  }, [applyBootstrap, callTool, flushSave, page?.pagePath, showToast, t]);

  const handleSelectLanguage = useCallback(
    async (nextCode: LangCode) => {
      setLang(nextCode);
      const opt = LANG_OPTIONS.find((o) => o.code === nextCode);
      try {
        await callTool('app_set_language', { language: nextCode });
      } catch {
        // local state already updated
      }
      if (opt) {
        // Show confirmation in the newly selected language on next tick or directly
        showToast(opt.label);
      }
    },
    [callTool, setLang, showToast],
  );

  const handleRescanCloud = useCallback(async (): Promise<CloudDriveInfo[]> => {
    const res = await callTool('app_detect_cloud', {});
    const drives = (res?.cloudDrives || []) as CloudDriveInfo[];
    setCloudDrives(drives);
    if (res?.cloudDriveRoot !== undefined) setCloudDriveRoot(res.cloudDriveRoot);
    showToast(t('toastCloudRefreshed', { n: drives.length }));
    return drives;
  }, [callTool, showToast, t]);

  const handleScanCloudSpaces = useCallback(
    async (cloudPath: string): Promise<CloudSpaceCandidate[]> => {
      const res = await callTool('app_scan_cloud_spaces', { cloudPath });
      return (res?.candidates || []) as CloudSpaceCandidate[];
    },
    [callTool],
  );

  const togglePinPage = useCallback(
    async (targetPath: string, targetTitle: string) => {
      try {
        const res = await callTool('app_toggle_pin', {
          spaceId: activeSpaceIdRef.current,
          pagePath: targetPath,
          title: targetTitle,
        });
        if (res?.pinned) {
          setPinned(res.pinned);
          const nowPinned = res.pinned.some((p: PinItem) => p.pagePath === targetPath);
          showToast(nowPinned ? t('toastPinned') : t('toastUnpinned'));
        }
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [callTool, showToast, t],
  );

  const togglePinCurrent = useCallback(async () => {
    if (!page) return;
    await togglePinPage(page.pagePath, titleDraft || page.title);
  }, [page, titleDraft, togglePinPage]);

  // Connect MCP App SDK
  useEffect(() => {
    let cancelled = false;
    const app = new App({ name: 'Knowledge Space', version: '1.0.0' }, {});
    appRef.current = app;

    const applyHostCtx = (ctx: any) => {
      if (!ctx) return;
      if (ctx.theme) {
        applyDocumentTheme(ctx.theme);
        document.documentElement.setAttribute('data-theme', ctx.theme);
        setTheme(ctx.theme === 'dark' ? 'dark' : 'light');
      }
      if (ctx.styles?.variables) {
        applyHostStyleVariables(ctx.styles.variables);
      }
    };

    app.ontoolinput = () => {
      gotToolEventRef.current = true;
    };

    app.ontoolresult = (result: any) => {
      if (cancelled) return;
      gotToolEventRef.current = true;
      const sc = result?.structuredContent as BootstrapPayload | undefined;
      if (sc && sc.activeSpaceId) {
        applyBootstrap(sc);
      }
    };

    app.onhostcontextchanged = (ctx: any) => {
      applyHostCtx(ctx);
    };

    let fallbackTimer: number | null = null;
    void app
      .connect()
      .then(() => {
        if (cancelled) return;
        setConnected(true);
        const caps = app.getHostCapabilities();
        setCanUpdateContext(Boolean((caps as any)?.updateModelContext));
        setCanSendMessage(Boolean((caps as any)?.message));
        setCanOpenLinks(Boolean((caps as any)?.openLinks));
        applyHostCtx(app.getHostContext());

        fallbackTimer = window.setTimeout(() => {
          if (cancelled || gotToolEventRef.current || activeSpaceIdRef.current) return;
          void app
            .callServerTool({ name: 'app_bootstrap', arguments: {} })
            .then((r: any) => {
              if (!cancelled && r?.structuredContent?.activeSpaceId) {
                applyBootstrap(r.structuredContent as BootstrapPayload);
              }
            })
            .catch((err) => {
              if (!cancelled) {
                setErrorMsg(err?.message || String(err));
                setLoading(false);
              }
            });
        }, 320);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(`Host connection failed: ${err?.message || err}`);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
    };
  }, [applyBootstrap]);

  // Global keyboard shortcuts (Ctrl+S, Ctrl+K, Ctrl+\, Alt+←/→)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void flushSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flushSave, goBack, goForward]);

  const handleSearch = useCallback(
    async (query: string, allSpaces: boolean): Promise<SearchHit[]> => {
      const res = await callTool('app_search', {
        spaceId: activeSpaceIdRef.current,
        query,
        allSpaces,
      });
      return (res?.hits || []) as SearchHit[];
    },
    [callTool],
  );

  // Citation & Message helpers
  const citeToContext = useCallback(
    async (excerpt?: string) => {
      const app = appRef.current;
      if (!app || !page || !canUpdateContext) return;
      const isExcerpt = Boolean(excerpt && excerpt.trim());
      const textBody = isExcerpt
        ? `Excerpt from Knowledge Space "${activeSpaceName}" — "${page.title}" (\`${page.pagePath}\`):\n\n> ${excerpt!.trim().replace(/\n/g, '\n> ')}`
        : `Page from Knowledge Space "${activeSpaceName}" — "${page.title}" (\`${page.pagePath}\`, path: \`${page.absPath}\`):\n\n# ${titleDraft}\n\n${bodyDraft.slice(0, 18000)}`;
      const label = isExcerpt ? `${t('cite')}: ${page.title}` : `Space: ${page.title}`;
      try {
        await app.updateModelContext({
          content: [
            {
              type: 'text',
              text: textBody,
              _meta: { 'com.google.antigravity/ui': { label } },
            } as any,
          ],
        });
        showToast(isExcerpt ? t('toastCitedExcerpt') : t('toastCitedPage'));
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [activeSpaceName, bodyDraft, canUpdateContext, page, showToast, t, titleDraft],
  );

  const citeMediaToContext = useCallback(
    async (item: { title: string; rawSrc?: string; kind: string; note?: string }) => {
      const app = appRef.current;
      if (!app || !page || !canUpdateContext) return;
      const kindLabel = item.kind === 'video' ? 'Video' : item.kind === 'mermaid' ? 'Diagram' : 'Image';
      const textBody = `${kindLabel} reference from Knowledge Space "${activeSpaceName}" — "${page.title}" (\`${page.pagePath}\`):\n- Title: ${item.title}${item.rawSrc ? `\n- Relative path: \`${item.rawSrc}\`` : ''}${item.note ? `\n- Note: ${item.note}` : ''}`;
      try {
        await app.updateModelContext({
          content: [
            {
              type: 'text',
              text: textBody,
              _meta: { 'com.google.antigravity/ui': { label: `${kindLabel}: ${item.title.slice(0, 28)}` } },
            } as any,
          ],
        });
        showToast(t('toastCitedMedia'));
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [activeSpaceName, canUpdateContext, page, showToast, t],
  );

  const sendToChat = useCallback(
    async (excerpt?: string) => {
      const app = appRef.current;
      if (!app || !page || !canSendMessage) return;
      const msg =
        lang === 'ja'
          ? excerpt?.trim()
            ? `Knowledge Space「${activeSpaceName}」のページ「${page.title}」（\`${page.pagePath}\`）の以下の内容について分析または改善案をください：\n\n> ${excerpt.trim().replace(/\n/g, '\n> ')}`
            : `Knowledge Space「${activeSpaceName}」のページ「${page.title}」（\`${page.pagePath}\`）を踏まえて議論したいです。`
          : lang === 'zh-CN'
            ? excerpt?.trim()
              ? `关于 Knowledge Space「${activeSpaceName}」页面《${page.title}》（\`${page.pagePath}\`）中的这段内容，请帮我分析或给出修改建议：\n\n> ${excerpt.trim().replace(/\n/g, '\n> ')}`
              : `请结合 Knowledge Space「${activeSpaceName}」中的页面《${page.title}》（\`${page.pagePath}\`）和我继续讨论。`
            : lang === 'zh-TW'
              ? excerpt?.trim()
                ? `關於 Knowledge Space「${activeSpaceName}」頁面《${page.title}》（\`${page.pagePath}\`）中的這段內容，請幫我分析或提供修改建議：\n\n> ${excerpt.trim().replace(/\n/g, '\n> ')}`
                : `請結合 Knowledge Space「${activeSpaceName}」中的頁面《${page.title}》（\`${page.pagePath}\`）與我繼續討論。`
              : excerpt?.trim()
                ? `Regarding this excerpt from Knowledge Space "${activeSpaceName}" — "${page.title}" (\`${page.pagePath}\`), please analyze or suggest improvements:\n\n> ${excerpt.trim().replace(/\n/g, '\n> ')}`
                : `Let's discuss the page "${page.title}" (\`${page.pagePath}\`) from Knowledge Space "${activeSpaceName}".`;
      try {
        await app.sendMessage({
          role: 'user',
          content: [{ type: 'text', text: msg }],
        });
        showToast(t('toastSentChat'));
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [activeSpaceName, canSendMessage, lang, page, showToast, t],
  );

  const handleNavigateLink = useCallback(
    async (href: string) => {
      if (!page) return;
      try {
        const res = await callTool('app_resolve_link', {
          spaceId: activeSpaceIdRef.current,
          fromPagePath: page.pagePath,
          href,
        });
        if (res?.targetPath) {
          await openPage(res.targetPath);
        } else {
          showToast(`${t('fileMissing')}: ${href}`);
        }
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [callTool, openPage, page, showToast, t],
  );

  const handleOpenExternalLink = useCallback(
    (href: string) => {
      if (canOpenLinks && appRef.current) {
        void appRef.current.openLink({ url: href });
      } else {
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    },
    [canOpenLinks],
  );

  const handleUploadAsset = useCallback(
    async (file: File): Promise<UploadedAsset | null> => {
      if (!page) return null;
      if (file.size > 25 * 1024 * 1024) {
        showToast(t('toastFileTooBig'));
        return null;
      }
      return new Promise<UploadedAsset | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const b64 = String(reader.result || '');
            const res = (await callTool('app_save_asset', {
              spaceId: activeSpaceIdRef.current,
              pagePath: page.pagePath,
              filename: file.name || 'media.png',
              base64Data: b64,
              mimeType: file.type || 'image/png',
            })) as UploadedAsset;
            showToast(res.kind === 'video' ? t('toastSavedVideo') : t('toastSavedImage'));
            resolve(res);
          } catch (e: any) {
            showToast(e?.message || String(e));
            resolve(null);
          }
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    },
    [callTool, page, showToast, t],
  );

  const handleCaptureVideoFrame = useCallback(
    async (dataUrl: string, fileName: string, timeLabel: string): Promise<UploadedAsset | null> => {
      if (!page) return null;
      try {
        const res = (await callTool('app_save_asset', {
          spaceId: activeSpaceIdRef.current,
          pagePath: page.pagePath,
          filename: fileName,
          base64Data: dataUrl,
          mimeType: 'image/png',
        })) as UploadedAsset;
        editorHandleRef.current?.insertAsset(res, `Frame ${timeLabel}`);
        showToast(t('toastCapturedFrame', { t: timeLabel }));
        return res;
      } catch (e: any) {
        showToast(e?.message || String(e));
        return null;
      }
    },
    [callTool, page, showToast, t],
  );

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const uploaded = await handleUploadAsset(file);
      if (uploaded) {
        editorHandleRef.current?.insertAsset(uploaded, file.name);
      }
    }
    e.target.value = '';
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageTitle.trim()) return;
    await flushSave();
    try {
      const res = await callTool('app_create_page', {
        spaceId: activeSpaceIdRef.current,
        parentFolder: newPageModal.parentFolder,
        title: newPageTitle.trim(),
        asFolder: newPageAsFolder,
      });
      if (res?.tree) setTree(res.tree);
      if (typeof res?.pageCount === 'number') setPageCount(res.pageCount);
      if (res?.folders) setFolders(res.folders);
      if (res?.recent) setRecent(res.recent);
      if (res?.page) applyPage(res.page, true, true);
      setNewPageModal({ open: false, parentFolder: '' });
      setNewPageTitle('');
      setNewPageAsFolder(false);
      showToast(t('toastPageCreated'));
    } catch (err: any) {
      showToast(err?.message || String(err));
    }
  };

  const getParentFolderOf = (target: { pagePath: string | null; folderPath: string; kind: 'page' | 'folder-page' | 'folder' }) => {
    if (target.kind === 'folder' || target.kind === 'folder-page') {
      const parts = (target.folderPath || '').split('/').filter(Boolean);
      parts.pop();
      return parts.join('/');
    }
    const parts = (target.pagePath || '').split('/').filter(Boolean);
    parts.pop();
    return parts.join('/');
  };

  const openContextMenuAt = useCallback(
    (
      x: number,
      y: number,
      item: {
        title: string;
        pagePath: string | null;
        folderPath: string;
        kind: 'page' | 'folder-page' | 'folder';
      },
    ) => {
      setCtxMenu({
        x,
        y,
        title: item.title,
        pagePath: item.pagePath,
        folderPath: item.folderPath,
        kind: item.kind,
        isPinned: Boolean(item.pagePath && pinned.some((p) => p.pagePath === item.pagePath)),
      });
    },
    [pinned],
  );

  const openRenameModalFor = useCallback(
    (item: { title: string; pagePath: string | null; folderPath: string; kind: 'page' | 'folder-page' | 'folder' }) => {
      setRenameModal({
        open: true,
        pagePath: item.pagePath,
        folderPath: item.folderPath,
        kind: item.kind,
        title: item.title,
        targetFolder: getParentFolderOf(item),
        busy: false,
      });
    },
    [],
  );

  const openDeleteModalFor = useCallback(
    (item: { title: string; pagePath: string | null; folderPath: string; kind: 'page' | 'folder-page' | 'folder' }) => {
      setDeleteModal({
        open: true,
        title: item.title,
        pagePath: item.pagePath,
        folderPath: item.folderPath,
        kind: item.kind,
        permanent: false,
        busy: false,
      });
    },
    [],
  );

  const handleSubmitRenameOrMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameModal.title.trim() || renameModal.busy) return;
    setRenameModal((m) => ({ ...m, busy: true }));
    await flushSave();
    try {
      const res = await callTool('app_rename_or_move', {
        spaceId: activeSpaceIdRef.current,
        pagePath: renameModal.pagePath || undefined,
        folderPath: renameModal.pagePath ? undefined : renameModal.folderPath,
        newTitle: renameModal.title.trim(),
        targetFolder: renameModal.targetFolder,
      });
      if (res?.tree) setTree(res.tree);
      if (typeof res?.pageCount === 'number') setPageCount(res.pageCount);
      if (res?.folders) setFolders(res.folders);
      if (res?.pinned) setPinned(res.pinned);
      if (res?.recent) setRecent(res.recent);
      if (res?.page && page?.pagePath === renameModal.pagePath) {
        applyPage(res.page, true, false);
      }
      setRenameModal((m) => ({ ...m, open: false, busy: false }));
      showToast(t('toastRenamed'));
    } catch (err: any) {
      setRenameModal((m) => ({ ...m, busy: false }));
      showToast(err?.message || String(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteModal.busy) return;
    setDeleteModal((m) => ({ ...m, busy: true }));
    await flushSave();
    try {
      const res = await callTool('app_archive_page', {
        spaceId: activeSpaceIdRef.current,
        pagePath: deleteModal.pagePath || undefined,
        folderPath: deleteModal.pagePath ? undefined : deleteModal.folderPath,
        permanent: deleteModal.permanent,
        keepPagePath: page?.pagePath || undefined,
      });
      applyBootstrap(res as BootstrapPayload);
      setDeleteModal((m) => ({ ...m, open: false, busy: false }));
      showToast(deleteModal.permanent ? t('toastDeletedPerm') : t('toastMovedTrash'));
    } catch (err: any) {
      setDeleteModal((m) => ({ ...m, busy: false }));
      showToast(err?.message || String(err));
    }
  };

  const citeSpecificPage = useCallback(
    async (targetPath: string) => {
      if (page && page.pagePath === targetPath) {
        await citeToContext();
        return;
      }
      const app = appRef.current;
      if (!app || !canUpdateContext) return;
      try {
        const res = await callTool('app_read_page', {
          spaceId: activeSpaceIdRef.current,
          pagePath: targetPath,
        });
        const p = res?.page as PageData | undefined;
        if (!p) return;
        await app.updateModelContext({
          content: [
            {
              type: 'text',
              text: `Page from Knowledge Space "${activeSpaceName}" — "${p.title}" (\`${p.pagePath}\`, path: \`${p.absPath}\`):\n\n# ${p.title}\n\n${(p.body || '').slice(0, 18000)}`,
              _meta: { 'com.google.antigravity/ui': { label: `Space: ${p.title}` } },
            } as any,
          ],
        });
        showToast(t('toastCitedPage'));
      } catch (e: any) {
        showToast(e?.message || String(e));
      }
    },
    [activeSpaceName, callTool, canUpdateContext, citeToContext, page, showToast, t],
  );

  const handleSwitchViewMode = async (nextMode: 'visual' | 'raw') => {
    if (nextMode === viewMode) return;
    await flushSave();
    if (page) {
      try {
        const res = await callTool('app_read_page', {
          spaceId: activeSpaceIdRef.current,
          pagePath: page.pagePath,
        });
        if (res?.page) {
          applyPage(res.page, true, false);
          latestDraftRef.current.viewMode = nextMode;
        }
      } catch {
        // fallback to current state
      }
    }
    setViewMode(nextMode);
    latestDraftRef.current.viewMode = nextMode;
  };

  const scrollToHeading = (text: string) => {
    const headings = document.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4');
    for (const el of Array.from(headings)) {
      if ((el.textContent || '').trim() === text.trim()) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
  };

  const renderTreeNodes = (nodes: TreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const hasKids = node.children && node.children.length > 0;
      const isExp = Boolean(expanded[node.folderPath]);
      const isSel = Boolean(page && node.pagePath && page.pagePath === node.pagePath);

      const isRootReadme = Boolean(node.pagePath && node.pagePath.toLowerCase() === 'readme.md');
      const canEditNode = !isRootReadme && Boolean(node.pagePath || node.folderPath);

      return (
        <div key={node.id}>
          <div
            className={`tree-row ${isSel ? 'selected' : ''}`}
            style={{ paddingLeft: 6 + depth * 14 }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openContextMenuAt(e.clientX, e.clientY, node);
            }}
            onClick={() => {
              if (node.pagePath) {
                void openPage(node.pagePath);
              } else if (hasKids) {
                setExpanded((p) => ({ ...p, [node.folderPath]: !p[node.folderPath] }));
              }
            }}
          >
            {hasKids ? (
              <button
                className="tree-chevron"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((p) => ({ ...p, [node.folderPath]: !p[node.folderPath] }));
                }}
              >
                {isExp ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            ) : (
              <span style={{ width: 18, flexShrink: 0 }} />
            )}

            <span className="tree-icon">
              {node.kind === 'folder' || node.kind === 'folder-page' ? (
                isExp ? <FolderOpen size={14} /> : <Folder size={14} />
              ) : (
                <FileText size={14} />
              )}
            </span>

            <span className="tree-label" title={node.title}>
              {node.title}
            </span>

            <span className="tree-row-actions" onClick={(e) => e.stopPropagation()}>
              {(node.kind === 'folder' || node.kind === 'folder-page') && (
                <button
                  className="tree-mini-btn"
                  title={t('tipNewChild')}
                  onClick={() => {
                    setNewPageTitle('');
                    setNewPageAsFolder(false);
                    setNewPageModal({ open: true, parentFolder: node.folderPath });
                  }}
                >
                  <Plus size={12} />
                </button>
              )}
              {canEditNode && (
                <>
                  <button
                    className="tree-mini-btn"
                    title={t('tipRenameMove')}
                    onClick={() => openRenameModalFor(node)}
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    className="tree-mini-btn danger"
                    title={t('tipDelete')}
                    onClick={() => openDeleteModalFor(node)}
                  >
                    <Trash2 size={11} />
                  </button>
                </>
              )}
              <button
                className="tree-mini-btn"
                title={t('tipMore')}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  openContextMenuAt(r.left, r.bottom + 4, node);
                }}
              >
                <MoreHorizontal size={12} />
              </button>
            </span>
          </div>

          {hasKids && isExp && <div>{renderTreeNodes(node.children, depth + 1)}</div>}
        </div>
      );
    });
  };

  const editorPageKey = useMemo(
    () => `${activeSpaceId}:${page?.pagePath || ''}:v${pageVersion}`,
    [activeSpaceId, page?.pagePath, pageVersion],
  );

  const isPinned = useMemo(
    () => Boolean(page && pinned.some((p) => p.pagePath === page.pagePath)),
    [page, pinned],
  );

  const pageMedia = page?.mediaItems || [];
  const imageCount = useMemo(() => pageMedia.filter((m) => m.kind === 'image' && m.exists).length, [pageMedia]);
  const videoItems = useMemo(() => pageMedia.filter((m) => m.kind === 'video' && m.exists), [pageMedia]);
  const linkedOnlyVideos = useMemo(() => {
    const body = bodyDraft || '';
    return videoItems.filter(
      (v) =>
        !body.includes(`](${v.rawSrc})`) ||
        !new RegExp(`!\\[[^\\]]*\\]\\(${v.rawSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`).test(body),
    );
  }, [bodyDraft, videoItems]);

  const canGoBack = navStack.idx > 0;
  const canGoForward = navStack.idx >= 0 && navStack.idx < navStack.items.length - 1;

  const syncBadgeLabel = useMemo(() => {
    if (activeCloudProvider === 'google_drive') return t('syncLiveGoogle');
    if (activeCloudProvider === 'onedrive') return t('syncLiveOneDrive');
    if (activeCloudProvider === 'icloud') return t('syncLiveICloud');
    if (activeCloudProvider === 'dropbox') return t('syncLiveDropbox');
    return null;
  }, [activeCloudProvider, t]);

  const formattedUpdated = useMemo(() => {
    if (!page) return '';
    const locale = lang === 'en' ? 'en-US' : lang;
    return new Date(page.mtimeMs).toLocaleString(locale, { hour12: false });
  }, [lang, page]);

  return (
    <MediaProvider
      spaceId={activeSpaceId}
      pagePath={page?.pagePath || ''}
      mediaItems={pageMedia}
      theme={theme}
      canUpdateContext={canUpdateContext}
      canSendMessage={canSendMessage}
      callTool={callTool}
      onOpenLightbox={(entries, index) => setLightbox({ entries, index })}
      onCiteMedia={(item) => void citeMediaToContext(item)}
      onCaptureVideoFrame={handleCaptureVideoFrame}
    >
      <div className="space-shell">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => void handleFilePicked(e)}
        />

        {/* Web-Style Translucent Top Bar */}
        <header className="space-topbar">
          <div className="topbar-left">
            <button
              className="icon-btn"
              title={t('toggleSidebar')}
              onClick={() => setSidebarOpen((v) => !v)}
            >
              {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />}
            </button>

            <div className="nav-history-group">
              <button
                className="icon-btn"
                title={t('back')}
                disabled={!canGoBack}
                onClick={goBack}
              >
                <ArrowLeft size={14} />
              </button>
              <button
                className="icon-btn"
                title={t('forward')}
                disabled={!canGoForward}
                onClick={goForward}
              >
                <ArrowRight size={14} />
              </button>
            </div>

            {page && (
              <nav className="breadcrumbs" aria-label="Breadcrumb">
                {page.breadcrumbs.map((c, idx) => (
                  <React.Fragment key={`${c.label}-${idx}`}>
                    {idx > 0 && <span className="crumb-sep">/</span>}
                    <button
                      className={`crumb-btn ${idx === page.breadcrumbs.length - 1 ? 'current' : ''}`}
                      disabled={!c.pagePath}
                      onClick={() => c.pagePath && void openPage(c.pagePath)}
                      title={c.label}
                    >
                      {c.label}
                    </button>
                  </React.Fragment>
                ))}
              </nav>
            )}
          </div>

          <div className="topbar-right">
            {saveState === 'saving' && (
              <span className="save-badge saving">
                <Loader2 size={12} className="spin" /> {t('saving')}
              </span>
            )}
            {saveState === 'saved' && (
              <span className="save-badge saved">
                <Check size={12} /> {t('saved')}
              </span>
            )}
            {saveState === 'dirty' && (
              <button className="pill-btn" onClick={() => void flushSave()} title={t('saveNow')}>
                {t('saveBtn')}
              </button>
            )}

            {page && (
              <button
                className={`icon-btn ${isPinned ? 'star-active' : ''}`}
                title={isPinned ? t('unpinPage') : t('pinPage')}
                onClick={() => void togglePinCurrent()}
              >
                <Star size={14} fill={isPinned ? 'currentColor' : 'none'} />
              </button>
            )}

            {page && pageMedia.length > 0 && (
              <button
                className="pill-btn bordered"
                title={t('openGalleryTip')}
                onClick={() => setGalleryOpen(true)}
              >
                <Images size={13} />
                <span>
                  {t('mediaCount')} ({pageMedia.length})
                </span>
              </button>
            )}

            {page && viewMode === 'visual' && (
              <button
                className="icon-btn"
                title={t('insertMediaTip')}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={15} />
              </button>
            )}

            {page && canUpdateContext && (
              <button
                className="pill-btn bordered"
                title={t('citePageTip')}
                onClick={() => void citeToContext()}
              >
                <MessageSquarePlus size={13} />
                {t('cite')}
              </button>
            )}
            {page && canSendMessage && (
              <button
                className="pill-btn"
                title={t('discussTip')}
                onClick={() => void sendToChat()}
              >
                <Send size={13} />
                {t('discuss')}
              </button>
            )}

            {page && !isNarrow && (
              <button
                className={`icon-btn ${wideMode ? 'active' : ''}`}
                title={wideMode ? t('wideModeOn') : t('wideModeOff')}
                onClick={() => setWideMode((v) => !v)}
              >
                {wideMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            )}

            {page && (
              <button
                className={`icon-btn ${viewMode === 'raw' ? 'active' : ''}`}
                title={viewMode === 'visual' ? t('toRawMode') : t('toVisualMode')}
                onClick={() => void handleSwitchViewMode(viewMode === 'visual' ? 'raw' : 'visual')}
              >
                {viewMode === 'visual' ? <Code2 size={15} /> : <Eye size={15} />}
              </button>
            )}

            {page && page.headings.length > 0 && !isNarrow && (
              <button
                className={`icon-btn ${outlineOpen ? 'active' : ''}`}
                title={t('toggleOutline')}
                onClick={() => setOutlineOpen((v) => !v)}
              >
                <ListTree size={15} />
              </button>
            )}

            <button
              className="icon-btn"
              title={t('refreshTip')}
              disabled={refreshing}
              onClick={() => void refreshCurrent()}
            >
              <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            </button>

            <select
              className="lang-select"
              aria-label="Language"
              value={lang}
              onChange={(e) => void handleSelectLanguage(e.target.value as LangCode)}
            >
              {LANG_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.short}
                </option>
              ))}
            </select>

            {page && (
              <button
                className="icon-btn"
                title={t('pageActionsTip')}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const isFolderPg = page.pagePath.toLowerCase().endsWith('/readme.md');
                  const folderPath = isFolderPg
                    ? page.pagePath.slice(0, -'/README.md'.length)
                    : page.pagePath.includes('/')
                      ? page.pagePath.split('/').slice(0, -1).join('/')
                      : '';
                  openContextMenuAt(r.right - 190, r.bottom + 4, {
                    title: titleDraft || page.title,
                    pagePath: page.pagePath,
                    folderPath,
                    kind: isFolderPg ? 'folder-page' : 'page',
                  });
                }}
              >
                <MoreHorizontal size={15} />
              </button>
            )}
          </div>
        </header>

        {/* Main Body */}
        <div className="space-body">
          {sidebarOpen && (
            <aside className={`space-sidebar ${isNarrow ? 'overlay' : ''}`}>
              <div className="sidebar-space-header">
                <button
                  className="space-switcher-btn"
                  title={t('switchSpaceTip')}
                  onClick={() => {
                    setSpaceModalTab('list');
                    setSpaceModalOpen(true);
                  }}
                >
                  <span className="space-switcher-name">
                    <Layers size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <span>{activeSpaceName}</span>
                  </span>
                  <ChevronDown size={14} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                </button>
                <button
                  className="icon-btn"
                  title={t('tabCloud')}
                  onClick={() => {
                    setSpaceModalTab('cloud');
                    setSpaceModalOpen(true);
                  }}
                >
                  <Cloud
                    size={14}
                    style={cloudDrives.length > 0 ? { color: 'var(--success)' } : undefined}
                  />
                </button>
                <button
                  className="icon-btn"
                  title={t('manageSpacesTip')}
                  onClick={() => {
                    setSpaceModalTab('list');
                    setSpaceModalOpen(true);
                  }}
                >
                  <Settings2 size={14} />
                </button>
              </div>

              <div className="sidebar-search-wrap">
                <button
                  type="button"
                  className="sidebar-spotlight-trigger"
                  onClick={() => setPaletteOpen(true)}
                >
                  <Search size={13} />
                  <span>{t('quickSearch')}</span>
                  <kbd className="kbd-pill">Ctrl K</kbd>
                </button>
              </div>

              <div className="sidebar-tree-scroll">
                {/* Pinned Favorites */}
                {pinned.length > 0 && (
                  <div className="sidebar-section">
                    <button
                      type="button"
                      className="sidebar-section-head"
                      onClick={() => setShowPinnedSec((v) => !v)}
                    >
                      {showPinnedSec ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                      <Star size={11} style={{ color: '#eab308' }} />
                      <span>
                        {t('pinnedSec')} ({pinned.length})
                      </span>
                    </button>
                    {showPinnedSec &&
                      pinned.map((p) => {
                        const isFolderPg = p.pagePath.toLowerCase().endsWith('/readme.md');
                        const folderPath = isFolderPg
                          ? p.pagePath.slice(0, -'/README.md'.length)
                          : p.pagePath.includes('/')
                            ? p.pagePath.split('/').slice(0, -1).join('/')
                            : '';
                        return (
                          <div
                            key={p.pagePath}
                            className={`tree-row compact ${page?.pagePath === p.pagePath ? 'selected' : ''}`}
                            onClick={() => void openPage(p.pagePath)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              openContextMenuAt(e.clientX, e.clientY, {
                                title: p.title,
                                pagePath: p.pagePath,
                                folderPath,
                                kind: isFolderPg ? 'folder-page' : 'page',
                              });
                            }}
                          >
                            <Star size={12} style={{ color: '#eab308', flexShrink: 0 }} />
                            <span className="tree-label" title={p.title}>
                              {p.title}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )}

                {/* Recent Pages */}
                {recent.length > 0 && (
                  <div className="sidebar-section">
                    <button
                      type="button"
                      className="sidebar-section-head"
                      onClick={() => setShowRecentSec((v) => !v)}
                    >
                      {showRecentSec ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                      <Clock size={11} />
                      <span>{t('recentSec')}</span>
                    </button>
                    {showRecentSec &&
                      recent.slice(0, 6).map((r) => {
                        const isFolderPg = r.pagePath.toLowerCase().endsWith('/readme.md');
                        const folderPath = isFolderPg
                          ? r.pagePath.slice(0, -'/README.md'.length)
                          : r.pagePath.includes('/')
                            ? r.pagePath.split('/').slice(0, -1).join('/')
                            : '';
                        return (
                          <div
                            key={r.pagePath}
                            className={`tree-row compact ${page?.pagePath === r.pagePath ? 'selected' : ''}`}
                            onClick={() => void openPage(r.pagePath)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              openContextMenuAt(e.clientX, e.clientY, {
                                title: r.title,
                                pagePath: r.pagePath,
                                folderPath,
                                kind: isFolderPg ? 'folder-page' : 'page',
                              });
                            }}
                          >
                            <FileText size={12} style={{ opacity: 0.7, flexShrink: 0 }} />
                            <span className="tree-label" title={r.title}>
                              {r.title}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                )}

                <div className="sidebar-section-label">{t('treeLabel')}</div>
                {renderTreeNodes(tree, 0)}
              </div>

              <div className="sidebar-footer">
                <span>{t('docsCount', { n: pageCount })}</span>
                <button
                  className="pill-btn bordered"
                  style={{ height: 26, fontSize: 12 }}
                  onClick={() => {
                    setNewPageTitle('');
                    setNewPageAsFolder(false);
                    setNewPageModal({ open: true, parentFolder: '' });
                  }}
                >
                  <Plus size={13} />
                  {t('newPage')}
                </button>
              </div>
            </aside>
          )}

          {/* Document Canvas */}
          <main className="space-main">
            {loading ? (
              <div className="doc-scroll">
                <div className="doc-container skeleton-doc">
                  <div className="skel-line title" />
                  <div className="skel-line meta" />
                  <div className="skel-line body" />
                  <div className="skel-line body short" />
                  <div className="skel-line body" />
                </div>
              </div>
            ) : errorMsg ? (
              <div className="empty-state">
                <div style={{ color: 'var(--danger)', fontWeight: 600 }}>{t('loadFailed')}</div>
                <div style={{ fontSize: 12.5, maxWidth: 420 }}>{errorMsg}</div>
                <button className="pill-btn primary" onClick={() => void refreshCurrent()}>
                  {t('retry')}
                </button>
              </div>
            ) : !page ? (
              <div className="empty-state">
                <BookOpen size={30} style={{ opacity: 0.5 }} />
                <div style={{ fontWeight: 600 }}>{t('emptySpaceTitle')}</div>
                <button
                  className="pill-btn primary"
                  onClick={() => setNewPageModal({ open: true, parentFolder: '' })}
                >
                  <Plus size={14} /> {t('createFirstPage')}
                </button>
              </div>
            ) : (
              <>
                <div className="doc-scroll" ref={docScrollRef}>
                  <div className={`doc-container ${wideMode ? 'wide' : ''}`}>
                    {viewMode === 'visual' ? (
                      <>
                        <input
                          className="doc-title-input"
                          value={titleDraft}
                          placeholder={t('untitledPlaceholder')}
                          onChange={(e) => {
                            const v = e.target.value;
                            setTitleDraft(v);
                            latestDraftRef.current.title = v;
                            scheduleSave();
                          }}
                          onBlur={() => void flushSave()}
                        />

                        <div className="doc-meta-strip">
                          <span className="doc-meta-pill">
                            {t('readingStats', {
                              m: page.readingMinutes || 1,
                              w: (page.wordCount || 0).toLocaleString(),
                            })}
                          </span>
                          {imageCount > 0 && (
                            <button
                              type="button"
                              className="doc-meta-pill clickable"
                              onClick={() => setGalleryOpen(true)}
                            >
                              <Images size={12} /> {t('screenshotsPill', { n: imageCount })}
                            </button>
                          )}
                          {videoItems.length > 0 && (
                            <button
                              type="button"
                              className="doc-meta-pill clickable"
                              onClick={() => setGalleryOpen(true)}
                            >
                              <Film size={12} /> {t('videosPill', { n: videoItems.length })}
                            </button>
                          )}
                          <span className="doc-meta-chip">
                            {t('updatedAt', { t: formattedUpdated })}
                          </span>
                          {syncBadgeLabel && (
                            <span className="doc-meta-chip sync-live">
                              <span className="sync-dot" />
                              {syncBadgeLabel}
                            </span>
                          )}
                        </div>

                        {/* Linked video player cards if page links to local .mp4/.webm videos */}
                        {linkedOnlyVideos.length > 0 && (
                          <div className="linked-videos-section">
                            <div className="linked-videos-title">
                              <Film size={13} />
                              <span>{t('linkedVideosTitle', { n: linkedOnlyVideos.length })}</span>
                            </div>
                            {linkedOnlyVideos.map((v) => (
                              <VideoPlayer
                                key={v.rawSrc}
                                rawSrc={v.rawSrc}
                                title={v.alt || v.fileName}
                                fileName={v.fileName}
                                sizeBytes={v.sizeBytes}
                              />
                            ))}
                          </div>
                        )}

                        <SpaceEditor
                          editorRef={editorHandleRef}
                          pageKey={editorPageKey}
                          bodyMarkdown={bodyDraft}
                          canUpdateContext={canUpdateContext}
                          canSendMessage={canSendMessage}
                          onBodyChange={(md) => {
                            setBodyDraft(md);
                            latestDraftRef.current.body = md;
                            scheduleSave();
                          }}
                          onBlurSave={() => void flushSave()}
                          onNavigateLink={(href) => void handleNavigateLink(href)}
                          onOpenExternalLink={handleOpenExternalLink}
                          onCiteSelection={(sel) => void citeToContext(sel)}
                          onAskSelection={(sel) => void sendToChat(sel)}
                          onUploadAsset={handleUploadAsset}
                          onTriggerMediaPick={() => fileInputRef.current?.click()}
                        />

                        {/* Web-style Subpage Cards Grid */}
                        {page.subpages && page.subpages.length > 0 && (
                          <section className="subpages-section">
                            <div className="subpages-header">
                              <span>{t('subpagesTitle', { n: page.subpages.length })}</span>
                              <button
                                type="button"
                                className="pill-btn"
                                onClick={() => {
                                  const folder =
                                    page.pagePath.toLowerCase() === 'readme.md'
                                      ? ''
                                      : page.pagePath.split('/').slice(0, -1).join('/');
                                  setNewPageTitle('');
                                  setNewPageAsFolder(false);
                                  setNewPageModal({ open: true, parentFolder: folder });
                                }}
                              >
                                <Plus size={12} /> {t('newSubpage')}
                              </button>
                            </div>
                            <div className="subpages-grid">
                              {page.subpages.map((sp) => (
                                <button
                                  key={sp.pagePath || sp.folderPath}
                                  type="button"
                                  className="subpage-card"
                                  disabled={!sp.pagePath}
                                  onClick={() => sp.pagePath && void openPage(sp.pagePath)}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    openContextMenuAt(e.clientX, e.clientY, {
                                      title: sp.title,
                                      pagePath: sp.pagePath,
                                      folderPath: sp.folderPath,
                                      kind: sp.kind,
                                    });
                                  }}
                                >
                                  <div className="subpage-card-head">
                                    <span className="subpage-card-icon">
                                      {sp.kind === 'page' ? <FileText size={15} /> : <Folder size={15} />}
                                    </span>
                                    <span className="subpage-card-title">{sp.title}</span>
                                    {sp.childCount > 0 && (
                                      <span className="subpage-card-count">
                                        {t('childCountBadge', { n: sp.childCount })}
                                      </span>
                                    )}
                                  </div>
                                  {sp.preview && (
                                    <div className="subpage-card-preview">{sp.preview}</div>
                                  )}
                                </button>
                              ))}
                            </div>
                          </section>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="doc-meta-strip" style={{ marginTop: 0 }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {t('rawModeTitle')}
                          </span>
                          <span>·</span>
                          <span>{page.pagePath}</span>
                        </div>
                        <textarea
                          className="raw-md-textarea"
                          value={rawDraft}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRawDraft(v);
                            latestDraftRef.current.raw = v;
                            latestDraftRef.current.viewMode = 'raw';
                            scheduleSave();
                          }}
                          onBlur={() => void flushSave()}
                        />
                      </>
                    )}
                  </div>
                </div>

                {outlineOpen && !isNarrow && page.headings.length > 0 && viewMode === 'visual' && (
                  <aside className="outline-pane">
                    <div className="outline-title">{t('outlineTitle')}</div>
                    {page.headings.map((h, i) => (
                      <button
                        key={`${h.text}-${i}`}
                        className="outline-item"
                        style={{ paddingLeft: 6 + (h.level - 1) * 10 }}
                        onClick={() => scrollToHeading(h.text)}
                        title={h.text}
                      >
                        {h.text}
                      </button>
                    ))}
                  </aside>
                )}
              </>
            )}
          </main>
        </div>

        {/* Spotlight Command Palette (Ctrl+K) */}
        {paletteOpen && (
          <CommandPalette
            activeSpaceId={activeSpaceId}
            activeSpaceName={activeSpaceName}
            pinned={pinned}
            recent={recent}
            wideMode={wideMode}
            onSearch={handleSearch}
            onSelectPage={(path, sid) => void openPage(path, sid)}
            onNewPage={() => {
              setNewPageTitle('');
              setNewPageAsFolder(false);
              setNewPageModal({ open: true, parentFolder: '' });
            }}
            onManageSpaces={() => {
              setSpaceModalTab('list');
              setSpaceModalOpen(true);
            }}
            onToggleWide={() => setWideMode((v) => !v)}
            onClose={() => setPaletteOpen(false)}
          />
        )}

        {/* Media Gallery Modal */}
        {galleryOpen && page && (
          <MediaGalleryModal
            pageTitle={titleDraft || page.title}
            items={pageMedia}
            onClose={() => setGalleryOpen(false)}
          />
        )}

        {/* Fullscreen Lightbox (Screenshots, Mermaid SVGs, Videos) */}
        {lightbox && (
          <MediaLightbox
            entries={lightbox.entries}
            initialIndex={lightbox.index}
            onClose={() => setLightbox(null)}
          />
        )}

        {/* Space Manager & Cloud Sync Modal */}
        {spaceModalOpen && (
          <SpaceModal
            spaces={spaces}
            activeSpaceId={activeSpaceId}
            cloudDriveRoot={cloudDriveRoot}
            cloudDrives={cloudDrives}
            initialTab={spaceModalTab}
            onClose={() => setSpaceModalOpen(false)}
            onSelectSpace={(sid) => void switchSpace(sid)}
            onManageSpace={async (payload) => {
              const res = await callTool('app_manage_spaces', payload);
              applyBootstrap(res as BootstrapPayload);
              showToast(t('toastSpacesUpdated'));
            }}
            onRescanCloud={handleRescanCloud}
            onScanCloudSpaces={handleScanCloudSpaces}
            onOpenExternalLink={handleOpenExternalLink}
          />
        )}

        {/* New Page Modal */}
        {newPageModal.open && (
          <div
            className="modal-backdrop"
            onClick={() => setNewPageModal({ open: false, parentFolder: '' })}
          >
            <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title">{t('createPageTitle')}</h3>
                <button
                  className="icon-btn"
                  onClick={() => setNewPageModal({ open: false, parentFolder: '' })}
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleCreatePage}>
                <div className="form-field">
                  <label className="form-label">{t('pageTitleLabel')}</label>
                  <input
                    className="form-input"
                    autoFocus
                    placeholder={t('pageTitlePlaceholder')}
                    value={newPageTitle}
                    onChange={(e) => setNewPageTitle(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">{t('parentFolderLabel')}</label>
                  <select
                    className="form-select"
                    value={newPageModal.parentFolder}
                    onChange={(e) =>
                      setNewPageModal((m) => ({ ...m, parentFolder: e.target.value }))
                    }
                  >
                    {folders.map((f) => (
                      <option key={f.path} value={f.path}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={newPageAsFolder}
                      onChange={(e) => setNewPageAsFolder(e.target.checked)}
                    />
                    {t('asFolderLabel')}
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="pill-btn bordered"
                    onClick={() => setNewPageModal({ open: false, parentFolder: '' })}
                  >
                    {t('cancel')}
                  </button>
                  <button type="submit" className="pill-btn primary" disabled={!newPageTitle.trim()}>
                    {t('create')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Custom Right-Click Context Menu */}
        {ctxMenu && (
          <PageContextMenu
            target={ctxMenu}
            canUpdateContext={canUpdateContext}
            onClose={() => setCtxMenu(null)}
            onOpen={(p) => void openPage(p)}
            onNewChild={(parentFolder) => {
              setNewPageTitle('');
              setNewPageAsFolder(false);
              setNewPageModal({ open: true, parentFolder });
            }}
            onTogglePin={(p, titleStr) => void togglePinPage(p, titleStr)}
            onRenameOrMove={(target) => openRenameModalFor(target)}
            onCite={(p) => void citeSpecificPage(p)}
            onDelete={(target) => openDeleteModalFor(target)}
          />
        )}

        {/* Rename / Move Modal */}
        {renameModal.open && (
          <div
            className="modal-backdrop"
            onClick={() => !renameModal.busy && setRenameModal((m) => ({ ...m, open: false }))}
          >
            <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title">
                  {renameModal.kind === 'page' ? t('renamePageTitle') : t('renameFolderTitle')}
                </h3>
                <button
                  className="icon-btn"
                  disabled={renameModal.busy}
                  onClick={() => setRenameModal((m) => ({ ...m, open: false }))}
                >
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={(e) => void handleSubmitRenameOrMove(e)}>
                <div className="form-field">
                  <label className="form-label">{t('newNameLabel')}</label>
                  <input
                    className="form-input"
                    autoFocus
                    value={renameModal.title}
                    onChange={(e) => setRenameModal((m) => ({ ...m, title: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">{t('parentFolderLabel')}</label>
                  <select
                    className="form-select"
                    value={renameModal.targetFolder}
                    onChange={(e) => setRenameModal((m) => ({ ...m, targetFolder: e.target.value }))}
                  >
                    {folders
                      .filter((f) => {
                        if (renameModal.kind === 'page') return true;
                        const self = renameModal.folderPath;
                        return f.path !== self && !f.path.startsWith(`${self}/`);
                      })
                      .map((f) => (
                        <option key={f.path} value={f.path}>
                          {f.label}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="pill-btn bordered"
                    disabled={renameModal.busy}
                    onClick={() => setRenameModal((m) => ({ ...m, open: false }))}
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="pill-btn primary"
                    disabled={renameModal.busy || !renameModal.title.trim()}
                  >
                    {renameModal.busy ? t('savingEllipsis') : t('saveChanges')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete / Archive Confirm Modal */}
        {deleteModal.open && (
          <div
            className="modal-backdrop"
            onClick={() => !deleteModal.busy && setDeleteModal((m) => ({ ...m, open: false }))}
          >
            <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--danger)' }}>
                  <AlertTriangle size={17} />
                  {deleteModal.kind === 'page' ? t('deletePageTitle') : t('deleteFolderTitle')}
                </h3>
                <button
                  className="icon-btn"
                  disabled={deleteModal.busy}
                  onClick={() => setDeleteModal((m) => ({ ...m, open: false }))}
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.6, marginBottom: 12 }}>
                {t('deleteConfirmPrefix')}
                <strong>{deleteModal.title}</strong>
                {t('deleteConfirmSuffix')}
                {deleteModal.kind !== 'page' && (
                  <div style={{ color: 'var(--danger)', fontSize: 12.5, marginTop: 4 }}>
                    {t('deleteFolderWarning')}
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 6, wordBreak: 'break-all' }}>
                  {t('pathPrefix')}
                  {deleteModal.pagePath || deleteModal.folderPath}
                </div>
              </div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={deleteModal.permanent}
                  onChange={(e) => setDeleteModal((m) => ({ ...m, permanent: e.target.checked }))}
                />
                {t('permanentDeleteCheck')}
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="pill-btn bordered"
                  disabled={deleteModal.busy}
                  onClick={() => setDeleteModal((m) => ({ ...m, open: false }))}
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  className="pill-btn danger-solid"
                  disabled={deleteModal.busy}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleteModal.busy
                    ? t('processing')
                    : deleteModal.permanent
                      ? t('permanentDeleteBtn')
                      : t('moveToTrashBtn')}
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && <div className="toast">{toast}</div>}
        {!connected && !errorMsg && <span style={{ display: 'none' }}>connecting</span>}
      </div>
    </MediaProvider>
  );
};

export const AppRoot: React.FC = () => {
  const [lang, setLang] = useState<LangCode>(() => resolveLang('auto'));
  return (
    <I18nProvider lang={lang} setLang={setLang}>
      <SpaceWorkbench />
    </I18nProvider>
  );
};
