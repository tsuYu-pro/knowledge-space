import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, BubbleMenu, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  FileCode2,
  Table2,
  Minus,
  MessageSquarePlus,
  Send,
  GitBranch,
  ImagePlus,
} from 'lucide-react';
import {
  CalloutExtension,
  RichCodeBlockExtension,
  RichImageExtension,
} from './MediaNodes';
import { isVideoPath, useMedia } from './MediaContext';
import { useI18n } from '../i18n';
import type { UploadedAsset } from '../types';

export interface SpaceEditorHandle {
  insertAsset: (asset: UploadedAsset, alt?: string) => void;
}

interface SpaceEditorProps {
  editorRef?: React.MutableRefObject<SpaceEditorHandle | null>;
  pageKey: string;
  bodyMarkdown: string;
  canUpdateContext: boolean;
  canSendMessage: boolean;
  onBodyChange: (nextMarkdown: string) => void;
  onBlurSave: () => void;
  onNavigateLink: (href: string) => void;
  onOpenExternalLink: (href: string) => void;
  onCiteSelection: (selectedText: string) => void;
  onAskSelection: (selectedText: string) => void;
  onUploadAsset: (file: File) => Promise<UploadedAsset | null>;
  onTriggerMediaPick: () => void;
}

interface SlashCommand {
  id: string;
  title: string;
  desc: string;
  keywords: string;
  icon: React.ReactNode;
  run: (editor: any, helpers: { pickMedia: () => void }) => void;
}

