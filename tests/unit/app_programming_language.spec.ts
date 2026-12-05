import { existsSync } from 'node:fs'
import { join } from 'node:path'

import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

import App from '#models/app'
import AppTransformer from '#transformers/app_transformer'
import { appValidator } from '#validators/app'

import AddProgrammingLanguage from '../../database/migrations/1796473290786_add_programming_language_to_apps_table.js'
import {
  programmingLanguageIcon,
  programmingLanguages,
} from '../../shared/programming_languages.js'

test.group('Programming language of an application', (group) => {
  let originalConnection: string

  group.setup(async () => {
    originalConnection = db.primaryConnectionName
    db.manager.add('programming_language_test', {
      client: 'better-sqlite3',
      connection: { filename: ':memory:' },
      useNullAsDefault: true,
    })
    db.primaryConnectionName = 'programming_language_test'
    await db.connection().schema.createTable('apps', (table) => {
      table.increments('id')
      table.string('type').notNullable()
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
    await new AddProgrammingLanguage(db.connection(), 'add_programming_language_to_apps').execUp()
  })

  group.teardown(async () => {
    db.primaryConnectionName = originalConnection
    await db.manager.close('programming_language_test')
  })

  test('validates, stores, and serializes an optional programming language', async ({ assert }) => {
    const payload = {
      name: { en: 'Example' },
      summary: { en: 'Example application' },
      type: 'desktop-application',
      programmingLanguage: 'rust',
    }
    const validated = await appValidator.validate(payload)
    assert.strictEqual(validated.programmingLanguage, 'rust')

    const app = await App.create({
      type: validated.type,
      programmingLanguage: validated.programmingLanguage,
    })
    const stored = await db.from('apps').where('id', app.id).firstOrFail()
    assert.strictEqual(stored.programming_language, 'rust')
    assert.strictEqual(new AppTransformer(app).toObject().programmingLanguage, 'rust')

    const cleared = await appValidator.validate({ ...payload, programmingLanguage: '' })
    assert.isNull(cleared.programmingLanguage)
    await assert.rejects(() => appValidator.validate({ ...payload, programmingLanguage: 'Rust' }))
  })

  test('only supplies icon URLs for existing language logos', ({ assert }) => {
    for (const language of programmingLanguages) {
      const icon = programmingLanguageIcon(language.code)
      if (icon) assert.isTrue(existsSync(join(process.cwd(), 'public', icon)))
    }
    assert.isUndefined(programmingLanguageIcon('assembly'))
    assert.isUndefined(programmingLanguageIcon('../unknown'))
  })
})
