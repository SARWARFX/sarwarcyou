import type { AlbumData, StageMediaItem, MediaFolderEntry, SortOrder } from '../types';
import { isPhotoExtension } from './mediaTypeDetector';


export interface ParsedRouteState {
  albumQuery: string | null;
  mediaQuery: string | null;
  sortQuery: string | null;
  tabQuery: 'all' | 'clips' | 'images' | 'shorts' | null;
}

/**
 * Derives a clean, URL-safe slug from an album or album name.
 * e.g., "Cinematic Stream" -> "cinematic-stream"
 */
export function getAlbumSlug(nameOrAlbum: AlbumData | MediaFolderEntry | string): string {
  const name = typeof nameOrAlbum === 'string' ? nameOrAlbum : nameOrAlbum.name;
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'album';
}

/**
 * Derives a clean, identifiable slug/filename from a media item.
 * Uses exact filename (e.g., "video.mp4") if available, or a clean title slug.
 */
export function getMediaSlug(item: StageMediaItem | string): string {
  if (typeof item === 'string') {
    const rawName = item.split('/').pop()?.split('?')[0] || item;
    return encodeURIComponent(rawName);
  }

  // Check URL / ID for clean filename with extension
  const rawPath = item.id || item.url || '';
  const filename = rawPath.split('/').pop()?.split('?')[0]?.split('#')[0];
  if (filename && filename.includes('.')) {
    return encodeURIComponent(filename);
  }

  // Fallback to title slug
  if (item.title) {
    const titleSlug = item.title
      .toLowerCase()
      .replace(/[^a-z0-9.]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (titleSlug) return encodeURIComponent(titleSlug);
  }

  return encodeURIComponent(item.id || 'item');
}

/**
 * Parses current URL search parameters and hash to extract deep-linked album and media.
 * Supports:
 * - ?album=:albumId
 * - #/album/:albumId or #album/:albumId
 * - ?media=:mediaId or ?view=:mediaId
 * - #/view/:mediaId or #view/:mediaId
 * - ?album=:albumId&media=:mediaId
 */
export function parseUrlState(): ParsedRouteState {
  if (typeof window === 'undefined') {
    return { albumQuery: null, mediaQuery: null, sortQuery: null, tabQuery: null };
  }

  const searchParams = new URLSearchParams(window.location.search);
  const idQuery = searchParams.get('id') || searchParams.get('p');
  let albumQuery = searchParams.get('album');
  let mediaQuery = searchParams.get('media') || searchParams.get('item') || searchParams.get('view') || searchParams.get('v');
  if (idQuery) {
    if (!mediaQuery && (/^[a-zA-Z0-9_-]{11}$/.test(idQuery) || idQuery.includes('.') || idQuery.startsWith('aishwarya-') || idQuery.includes('-'))) {
      mediaQuery = idQuery;
    } else if (!albumQuery) {
      albumQuery = idQuery;
    }
  }
  let sortQuery = searchParams.get('sort');
  let rawTab = searchParams.get('tab') || searchParams.get('filter');

  // Check window.location.hash as fallback
  if (window.location.hash) {
    const hash = window.location.hash.replace(/^#\/?/, '').trim();
    if (hash.startsWith('album/')) {
      albumQuery = hash.replace(/^album\//, '');
    } else if (hash.startsWith('view/')) {
      const val = hash.replace(/^view\//, '');
      if (/\.(mp4|mov|mkv|webm|avi|jpg|jpeg|png|webp|gif|avif)$/i.test(val)) {
        mediaQuery = val;
      } else {
        albumQuery = val;
        mediaQuery = val;
      }
    } else if (hash.includes('=')) {
      const hashParams = new URLSearchParams(hash);
      if (!albumQuery) albumQuery = hashParams.get('album');
      if (!mediaQuery) mediaQuery = hashParams.get('media') || hashParams.get('item') || hashParams.get('view');
      if (!sortQuery) sortQuery = hashParams.get('sort');
      if (!rawTab) rawTab = hashParams.get('tab') || hashParams.get('filter');
    } else if (hash) {
      if (/\.(mp4|mov|mkv|webm|jpg|jpeg|png|webp|gif|avif)$/i.test(hash)) {
        if (!mediaQuery) mediaQuery = hash;
      } else if (!albumQuery) {
        albumQuery = hash;
      }
    }
  }

  let tabQuery: 'all' | 'clips' | 'images' | 'shorts' | null = null;
  if (rawTab) {
    const lower = rawTab.toLowerCase().trim();
    if (lower === 'videos' || lower === 'clips' || lower === 'video') {
      tabQuery = 'clips';
    } else if (lower === 'photos' || lower === 'images' || lower === 'image' || lower === 'photographs') {
      tabQuery = 'images';
    } else if (lower === 'shorts' || lower === 'reels' || lower === 'short') {
      tabQuery = 'shorts';
    } else if (lower === 'all' || lower === 'home') {
      tabQuery = 'all';
    }
  }

  const safeDecode = (val: string | null | undefined): string | null => {
    if (!val) return null;
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  };

  return {
    albumQuery: safeDecode(albumQuery),
    mediaQuery: safeDecode(mediaQuery),
    sortQuery: safeDecode(sortQuery),
    tabQuery,
  };
}

/**
 * Finds a matching folder entry from Video/Photo Vault folders using slug, name, or ID.
 * Uses loose normalization so hyphens, underscores, spaces, and case differences match cleanly.
 */
export function findMatchingFolder(
  folders: MediaFolderEntry[],
  query: string | null
): { folder: MediaFolderEntry; index: number } | null {
  if (!query || !folders || folders.length === 0) return null;

  const clean = (s?: string | null) => (s || '').toLowerCase().replace(/[-_\s.]/g, '');

  let rawQuery = query.trim().toLowerCase();
  try {
    rawQuery = decodeURIComponent(rawQuery.replace(/\+/g, ' ')).trim().toLowerCase();
  } catch {
    // keep rawQuery if malformed
  }
  const cleanTarget = clean(rawQuery);
  const slugQuery = rawQuery.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  // 1. Loose normalization matching: hyphens, underscores, spaces, and case
  // e.g. clean(albumParam) === clean(folder.name) ("shorts-classic" -> "Shorts Classic")
  let idx = folders.findIndex((f) => {
    if (!f) return false;
    const cleanName = clean(f.name);
    const cleanLeaf = clean(f.folderPath ? f.folderPath.split('/').pop() : '');
    const cleanSlug = clean(f.slug);
    const cleanId = clean(f.id);
    const cleanPath = clean(f.folderPath);
    return (
      cleanName === cleanTarget ||
      cleanLeaf === cleanTarget ||
      cleanSlug === cleanTarget ||
      cleanId === cleanTarget ||
      cleanPath === cleanTarget ||
      (cleanPath.length > cleanTarget.length && cleanPath.endsWith(cleanTarget))
    );
  });
  if (idx !== -1) return { folder: folders[idx], index: idx };

  // 2. Slug matching
  idx = folders.findIndex((f) => {
    if (!f) return false;
    const slug = f.slug || getAlbumSlug(f.name);
    const idSlug = getAlbumSlug(f.id);
    const pathSlug = f.folderPath ? getAlbumSlug(f.folderPath) : '';
    const leafSlug = f.folderPath ? getAlbumSlug(f.folderPath.split('/').pop() || '') : '';
    return slug === slugQuery || idSlug === slugQuery || pathSlug === slugQuery || leafSlug === slugQuery;
  });
  if (idx !== -1) return { folder: folders[idx], index: idx };

  // 3. Substring matching
  idx = folders.findIndex((f) => {
    if (!f) return false;
    const cleanName = clean(f.name);
    const cleanPath = clean(f.folderPath);
    return cleanName.includes(cleanTarget) || cleanPath.includes(cleanTarget) || cleanTarget.includes(cleanName);
  });
  if (idx !== -1) return { folder: folders[idx], index: idx };

  return null;
}

export const normalizeComparisonString = (s?: string | null): string => {
  if (!s) return '';
  let str = s;
  try {
    str = decodeURIComponent(str.replace(/\+/g, ' '));
  } catch {
    // keep str if malformed
  }
  return str.toLowerCase().replace(/[-_\s.+]/g, '');
};

/**
 * Checks whether a StageMediaItem matches a media query string
 * using case-insensitive, whitespace-insensitive, and slug-normalized matching.
 */
export function isMediaMatch(item: StageMediaItem, mediaParam: string): boolean {
  if (!item || !mediaParam) return false;
  const target = normalizeComparisonString(mediaParam);
  if (!target) return false;

  const rawCandidates: (string | undefined)[] = [
    item.name,
    item.title,
    item.id,
    item.path,
    item.path ? item.path.split('/').pop() : undefined,
    item.url,
    item.url ? item.url.split('?')[0].split('#')[0].split('/').pop() : undefined,
  ];

  for (const raw of rawCandidates) {
    if (!raw) continue;
    const c = normalizeComparisonString(raw);
    const cNoExt = normalizeComparisonString(raw.replace(/\.[a-z0-9]{2,5}$/i, ''));
    if (c === target || cNoExt === target || c.endsWith(target) || cNoExt.endsWith(target)) return true;
  }
  return false;
}

export interface RecursiveMediaMatchResult {
  matchedItem: StageMediaItem;
  playlist: StageMediaItem[];
  preferredAlbum: string;
  targetIndex: number;
}

/**
 * Recursively traverses all catalog subdirectories and parent folders to locate target media.
 * If album is "shorts" (or any parent folder), recursively traverses all subdirectories under that folder.
 * Populates full playlist from that subfolder (or combined shorts category) and safely falls back.
 */
export function searchCatalogRecursively(
  folders: MediaFolderEntry[],
  allPool: StageMediaItem[],
  shortsPool: StageMediaItem[],
  albumParam: string | null,
  mediaParam: string | null
): RecursiveMediaMatchResult {
  const clean = normalizeComparisonString;
  const cleanAlbum = clean(albumParam || '');
  const cleanMedia = clean(mediaParam || '');

  let matchedItem: StageMediaItem | null = null;
  let matchedFolder: MediaFolderEntry | null = null;

  const isShortsQuery = cleanAlbum === 'shorts' || cleanAlbum === 'reels' || cleanAlbum === 'short' || cleanAlbum.includes('short');

  // 1. If albumParam is provided, resolve folder using loose normalization
  if (albumParam) {
    const directFolderMatch = findMatchingFolder(folders, albumParam);
    if (directFolderMatch) {
      matchedFolder = directFolderMatch.folder;
    }
  }

  // 2. Inside the matched album, resolve mediaParam using clean() normalization
  if (matchedFolder && matchedFolder.items && matchedFolder.items.length > 0) {
    if (cleanMedia) {
      for (const it of matchedFolder.items) {
        if (!it) continue;
        const itClean = clean(it.name || it.title || it.id);
        const itTitle = clean(it.title);
        const itName = clean(it.name);
        const itId = clean(it.id);
        const itPath = clean(it.path ? it.path.split('/').pop() : '');
        const itPathNoExt = clean(it.path ? it.path.split('/').pop()?.replace(/\.[a-z0-9]{2,5}$/i, '') : '');

        if (
          itClean === cleanMedia ||
          itTitle === cleanMedia ||
          itName === cleanMedia ||
          itId === cleanMedia ||
          itPath === cleanMedia ||
          itPathNoExt === cleanMedia ||
          isMediaMatch(it, mediaParam!)
        ) {
          matchedItem = it;
          break;
        }
      }
    }

    // If the resolved album contains items but the specific mediaParam is not found, fallback to items[0]
    if (!matchedItem && matchedFolder.items.length > 0) {
      matchedItem = matchedFolder.items[0];
    }
  }

  // 3. If not matched in direct folder, search through subdirectories and pools
  if (!matchedItem && cleanAlbum) {
    let subfolderNodes: MediaFolderEntry[] = [];
    if (isShortsQuery) {
      subfolderNodes = folders.filter(
        (f) =>
          f.variant === 'shorts' ||
          clean(f.folderPath).includes('short') ||
          clean(f.name).includes('short') ||
          clean(f.slug).includes('short') ||
          f.items.some((it) => it.mediaType === 'short')
      );
    } else {
      subfolderNodes = folders.filter(
        (f) =>
          clean(f.folderPath).includes(cleanAlbum) ||
          clean(f.folderPath?.split('/')[0]) === cleanAlbum ||
          clean(f.name).includes(cleanAlbum) ||
          clean(f.slug).includes(cleanAlbum)
      );
    }

    // Traverse all matching subdirectories to find target media file
    if (cleanMedia) {
      for (const folder of subfolderNodes) {
        for (const it of folder.items) {
          if (it && isMediaMatch(it, mediaParam!)) {
            matchedItem = it;
            matchedFolder = folder;
            break;
          }
        }
        if (matchedItem) break;
      }
    }

    // If not found in those subfolders yet, also check shortsPool if album was shorts
    if (!matchedItem && isShortsQuery && cleanMedia) {
      for (const it of shortsPool) {
        if (it && isMediaMatch(it, mediaParam!)) {
          matchedItem = it;
          matchedFolder = folders.find((f) => f.items.some((x) => x && (x.id === it.id || x.url === it.url))) || null;
          break;
        }
      }
    }
  }

  // 2. If not found under specified album, recursively search through ALL subdirectories
  if (!matchedItem && cleanMedia) {
    for (const folder of folders) {
      for (const it of folder.items) {
        if (it && isMediaMatch(it, mediaParam!)) {
          matchedItem = it;
          matchedFolder = folder;
          break;
        }
      }
      if (matchedItem) break;
    }
  }

  // 3. Search allMediaPool as fallback search
  if (!matchedItem && cleanMedia) {
    for (const it of allPool) {
      if (it && isMediaMatch(it, mediaParam!)) {
        matchedItem = it;
        matchedFolder = folders.find((f) => f.items.some((x) => x && (x.id === it.id || x.url === it.url))) || null;
        break;
      }
    }
  }

  // 4. Safe fallback: if still no match found, fall back to first available video/short item
  if (!matchedItem) {
    if (isShortsQuery) {
      matchedItem =
        (shortsPool && shortsPool.length > 0 ? shortsPool[0] : null) ||
        allPool.find((it) => it && (it.mediaType === 'short' || it.type === 'video')) ||
        (allPool && allPool.length > 0 ? allPool[0] : null) ||
        (folders.length > 0 && folders[0].items.length > 0 ? folders[0].items[0] : null);
    } else {
      matchedItem =
        allPool.find((it) => it && (it.type === 'video' || it.mediaType === 'clip' || it.mediaType === 'short')) ||
        (allPool && allPool.length > 0 ? allPool[0] : null) ||
        (shortsPool && shortsPool.length > 0 ? shortsPool[0] : null) ||
        (folders.length > 0 && folders[0].items.length > 0 ? folders[0].items[0] : null);
    }
  }

  if (matchedItem && !matchedFolder) {
    matchedFolder = folders.find((f) => f.items.some((x) => x && (x.id === matchedItem!.id || x.url === matchedItem!.url))) || null;
  }

  // 5. Populate full swipe playlist:
  // "Once the active short is found, populate the entire swipe playlist with all shorts from that subfolder
  // (or the combined shorts category) so scrolling/swiping down moves to the next short naturally."
  let playlist: StageMediaItem[] = [];
  const isShort = Boolean(
    cleanAlbum === 'shorts' ||
    cleanAlbum === 'reels' ||
    cleanAlbum.includes('short') ||
    matchedItem?.mediaType === 'short' ||
    matchedItem?.category?.toLowerCase().includes('short') ||
    matchedItem?.url?.toLowerCase().includes('/shorts/') ||
    matchedItem?.id?.toLowerCase().includes('shorts') ||
    matchedFolder?.variant === 'shorts' ||
    matchedFolder?.name?.toLowerCase().includes('short')
  );

  if (cleanAlbum === 'shorts' && shortsPool && shortsPool.length > 0) {
    playlist = shortsPool.filter(Boolean);
  } else if (isShort) {
    const folderShorts = (matchedFolder?.items || []).filter((it) => it && (it.mediaType === 'short' || it.type === 'video'));
    if (folderShorts.length > 0) {
      playlist = folderShorts;
    } else if (shortsPool && shortsPool.length > 0) {
      playlist = shortsPool.filter(Boolean);
    } else if (matchedFolder?.items && matchedFolder.items.length > 0) {
      playlist = matchedFolder.items.filter(Boolean);
    } else if (matchedItem) {
      playlist = [matchedItem];
    }
  } else {
    if (matchedFolder?.items && matchedFolder.items.length > 0) {
      playlist = matchedFolder.items.filter(Boolean);
    } else if (matchedItem) {
      playlist = [matchedItem];
    }
  }

  if (playlist.length === 0 && matchedItem) {
    playlist = [matchedItem];
  }

  if (!matchedItem && playlist.length > 0) {
    matchedItem = playlist[0];
  } else if (!matchedItem) {
    const fallback = (shortsPool && shortsPool.length > 0 ? shortsPool[0] : null) || (allPool && allPool.length > 0 ? allPool[0] : null);
    if (fallback) {
      matchedItem = fallback;
      playlist = [fallback];
    }
  }

  let targetIndex = 0;
  if (matchedItem && playlist.length > 0) {
    const idx = playlist.findIndex(
      (it) => it && (it.id === matchedItem!.id || it.url === matchedItem!.url || clean(it.name) === clean(matchedItem!.name))
    );
    targetIndex = idx !== -1 ? idx : 0;
  }

  const preferredAlbum =
    matchedFolder?.name ||
    matchedItem?.category ||
    (isShort ? 'Shorts' : undefined) ||
    albumParam ||
    'Featured';

  return {
    matchedItem: matchedItem || playlist[0],
    playlist,
    preferredAlbum,
    targetIndex,
  };
}

/**
 * Finds a matching media item inside an album or full media pool using ID, filename, stem, title, or index.
 * Normalizes comparison strings (strips hyphens, underscores, spaces, dots) and guarantees a safe fallback.
 */
export function findMatchingMediaItem(
  items: StageMediaItem[],
  query: string | null
): { item: StageMediaItem; index: number } | null {
  if (!items || items.length === 0) return null;
  if (!query) return { item: items[0], index: 0 };

  let rawQuery = query.trim().toLowerCase();
  try {
    rawQuery = decodeURIComponent(rawQuery).trim().toLowerCase();
  } catch {
    // keep rawQuery
  }
  const queryStem = rawQuery.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const slugQuery = rawQuery.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const normQuery = normalizeComparisonString(rawQuery);
  const normStem = normalizeComparisonString(queryStem);

  // 0. Loose clean normalization match: clean(item.name || item.title || item.id) === clean(mediaParam)
  const clean = (s?: string | null) => (s || '').toLowerCase().replace(/[-_\s.]/g, '');
  const cleanTarget = clean(rawQuery);
  if (cleanTarget) {
    const cleanIdx = items.findIndex((it) => {
      if (!it) return false;
      return (
        clean(it.name || it.title || it.id) === cleanTarget ||
        clean(it.name) === cleanTarget ||
        clean(it.title) === cleanTarget ||
        clean(it.id) === cleanTarget ||
        clean(it.path ? it.path.split('/').pop()?.replace(/\.[a-z0-9]{2,5}$/i, '') : '') === cleanTarget
      );
    });
    if (cleanIdx !== -1) return { item: items[cleanIdx], index: cleanIdx };
  }

  // 1. Instant normalized match
  const directIdx = items.findIndex((it) => isMediaMatch(it, rawQuery));
  if (directIdx !== -1) return { item: items[directIdx], index: directIdx };

  // 1. Normalized comparison across title, name, ID, path, and URL filename
  if (normQuery) {
    const normIdx = items.findIndex((it) => {
      if (!it) return false;
      const candidates = [
        it.name || '',
        it.title || '',
        it.id || '',
        it.path ? it.path.split('/').pop() || it.path : '',
        it.url ? it.url.split('?')[0].split('#')[0].split('/').pop() || '' : '',
      ];
      return candidates.some((c) => {
        if (!c) return false;
        const nc = normalizeComparisonString(c);
        const ncNoExt = normalizeComparisonString(c.replace(/\.[a-z0-9]{2,5}$/i, ''));
        return nc === normQuery || ncNoExt === normQuery || nc === normStem || ncNoExt === normStem;
      });
    });
    if (normIdx !== -1) return { item: items[normIdx], index: normIdx };
  }

  const getCandidateFilenamesAndStems = (it: StageMediaItem) => {
    const rawNames: string[] = [];
    if (it.name) rawNames.push(it.name);
    if (it.path) rawNames.push(it.path.split('/').pop() || it.path);
    if (it.url) {
      const u = it.url.split('?')[0].split('#')[0].split('/').pop() || '';
      rawNames.push(u);
      try {
        rawNames.push(decodeURIComponent(u));
      } catch {
        // ignore
      }
    }
    if (it.id) {
      rawNames.push(it.id);
      rawNames.push(it.id.split('/').pop() || '');
    }

    const filenames: string[] = [];
    const stems: string[] = [];

    for (const name of rawNames) {
      if (!name) continue;
      const lower = name.toLowerCase().trim();
      filenames.push(lower);
      const stem = lower.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
      if (stem) stems.push(stem);
    }

    return { filenames, stems };
  };

  // 1. Match by exact ID or URL
  let idx = items.findIndex((it) => {
    if (!it) return false;
    const idLower = (it.id || '').toLowerCase().trim();
    const urlLower = (it.url || '').toLowerCase().trim();
    const pathLower = (it.path || '').toLowerCase().trim();
    return idLower === rawQuery || urlLower === rawQuery || pathLower === rawQuery;
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 2. Match by exact filename with extension
  idx = items.findIndex((it) => {
    const { filenames } = getCandidateFilenamesAndStems(it);
    return filenames.some((fn) => fn === rawQuery || fn.replace(/\s+/g, '') === rawQuery.replace(/\s+/g, ''));
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 3. Match by filename stem without extension
  idx = items.findIndex((it) => {
    const { stems } = getCandidateFilenamesAndStems(it);
    return stems.some((st) => st === queryStem || st.replace(/\s+/g, '') === queryStem.replace(/\s+/g, ''));
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 4. Match by title
  idx = items.findIndex((it) => {
    const t = (it.title || '').toLowerCase().replace(/[-_]+/g, ' ').trim();
    return t && (t === queryStem || t === rawQuery || t.replace(/\s+/g, '') === queryStem.replace(/\s+/g, ''));
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 5. Match by title/filename slug
  idx = items.findIndex((it) => {
    const s = (it.title || it.name || it.id || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s && s === slugQuery;
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 6. Match by computed media slug
  idx = items.findIndex((it) => {
    let mediaSlug = '';
    try {
      mediaSlug = decodeURIComponent(getMediaSlug(it)).toLowerCase();
    } catch {
      mediaSlug = getMediaSlug(it).toLowerCase();
    }
    const mediaSlugClean = mediaSlug.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return mediaSlug === rawQuery || mediaSlugClean === slugQuery;
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 7. Substring / word boundary title match (e.g., queryStem matches word in title)
  idx = items.findIndex((it) => {
    const t = (it.title || '').toLowerCase().trim();
    if (!t || !queryStem || queryStem.length < 3) return false;
    const words = t.split(/\s+/);
    return words.includes(queryStem);
  });
  if (idx !== -1) return { item: items[idx], index: idx };

  // 8. Numeric index fallback (e.g. ?media=0)
  if (/^\d+$/.test(rawQuery)) {
    const num = parseInt(rawQuery, 10);
    if (num >= 0 && num < items.length) {
      return { item: items[num], index: num };
    }
  }

  // 9. Safe Fallback: always return index 0 if query didn't match so it NEVER returns null or crashes
  return { item: items[0], index: 0 };
}

export interface SyncUrlStateOptions {
  album?: AlbumData | MediaFolderEntry | string | null;
  mediaItem?: StageMediaItem | null;
  sort?: SortOrder;
  replace?: boolean;
}

/**
 * Synchronizes browser URL search parameters without full page reload.
 * When URL linking is disabled, this keeps the address bar permanently at root ('/').
 */
export function syncUrlState(options?: SyncUrlStateOptions): void {
  if (typeof window === 'undefined') return;

  if (options?.mediaItem) {
    const item = options.mediaItem;
    updateBrowserUrl(getMediaPageUrl(item), options.replace ?? true);
    return;
  }

  // Keep the address bar permanently at the clean base root or path
  if (window.location.search || window.location.hash) {
    try {
      window.history.replaceState(null, '', window.location.pathname || '/');
    } catch {
      // ignore
    }
  }
}

const BASE62_CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Deterministically generates an ultra-compact 4-character Base62 ID for any media item
 * e.g. "7mK9", "3KFz", "1hBI"
 */
export function getMediaShortId(
  item: StageMediaItem | { id?: string; path?: string; name?: string; url?: string } | string
): string {
  const raw = typeof item === 'string'
    ? item
    : (item.path || item.id || item.url || item.name || '');

  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;

  let res = '';
  while (res.length < 4) {
    res = BASE62_CHARS[h % 62] + res;
    h = Math.floor(h / 62);
  }
  return res;
}

/**
 * Finds a media item in a catalog by its HF filename, 4-character short ID, or fallback ID
 */
export function findMediaByShortId(
  items: StageMediaItem[],
  shortId: string
): { item: StageMediaItem; index: number } | null {
  if (!shortId || !items || items.length === 0) return null;
  const target = shortId.trim();
  let decodedTarget = target;
  try {
    decodedTarget = decodeURIComponent(target);
  } catch {
    /* keep raw */
  }
  const lowerDecoded = decodedTarget.toLowerCase();

  // 1. Exact HF filename / name / slug match (domain/tab/page/HF-file-name)
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;
    const pathFile = (item.path || '').split('/').pop()?.split('?')[0]?.split('#')[0] || '';
    const urlRaw = (item.url || '').split('/').pop()?.split('?')[0]?.split('#')[0] || '';
    let urlFile = urlRaw;
    try {
      urlFile = decodeURIComponent(urlRaw);
    } catch {
      /* keep raw */
    }
    if (
      item.id === target ||
      item.name === decodedTarget ||
      item.name?.toLowerCase() === lowerDecoded ||
      pathFile.toLowerCase() === lowerDecoded ||
      urlFile.toLowerCase() === lowerDecoded ||
      getMediaSlug(item).toLowerCase() === target.toLowerCase()
    ) {
      return { item, index: i };
    }
  }

  // 2. Fallback: Legacy 4-character short ID match
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;
    const computedId = getMediaShortId(item);
    if (computedId === target) {
      return { item, index: i };
    }
  }

  return null;
}

/**
 * Builds canonical `/tab/page/HF-file-name` URL for any media item.
 * Examples:
 * - Photographs/2027/Ca.PNG -> /photographs/2027/Ca.PNG
 * - Video Clips/Favorite/asha8.mp4 -> /clips/favorite/asha8.mp4
 * - Shorts/2027/Jacqueline .mp4 -> /shorts/2027/Jacqueline%20.mp4
 * - bandhobiz/Photographs/Eva 2025 (6).jpg -> /bandhobiz/photographs/Eva%202025%20(6).jpg
 */
export function getMediaPageUrl(
  item: StageMediaItem,
  fallbackTab?: 'photographs' | 'clips' | 'shorts' | 'bandhobiz' | 'cached',
  fallbackPage?: string
): string {
  const rawCandidate = (item.path || item.url || item.id || item.name || '').split('?')[0].split('#')[0].trim();
  let cleanPath = rawCandidate
    .replace(/^https?:\/\/huggingface\.co\/datasets\/[^/]+\/[^/]+\/(?:resolve|raw|tree)\/main\//i, '')
    .replace(/^https?:\/\/[^/]+\/media\//i, '')
    .replace(/^\/media\/+/i, '')
    .replace(/^\/+/, '');

  try {
    cleanPath = decodeURIComponent(cleanPath);
  } catch {
    /* keep raw */
  }

  const parts = cleanPath.split('/').filter(Boolean);
  const fileName = parts[parts.length - 1] || item.name || item.id || 'item';
  const encodedFile = encodeURIComponent(fileName);

  const rootLower = (parts[0] || '').toLowerCase();
  const subLower = (parts.length >= 3 ? parts[1] : '').toLowerCase();

  let tab = fallbackTab || 'clips';
  let page = (fallbackPage || 'featured').toLowerCase();

  if (rootLower === 'bandhobiz' || rootLower === 'bandhobi') {
    tab = 'bandhobiz';
    if (subLower === 'photographs' || subLower === 'photos') page = 'photographs';
    else if (subLower === 'shorts') page = 'shorts';
    else if (subLower === 'video clips' || subLower === 'videoclips' || subLower === 'clips') page = 'videoclips';
    else {
      const isPhoto = item.type === 'image' || isPhotoExtension(fileName);
      page = isPhoto ? 'photographs' : item.mediaType === 'short' ? 'shorts' : 'videoclips';
    }
  } else if (rootLower === 'photographs' || rootLower === 'photos' || rootLower === 'images') {
    tab = 'photographs';
    page = subLower || page;
  } else if (rootLower === 'video clips' || rootLower === 'clips' || rootLower === 'videos') {
    tab = 'clips';
    page = subLower || page;
  } else if (rootLower === 'shorts') {
    tab = 'shorts';
    page = subLower || page;
  } else if (!fallbackTab) {
    const isPhoto = item.type === 'image' || isPhotoExtension(fileName);
    const isShort =
      item.mediaType === 'short' ||
      cleanPath.toLowerCase().includes('short');
    tab = isPhoto ? 'photographs' : isShort ? 'shorts' : 'clips';
  }

  const pageSlug = page.replace(/\s+/g, '-');
  return `/${tab}/${pageSlug}/${encodedFile}`;
}

export type AppTabRoute = 'HOME' | 'TRAILER' | 'SHORTS' | 'CLIPS' | 'PHOTOGRAPHY' | 'BANDHOBI' | 'STORIES' | 'TELEMETRY';

export interface ParsedAppRoute {
  tab: AppTabRoute;
  subfolder?: string | null;
  shortId: string | null;
  rawPath: string;
  isNotFound: boolean;
}

/**
 * Normalizes a raw subfolder slug to its canonical display subfolder name
 */
export function resolveSubfolderSlug(tab: AppTabRoute, slug: string): string | null {
  const s = slug.toLowerCase().trim();
  if (tab === 'HOME') {
    if (s === 'featured') return 'Featured';
    if (s === 'photographs' || s === 'photos' || s === 'images') return 'Photographs';
    if (s === 'shorts' || s === 'reels') return 'Shorts';
    if (s === 'videoclips' || s === 'video-clips' || s === 'clips' || s === 'video clips' || s === 'videos') return 'Video Clips';
    return null;
  }
  if (tab === 'PHOTOGRAPHY') {
    if (s === 'featured' || s === 'all') return 'Featured';
    if (s === 'favorite' || s === 'fav') return 'Favorite';
    if (s === '2027') return '2027';
    if (s === '2026') return '2026';
    if (s === '2025') return '2025';
    if (s === 'older' || s === 'classic') return 'Older';
    return null;
  }
  if (tab === 'SHORTS') {
    if (s === 'featured') return 'Featured';
    if (s === '2027') return '2027';
    if (s === 'older' || s === 'classic') return 'Older';
    return null;
  }
  if (tab === 'CLIPS') {
    if (s === 'featured' || s === 'all') return 'Featured';
    if (s === 'favorite' || s === 'fav') return 'Favorite';
    if (s === '2027') return '2027';
    if (s === '2026') return '2026';
    if (s === 'older' || s === 'classic') return 'Older';
    return null;
  }
  if (tab === 'BANDHOBI') {
    if (s === 'featured') return 'Featured';
    if (s === 'photographs' || s === 'photos' || s === 'images') return 'Photographs';
    if (s === 'videoclips' || s === 'video-clips' || s === 'clips' || s === 'video clips' || s === 'videos') return 'Video Clips';
    if (s === 'shorts' || s === 'reels') return 'Shorts';
    return null;
  }
  return null;
}

/**
 * Builds standard canonical web URL for a subfolder page
 */
export function getSubfolderHref(tabIndex: number, subfolder: string): string {
  const sub = subfolder.toLowerCase();
  if (tabIndex === 0) { // Homepage / Cached
    if (sub === 'featured') return '/';
    if (sub === 'photographs' || sub === 'photos') return '/cached/photographs';
    if (sub === 'shorts') return '/cached/shorts';
    if (sub === 'video clips' || sub === 'clips' || sub === 'videoclips') return '/cached/clips';
    return `/cached/${sub}`;
  }
  if (tabIndex === 1) { // Photographs
    return sub === 'featured' ? '/photographs' : `/photographs/${sub}`;
  }
  if (tabIndex === 2) { // Shorts
    return sub === 'featured' ? '/shorts' : `/shorts/${sub}`;
  }
  if (tabIndex === 3) { // Video Clips
    return (sub === 'featured' || sub === 'all') ? '/clips' : `/clips/${sub}`;
  }
  if (tabIndex === 4) { // bandhobiz
    if (sub === 'featured') return '/bandhobiz';
    if (sub === 'video clips') return '/bandhobiz/videoclips';
    return `/bandhobiz/${sub}`;
  }
  if (tabIndex === 5) { // Stories
    return '/stories';
  }
  return '/shorts';
}

/**
 * Parses modern clean pathnames such as:
 * - "/" -> Home (Redirects to Shorts Featured)
 * - "/shorts" -> Shorts Tab (Featured)
 * - "/shorts/2027" -> Shorts Tab + Subfolder 2027
 * - "/shorts/7mK9" -> Shorts Tab + Media 7mK9
 * - "/clips" or "/videoclips" -> Video Clips Tab
 * - "/clips/favorite" -> Video Clips Tab + Subfolder Favorite
 * - "/clips/x2P4" -> Video Clips Tab + Media x2P4
 * - "/photographs" or "/photos" -> Photographs Tab (Featured)
 * - "/photographs/2027" -> Photographs Tab + Subfolder 2027
 * - "/photographs/v9Q1" -> Photographs Tab + Media v9Q1
 * - "/bandhobiz" or "/bandhobi" -> bandhobiz Tab
 * - "/bandhobiz/photographs" -> bandhobiz Tab + Subfolder Photographs
 */
export function parseAppPathname(pathname?: string): ParsedAppRoute {
  if (typeof window === 'undefined') {
    return { tab: 'HOME', subfolder: 'Featured', shortId: null, rawPath: '/', isNotFound: false };
  }

  const raw = (pathname ?? window.location.pathname).replace(/^\/+|\/+$/g, '').trim();
  if (!raw || raw === 'home' || raw === 'trailer') {
    return { tab: 'HOME', subfolder: 'Featured', shortId: null, rawPath: '/', isNotFound: false };
  }

  const segments = raw.split('/').map((s) => s.trim()).filter(Boolean);
  const root = segments[0]?.toLowerCase();

  const parseTabAndSub = (tab: AppTabRoute) => {
    let subfolder: string | null = null;
    let shortId: string | null = null;
    let isNotFound = false;

    if (segments.length === 2) {
      const resolvedSub = resolveSubfolderSlug(tab, segments[1]);
      if (resolvedSub) {
        subfolder = resolvedSub;
      } else {
        shortId = segments[1];
      }
    } else if (segments.length === 3) {
      const resolvedSub = resolveSubfolderSlug(tab, segments[1]);
      if (resolvedSub) {
        subfolder = resolvedSub;
        try {
          shortId = decodeURIComponent(segments[2]);
        } catch {
          shortId = segments[2];
        }
      } else {
        isNotFound = true;
      }
    } else if (segments.length > 3) {
      isNotFound = true;
    }

    return { tab, subfolder, shortId, rawPath: raw, isNotFound };
  };

  if (root === 'shorts') {
    return parseTabAndSub('SHORTS');
  }

  if (root === 'cached' || root === 'cache') {
    return parseTabAndSub('HOME');
  }

  if (root === 'clips' || root === 'videoclips' || root === 'videos') {
    return parseTabAndSub('CLIPS');
  }

  if (root === 'photographs' || root === 'photos' || root === 'images') {
    return parseTabAndSub('PHOTOGRAPHY');
  }

  if (root === 'bandhobiz' || root === 'bandhobi') {
    return parseTabAndSub('BANDHOBI');
  }

  if (root === 'stories' || root === 'story' || root === 'notes') {
    return { tab: 'STORIES', subfolder: 'Featured', shortId: null, rawPath: raw, isNotFound: false };
  }

  if (root === 'telemetry' || root === 'stats' || root === 'graph' || root === 'screentime') {
    return { tab: 'TELEMETRY', subfolder: null, shortId: null, rawPath: raw, isNotFound: false };
  }

  // Any unrecognized root path
  return { tab: 'TRAILER', subfolder: null, shortId: null, rawPath: raw, isNotFound: true };
}

/**
 * Updates browser address bar cleanly without page reload
 */
export function updateBrowserUrl(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const target = path.startsWith('/') ? path : `/${path}`;
  if (window.location.pathname === target && !window.location.search && !window.location.hash) {
    return;
  }
  try {
    if (replace) {
      window.history.replaceState({ path: target }, '', target);
    } else {
      window.history.pushState({ path: target }, '', target);
    }
  } catch {
    // ignore
  }
}


