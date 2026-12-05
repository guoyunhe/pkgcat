import type { Data } from '@generated/data'
import { Badge, Group, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'

import { localized } from '../utils/appstream'
import { appTypeIcon } from '../utils/appTypes'
import AppDistroIcons from './AppDistroIcons'
import AverageRating from './AverageRating'
import CategoryBadges from './CategoryBadges'
import ProgrammingLanguage from './ProgrammingLanguage'

import styles from './AppListItem.module.css'

type AppListItemProps = {
  app: Data.App
}

/** A single application row: icon, localized name and summary, categories, rating and metadata. */
export default function AppListItem({ app }: AppListItemProps) {
  const { t, i18n } = useTranslation()
  const name = localized(app.name, i18n.language)

  return (
    <Group
      component='article'
      className={styles.item}
      data-deprecated={app.deprecated || undefined}
    >
      <Link aria-label={name} className={styles.iconLink} href={`/apps/${app.id}`}>
        <img alt='' className={styles.icon} src={app.icon?.url ?? appTypeIcon(app.type)} />
      </Link>
      <Stack gap={4} flex={1}>
        <Title order={4}>
          <Link className={styles.link} href={`/apps/${app.id}`}>
            {name || app.appstreamId}{' '}
            {app.appstreamId && name && (
              <Text c='dimmed' component='span'>
                {app.appstreamId}
              </Text>
            )}
            {app.version && (
              <Text c='dimmed' component='span'>
                {app.version}
              </Text>
            )}
          </Link>
        </Title>
        <Text c='dimmed'>{localized(app.summary, i18n.language)}</Text>
        <Group>
          {app.deprecated && <Badge color='gray'>{t('common.deprecated')}</Badge>}
          <AverageRating count={app.reviewCount} value={app.avgRating} />
          <CategoryBadges categories={app.categories} />
          {app.programmingLanguage && (
            <Text c='dimmed' component='div' size='sm'>
              <ProgrammingLanguage code={app.programmingLanguage} iconSize={18} />
            </Text>
          )}
          <AppDistroIcons
            className={styles.distros}
            distroNames={app.distroNames}
            unofficialDistroNames={app.unofficialDistroNames}
          />
        </Group>
      </Stack>
    </Group>
  )
}
