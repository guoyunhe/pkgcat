import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'

import AppReleaseRunner from '#services/app_release_runner'

export default class AppReleaseSync extends Job<{ appId: number | null }> {
  static options: JobOptions = { queue: 'default', maxRetries: 1 }

  async execute() {
    let failed = 0
    for await (const event of new AppReleaseRunner().run(this.payload.appId)) {
      if (event.type === 'updated') {
        logger.info(`Application ${event.app.id}: updated to ${event.app.version}`)
      } else if (event.type === 'failed') {
        failed += 1
        logger.error(`Application ${event.app.id}: ${event.message}`)
      } else {
        logger.debug(`Application ${event.app.id}: ${event.reason}`)
      }
    }
    if (failed) throw new Error(`Failed to update releases for ${failed} application(s)`)
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'Updating application releases failed')
  }
}
