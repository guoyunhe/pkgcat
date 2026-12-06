import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('apps', (table) => {
      table.string('source_platform').nullable()
      table.string('source_repo').nullable()
      table.timestamp('released_at').nullable()
      table.timestamp('release_checked_at').nullable()
    })
  }

  async down() {
    this.schema.alterTable('apps', (table) => {
      table.dropColumn('release_checked_at')
      table.dropColumn('released_at')
      table.dropColumn('source_repo')
      table.dropColumn('source_platform')
    })
  }
}
