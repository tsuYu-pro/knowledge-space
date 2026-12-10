import React, { useState } from 'react';
import {
  X,
  Star,
  Trash2,
  FolderPlus,
  FolderOpen,
  Cloud,
  RefreshCw,
  ExternalLink,
  Search,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import type { CloudDriveInfo, CloudSpaceCandidate, SpaceInfo } from '../types';
import { useI18n } from '../i18n';

interface SpaceModalProps {
  spaces: SpaceInfo[];
  activeSpaceId: string;
  cloudDriveRoot: string | null;
  cloudDrives: CloudDriveInfo[];
  initialTab?: 'list' | 'cloud' | 'create' | 'mount';
  onClose: () => void;
  onSelectSpace: (spaceId: string) => void;
  onManageSpace: (payload: {
    action: 'add' | 'create' | 'rename' | 'set_default' | 'remove';
    spaceId?: string;
    name?: string;
    rootPath?: string;
  }) => Promise<void>;
  onRescanCloud: () => Promise<CloudDriveInfo[]>;
  onScanCloudSpaces: (cloudPath: string) => Promise<CloudSpaceCandidate[]>;
  onOpenExternalLink: (url: string) => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  icloud: 'iCloud Drive',
  dropbox: 'Dropbox',
};

export const SpaceModal: React.FC<SpaceModalProps> = ({
  spaces,
  activeSpaceId,
  cloudDriveRoot,
  cloudDrives,
  initialTab = 'list',
  onClose,
  onSelectSpace,
  onManageSpace,
  onRescanCloud,
  onScanCloudSpaces,
  onOpenExternalLink,
}) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<'list' | 'cloud' | 'create' | 'mount'>(initialTab);
  const [name, setName] = useState('');
  const [rootPath, setRootPath] = useState('');
  const [createBaseCloud, setCreateBaseCloud] = useState<CloudDriveInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const [rescanning, setRescanning] = useState(false);
  const [scanningPath, setScanningPath] = useState<string | null>(null);
  const [scanResults, setScanResults] = useState<{
    cloudPath: string;
    candidates: CloudSpaceCandidate[];
  } | null>(null);

  const sep = (p: string) => (p.includes('\\') ? '\\' : '/');

  const openCreate = (cloudDrive?: CloudDriveInfo | null) => {
    setErr(null);
    setName('');
    const chosen = cloudDrive || cloudDrives[0] || null;
    setCreateBaseCloud(chosen);
    if (chosen) {
      setRootPath(`${chosen.path}${sep(chosen.path)}`);
    } else if (cloudDriveRoot) {
      setRootPath(`${cloudDriveRoot}${sep(cloudDriveRoot)}`);
    } else {
      setRootPath('');
    }
    setMode('create');
  };

  const openMount = () => {
    setErr(null);
    setName('');
    setRootPath('');
    setCreateBaseCloud(null);
    setMode('mount');
  };

  const handleNameChange = (val: string) => {
    setName(val);
    const base = createBaseCloud?.path || cloudDriveRoot;
    if (mode === 'create' && base) {
      const clean = val.trim().replace(/[<>:"/\\|?*]/g, '_');
      const s = sep(base);
      setRootPath(clean ? `${base}${s}${clean}` : `${base}${s}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !rootPath.trim()) {
      setErr(`${t('spaceNameLabel')} & ${t('folderPathLabel')}`);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onManageSpace({
        action: mode === 'create' ? 'create' : 'add',
        name: name.trim(),
        rootPath: rootPath.trim(),
      });
      setMode('list');
    } catch (e2: any) {
      setErr(e2?.message || String(e2));
    } finally {
      setBusy(false);
    }
  };

  const handleScanCloud = async (cloudPath: string) => {
    setScanningPath(cloudPath);
    setErr(null);
    try {
      const candidates = await onScanCloudSpaces(cloudPath);
      setScanResults({ cloudPath, candidates });
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setScanningPath(null);
    }
  };

  const handleMountCandidate = async (cand: CloudSpaceCandidate) => {
    setBusy(true);
    setErr(null);
    try {
      await onManageSpace({
        action: 'add',
        name: cand.name,
        rootPath: cand.rootPath,
      });
      setScanResults((cur) =>
        cur
          ? {
              ...cur,
              candidates: cur.candidates.map((c) =>
                c.rootPath === cand.rootPath ? { ...c, alreadyMounted: true } : c,
              ),
            }
          : cur,
      );
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const hasGoogleDrive = cloudDrives.some((d) => d.provider === 'google_drive');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{t('spaceModalTitle')}</h3>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${mode === 'list' ? 'active' : ''}`}
            onClick={() => {
              setErr(null);
              setMode('list');
            }}
          >
            <HardDrive size={13} />
            {t('tabSpaces')} ({spaces.length})
          </button>
          <button
            type="button"
            className={`modal-tab ${mode === 'cloud' ? 'active' : ''}`}
            onClick={() => {
              setErr(null);
              setMode('cloud');
            }}
          >
            <Cloud size={13} />
            {t('tabCloud')}
            {cloudDrives.length > 0 && <span className="modal-tab-dot" />}
          </button>
          <button
            type="button"
            className={`modal-tab ${mode === 'create' ? 'active' : ''}`}
            onClick={() => openCreate()}
          >
            <FolderPlus size={13} />
            {t('tabCreate')}
          </button>
          <button
            type="button"
            className={`modal-tab ${mode === 'mount' ? 'active' : ''}`}
            onClick={openMount}
          >
            <FolderOpen size={13} />
            {t('tabMount')}
          </button>
        </div>

        {err && <div className="modal-error-banner">{err}</div>}

        {/* TAB 1: Spaces List */}
        {mode === 'list' && (
          <>
            <div style={{ marginBottom: 14 }}>
              {spaces.map((sp) => (
                <div
                  key={sp.id}
                  className={`space-list-item ${sp.id === activeSpaceId ? 'active' : ''}`}
                >
                  <div
                    style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}
                    onClick={() => {
                      onSelectSpace(sp.id);
                      onClose();
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{sp.name}</span>
                      {sp.isDefault && <span className="mini-pill accent">{t('defaultBadge')}</span>}
                      {sp.cloudProvider && (
                        <span className="mini-pill success">
                          <Cloud size={10} /> {PROVIDER_LABELS[sp.cloudProvider] || 'Cloud'}
                        </span>
                      )}
                      <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)', fontWeight: 400 }}>
                        {t('docsCount', { n: sp.pageCount })}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: sp.exists ? 'var(--text-tertiary)' : 'var(--danger)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        marginTop: 2,
                      }}
                    >
                      {sp.rootPath}
                      {!sp.exists && ` ${t('missingDir')}`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {!sp.isDefault && (
                      <button
                        className="icon-btn"
                        title={t('setDefaultTip')}
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onManageSpace({ action: 'set_default', spaceId: sp.id });
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <Star size={14} />
                      </button>
                    )}
                    {spaces.length > 1 &&
                      (confirmRemoveId === sp.id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button
                            className="pill-btn danger"
                            style={{ height: 24, fontSize: 11.5, padding: '0 7px' }}
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onManageSpace({ action: 'remove', spaceId: sp.id });
                                setConfirmRemoveId(null);
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            {t('confirmRemove')}
                          </button>
                          <button
                            className="pill-btn"
                            style={{ height: 24, fontSize: 11.5, padding: '0 6px' }}
                            disabled={busy}
                            onClick={() => setConfirmRemoveId(null)}
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          className="icon-btn"
                          style={{ color: 'var(--danger)' }}
                          title={t('removeSpaceTip')}
                          disabled={busy}
                          onClick={() => setConfirmRemoveId(sp.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="pill-btn primary" onClick={() => openCreate()}>
                <FolderPlus size={14} />
                {cloudDrives.length > 0 ? t('btnNewSpaceCloud') : t('btnNewSpace')}
              </button>
              <button className="pill-btn bordered" onClick={() => setMode('cloud')}>
                <Cloud size={14} />
                {t('tabCloud')}
              </button>
              <button className="pill-btn bordered" onClick={openMount}>
                <FolderOpen size={14} />
                {t('btnMountLocal')}
              </button>
            </div>
          </>
        )}

        {/* TAB 2: Integrated Cloud Sync Wizard (Google Drive / OneDrive / iCloud / Dropbox) */}
        {mode === 'cloud' && (
          <div className="cloud-wizard">
            <p className="cloud-intro">{t('cloudIntro')}</p>

            {cloudDrives.length > 0 && (
              <div className="cloud-section">
                <div className="cloud-section-head">
                  <span>{t('cloudDetectedTitle')}</span>
                  <button
                    type="button"
                    className="pill-btn"
                    disabled={rescanning}
                    onClick={async () => {
                      setRescanning(true);
                      try {
                        await onRescanCloud();
                      } finally {
                        setRescanning(false);
                      }
                    }}
                  >
                    <RefreshCw size={12} className={rescanning ? 'spin' : ''} />
                    {t('cloudRescan')}
                  </button>
                </div>

                {cloudDrives.map((d) => (
                  <div key={d.path} className="cloud-drive-card">
                    <div className="cloud-drive-info">
                      <div className="cloud-drive-title">
                        <CheckCircle2 size={14} style={{ color: 'var(--success)', flexShrink: 0 }} />
                        <span>{d.label}</span>
                        <span className="mini-pill success">{t('cloudConnected')}</span>
                      </div>
                      <div className="cloud-drive-path">{d.path}</div>
                    </div>
                    <div className="cloud-drive-actions">
                      <button
                        type="button"
                        className="pill-btn primary"
                        style={{ height: 26, fontSize: 12 }}
                        onClick={() => openCreate(d)}
                      >
                        <FolderPlus size={12} />
                        {t('cloudCreateHere')}
                      </button>
                      <button
                        type="button"
                        className="pill-btn bordered"
                        style={{ height: 26, fontSize: 12 }}
                        disabled={scanningPath === d.path}
                        onClick={() => void handleScanCloud(d.path)}
                      >
                        <Search size={12} />
                        {scanningPath === d.path ? t('cloudScanning') : t('cloudScanExisting')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Scanned Cloud Folders for 1-click mounting */}
            {scanResults && (
              <div className="cloud-scan-box">
                <div className="cloud-scan-head">
                  <span>{t('cloudScanResultsTitle', { path: scanResults.cloudPath })}</span>
                  <button type="button" className="icon-btn" onClick={() => setScanResults(null)}>
                    <X size={13} />
                  </button>
                </div>
                {scanResults.candidates.length === 0 ? (
                  <div className="cloud-scan-empty">{t('cloudNoSubfolders')}</div>
                ) : (
                  <div className="cloud-scan-list">
                    {scanResults.candidates.slice(0, 30).map((cand) => (
                      <div key={cand.rootPath} className="cloud-cand-row">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="cloud-cand-name">{cand.name}</div>
                          <div className="cloud-cand-meta">
                            {t('cloudMdCount', { n: cand.mdCount })}
                            {cand.hasReadme ? ' · README.md' : ''}
                          </div>
                        </div>
                        {cand.alreadyMounted ? (
                          <span className="mini-pill accent">{t('cloudMountedBadge')}</span>
                        ) : (
                          <button
                            type="button"
                            className="pill-btn bordered"
                            style={{ height: 24, fontSize: 11.5 }}
                            disabled={busy}
                            onClick={() => void handleMountCandidate(cand)}
                          >
                            {t('cloudMountBtn')}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Google Drive Desktop 3-Step Setup Guide (always shown when Google Drive not yet mounted) */}
            {!hasGoogleDrive && (
              <div className="cloud-guide-card">
                <div className="cloud-guide-title">
                  <Cloud size={15} style={{ color: 'var(--accent)' }} />
                  <span>{t('cloudNotDetectedTitle')}</span>
                </div>

                <div className="cloud-step">
                  <div className="cloud-step-h">{t('cloudStep1Title')}</div>
                  <div className="cloud-step-p">{t('cloudStep1Desc')}</div>
                  <button
                    type="button"
                    className="pill-btn primary"
                    style={{ marginTop: 6, height: 28 }}
                    onClick={() => onOpenExternalLink('https://www.google.com/drive/download/')}
                  >
                    <ExternalLink size={12} />
                    {t('cloudDownloadBtn')}
                  </button>
                </div>

                <div className="cloud-step">
                  <div className="cloud-step-h">{t('cloudStep2Title')}</div>
                  <div className="cloud-step-p">{t('cloudStep2Desc')}</div>
                </div>

                <div className="cloud-step">
                  <div className="cloud-step-h">{t('cloudStep3Title')}</div>
                  <div className="cloud-step-p">{t('cloudStep3Desc')}</div>
                </div>

                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="pill-btn bordered"
                    disabled={rescanning}
                    onClick={async () => {
                      setRescanning(true);
                      try {
                        await onRescanCloud();
                      } finally {
                        setRescanning(false);
                      }
                    }}
                  >
                    <RefreshCw size={13} className={rescanning ? 'spin' : ''} />
                    {t('cloudRescan')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3 & 4: Create or Mount Space */}
        {(mode === 'create' || mode === 'mount') && (
          <form onSubmit={handleSubmit}>
            <div className="form-field">
              <label className="form-label">{t('spaceNameLabel')}</label>
              <input
                className="form-input"
                autoFocus
                placeholder={t('spaceNamePlaceholder')}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t('folderPathLabel')}</label>
              <input
                className="form-input"
                placeholder={
                  cloudDriveRoot
                    ? `${cloudDriveRoot}${sep(cloudDriveRoot)}MySpace`
                    : '/path/to/MySpace'
                }
                value={rootPath}
                onChange={(e) => setRootPath(e.target.value)}
              />
              {mode === 'create' && (createBaseCloud || cloudDriveRoot) && (
                <div className="form-hint" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Cloud size={12} />
                  {t('cloudAutoSyncHint', {
                    provider: createBaseCloud
                      ? PROVIDER_LABELS[createBaseCloud.provider] || createBaseCloud.label
                      : 'Cloud Drive',
                    path: createBaseCloud?.path || cloudDriveRoot || '',
                  })}
                </div>
              )}
            </div>

            <div className="modal-actions">
              <button type="button" className="pill-btn bordered" onClick={() => setMode('list')}>
                {t('backBtn')}
              </button>
              <button type="submit" className="pill-btn primary" disabled={busy}>
                {busy ? t('processing') : mode === 'create' ? t('createAndOpen') : t('mountAndOpen')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
