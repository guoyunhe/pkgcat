import { parseAppStreamComponent } from '@guoyunhe/appstream'
import { test } from '@japa/runner'

import { appStreamLinks } from '../../resources/js/utils/appStreamLinks.js'

test.group('AppStream links', () => {
  test('provides a placeholder for every URL type when metadata is missing', ({ assert }) => {
    assert.deepEqual(appStreamLinks([], null), [
      { type: 'homepage', url: null },
      { type: 'bugtracker', url: null },
      { type: 'faq', url: null },
      { type: 'help', url: null },
      { type: 'donation', url: null },
      { type: 'translate', url: null },
      { type: 'contact', url: null },
      { type: 'vcs-browser', url: null },
      { type: 'contribute', url: null },
    ])
  })

  test('uses parsed URLs and the stored homepage without dropping distinct links', ({ assert }) => {
    const component = parseAppStreamComponent(`
      <component type="desktop-application">
        <id>org.example.App</id>
        <url type="homepage">https://example.org/</url>
        <url type="bugtracker">https://example.org/bugs</url>
        <url type="bugtracker">https://example.org/issues</url>
        <url type="contact">mailto:contact@example.org</url>
        <url type="help">  </url>
      </component>
    `)
    assert.isDefined(component)
    const links = appStreamLinks(component!.urls, 'https://example.org/')
    assert.deepEqual(
      links.filter((link) => link.url),
      [
        { type: 'homepage', url: 'https://example.org/' },
        { type: 'bugtracker', url: 'https://example.org/bugs' },
        { type: 'bugtracker', url: 'https://example.org/issues' },
        { type: 'contact', url: 'mailto:contact@example.org' },
      ],
    )
    assert.deepInclude(links, { type: 'help', url: null })
    assert.deepEqual(appStreamLinks([], 'https://stored.example/')[0], {
      type: 'homepage',
      url: 'https://stored.example/',
    })
    assert.deepEqual(appStreamLinks(component!.urls, 'https://stored.example/').slice(0, 2), [
      { type: 'homepage', url: 'https://stored.example/' },
      { type: 'homepage', url: 'https://example.org/' },
    ])
  })

  test('shows each documented type when all URLs are present', ({ assert }) => {
    const types = [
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
    const component = parseAppStreamComponent(`
      <component>
        <id>org.example.App</id>
        ${types.map((type) => `<url type="${type}">https://example.org/${type}</url>`).join('')}
      </component>
    `)
    assert.isDefined(component)
    assert.deepEqual(
      appStreamLinks(component!.urls, null),
      types.map((type) => ({ type, url: `https://example.org/${type}` })),
    )
  })
})
