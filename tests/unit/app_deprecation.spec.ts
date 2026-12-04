import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

import App from '#models/app'
import Distro from '#models/distro'
import AppTransformer from '#transformers/app_transformer'
import { appValidator } from '#validators/app'

import AddDeprecated from '../../database/migrations/1792100000000_add_deprecated_to_apps_table.js'
import schemaRules from '../../database/schema_rules.js'

test.group('Deprecated applications', (group) => {
  let originalConnection: string

  group.setup(async () => {
    originalConnection = db.primaryConnectionName
    db.manager.add('deprecation_test', {
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    })
    db.primaryConnectionName = 'deprecation_test'
    const schema = db.connection().schema
    await schema.createTable('apps', (table) => {
      table.increments('id')
      table.string('type').notNullable()
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
    await new AddDeprecated(db.connection(), 'add_deprecated').execUp()
    await db.connection().schema.createTable('distros', (table) => {
      table.increments('id')
      table.integer('pkg_count').notNullable().defaultTo(0)
      table.integer('app_count').notNullable().defaultTo(0)
    })
    await db.connection().schema.createTable('distro_repos', (table) => {
      table.integer('distro_id')
      table.integer('repo_id')
    })
    await db.connection().schema.createTable('pkgs', (table) => {
      table.increments('id')
      table.integer('repo_id')
      table.string('name')
    })
    await db.connection().schema.createTable('app_pkgs', (table) => {
      table.integer('app_id')
      table.integer('pkg_id')
    })
  })

  group.teardown(async () => {
    db.primaryConnectionName = originalConnection
    await db.manager.close('deprecation_test')
  })

  test('converts booleans for storage and retrieval while preserving null', ({ assert }) => {
    const { prepare, consume } = schemaRules.types.boolean.decorators[0].args
    assert.strictEqual(prepare(false), 0)
    assert.strictEqual(prepare(true), 1)
    assert.isNull(prepare(null))
    assert.strictEqual(consume(0), false)
    assert.strictEqual(consume(1), true)
    assert.strictEqual(consume(false), false)
    assert.strictEqual(consume(true), true)
    assert.isNull(consume(null))
  })

  test('defaults to active and accepts boolean edits without requiring the field', async ({
    assert,
  }) => {
    await db.table('apps').insert({ id: 1, type: 'desktop-application' })
    const app = await App.findOrFail(1)
    assert.strictEqual(app.deprecated, false)

    const payload = {
      name: { en: 'Example' },
      summary: { en: 'Example application' },
      type: 'desktop-application',
    }
    const omitted = await appValidator.validate(payload)
    const enabled = await appValidator.validate({ ...payload, deprecated: true })
    const disabled = await appValidator.validate({ ...payload, deprecated: false })
    assert.isUndefined(omitted.deprecated)
    assert.isTrue(enabled.deprecated)
    assert.isFalse(disabled.deprecated)
    await assert.rejects(() => appValidator.validate({ ...payload, deprecated: 'invalid' }))

    app.deprecated = true
    await app.save()
    const stored = await db.from('apps').where('id', 1).firstOrFail()
    assert.strictEqual(stored.deprecated, 1)
    const reloaded = await App.findOrFail(1)
    assert.strictEqual(reloaded.deprecated, true)
    assert.strictEqual(new AppTransformer(reloaded).toObject().deprecated, true)

    reloaded.deprecated = false
    await reloaded.save()
    const active = await App.findOrFail(1)
    assert.strictEqual(active.deprecated, false)
  })

  test('excludes deprecated desktop apps from distro counts and restores them when reactivated', async ({
    assert,
  }) => {
    await db.table('apps').multiInsert([
      { id: 2, type: 'desktop-application', deprecated: false },
      { id: 3, type: 'desktop-application', deprecated: true },
      { id: 4, type: 'font', deprecated: false },
    ])
    await db.table('distros').multiInsert([{ id: 1 }, { id: 2 }])
    await db.table('distro_repos').multiInsert([
      { distro_id: 1, repo_id: 1 },
      { distro_id: 1, repo_id: 2 },
      { distro_id: 2, repo_id: 2 },
    ])
    await db.table('pkgs').multiInsert([
      { id: 1, repo_id: 1, name: 'example' },
      { id: 2, repo_id: 2, name: 'example' },
    ])
    await db.table('app_pkgs').multiInsert([
      { app_id: 2, pkg_id: 1 },
      { app_id: 2, pkg_id: 2 },
      { app_id: 3, pkg_id: 2 },
      { app_id: 4, pkg_id: 1 },
    ])

    await Distro.refreshCounts()
    assert.deepEqual(
      await db.from('distros').select('id', 'pkg_count', 'app_count').orderBy('id'),
      [
        { id: 1, pkg_count: 1, app_count: 1 },
        { id: 2, pkg_count: 1, app_count: 1 },
      ],
    )

    await db.from('apps').where('id', 2).update({ deprecated: true })
    await Distro.refreshCounts()
    const deprecatedCounts = await db.from('distros').select('app_count').orderBy('id')
    assert.deepEqual(
      deprecatedCounts.map((row) => row.app_count),
      [0, 0],
    )

    await db.from('apps').where('id', 3).update({ deprecated: false })
    await Distro.refreshCounts()
    const activeCounts = await db.from('distros').select('app_count').orderBy('id')
    assert.deepEqual(
      activeCounts.map((row) => row.app_count),
      [1, 1],
    )
  })
})
