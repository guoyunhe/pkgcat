import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

import AppReleaseRunner from '#services/app_release_runner'

export default class AppReleaseSync extends BaseCommand {
  static commandName = 'app:release-sync'
  static description = 'Update application versions from supported forge releases or tags'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Application ID (defaults to all applications)', required: false })
  declare appId?: string

  async run() {
    const id = this.appId === undefined ? null : Number(this.appId)
    if (id !== null && (!Number.isSafeInteger(id) || id <= 0)) {
      throw new Error('Application ID must be a positive integer')
    }
    let found = false
    let failed = false
    for await (const event of new AppReleaseRunner().run(id)) {
      found = true
      const label = `${event.app.id} (${event.app.appstreamId ?? 'no AppStream ID'})`
      if (event.type === 'updated') this.logger.success(`${label}: ${event.app.version}`)
      else if (event.type === 'skipped') this.logger.info(`${label}: ${event.reason}`)
      else {
        failed = true
        this.logger.error(`${label}: ${event.message}`)
      }
    }
    if (id !== null && !found) throw new Error(`Application ${id} not found`)
    if (failed) this.exitCode = 1
  }
}
