import type { Url, UrlType } from '@guoyunhe/appstream'

const appStreamUrlTypes: UrlType[] = [
  'homepage',
  'bugtracker',
  'faq',
  'help',
  'donation',
  'translate',
  'contact',
  'vcs-browser',
  'contribute',
]

/** Includes a placeholder for every missing URL type and retains multiple URLs of the same type. */
export function appStreamLinks(urls: Url[], homepage: string | null) {
  const links: { type: UrlType; url: string | null }[] = []
  for (const type of appStreamUrlTypes) {
    const values = urls.filter((entry) => entry.type === type).map((entry) => entry.url.trim())
    if (type === 'homepage' && homepage?.trim() && !values.includes(homepage.trim())) {
      values.unshift(homepage.trim())
    }
    const uniqueValues = [...new Set(values.filter(Boolean))]
    if (uniqueValues.length === 0) {
      links.push({ type, url: null })
    } else {
      links.push(...uniqueValues.map((url) => ({ type, url })))
    }
  }
  return links
}
