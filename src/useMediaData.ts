import { useState } from 'react';
import useSWR from 'swr';
import type { HfMediaCatalog, HfMediaItem } from './types';
import { FALLBACK_HF_CATALOG } from './data/fallbackData';

export const HF_DATASET_ID = 'SARWARFX/stream-directory';
export const HF_TREE_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/tree/main?recursive=true&expand=true';
export const HF_RAW_MEDIA_JSON_URL =
  'https://huggingface.co/datasets/SARWARFX/stream-directory/resolve/main/media.json';
export const HF_RESOLVE_BASE_URL =
  'https://huggingface.co/datasets/SARWARFX/stream-directory/resolve/main/';

export const HF_COMMITS_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/commits/main?limit=150';
export const HF_OPTIMIZED_MANIFEST_URL =
  'https://huggingface.co/datasets/SARWARFX/stream-directory/resolve/main/.optimized_manifest.json';
export const HF_CLIPS_TREE_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/tree/main/Video%20Clips?recursive=true&expand=true';
export const HF_IMAGES_TREE_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/tree/main/Photographs?recursive=true&expand=true';
export const HF_SHORTS_TREE_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/tree/main/Shorts?recursive=true&expand=true';
export const HF_BANDHOBI_TREE_API_URL =
  'https://huggingface.co/api/datasets/SARWARFX/stream-directory/tree/main/bandhobiz?recursive=true&expand=true';
// Backwards-compatibility alias
export const HF_REALTUBE_TREE_API_URL = HF_BANDHOBI_TREE_API_URL;
export const HUGGINGFACE_CATALOG_URL = HF_RAW_MEDIA_JSON_URL;

export const CACHE_STORAGE_KEY = 'stream_site_hf_catalog_cache_v7';
export const CACHE_TTL_MS = 60 * 1000; // 60 seconds TTL

export interface HfTreeItem {
  type: 'file' | 'directory';
  path: string;
  oid?: string;
  size?: number;
  lastCommit?: { date?: string; id?: string; title?: string };
}

interface CachedCatalogEnvelope {
  timestamp: number;
  catalog: HfMediaCatalog;
}

import {
  isVideoExtension,
  isPhotoExtension,
  isHiddenOrSystemPath,
  isExcludedAlbum,
  isThumbnailFile,
  parseMediaPath,
} from './utils/mediaTypeDetector';
import { extractTimestampFromPath, compareMediaItemsDescending } from './utils/albumExtractor';
import { MEDIA_CDN_BASE, getMediaUrl, normalizeRepoPath } from './utils/imageUrlResolver';


export { MEDIA_CDN_BASE, getMediaUrl, normalizeRepoPath };

export const VIDEO_EXTENSIONS = /\.(mp4|mov|mkv|webm|avi)(\?|#|$)/i;
export const PHOTO_EXTENSIONS = /\.(jpg|jpeg|png|webp|gif|avif|bmp|tiff|heic|svg)(\?|#|$)/i;

/**
 * Builds a safe, encoded CDN streaming URL for any file path on the repository,
 * routing through the Cloudflare Worker edge proxy at https://media.sarwar.cyou.
 */
export function buildHfMediaUrl(filePath: string): string {
  if (!filePath) return '';
  return getMediaUrl(filePath);
}

/**
 * Reads valid catalog data from sessionStorage if not expired (< 60s).
 */
export function getCachedCatalog(): HfMediaCatalog | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const envelope: CachedCatalogEnvelope = JSON.parse(raw);
    if (Date.now() - envelope.timestamp < CACHE_TTL_MS) {
      if (
        envelope.catalog &&
        Array.isArray(envelope.catalog.clips) &&
        Array.isArray(envelope.catalog.shorts) &&
        Array.isArray(envelope.catalog.images)
      ) {
        return envelope.catalog;
      }
    }
  } catch {
    // Ignore JSON parse or storage access exceptions
  }
  return null;
}

/**
 * Persists catalog to sessionStorage with current timestamp.
 */
export function setCachedCatalog(catalog: HfMediaCatalog): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const envelope: CachedCatalogEnvelope = {
      timestamp: Date.now(),
      catalog,
    };
    window.sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota or access errors
  }
}

/**
 * Helper to normalize directory keys for resilient lookup (supports decoded and raw).
 */
export function normalizeKey(str: string): string {
  let res = str.replace(/^\/+/, '');
  try {
    res = decodeURIComponent(res);
  } catch {
    // leave as is
  }
  return res.toLowerCase().trim();
}