export const SpaceEditor: React.FC<SpaceEditorProps> = ({
  editorRef,
  pageKey,
  bodyMarkdown,
  canUpdateContext,
  canSendMessage,
  onBodyChange,
  onBlurSave,
  onNavigateLink,
  onOpenExternalLink,
  onCiteSelection,
  onAskSelection,
  onUploadAsset,
  onTriggerMediaPick,
}) => {
  const { t } = useI18n();
  const { openVideoLightbox, seedImageCache } = useMedia();
  const syncingRef = useRef(false);
  const lastLoadedKeyRef = useRef<string>('');

  const slashCommands = useMemo<SlashCommand[]>(
    () => [
      {
        id: 'h1',
        title: t('slashH1'),
        desc: t('slashH1Desc'),
        keywords: 'h1 heading 1 标题 一级 見出し',
        icon: <Heading1 size={15} />,
        run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: 'h2',
        title: t('slashH2'),
        desc: t('slashH2Desc'),
        keywords: 'h2 heading 2 标题 二级 見出し',
        icon: <Heading2 size={15} />,
        run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'h3',
        title: t('slashH3'),
        desc: t('slashH3Desc'),
        keywords: 'h3 heading 3 标题 三级 見出し',
        icon: <Heading3 size={15} />,
        run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: 'media',
        title: t('slashMedia'),
        desc: t('slashMediaDesc'),
        keywords: 'image img photo video mp4 media 图片 截图 视频 影片 画像 動画',
        icon: <ImagePlus size={15} />,
        run: (_e, helpers) => helpers.pickMedia(),
      },
      {
        id: 'mermaid',
        title: t('slashMermaid'),
        desc: t('slashMermaidDesc'),
        keywords: 'mermaid chart diagram flow class 流程图 架构图 图表 図',
        icon: <GitBranch size={15} />,
        run: (e) =>
          e
            .chain()
            .focus()
            .setCodeBlock({ language: 'mermaid' })
            .insertContent('flowchart TD\n  A[Input] --> B[Process]\n  B --> C[Output]')
            .run(),
      },
      {
        id: 'bullet',
        title: t('slashBullet'),
        desc: t('slashBulletDesc'),
        keywords: 'ul bullet list 列表 无序 箇条書き',
        icon: <List size={15} />,
        run: (e) => e.chain().focus().toggleBulletList().run(),
      },
      {
        id: 'ordered',
        title: t('slashOrdered'),
        desc: t('slashOrderedDesc'),
        keywords: 'ol ordered number list 列表 有序 番号',
        icon: <ListOrdered size={15} />,
        run: (e) => e.chain().focus().toggleOrderedList().run(),
      },
      {
        id: 'todo',
        title: t('slashTodo'),
        desc: t('slashTodoDesc'),
        keywords: 'todo task check 待办 清单 チェック',
        icon: <CheckSquare size={15} />,
        run: (e) => e.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'table',
        title: t('slashTable'),
        desc: t('slashTableDesc'),
        keywords: 'table 表格 表 テーブル',
        icon: <Table2 size={15} />,
        run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        id: 'code',
        title: t('slashCode'),
        desc: t('slashCodeDesc'),
        keywords: 'code block 代码 程式碼 コード',
        icon: <FileCode2 size={15} />,
        run: (e) => e.chain().focus().toggleCodeBlock().run(),
      },
      {
        id: 'quote',
        title: t('slashQuote'),
        desc: t('slashQuoteDesc'),
        keywords: 'quote blockquote callout note warning 引用 提示 コールアウト',
        icon: <Quote size={15} />,
        run: (e) => e.chain().focus().toggleBlockquote().run(),
      },
      {
        id: 'hr',
        title: t('slashHr'),
        desc: t('slashHrDesc'),
        keywords: 'hr divider line 分割线 分隔線 区切り線',
        icon: <Minus size={15} />,
        run: (e) => e.chain().focus().setHorizontalRule().run(),
      },
    ],
    [t],
  );

  const slashCommandsRef = useRef<SlashCommand[]>(slashCommands);
  slashCommandsRef.current = slashCommands;

  const placeholderRef = useRef<string>(t('editorPlaceholder'));
  placeholderRef.current = t('editorPlaceholder');

  const [linkEdit, setLinkEdit] = useState<{ open: boolean; value: string }>({
    open: false,
    value: '',
  });
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    top: number;
    left: number;
    activeIdx: number;
  }>({ open: false, query: '', from: 0, to: 0, top: 0, left: 0, activeIdx: 0 });

  const slashStateRef = useRef(slashState);
  slashStateRef.current = slashState;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: false,
      }),
      RichCodeBlockExtension,
      RichImageExtension.configure({ allowBase64: true }),
      CalloutExtension,
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer' },
      }),
      Placeholder.configure({
        placeholder: () => placeholderRef.current,
      }),
      Markdown.configure({
        html: false,
        transformPastedText: true,
        transformCopiedText: true,
      }),
    ],
    content: bodyMarkdown,
    editorProps: {
      handleClick: (_view, _pos, event) => {
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest('a') as HTMLAnchorElement | null;
        if (anchor) {
          const href = anchor.getAttribute('href') || '';
          if (href) {
            event.preventDefault();
            if (isVideoPath(href) && !/^https?:\/\//i.test(href)) {
              openVideoLightbox(href, anchor.textContent || href);
            } else if (/^https?:\/\//i.test(href)) {
              onOpenExternalLink(href);
            } else {
              onNavigateLink(href);
            }
            return true;
          }
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/') || item.type.startsWith('video/')) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void onUploadAsset(file).then((uploaded) => {
                if (uploaded && editor) {
                  if (uploaded.dataUri) {
                    seedImageCache(uploaded.relativePath, uploaded.dataUri);
                  }
                  editor
                    .chain()
                    .focus()
                    .setImage({ src: uploaded.relativePath, alt: file.name || uploaded.fileName })
                    .run();
                }
              });
              return true;
            }
          }
        }
        return false;
      },
      handleDrop: (_view, event) => {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const mediaFiles = Array.from(files).filter(
          (f) => f.type.startsWith('image/') || f.type.startsWith('video/'),
        );
        if (mediaFiles.length === 0) return false;
        event.preventDefault();
        for (const file of mediaFiles) {
          void onUploadAsset(file).then((uploaded) => {
            if (uploaded && editor) {
              if (uploaded.dataUri) {
                seedImageCache(uploaded.relativePath, uploaded.dataUri);
              }
              editor
                .chain()
                .focus()
                .setImage({ src: uploaded.relativePath, alt: file.name || uploaded.fileName })
                .run();
            }
          });
        }
        return true;
      },
      handleKeyDown: (_view, event) => {
        const st = slashStateRef.current;
        if (!st.open) return false;
        const filtered = slashCommandsRef.current.filter(
          (c) =>
            !st.query ||
            c.title.toLowerCase().includes(st.query.toLowerCase()) ||
            c.keywords.toLowerCase().includes(st.query.toLowerCase()),
        );
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSlashState((s) => ({
            ...s,
            activeIdx: filtered.length ? (s.activeIdx + 1) % filtered.length : 0,
          }));
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlashState((s) => ({
            ...s,
            activeIdx: filtered.length ? (s.activeIdx - 1 + filtered.length) % filtered.length : 0,
          }));
          return true;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          setSlashState((s) => ({ ...s, open: false }));
          return true;
        }
        if (event.key === 'Enter' && filtered.length > 0) {
          event.preventDefault();
          const cmd = filtered[st.activeIdx] || filtered[0];
          if (cmd && editor) {
            editor.chain().focus().deleteRange({ from: st.from, to: st.to }).run();
            cmd.run(editor, { pickMedia: onTriggerMediaPick });
            setSlashState((s) => ({ ...s, open: false }));
          }
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (syncingRef.current) return;
      const mdStorage = (ed.storage as any).markdown;
      const rawMd: string = mdStorage?.getMarkdown ? mdStorage.getMarkdown() : ed.getText();
      onBodyChange(rawMd);

      // Detect slash command trigger at cursor (supports EN / JA / ZH)
      const { from, empty } = ed.state.selection;
      if (empty) {
        const $pos = ed.state.doc.resolve(from);
        const textBefore = $pos.parent.textBetween(0, $pos.parentOffset, '\0', '\0');
        const m = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9\u3040-\u30ff\u4e00-\u9fff]*)$/);
        if (m) {
          const query = m[1] || '';
          const slashStart = from - query.length - 1;
          try {
            const coords = ed.view.coordsAtPos(from);
            const left = Math.min(coords.left, window.innerWidth - 278);
            const top = Math.min(coords.bottom + 6, window.innerHeight - 340);
            setSlashState({
              open: true,
              query,
              from: slashStart,
              to: from,
              top: Math.max(8, top),
              left: Math.max(8, left),
              activeIdx: 0,
            });
            return;
          } catch {
            // ignore
          }
        }
      }
      setSlashState((s) => (s.open ? { ...s, open: false } : s));
    },
    onBlur: () => {
      onBlurSave();
    },
  });

  // Expose insertAsset handle to parent (for toolbar media picker & video frame capture)
  useEffect(() => {
    if (!editorRef) return;
    editorRef.current = editor
      ? {
          insertAsset: (asset: UploadedAsset, alt?: string) => {
            if (asset.dataUri) {
              seedImageCache(asset.relativePath, asset.dataUri);
            }
            editor
              .chain()
              .focus()
              .setImage({ src: asset.relativePath, alt: alt || asset.fileName })
              .run();
          },
        }
      : null;
    return () => {
      if (editorRef) editorRef.current = null;
    };
  }, [editor, editorRef, seedImageCache]);

  // Sync content when switching pages or when refreshed externally
  useEffect(() => {
    if (!editor) return;
    if (lastLoadedKeyRef.current !== pageKey) {
      lastLoadedKeyRef.current = pageKey;
      syncingRef.current = true;
      editor.commands.setContent(bodyMarkdown, false);
      syncingRef.current = false;
      setSlashState((s) => (s.open ? { ...s, open: false } : s));
    }
  }, [editor, pageKey, bodyMarkdown]);

  const filteredSlash = useMemo(() => {
    const q = slashState.query.trim().toLowerCase();
    if (!q) return slashCommands;
    return slashCommands.filter(
      (c) => c.title.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q),
    );
  }, [slashCommands, slashState.query]);

  const getSelectedText = useCallback(() => {
    if (!editor) return '';
    const { from, to } = editor.state.selection;
    if (from === to) return '';
    return editor.state.doc.textBetween(from, to, '\n').trim();
  }, [editor]);

  const handleOpenLinkEdit = useCallback(() => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href || '';
    setLinkEdit({ open: true, value: prev });
  }, [editor]);

  const applyLinkEdit = useCallback(() => {
    if (!editor) return;
    const url = linkEdit.value.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
    setLinkEdit({ open: false, value: '' });
  }, [editor, linkEdit.value]);

  if (!editor) return null;

  const isInTable = editor.isActive('table');

  return (
    <div className="tiptap-wrap">
      {isInTable && (
        <div className="table-bar">
          <span>{t('tableTools')}</span>
          <button className="bubble-btn" onClick={() => editor.chain().focus().addRowAfter().run()}>
            {t('tableAddRow')}
          </button>
          <button className="bubble-btn" onClick={() => editor.chain().focus().addColumnAfter().run()}>
            {t('tableAddCol')}
          </button>
          <button className="bubble-btn" onClick={() => editor.chain().focus().deleteRow().run()}>
            {t('tableDelRow')}
          </button>
          <button className="bubble-btn" onClick={() => editor.chain().focus().deleteColumn().run()}>
            {t('tableDelCol')}
          </button>
          <button
            className="bubble-btn"
            style={{ color: 'var(--danger)' }}
            onClick={() => editor.chain().focus().deleteTable().run()}
          >
            {t('tableDelTable')}
          </button>
        </div>
      )}

      <BubbleMenu
        editor={editor}
        tippyOptions={{ duration: 110, maxWidth: 460 }}
        shouldShow={({ state }) => !state.selection.empty && state.selection.to - state.selection.from > 0}
      >
        <div className="bubble-toolbar">
          {linkEdit.open ? (
            <form
              className="bubble-link-form"
              onSubmit={(e) => {
                e.preventDefault();
                applyLinkEdit();
              }}
            >
              <input
                className="bubble-link-input"
                autoFocus
                placeholder={t('linkPlaceholder')}
                value={linkEdit.value}
                onChange={(e) => setLinkEdit((s) => ({ ...s, value: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setLinkEdit({ open: false, value: '' });
                  }
                }}
              />
              <button type="submit" className="bubble-btn accent">
                {t('ok')}
              </button>
              <button
                type="button"
                className="bubble-btn"
                onClick={() => setLinkEdit({ open: false, value: '' })}
              >
                {t('cancel')}
              </button>
            </form>
          ) : (
            <>
              <button
                className={`bubble-btn ${editor.isActive('bold') ? 'active' : ''}`}
                title={t('bold')}
                onClick={() => editor.chain().focus().toggleBold().run()}
              >
                <Bold size={13} />
              </button>
              <button
                className={`bubble-btn ${editor.isActive('italic') ? 'active' : ''}`}
                title={t('italic')}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              >
                <Italic size={13} />
              </button>
              <button
                className={`bubble-btn ${editor.isActive('strike') ? 'active' : ''}`}
                title={t('strike')}
                onClick={() => editor.chain().focus().toggleStrike().run()}
              >
                <Strikethrough size={13} />
              </button>
              <button
                className={`bubble-btn ${editor.isActive('code') ? 'active' : ''}`}
                title={t('inlineCode')}
                onClick={() => editor.chain().focus().toggleCode().run()}
              >
                <Code size={13} />
              </button>
              <button
                className={`bubble-btn ${editor.isActive('link') ? 'active' : ''}`}
                title={t('setLink')}
                onClick={handleOpenLinkEdit}
              >
                <Link2 size={13} />
              </button>

              {(canUpdateContext || canSendMessage) && <div className="bubble-sep" />}

              {canUpdateContext && (
                <button
                  className="bubble-btn accent"
                  title={t('citeSelection')}
                  onClick={() => {
                    const sel = getSelectedText();
                    if (sel) onCiteSelection(sel);
                  }}
                >
                  <MessageSquarePlus size={13} />
                  {t('citeSelection')}
                </button>
              )}
              {canSendMessage && (
                <button
                  className="bubble-btn"
                  title={t('askAgent')}
                  onClick={() => {
                    const sel = getSelectedText();
                    if (sel) onAskSelection(sel);
                  }}
                >
                  <Send size={13} />
                  {t('askAgent')}
                </button>
              )}
            </>
          )}
        </div>
      </BubbleMenu>

      <EditorContent editor={editor} />

      {slashState.open && filteredSlash.length > 0 && (
        <div
          className="slash-menu"
          style={{ top: slashState.top, left: slashState.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="slash-header">{t('slashHeader')}</div>
          {filteredSlash.map((cmd, i) => (
            <button
              key={cmd.id}
              className={`slash-item ${i === slashState.activeIdx ? 'active' : ''}`}
              onMouseEnter={() => setSlashState((s) => ({ ...s, activeIdx: i }))}
              onClick={() => {
                editor.chain().focus().deleteRange({ from: slashState.from, to: slashState.to }).run();
                cmd.run(editor, { pickMedia: onTriggerMediaPick });
                setSlashState((s) => ({ ...s, open: false }));
              }}
            >
              <span className="slash-item-icon">{cmd.icon}</span>
              <span>
                <div className="slash-item-title">{cmd.title}</div>
                <div className="slash-item-desc">{cmd.desc}</div>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
