import type { Component } from '@guoyunhe/appstream'

import { sourcePlatforms, type SourcePlatform } from '../../shared/source_platforms.js'

export type AppSource = { sourcePlatform: string | null; sourceRepo: string | null }

/**
 * Recognizes public forges without guessing the software behind an arbitrary host. Unknown URLs are
 * retained, but are never used as API endpoints by the release updater.
 */
export function appSource(value: string | null | undefined): AppSource {
  const sourceRepo = value?.trim() || null
  if (!sourceRepo) return { sourcePlatform: null, sourceRepo: null }

  let url: URL
  try {
    url = new URL(sourceRepo)
  } catch {
    return { sourcePlatform: null, sourceRepo }
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) {
    return { sourcePlatform: null, sourceRepo }
  }

  const platforms: Record<string, string> = {
    'github.com': 'github',
    'gitlab.com': 'gitlab',
    'gitlab.gnome.org': 'gitlab',
    'gitlab.freedesktop.org': 'gitlab',
    'invent.kde.org': 'gitlab',
    'gitea.com': 'gitea',
    'codeberg.org': 'forgejo',
  }
  const host = url.hostname.toLowerCase().replace(/^www\.(?=github\.com$|gitlab\.com$)/, '')
  const platform = platforms[host]
  if (!platform) return { sourcePlatform: null, sourceRepo }

  const parts = url.pathname.split('/').filter(Boolean)
  if (platform === 'github' || platform === 'gitea' || platform === 'forgejo') {
    if (parts.length < 2) return { sourcePlatform: null, sourceRepo }
    parts.splice(2)
  } else {
    const marker = parts.findIndex((part) => part === '-')
    if (marker >= 0) parts.splice(marker)
    if (parts.length < 2) return { sourcePlatform: null, sourceRepo }
  }
  const last = parts.length - 1
  parts[last] = parts[last]!.replace(/\.git$/i, '')
  if (
    parts.some((part) => !part || part === '.' || part === '..' || !/^[a-zA-Z0-9._~-]+$/.test(part))
  ) {
    return { sourcePlatform: null, sourceRepo }
  }
  return {
    sourcePlatform: platform,
    sourceRepo: `https://${host}/${parts.join('/')}`,
  }
}

export function appstreamSource(component: Component): AppSource {
  return appSource(component.urls.find((url) => url.type === 'vcs-browser')?.url)
}

/** Resolve a selected platform without allowing it to redirect API requests to an untrusted host. */
export function releaseSource(
  repo: string,
  platform: string | null,
): { sourcePlatform: SourcePlatform; sourceRepo: string } {
  const source = appSource(repo)
  if (!source.sourceRepo || !source.sourcePlatform) {
    throw new Error('This source repository host is not supported')
  }
  const selected = sourcePlatforms.find((value) => value === (platform ?? source.sourcePlatform))
  const compatible =
    selected === source.sourcePlatform ||
    (selected !== undefined &&
      ['gitea', 'forgejo'].includes(selected) &&
      ['gitea', 'forgejo'].includes(source.sourcePlatform))
  if (!selected || !compatible) {
    throw new Error('The selected source platform does not match the repository host')
  }
  return { sourceRepo: source.sourceRepo, sourcePlatform: selected }
}