export interface CommitInfo {
  date: number;
  id?: string;
  title?: string;
}

export function extractCommitMetadata(commits: any[]): Map<string, CommitInfo> {
  const metadata = new Map<string, CommitInfo>();
  if (!Array.isArray(commits)) return metadata;

  for (const c of commits) {
    if (!c || !c.date) continue;
    const timestamp = new Date(c.date).getTime();
    if (isNaN(timestamp) || timestamp <= 0) continue;
    const info: CommitInfo = { date: timestamp, id: c.id, title: c.title };

    const combinedText = `${c.title || ''}\n${c.message || ''}`;

    // 1. Direct file matches: (Photographs|Video Clips|REALTube|Clips|Images|Shorts)/...ext
    const fileMatches = combinedText.matchAll(
      /((?:Photographs|Video Clips|REALTube|Clips|Images|Shorts)\/[^\r\n()]+\.(?:mp4|mov|mkv|webm|avi|jpg|jpeg|png|webp|avif))/gi
    );
    for (const m of fileMatches) {
      const matched = m[1].trim().replace(/^\/+/, '');
      const filename = matched.split('/').pop()?.trim() || matched;
      if (!metadata.has(matched.toLowerCase())) {
        metadata.set(matched.toLowerCase(), info);
      }
      if (!metadata.has(filename.toLowerCase())) {
        metadata.set(filename.toLowerCase(), info);
      }
    }

    // 2. Folder mentions (e.g. Photographs/Images 2027 or Video Clips/Clips 2027)
    const folderMatches = combinedText.matchAll(
      /((?:Photographs|Video Clips|REALTube|Clips|Images|Shorts)\/[a-zA-Z0-9_\s]+(?:\/[a-zA-Z0-9_\s]+)?)/gi
    );
    for (const m of folderMatches) {
      const folderKey = m[1].trim().toLowerCase().replace(/^\/+|\/+$/g, '');
      if (folderKey && !metadata.has(folderKey)) {
        metadata.set(folderKey, info);
      }
    }

    // 3. Simple upload / moved filename pattern
    const uploadMatches = combinedText.matchAll(
      /(?:Upload|optimize|manifest|Moved|add|delete|remove)\s*[:\-]?\s*\(?([^\r\n()]+\.(?:mp4|mov|mkv|webm|avi|jpg|jpeg|png|webp|avif))/gi
    );
    for (const m of uploadMatches) {
      const fname = m[1].trim();
      const filename = fname.split('/').pop()?.trim() || fname;
      if (!metadata.has(filename.toLowerCase())) {
        metadata.set(filename.toLowerCase(), info);
      }
    }
  }

  return metadata;
}

/**
 * Parses raw items from the Hugging Face Tree API into a structured HfMediaCatalog.
 */
export function parseTreeToCatalog(
  tree: HfTreeItem[],
  commitMetadata?: Map<string, CommitInfo>
): HfMediaCatalog {
  const clips: HfMediaItem[] = [];
  const shorts: HfMediaItem[] = [];
  const images: HfMediaItem[] = [];
  const bandhobi: HfMediaItem[] = [];
  const allMedia: HfMediaItem[] = [];

  for (const item of tree) {
    if (item.type !== 'file' || !item.path) continue;
    const path = item.path;

    // Strict exclusion: completely ignore any file inside excluded album patterns or thumbnail directories
    if (isHiddenOrSystemPath(path) || isExcludedAlbum(path) || isThumbnailFile(path)) continue;

    const name = path.split('/').pop() || path;
    const url = buildHfMediaUrl(path);
    let lastCommit = item.lastCommit;
    let itemDate: number | undefined;

    // 1. Prefer exact per-file lastCommit.date returned by Hugging Face tree?expand=true
    if (lastCommit?.date) {
      const parsed = new Date(lastCommit.date).getTime();
      if (!isNaN(parsed) && parsed > 0) itemDate = parsed;
    }

    // 2. Fallback to exact file-level commit history match if tree item lacked lastCommit
    if (!itemDate) {
      const commitInfo =
        commitMetadata?.get(path.toLowerCase()) ||
        commitMetadata?.get(name.toLowerCase());
      if (commitInfo) {
        itemDate = commitInfo.date;
        lastCommit = {
          date: new Date(commitInfo.date).toISOString(),
          id: commitInfo.id,
          title: commitInfo.title,
        };
      }
    }

    if (!itemDate) {
      itemDate = extractTimestampFromPath(name);
    }

    const parsedPath = parseMediaPath(path);
    const versionHash = lastCommit?.id ? lastCommit.id.slice(0, 8) : '';
    const versionedUrl = versionHash ? `${url}?v=${versionHash}` : url;
    const itemObj = { name, path, url: versionedUrl, lastCommit, date: itemDate };

    // ISOLATE BANDHOBI: Bandhobi media must NEVER be included in main Photographs, Shorts, or Video Clips
    const isBandhobi = path.toLowerCase().startsWith('bandhobiz/') || path.toLowerCase().startsWith('bandhobi/') || path.toLowerCase().startsWith('realtube/');
    if (isBandhobi) {
      bandhobi.push(itemObj);
      allMedia.push(itemObj);
    } else if (isVideoExtension(path)) {
      if (parsedPath.mediaType === 'short') {
        shorts.push(itemObj);
        allMedia.push(itemObj);
      } else {
        clips.push(itemObj);
        allMedia.push(itemObj);
      }
    } else if (isPhotoExtension(path)) {
      // NEVER include thumbnail files in images
      if (!isThumbnailFile(path) && !isExcludedAlbum(path)) {
        images.push(itemObj);
        allMedia.push(itemObj);
      }
    }
  }

  // Sort all catalog items strictly chronologically (newest uploads first)
  clips.sort(compareMediaItemsDescending);
  shorts.sort(compareMediaItemsDescending);
  images.sort(compareMediaItemsDescending);
  bandhobi.sort(compareMediaItemsDescending);
  allMedia.sort(compareMediaItemsDescending);

  return { clips, shorts, images, bandhobi, allMedia };
}

/**
 * Timeout-wrapped fetch helper with no-cache headers to ensure immediate discovery.
 */
export async function fetchWithTimeout(url: string, options: RequestInit = {}, timeout = 4000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        ...options.headers,
      },
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(id);
  }
}

