import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('apps', (table) => {
      table.string('programming_language').nullable()
    })
  }

  async down() {
    this.schema.alterTable('apps', (table) => {
      table.dropColumn('programming_language')
    })
  }
}
