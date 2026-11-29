import { Group } from '@mantine/core'
import { useTranslation } from 'react-i18next'

import styles from './AppDistroIcons.module.css'

type AppDistroIconsProps = {
  /** Distributions whose packages provide the application. */
  distroNames: string[]
  /** Distributions supported only through a community or user repository, which are badged. */
  unofficialDistroNames: string[]
  className?: string
}

/**
 * Icons of the distributions that provide an application. An icon of a distribution that only a
 * community or user repository (OBS, PPA) provides carries an orange warning badge.
 */
export default function AppDistroIcons({
  distroNames,
  unofficialDistroNames,
  className,
}: AppDistroIconsProps) {
  const { t } = useTranslation()
  if (distroNames.length === 0) return null

  return (
    <Group className={className} gap={4}>
      {distroNames.map((distro) => {
        const unofficial = unofficialDistroNames.includes(distro)
        return (
          <span className={styles.distro} key={distro}>
            <img
              alt={distro}
              className={styles.distroIcon}
              src={`/distros/${encodeURIComponent(distro)}.svg`}
              title={unofficial ? `${distro}: ${t('apps.communityRepoOnly')}` : distro}
            />
            {unofficial && (
              <span className={styles.distroBadge} title={t('apps.communityRepoOnly')} />
            )}
          </span>
        )
      })}
    </Group>
  )
}
