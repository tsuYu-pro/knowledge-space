export type LangCode = 'en' | 'ja' | 'zh-CN' | 'zh-TW';
export type LangPref = 'auto' | LangCode;

export interface CloudDriveInfo {
  provider: 'google_drive' | 'onedrive' | 'icloud' | 'dropbox';
  label: string;
  path: string;
  recommended: boolean;
}

export interface CloudSpaceCandidate {
  name: string;
  rootPath: string;
  hasReadme: boolean;
  mdCount: number;
  alreadyMounted: boolean;
  mountedSpaceId: string | null;
}

export interface SpaceInfo {
  id: string;
  name: string;
  rootPath: string;
  icon?: string;
  createdAt?: string;
  exists: boolean;
  pageCount: number;
  isDefault: boolean;
  cloudProvider?: 'google_drive' | 'onedrive' | 'icloud' | 'dropbox' | null;
}

export interface TreeNode {
  id: string;
  kind: 'page' | 'folder-page' | 'folder';
  title: string;
  pagePath: string | null;
  folderPath: string;
  isPinnedRoot?: boolean;
  children: TreeNode[];
}

export interface HeadingItem {
  level: number;
  text: string;
}

export interface BreadcrumbItem {
  label: string;
  pagePath: string | null;
}

export interface MediaItem {
  rawSrc: string;
  alt: string;
  kind: 'image' | 'video';
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  exists: boolean;
  isExternal: boolean;
}

export interface SubpageCard {
  title: string;
  pagePath: string | null;
  folderPath: string;
  kind: 'page' | 'folder-page' | 'folder';
  childCount: number;
  preview?: string;
}

export interface PinItem {
  pagePath: string;
  title: string;
}

export interface RecentItem {
  pagePath: string;
  title: string;
  ts: number;
}

export interface PageData {
  spaceId: string;
  spaceName: string;
  pagePath: string;
  absPath: string;
  title: string;
  body: string;
  raw?: string;
  frontmatterRaw: string;
  frontmatter: Record<string, string>;
  mediaItems: MediaItem[];
  headings: HeadingItem[];
  breadcrumbs: BreadcrumbItem[];
  subpages: SubpageCard[];
  wordCount: number;
  readingMinutes: number;
  mtimeMs: number;
  updatedAt: string;
  sizeBytes: number;
}

export interface FolderOption {
  path: string;
  label: string;
}

export interface SearchHit {
  spaceId: string;
  spaceName: string;
  pagePath: string;
  title: string;
  score: number;
  matchLine: number;
  snippet: string;
}

export interface BootstrapPayload {
  spaces: SpaceInfo[];
  activeSpaceId: string;
  activeSpaceName: string;
  activeSpaceRoot: string;
  activeCloudProvider?: 'google_drive' | 'onedrive' | 'icloud' | 'dropbox' | null;
  cloudDriveRoot: string | null;
  cloudDrives?: CloudDriveInfo[];
  platform?: string;
  language?: LangPref;
  tree: TreeNode[];
  pageCount: number;
  fromCache?: boolean;
  folders: FolderOption[];
  pinned?: PinItem[];
  recent?: RecentItem[];
  page: PageData | null;
  highlight?: string | null;
}

export interface LightboxEntry {
  id: string;
  kind: 'image' | 'video' | 'mermaid';
  title: string;
  rawSrc?: string;
  srcUrl?: string;
  svgMarkup?: string;
  sizeBytes?: number;
  mimeType?: string;
  fileName?: string;
}

export interface UploadedAsset {
  relativePath: string;
  spacePath: string;
  fileName: string;
  kind: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  dataUri: string | null;
}