/**
 * Parses the RFC 5988 Link header for rel="next" pagination URL.
 */
function parseNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/i);
  return match ? match[1] : null;
}

/**
 * Fetches all paginated tree items from a Hugging Face Tree API URL following RFC 5988 Link headers.
 */
export async function fetchPaginatedTree(startUrl: string, maxPages = 60): Promise<HfTreeItem[]> {
  const allItems: HfTreeItem[] = [];
  let currentUrl: string | null = startUrl;
  let pages = 0;

  while (currentUrl && pages < maxPages) {
    pages++;
    try {
      const res = await fetchWithTimeout(currentUrl, {}, 12000);
      if (!res.ok) break;

      const data = await res.json();
      if (Array.isArray(data)) {
        allItems.push(...data);
      }

      const linkHeader = res.headers.get('Link') || res.headers.get('link');
      currentUrl = parseNextLink(linkHeader);
    } catch {
      break;
    }
  }

  return allItems;
}

/**
 * Fetches all media category trees in parallel (skipping Thumbnails/ bloat) with full pagination.
 */
export async function fetchAllTreeItems(): Promise<HfTreeItem[]> {
  const results = await Promise.allSettled([
    fetchPaginatedTree(HF_CLIPS_TREE_API_URL, 30),
    fetchPaginatedTree(HF_IMAGES_TREE_API_URL, 60),
    fetchPaginatedTree(HF_SHORTS_TREE_API_URL, 30),
    fetchPaginatedTree(HF_BANDHOBI_TREE_API_URL, 30),
  ]);

  const seen = new Set<string>();
  const combined: HfTreeItem[] = [];

  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      for (const item of res.value) {
        if (item?.path && !seen.has(item.path)) {
          seen.add(item.path);
          combined.push(item);
        }
      }
    }
  }

  if (combined.length > 0) {
    return combined;
  }

  return fetchPaginatedTree(HF_TREE_API_URL, 60);
}

/**
 * Multi-tier non-blocking catalog resolver:
 * 1. sessionStorage cache (< 60s)
 * 2. Parallel dynamic fetch (Tree API with Link pagination + Commits metadata + raw media.json)
 * 3. Instant bundled fallback data (guaranteed zero hang)
 */
