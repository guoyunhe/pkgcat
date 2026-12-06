import { parseAppStreamComponent } from '@guoyunhe/appstream'
import { DateTime } from 'luxon'

import App from '#models/app'
import { fetchAppRelease, ForgeRateLimitError } from '#services/app_release'
import { appSource, appstreamSource, releaseSource } from '#services/app_source'
import { compareVersions } from '#utils/version'

type ReleaseEvent =
  | { type: 'updated'; app: App }
  | { type: 'skipped'; app: App; reason: string }
  | { type: 'failed'; app: App; message: string }

/** Walk the catalog in bounded batches; one failed forge does not hide failures of the others. */
export default class AppReleaseRunner {
  constructor(
    private readonly fetchRelease = fetchAppRelease,
    private readonly now: () => DateTime = () => DateTime.utc(),
  ) {}

  async *run(id: number | null): AsyncGenerator<ReleaseEvent> {
    let afterId = 0
    do {
      const query = App.query().where('id', '>', afterId).orderBy('id').limit(100)
      if (id !== null) query.where('id', id)
      const apps = await query
      if (apps.length === 0) return

      for (const app of apps) {
        afterId = app.id
        try {
          if (!app.sourceRepo && app.appstreamContent) {
            const component = parseAppStreamComponent(app.appstreamContent)
            const source = component ? appstreamSource(component) : null
            if (source?.sourceRepo) {
              const backfill = App.query().where('id', app.id).whereNull('source_repo')
              if (app.sourcePlatform === null) backfill.whereNull('source_platform')
              else backfill.where('source_platform', app.sourcePlatform)
              const platform = app.sourcePlatform ?? source.sourcePlatform
              const [changed] = await backfill.update({
                sourcePlatform: platform,
                sourceRepo: source.sourceRepo,
              })
              if (!changed) {
                yield { type: 'skipped', app, reason: 'source changed during synchronization' }
                continue
              }
              app.merge({ ...source, sourcePlatform: platform })
            }
          }
          const source = appSource(app.sourceRepo)
          if (!app.sourceRepo || !source.sourceRepo || !source.sourcePlatform) {
            if (app.sourceRepo && app.sourcePlatform) {
              throw new Error('This source repository host is not supported')
            }
            yield { type: 'skipped', app, reason: 'no supported source repository' }
            continue
          }
          const resolved = releaseSource(source.sourceRepo, app.sourcePlatform)

          const checkedAt = this.now().toUTC()
          const cutoff = checkedAt.minus({ days: 7 }).toSQL({ includeOffset: false })
          const checkedAtSql = checkedAt.toSQL({ includeOffset: false })
          if (!cutoff || !checkedAtSql) throw new Error('Invalid release check time')
          const claim = App.query()
            .where('id', app.id)
            .where('source_repo', app.sourceRepo)
            .where((condition) =>
              condition.whereNull('release_checked_at').orWhere('release_checked_at', '<=', cutoff),
            )
          if (app.sourcePlatform === null) claim.whereNull('source_platform')
          else claim.where('source_platform', app.sourcePlatform)
          const [claimed] = await claim.update({ releaseCheckedAt: checkedAtSql })
          if (!claimed) {
            yield { type: 'skipped', app, reason: 'checked within the last week or source changed' }
            continue
          }
          app.releaseCheckedAt = checkedAt

          const latest = await this.fetchRelease(
            resolved.sourceRepo,
            undefined,
            resolved.sourcePlatform,
          )
          if (!latest) {
            yield { type: 'skipped', app, reason: 'no release or tag' }
            continue
          }
          if (app.version && compareVersions(latest.version, app.version) < 0) {
            yield { type: 'skipped', app, reason: 'stored version is newer' }
            continue
          }
          if (
            app.version === latest.version &&
            app.releasedAt?.toMillis() === latest.releasedAt.toMillis()
          ) {
            yield { type: 'skipped', app, reason: 'release is already current' }
            continue
          }
          const update = App.query().where('id', app.id).where('source_repo', app.sourceRepo)
          if (app.sourcePlatform === null) update.whereNull('source_platform')
          else update.where('source_platform', app.sourcePlatform)
          if (app.version === null) update.whereNull('version')
          else update.where('version', app.version)
          const [changed] = await update.update({
            version: latest.version,
            releasedAt: latest.releasedAt.toSQL({ includeOffset: false }),
            updatedAt: DateTime.utc().toSQL({ includeOffset: false }),
          })
          if (!changed) {
            yield { type: 'skipped', app, reason: 'application changed during synchronization' }
            continue
          }
          app.version = latest.version
          app.releasedAt = latest.releasedAt
          yield { type: 'updated', app }
        } catch (error) {
          yield {
            type: 'failed',
            app,
            message: error instanceof Error ? error.message : String(error),
          }
          if (error instanceof ForgeRateLimitError) return
        }
      }
      if (id !== null || apps.length < 100) return
    } while (true)
  }
}
