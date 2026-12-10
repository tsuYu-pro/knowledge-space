import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FileText,
  FolderPlus,
  Star,
  Pencil,
  Trash2,
  MessageSquarePlus,
  Plus,
} from 'lucide-react';
import { useI18n } from '../i18n';

export interface ContextMenuTarget {
  x: number;
  y: number;
  title: string;
  pagePath: string | null;
  folderPath: string;
  kind: 'page' | 'folder-page' | 'folder';
  isPinned: boolean;
}

interface PageContextMenuProps {
  target: ContextMenuTarget;
  canUpdateContext: boolean;
  onClose: () => void;
  onOpen: (pagePath: string) => void;
  onNewChild: (parentFolder: string) => void;
  onTogglePin: (pagePath: string, title: string) => void;
  onRenameOrMove: (target: ContextMenuTarget) => void;
  onCite: (pagePath: string) => void;
  onDelete: (target: ContextMenuTarget) => void;
}

export const PageContextMenu: React.FC<PageContextMenuProps> = ({
  target,
  canUpdateContext,
  onClose,
  onOpen,
  onNewChild,
  onTogglePin,
  onRenameOrMove,
  onCite,
  onDelete,
}) => {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: target.x, top: target.y });

  const isRootReadme =
    Boolean(target.pagePath) && target.pagePath!.toLowerCase() === 'readme.md';
  const isFolderLike = target.kind === 'folder' || target.kind === 'folder-page';
  const canDelete = !isRootReadme && Boolean(target.pagePath || target.folderPath);
  const canRename = !isRootReadme && Boolean(target.pagePath || target.folderPath);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(target.x, window.innerWidth - rect.width - pad));
    const top = Math.max(pad, Math.min(target.y, window.innerHeight - rect.height - pad));
    setPos({ left, top });
  }, [target.x, target.y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="ctx-menu"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="ctx-menu-head" title={target.title}>
        {target.title}
      </div>

      {target.pagePath && (
        <button
          type="button"
          className="ctx-menu-item"
          onClick={() => {
            onClose();
            onOpen(target.pagePath!);
          }}
        >
          <FileText size={13} />
          <span>{t('ctxOpen')}</span>
        </button>
      )}

      <button
        type="button"
        className="ctx-menu-item"
        onClick={() => {
          onClose();
          onNewChild(target.folderPath);
        }}
      >
        {isFolderLike ? <FolderPlus size={13} /> : <Plus size={13} />}
        <span>{isFolderLike ? t('ctxNewChild') : t('ctxNewSibling')}</span>
      </button>

      {target.pagePath && (
        <button
          type="button"
          className="ctx-menu-item"
          onClick={() => {
            onClose();
            onTogglePin(target.pagePath!, target.title);
          }}
        >
          <Star
            size={13}
            fill={target.isPinned ? 'currentColor' : 'none'}
            style={target.isPinned ? { color: '#eab308' } : undefined}
          />
          <span>{target.isPinned ? t('ctxUnpin') : t('ctxPin')}</span>
        </button>
      )}

      {canRename && (
        <button
          type="button"
          className="ctx-menu-item"
          onClick={() => {
            onClose();
            onRenameOrMove(target);
          }}
        >
          <Pencil size={13} />
          <span>{t('ctxRenameMove')}</span>
        </button>
      )}

      {target.pagePath && canUpdateContext && (
        <button
          type="button"
          className="ctx-menu-item"
          onClick={() => {
            onClose();
            onCite(target.pagePath!);
          }}
        >
          <MessageSquarePlus size={13} />
          <span>{t('ctxCite')}</span>
        </button>
      )}

      <div className="ctx-menu-sep" />

      {canDelete ? (
        <button
          type="button"
          className="ctx-menu-item danger"
          onClick={() => {
            onClose();
            onDelete(target);
          }}
        >
          <Trash2 size={13} />
          <span>{isFolderLike ? t('ctxDeleteFolder') : t('ctxDeletePage')}</span>
        </button>
      ) : (
        <div className="ctx-menu-disabled">{t('ctxRootProtected')}</div>
      )}
    </div>
  );
};
