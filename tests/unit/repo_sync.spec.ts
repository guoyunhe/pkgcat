import { parseAppStreamComponent } from '@guoyunhe/appstream'
import { test } from '@japa/runner'

import { appstreamReleasedAt } from '#services/repo_appstream_extractor'
import { hasMetainfoAppdataFile } from '#services/repo_synchronizer'

test.group('AppStream metadata files read alongside a repository catalog', () => {
  test('reads appdata files under /usr/share/metainfo', ({ assert }) => {
    assert.isTrue(
      hasMetainfoAppdataFile([
        { pkgName: 'example-app', path: '/usr/share/metainfo/org.example.App.appdata.xml' },
      ]),
    )
  })

  test('leaves other AppStream file paths on the existing import policy', ({ assert }) => {
    assert.isFalse(
      hasMetainfoAppdataFile([
        { pkgName: 'example-app', path: '/usr/share/metainfo/org.example.App.metainfo.xml' },
      ]),
    )
    assert.isFalse(
      hasMetainfoAppdataFile([
        { pkgName: 'example-app', path: '/usr/share/appdata/org.example.App.appdata.xml' },
      ]),
    )
  })
})

test.group('AppStream release date extraction', () => {
  test('reads the date of the release a component announces', ({ assert }) => {
    const component = parseAppStreamComponent(`
      <component type="desktop-application">
        <id>me.guoyunhe.repomaid</id>
        <releases>
          <release version="0.1.0" date="2026-12-23"/>
        </releases>
      </component>
    `)
    assert.equal(appstreamReleasedAt(component!)?.toUTC().toISO(), '2026-12-23T00:00:00.000Z')
  })

  test('prefers a UNIX timestamp over an ISO date', ({ assert }) => {
    const component = parseAppStreamComponent(`
      <component>
        <id>org.example.App</id>
        <releases>
          <release version="2.0" date="2025-01-01" timestamp="1735689600"/>
        </releases>
      </component>
    `)
    assert.equal(appstreamReleasedAt(component!)?.toUTC().toISO(), '2025-01-01T00:00:00.000Z')
  })

  test('returns null when the component announces no valid release date', ({ assert }) => {
    const undated = parseAppStreamComponent(`
      <component>
        <id>org.example.App</id>
        <releases><release version="1.0"/></releases>
      </component>
    `)
    assert.isNull(appstreamReleasedAt(undated!))
    const invalid = parseAppStreamComponent(`
      <component>
        <id>org.example.App</id>
        <releases><release version="1.0" date="not a date"/></releases>
      </component>
    `)
    assert.isNull(appstreamReleasedAt(invalid!))
    const unreleased = parseAppStreamComponent(`
      <component><id>org.example.App</id></component>
    `)
    assert.isNull(appstreamReleasedAt(unreleased!))
  })
})