export async function fetchDynamicCatalog(forceBypassCache = false): Promise<HfMediaCatalog> {
  // 1. Session Cache (if not explicitly bypassed)
  if (!forceBypassCache) {
    const cached = getCachedCatalog();
    if (cached) {
      return cached;
    }
  }

  // 2. Parallel dynamic discovery with no-store caching
  try {
    const [treeResult, commitsResult, mediaJsonResult] = await Promise.allSettled([
      fetchAllTreeItems(),
      fetchWithTimeout(HF_COMMITS_API_URL, {}, 4000).then(async (res) => {
        if (!res.ok) throw new Error(`HF commits HTTP ${res.status}`);
        return await res.json();
      }),
      fetchWithTimeout(HF_RAW_MEDIA_JSON_URL, {}, 4000).then(async (res) => {
        if (!res.ok) throw new Error(`HF media.json HTTP ${res.status}`);
        return await res.json();
      }),
    ]);

    // Extract real-time commit metadata (upload timestamps & commit messages)
    let commitMetadata = new Map<string, CommitInfo>();
    if (commitsResult.status === 'fulfilled' && Array.isArray(commitsResult.value)) {
      commitMetadata = extractCommitMetadata(commitsResult.value);
    }

    // Tier A: Tree API items if fulfilled
    let treeItems: HfTreeItem[] = [];
    if (treeResult.status === 'fulfilled' && Array.isArray(treeResult.value) && treeResult.value.length > 0) {
      treeItems = treeResult.value;
    }

    // Safety fallback: if root tree was truncated (< 500 items), fetch subtrees in parallel
    if (treeItems.length > 0 && treeItems.length < 500) {
      try {
        const [clipsSub, imagesSub, shortsSub, realtubeSub] = await Promise.allSettled([
          fetchWithTimeout(HF_CLIPS_TREE_API_URL, {}, 3000).then((r) => (r.ok ? r.json() : [])),
          fetchWithTimeout(HF_IMAGES_TREE_API_URL, {}, 3000).then((r) => (r.ok ? r.json() : [])),
          fetchWithTimeout(HF_SHORTS_TREE_API_URL, {}, 3000).then((r) => (r.ok ? r.json() : [])),
          fetchWithTimeout(HF_REALTUBE_TREE_API_URL, {}, 3000).then((r) => (r.ok ? r.json() : [])),
        ]);
        const seen = new Set(treeItems.map((x) => x.path));
        for (const sub of [clipsSub, imagesSub, shortsSub, realtubeSub]) {
          if (sub.status === 'fulfilled' && Array.isArray(sub.value)) {
            for (const it of sub.value) {
              if (it && it.path && !seen.has(it.path)) {
                treeItems.push(it);
                seen.add(it.path);
              }
            }
          }
        }
      } catch {
        // Continue with available tree items
      }
    }

    if (treeItems.length > 0) {
      const parsed = parseTreeToCatalog(treeItems, commitMetadata);
      if (parsed.images.length > 0 || parsed.clips.length > 0 || parsed.shorts.length > 0) {
        setCachedCatalog(parsed);
        return parsed;
      }
    }

    // Tier B: Raw media.json if tree failed
    if (mediaJsonResult.status === 'fulfilled' && mediaJsonResult.value) {
      const rawData = mediaJsonResult.value;
      if (Array.isArray(rawData.images) || Array.isArray(rawData.clips) || Array.isArray(rawData.shorts)) {
        const enrichItem = (x: HfMediaItem): HfMediaItem => {
          const rawPath = x.path || x.name || '';
          const path = normalizeRepoPath(rawPath);
          const name = x.name || path.split('/').pop() || '';
          const cInfo =
            commitMetadata.get(path.toLowerCase()) ||
            commitMetadata.get(name.toLowerCase());
          let date = cInfo ? cInfo.date : x.date;
          if (!date) {
            date = extractTimestampFromPath(name);
          }
          const lastCommit = cInfo
            ? { date: new Date(cInfo.date).toISOString(), title: cInfo.title, id: cInfo.id }
            : x.lastCommit;
          return {
            ...x,
            path,
            name,
            url: buildHfMediaUrl(path),
            date,
            lastCommit,
          };
        };

        const sortItems = (arr: HfMediaItem[]) => [...arr].sort(compareMediaItemsDescending);

        const rawClipsList = (rawData.clips || []).map(enrichItem);
        const rawShortsList = (rawData.shorts || []).map(enrichItem);
        const rawImagesList = (rawData.images || []).map(enrichItem);
        const rawBandhobiList = (rawData.bandhobi || []).map(enrichItem);
        const allEnrichedRaw = [...rawClipsList, ...rawShortsList, ...rawImagesList, ...rawBandhobiList];
        const rawClips: HfMediaItem[] = [];
        const rawShorts: HfMediaItem[] = [];
        const rawImages: HfMediaItem[] = [];
        const rawBandhobi: HfMediaItem[] = [];
        const seen = new Set<string>();
        for (const item of allEnrichedRaw) {
          const p = item.path || item.name || '';
          if (isHiddenOrSystemPath(p) || isThumbnailFile(p)) continue;
          const key = p.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);

          // ISOLATE BANDHOBI:
          if (p.toLowerCase().startsWith('bandhobiz/') || p.toLowerCase().startsWith('bandhobi/') || p.toLowerCase().startsWith('realtube/')) {
            rawBandhobi.push(item);
          } else if (isVideoExtension(p)) {
            const parsed = parseMediaPath(p);
            if (parsed.mediaType === 'short') {
              rawShorts.push(item);
            } else {
              rawClips.push(item);
            }
          } else if (isPhotoExtension(p)) {
            rawImages.push(item);
          }
        }
        const clips = sortItems(rawClips);
        const shorts = sortItems(rawShorts);
        const images = sortItems(rawImages);
        const bandhobi = sortItems(rawBandhobi);
        const allMedia = sortItems([...clips, ...shorts, ...images]);

        const catalog: HfMediaCatalog = {
          clips,
          shorts,
          images,
          bandhobi,
          allMedia,
        };
        setCachedCatalog(catalog);
        return catalog;
      }
    }
  } catch (err) {
    if (import.meta.env.DEV) {
      console.warn('Parallel dynamic catalog fetch failed, using fallback data:', err);
    }
  }

  // 3. Bundled Fallback (instant zero-delay)
  return getNormalizedFallbackCatalog();
}

