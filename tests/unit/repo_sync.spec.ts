import { test } from '@japa/runner'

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
