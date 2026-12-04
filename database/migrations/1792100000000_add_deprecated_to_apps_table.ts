import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('apps', (table) => {
      table.boolean('deprecated').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable('apps', (table) => {
      table.dropColumn('deprecated')
    })
  }
}