const getNormalizedFallbackCatalog = (): HfMediaCatalog => {
  const sortItems = (arr: HfMediaItem[]) => [...arr].sort(compareMediaItemsDescending);

  const clips = sortItems(
    (FALLBACK_HF_CATALOG.clips || []).map((x) => ({
      ...x,
      date: x.date || extractTimestampFromPath(x.name || (x.path ? x.path.split('/').pop() : '') || ''),
      url: getMediaUrl(x.url || x.path || x.name),
    }))
  );
  const shorts = sortItems(
    (FALLBACK_HF_CATALOG.shorts || []).map((x) => ({
      ...x,
      date: x.date || extractTimestampFromPath(x.name || (x.path ? x.path.split('/').pop() : '') || ''),
      url: getMediaUrl(x.url || x.path || x.name),
    }))
  );
  const images = sortItems(
    (FALLBACK_HF_CATALOG.images || []).map((x) => ({
      ...x,
      date: x.date || extractTimestampFromPath(x.name || (x.path ? x.path.split('/').pop() : '') || ''),
      url: getMediaUrl(x.url || x.path || x.name),
    }))
  );
  const bandhobi = sortItems(
    (FALLBACK_HF_CATALOG.bandhobi || []).map((x) => ({
      ...x,
      date: x.date || extractTimestampFromPath(x.name || (x.path ? x.path.split('/').pop() : '') || ''),
      url: getMediaUrl(x.url || x.path || x.name),
    }))
  );
  const allMedia = sortItems([...clips, ...shorts, ...images]);

  return {
    clips,
    shorts,
    images,
    bandhobi,
    allMedia,
  };
};

export const useMediaData = () => {
  const [isDynamicReady, setIsDynamicReady] = useState<boolean>(() => {
    return typeof window !== 'undefined' && Boolean(getCachedCatalog());
  });

  const initialData =
    typeof window !== 'undefined'
      ? getCachedCatalog() || getNormalizedFallbackCatalog()
      : getNormalizedFallbackCatalog();

  const { data, error, isLoading, isValidating, mutate } = useSWR<HfMediaCatalog>(
    'hf-dynamic-catalog',
    async () => {
      try {
        const res = await fetchDynamicCatalog(false);
        setIsDynamicReady(true);
        return res;
      } catch (err) {
        setIsDynamicReady(true);
        throw err;
      }
    },
    {
      fallbackData: initialData,
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: CACHE_TTL_MS,
      onSuccess: () => setIsDynamicReady(true),
      onError: () => setIsDynamicReady(true),
    }
  );

  const syncMedia = async (bypassCache = true) => {
    try {
      const refreshed = await fetchDynamicCatalog(bypassCache);
      await mutate(refreshed, false);
      setIsDynamicReady(true);
      return refreshed;
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Error refreshing dynamic media catalog from Hugging Face CDN:', err);
      }
    }
  };

  return {
    data: data || initialData,
    isLoading: (isLoading && !data) || (!isDynamicReady && !error),
    isDynamicReady,
    isValidating,
    isError: error,
    syncMedia,
  };
};
