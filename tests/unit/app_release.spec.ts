import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'

import App from '#models/app'
import { fetchAppRelease, ForgeRateLimitError } from '#services/app_release'
import AppReleaseRunner from '#services/app_release_runner'
import { appSource, releaseSource } from '#services/app_source'
import { appStreamFields } from '#services/appstream_import'
import AppTransformer from '#transformers/app_transformer'
import { appValidator } from '#validators/app'

import AddAppSourceAndRelease from '../../database/migrations/1796531969913_add_source_and_release_to_apps_table.js'

test.group('Application source and releases', (group) => {
  let originalConnection: string

  group.setup(async () => {
    originalConnection = db.primaryConnectionName
    db.manager.add('app_release_test', {
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    })
    db.primaryConnectionName = 'app_release_test'
    await db.connection().schema.createTable('apps', (table) => {
      table.increments('id')
      table.string('type').notNullable()
      table.string('version').nullable()
      table.string('appstream_id').nullable()
      table.text('appstream_content').nullable()
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
    await new AddAppSourceAndRelease(db.connection(), 'add_app_source_and_release').execUp()
  })

  group.teardown(async () => {
    db.primaryConnectionName = originalConnection
    await db.manager.close('app_release_test')
  })

  test('extracts and canonicalizes known repositories without trusting arbitrary hosts', ({
    assert,
  }) => {
    assert.deepEqual(appSource('https://github.com/example/app/tree/main'), {
      sourcePlatform: 'github',
      sourceRepo: 'https://github.com/example/app',
    })
    assert.deepEqual(appSource('https://gitlab.com/group/subgroup/app/-/tree/main'), {
      sourcePlatform: 'gitlab',
      sourceRepo: 'https://gitlab.com/group/subgroup/app',
    })
    assert.equal(appSource('https://codeberg.org/owner/repo').sourcePlatform, 'forgejo')
    assert.equal(appSource('https://gitea.com/owner/repo').sourcePlatform, 'gitea')
    assert.deepEqual(appSource('https://gitlab.gnome.org/GNOME/example/-/tree/main'), {
      sourcePlatform: 'gitlab',
      sourceRepo: 'https://gitlab.gnome.org/GNOME/example',
    })
    assert.isNull(appSource('https://github.com.evil.example/owner/repo').sourcePlatform)
    assert.isNull(appSource('https://user@github.com/owner/repo').sourcePlatform)
    const fields = appStreamFields(`
      <component>
        <id>org.example.App</id>
        <url type="vcs-browser">https://github.com/example/app/tree/main</url>
      </component>
    `)
    assert.equal(fields?.sourceRepo, 'https://github.com/example/app')
    assert.equal(fields?.sourcePlatform, 'github')
  })

  test('validates platform selections and resolves them without trusting arbitrary hosts', async ({
    assert,
  }) => {
    const payload = {
      name: { en: 'Example' },
      summary: { en: 'Example application' },
      type: 'desktop-application',
    }
    const selected = await appValidator.validate({ ...payload, sourcePlatform: 'forgejo' })
    const automatic = await appValidator.validate({ ...payload, sourcePlatform: null })
    assert.equal(selected.sourcePlatform, 'forgejo')
    assert.isNull(automatic.sourcePlatform)
    await assert.rejects(() => appValidator.validate({ ...payload, sourcePlatform: 'invalid' }))
    assert.deepEqual(releaseSource('https://codeberg.org/owner/repo', 'gitea'), {
      sourcePlatform: 'gitea',
      sourceRepo: 'https://codeberg.org/owner/repo',
    })
    assert.equal(releaseSource('https://github.com/owner/repo', null).sourcePlatform, 'github')
    assert.throws(() => releaseSource('https://github.com/owner/repo', 'gitlab'), /does not match/)
    assert.throws(() => releaseSource('http://127.0.0.1/owner/repo', 'gitlab'), /not supported/)
  })

  test('reads GitHub releases and falls back to the date of the newest tag', async ({ assert }) => {
    const requests: string[] = []
    const release = await fetchAppRelease('https://github.com/example/app', async (url) => {
      requests.push(url)
      return Response.json({ tag_name: 'v1.2.3', published_at: '2025-01-02T03:04:05Z' })
    })
    assert.equal(release?.version, '1.2.3')
    assert.equal(release?.releasedAt.toISO(), '2025-01-02T03:04:05.000Z')
    assert.deepEqual(requests, ['https://api.github.com/repos/example/app/releases/latest'])

    const sha = 'a'.repeat(40)
    const tag = await fetchAppRelease('https://github.com/example/app', async (url) => {
      if (url.endsWith('/releases/latest')) return new Response(null, { status: 404 })
      if (url.endsWith('/tags?per_page=100&page=1')) {
        return Response.json([
          { name: 'v1.0', commit: { sha: 'b'.repeat(40) } },
          { name: 'v2.0', commit: { sha } },
        ])
      }
      assert.equal(url, `https://api.github.com/repos/example/app/commits/${sha}`)
      return Response.json({ commit: { committer: { date: '2025-02-01T00:00:00Z' } } })
    })
    assert.equal(tag?.version, '2.0')
    assert.equal(tag?.releasedAt.toISODate(), '2025-02-01')
  })

  test('reads nested GitLab releases and tags, and surfaces API errors', async ({ assert }) => {
    const urls: string[] = []
    const tag = await fetchAppRelease('https://gitlab.com/team/sub/project', async (url) => {
      urls.push(url)
      if (url.includes('/releases?')) return Response.json([])
      return Response.json([{ name: 'v3.0', commit: { committed_date: '2025-03-01T00:00:00Z' } }])
    })
    assert.equal(tag?.version, '3.0')
    assert.equal(tag?.releasedAt.toISODate(), '2025-03-01')
    assert.include(urls[0], '/projects/team%2Fsub%2Fproject/releases?')
    const release = await fetchAppRelease('https://gitlab.com/team/sub/project', async () =>
      Response.json([{ tag_name: 'v4.0', released_at: '2025-03-02T00:00:00Z' }]),
    )
    assert.equal(release?.version, '4.0')
    assert.equal(release?.releasedAt.toISODate(), '2025-03-02')
    await assert.rejects(
      () =>
        fetchAppRelease(
          'https://github.com/example/app',
          async () => new Response(null, { status: 403 }),
        ),
      /403/,
    )
    await assert.rejects(() => fetchAppRelease('https://github.com.evil.example/x/y'), /supported/)
  })

  test('reads Gitea and Forgejo releases and tag commit dates', async ({ assert }) => {
    const release = await fetchAppRelease('https://gitea.com/example/app', async (url) => {
      assert.equal(url, 'https://gitea.com/api/v1/repos/example/app/releases/latest')
      return Response.json({ tag_name: 'v1.5', published_at: '2025-03-05T00:00:00Z' })
    })
    assert.equal(release?.version, '1.5')
    const tag = await fetchAppRelease('https://codeberg.org/example/app', async (url) => {
      if (url.endsWith('/releases/latest')) return new Response(null, { status: 404 })
      assert.equal(url, 'https://codeberg.org/api/v1/repos/example/app/tags?limit=100&page=1')
      return Response.json([{ name: 'v2.0', commit: { created: '2025-03-06T00:00:00Z' } }])
    })
    assert.equal(tag?.version, '2.0')
    assert.equal(tag?.releasedAt.toISODate(), '2025-03-06')
    await assert.rejects(
      () =>
        fetchAppRelease(
          'https://codeberg.org/example/app',
          async () => new Response(null, { status: 429 }),
        ),
      ForgeRateLimitError,
    )
  })

  test('compares tags across pages rather than assuming the newest tag is the latest version', async ({
    assert,
  }) => {
    const tag = await fetchAppRelease('https://codeberg.org/example/app', async (url) => {
      if (url.endsWith('/releases/latest')) return new Response(null, { status: 404 })
      if (url.endsWith('page=1')) {
        return Response.json(
          Array.from({ length: 100 }, (_, index) => ({
            name: `v1.0.${index}`,
            commit: { created: '2025-01-01T00:00:00Z' },
          })),
        )
      }
      assert.isTrue(url.endsWith('page=2'))
      return Response.json([{ name: 'v2.0.0', commit: { created: '2024-01-01T00:00:00Z' } }])
    })
    assert.equal(tag?.version, '2.0.0')
    assert.equal(tag?.releasedAt.toISODate(), '2024-01-01')
  })

  test('records failed checks and waits exactly seven days before checking again', async ({
    assert,
  }) => {
    const app = await App.create({
      type: 'desktop-application',
      sourcePlatform: 'github',
      sourceRepo: 'https://github.com/example/interval',
    })
    let now = DateTime.utc(2026, 1, 1, 12, 0, 0, 123)
    let checks = 0
    const runner = new AppReleaseRunner(
      async () => {
        checks++
        if (checks === 1) throw new Error('API unavailable')
        return null
      },
      () => now,
    )
    for await (const event of runner.run(app.id)) assert.equal(event.type, 'failed')
    await app.refresh()
    assert.equal(app.releaseCheckedAt?.toUTC().toISO(), now.toUTC().toISO())

    now = now.plus({ days: 7 }).minus({ milliseconds: 1 })
    for await (const event of runner.run(app.id)) assert.equal(event.type, 'skipped')
    assert.equal(checks, 1)

    now = now.plus({ milliseconds: 1 })
    for await (const event of runner.run(app.id)) assert.equal(event.type, 'skipped')
    assert.equal(checks, 2)
    await app.refresh()
    assert.equal(app.releaseCheckedAt?.toUTC().toISO(), now.toUTC().toISO())
  })

  test('claims a check before fetching so overlapping runs cannot both check', async ({
    assert,
  }) => {
    const app = await App.create({
      type: 'desktop-application',
      sourcePlatform: 'github',
      sourceRepo: 'https://github.com/example/concurrent',
    })
    let started: () => void = () => {}
    let finish: () => void = () => {}
    const fetching = new Promise<void>((resolve) => {
      started = resolve
    })
    const waiting = new Promise<void>((resolve) => {
      finish = resolve
    })
    let checks = 0
    const runner = new AppReleaseRunner(async () => {
      checks++
      started()
      await waiting
      return null
    })
    const first = runner.run(app.id).next()
    await fetching
    const second = await runner.run(app.id).next()
    finish()
    const result = await first
    assert.equal(second.value?.type, 'skipped')
    assert.equal(result.value?.type, 'skipped')
    assert.equal(checks, 1)
  })

  test('uses the selected platform and does not apply results after it changes', async ({
    assert,
  }) => {
    const app = await App.create({
      type: 'desktop-application',
      version: '1.0',
      sourcePlatform: 'gitea',
      sourceRepo: 'https://codeberg.org/example/app',
    })
    const runner = new AppReleaseRunner(async (_repo, _request, platform) => {
      assert.equal(platform, 'gitea')
      await App.query().where('id', app.id).update({ sourcePlatform: 'forgejo' })
      return { version: '2.0', releasedAt: DateTime.utc() }
    })
    for await (const event of runner.run(app.id)) assert.equal(event.type, 'skipped')
    await app.refresh()
    assert.equal(app.version, '1.0')
    assert.equal(app.sourcePlatform, 'forgejo')

    await App.query()
      .where('id', app.id)
      .update({ sourcePlatform: 'gitlab', releaseCheckedAt: null })
    for await (const event of runner.run(app.id)) {
      assert.equal(event.type, 'failed')
      if (event.type === 'failed') assert.include(event.message, 'does not match')
    }
    await app.refresh()
    assert.isNull(app.releaseCheckedAt)
  })

  test('backfills sources and updates matching versions without downgrading or overwriting races', async ({
    assert,
  }) => {
    const app = await App.create({
      type: 'desktop-application',
      version: '1.0',
      appstreamContent:
        '<component><id>org.example.App</id><url type="vcs-browser">https://github.com/example/app</url></component>',
    })
    const date = DateTime.fromISO('2025-04-01T00:00:00Z')
    const runner = new AppReleaseRunner(async () => ({ version: '2.0', releasedAt: date }))
    const events = []
    for await (const event of runner.run(app.id)) events.push(event)
    assert.equal(events[0]?.type, 'updated')
    await app.refresh()
    assert.equal(app.sourcePlatform, 'github')
    assert.equal(app.sourceRepo, 'https://github.com/example/app')
    assert.equal(app.version, '2.0')
    assert.equal(app.releasedAt?.toUTC().toISO(), date.toUTC().toISO())
    const serialized = new AppTransformer(app).toObject()
    assert.equal(serialized.sourcePlatform, 'github')
    assert.equal(serialized.sourceRepo, 'https://github.com/example/app')
    assert.equal(serialized.releasedAt?.toUTC().toISO(), date.toUTC().toISO())

    const older = new AppReleaseRunner(async () => ({ version: '1.0', releasedAt: date }))
    await App.query().where('id', app.id).update({ releaseCheckedAt: null })
    for await (const event of older.run(app.id)) assert.equal(event.type, 'skipped')
    await app.refresh()
    assert.equal(app.version, '2.0')

    const racing = new AppReleaseRunner(async () => {
      await App.query().where('id', app.id).update({ version: '4.0' })
      return { version: '3.0', releasedAt: date }
    })
    await App.query().where('id', app.id).update({ releaseCheckedAt: null })
    for await (const event of racing.run(app.id)) assert.equal(event.type, 'skipped')
    await app.refresh()
    assert.equal(app.version, '4.0')
  })
})
