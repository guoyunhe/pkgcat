import { DateTime } from 'luxon'

import { releaseSource } from '#services/app_source'
import env from '#start/env'
import { compareVersions } from '#utils/version'

export type AppRelease = { version: string; releasedAt: DateTime }

export class ForgeRateLimitError extends Error {}

type JsonObject = Record<string, unknown>

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null
}

async function latestTag(getPage: (page: number) => Promise<unknown>): Promise<JsonObject | null> {
  let latest: JsonObject | null = null
  let hasTags = false
  let previousFirst: unknown
  for (let page = 1; page <= 1000; page++) {
    const tags = await getPage(page)
    if (!Array.isArray(tags)) throw new Error('The forge returned an invalid tag list')
    if (tags.length > 100) throw new Error('The forge returned too many tags on one page')
    if (tags.length > 0) {
      hasTags = true
      const first = object(tags[0])?.name
      if (page > 1 && first === previousFirst) throw new Error('The forge repeated a tag page')
      previousFirst = first
    }
    for (const value of tags) {
      const tag = object(value)
      if (typeof tag?.name !== 'string' || !/\d/.test(tag.name)) continue
      if (
        !latest ||
        compareVersions(
          tag.name.replace(/^v(?=\d)/i, ''),
          String(latest.name).replace(/^v(?=\d)/i, ''),
        ) > 0
      ) {
        latest = tag
      }
    }
    if (tags.length < 100) {
      if (!latest && hasTags) throw new Error('The forge returned no version-like tags')
      return latest
    }
  }
  throw new Error('The forge returned more than 100,000 tags')
}

function release(version: unknown, date: unknown): AppRelease {
  if (typeof version !== 'string' || typeof date !== 'string') {
    throw new Error('The forge returned a release without a tag or release date')
  }
  const name = version.trim().replace(/^v(?=\d)/i, '')
  const releasedAt = DateTime.fromISO(date, { setZone: true }).toUTC()
  if (!name || name.length > 255 || !releasedAt.isValid) {
    throw new Error('The forge returned an invalid release tag or date')
  }
  return { version: name, releasedAt }
}

/** Read the latest published release, or the newest tag when no release exists. */
export async function fetchAppRelease(
  sourceRepo: string,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
  sourcePlatform: string | null = null,
): Promise<AppRelease | null> {
  const source = releaseSource(sourceRepo, sourcePlatform)

  const sourceUrl = new URL(source.sourceRepo)
  const path = sourceUrl.pathname.slice(1)
  const api =
    source.sourcePlatform === 'github'
      ? `https://api.github.com/repos/${path}`
      : source.sourcePlatform === 'gitlab'
        ? `${sourceUrl.origin}/api/v4/projects/${encodeURIComponent(path)}`
        : `${sourceUrl.origin}/api/v1/repos/${path}`

  async function get(url: string, optional = false): Promise<unknown> {
    const response = await request(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'pkgcat',
        ...(source.sourcePlatform === 'github' && env.get('GITHUB_TOKEN')
          ? { Authorization: `Bearer ${env.get('GITHUB_TOKEN')!.release()}` }
          : {}),
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })
    if (optional && response.status === 404) return null
    if (!response.ok) {
      const message = `Forge API request failed (${response.status}): ${url}`
      if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0') {
        throw new ForgeRateLimitError(message)
      }
      throw new Error(message)
    }
    return response.json()
  }

  if (source.sourcePlatform === 'github') {
    const response = await get(`${api}/releases/latest`, true)
    if (response !== null) {
      const latest = object(response)
      if (!latest) throw new Error('GitHub returned an invalid release')
      return release(latest.tag_name, latest.published_at)
    }

    const tag = await latestTag((page) => get(`${api}/tags?per_page=100&page=${page}`))
    if (!tag) return null
    const sha = object(tag?.commit)?.sha
    if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/i.test(sha)) {
      throw new Error('GitHub returned a tag without a valid commit')
    }
    const commit = object(await get(`${api}/commits/${sha}`))
    const committer = object(object(commit?.commit)?.committer)
    return release(tag?.name, committer?.date)
  }

  if (source.sourcePlatform === 'gitea' || source.sourcePlatform === 'forgejo') {
    const response = await get(`${api}/releases/latest`, true)
    if (response !== null) {
      const latest = object(response)
      if (!latest) throw new Error('The forge returned an invalid release')
      return release(latest.tag_name, latest.published_at)
    }

    const tag = await latestTag((page) => get(`${api}/tags?limit=100&page=${page}`))
    if (!tag) return null
    return release(tag?.name, object(tag?.commit)?.created)
  }

  const releases = await get(`${api}/releases?per_page=1&order_by=released_at&sort=desc`)
  if (!Array.isArray(releases)) throw new Error('GitLab returned an invalid release list')
  if (releases.length > 0) {
    const latest = object(releases[0])
    return release(latest?.tag_name, latest?.released_at)
  }

  const tag = await latestTag((page) =>
    get(`${api}/repository/tags?per_page=100&order_by=updated&sort=desc&page=${page}`),
  )
  if (!tag) return null
  return release(tag?.name, tag?.created_at ?? object(tag?.commit)?.committed_date)
}
