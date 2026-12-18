import type { Data } from '@generated/data'
import {
  Alert,
  Anchor,
  Button,
  Container,
  DataList,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { useModals } from '@mantine/modals'
import { ArrowLeftIcon } from '@phosphor-icons/react/ArrowLeft'
import { ArrowSquareOutIcon } from '@phosphor-icons/react/ArrowSquareOut'
import { PencilSimpleIcon } from '@phosphor-icons/react/PencilSimple'
import { PlusIcon } from '@phosphor-icons/react/Plus'
import { TrashIcon } from '@phosphor-icons/react/Trash'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'wouter'

import { useAuth } from '../auth'
import AppDistroIcons from '../components/AppDistroIcons'
import AppMergeModal from '../components/AppMergeModal'
import AverageRating from '../components/AverageRating'
import CategoryBadges from '../components/CategoryBadges'
import DistroTable from '../components/DistroTable'
import FavoriteButton from '../components/FavoriteButton'
import PackageUpload from '../components/PackageUpload'
import PkgList from '../components/PkgList'
import ProgrammingLanguage from '../components/ProgrammingLanguage'
import ReviewForm from '../components/ReviewForm'
import ReviewList from '../components/ReviewList'
import ScreenshotCarousel from '../components/ScreenshotCarousel'
import { deleteApp, getApp, getAppDistros, getAppPackages } from '../services/apps'
import type { DistroFilters } from '../services/distros'
import type { PkgFilters } from '../services/pkgs'
import { deleteReview, getAppReviews, type ReviewFilters } from '../services/reviews'
import {
  localized,
  parseAppStreamContent,
  resolveDescription,
  selectScreenshots,
} from '../utils/appstream'
import { appStreamLinks } from '../utils/appStreamLinks'
import { appTypeIcon, appTypeKey } from '../utils/appTypes'
import { formatDate } from '../utils/format'
import { formatPkgNameMapping } from '../utils/pkgNames'

import styles from './AppDetailPage.module.css'

export default function AppDetailPage() {
  const { t, i18n } = useTranslation()
  const { ready, user } = useAuth()
  const modals = useModals()
  const [, navigate] = useLocation()
  const { id } = useParams()
  const appId = Number(id)
  const [app, setApp] = useState<Data.App | null>(null)
  const [packagesRefresh, setPackagesRefresh] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [reviewsRefresh, setReviewsRefresh] = useState(0)
  const [reviewsError, setReviewsError] = useState<string | null>(null)
  const [deletingReviewId, setDeletingReviewId] = useState<number | null>(null)
  const component = useMemo(
    () => parseAppStreamContent(app?.appstreamContent),
    [app?.appstreamContent],
  )
  // The packages of the application, narrowed by the filters the list holds
  const readPkgs = useCallback(
    (page: number, filters: PkgFilters) =>
      appId ? getAppPackages(appId, page, filters, i18n.language) : Promise.resolve(null),
    [appId, i18n.language],
  )
  // The releases whose packages provide the application
  const readDistros = useCallback(
    (page: number, filters: DistroFilters) =>
      appId ? getAppDistros(appId, page, filters) : Promise.resolve(null),
    [appId],
  )
  // The reviews of the application, narrowed by the language the list is set to
  const readReviews = useCallback(
    (page: number, filters: ReviewFilters) =>
      appId ? getAppReviews(appId, page, filters, i18n.language) : Promise.resolve(null),
    [appId, i18n.language],
  )

  useEffect(() => {
    if (!appId) {
      setError(t('detail.invalidId'))
      return
    }
    getApp(appId, i18n.language)
      .then(setApp)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : t('common.loadAppError')),
      )
  }, [appId, i18n.language])

  if (error) {
    return (
      <Container component='main' py={{ base: 32, xs: 56 }} size='md'>
        <Alert color='red'>{error}</Alert>
      </Container>
    )
  }
  if (!app || !ready) {
    return (
      <div className={styles.loading}>
        <Loader color='orange' />
      </div>
    )
  }

  const name = localized(app.name, i18n.language)
  const description = resolveDescription(component, i18n.language)
  const screenshots = selectScreenshots(component?.screenshots ?? [], i18n.language)
  const links = appStreamLinks(component?.urls ?? [], app.homepage)
  const isAdmin = user?.role === 'admin'

  function remove() {
    if (!app) return
    modals.openConfirmModal({
      centered: true,
      children: <Text>{t('detail.deleteConfirm', { name })}</Text>,
      confirmProps: { color: 'red' },
      labels: { cancel: t('common.cancel'), confirm: t('common.delete') },
      onConfirm: async () => {
        try {
          await deleteApp(app.id)
          navigate('/apps')
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : t('detail.deleteError'))
        }
      },
      title: t('common.confirm'),
    })
  }

  function handleReviewSubmitted() {
    setReviewsError(null)
    setReviewsRefresh((value) => value + 1)
  }

  function handlePackageUploaded() {
    setPackagesRefresh((value) => value + 1)
  }

  function handleDeleteReview(review: Data.Review) {
    modals.openConfirmModal({
      centered: true,
      children: <Text>{t('reviews.deleteConfirm')}</Text>,
      confirmProps: { color: 'red' },
      labels: { cancel: t('common.cancel'), confirm: t('common.delete') },
      onConfirm: async () => {
        setReviewsError(null)
        setDeletingReviewId(review.id)
        try {
          await deleteReview(app!.id, review.id)
          setReviewsRefresh((value) => value + 1)
        } catch (reason) {
          setReviewsError(reason instanceof Error ? reason.message : t('reviews.deleteError'))
        } finally {
          setDeletingReviewId(null)
        }
      },
      title: t('common.confirm'),
    })
  }

  return (
    <Container component='main' py={{ base: 32, xs: 56 }} size='md'>
      <header className={styles.header}>
        <Button
          component={Link}
          href='/apps'
          leftSection={<ArrowLeftIcon size={18} />}
          variant='subtle'
        >
          {t('detail.backToApps')}
        </Button>
        <Group gap='xs'>
          {/* Matches the height of the buttons it shares the row with */}
          <FavoriteButton appId={app.id} favorite={app.isFavorite} size='input-sm' />
          {isAdmin && (
            <>
              <AppMergeModal app={app} onMerged={setApp} />
              <Button
                component={Link}
                href={`/apps/${app.id}/edit`}
                leftSection={<PencilSimpleIcon size={18} />}
                variant='default'
              >
                {t('common.edit')}
              </Button>
              <Button
                color='red'
                leftSection={<TrashIcon size={18} />}
                variant='subtle'
                onClick={() => void remove()}
              >
                {t('common.delete')}
              </Button>
            </>
          )}
        </Group>
      </header>

      {app.deprecated && (
        <Alert color='yellow' mb='xl' title={t('common.deprecated')}>
          {t('detail.deprecatedNotice')}
        </Alert>
      )}

      <section className={styles.intro}>
        <img alt='' className={styles.icon} src={app.icon?.url ?? appTypeIcon(app.type)} />
        <div>
          <Text className={styles.eyebrow}>{t('detail.eyebrow')}</Text>
          <Title order={1}>{name || app.appstreamId}</Title>
          <Text c='dimmed' size='lg'>
            {localized(app.summary, i18n.language)}
          </Text>
          <Group>
            <AverageRating count={app.reviewCount} size='lg' value={app.avgRating} />
            <AppDistroIcons
              className={styles.introDistros}
              distroNames={app.distroNames}
              unofficialDistroNames={app.unofficialDistroNames}
            />
          </Group>
        </div>
      </section>

      <DataList className={styles.metadata} gap='md'>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.version')}</DataList.ItemLabel>
          <DataList.ItemValue>{app.version ?? t('common.notSpecified')}</DataList.ItemValue>
        </DataList.Item>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.releaseDate')}</DataList.ItemLabel>
          <DataList.ItemValue>
            {app.releasedAt ? formatDate(app.releasedAt, i18n.language) : '—'}
          </DataList.ItemValue>
        </DataList.Item>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.license')}</DataList.ItemLabel>
          <DataList.ItemValue>{app.license ?? t('common.notSpecified')}</DataList.ItemValue>
        </DataList.Item>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.programmingLanguage')}</DataList.ItemLabel>
          <DataList.ItemValue>
            {app.programmingLanguage !== null ? (
              <ProgrammingLanguage code={app.programmingLanguage} />
            ) : (
              t('common.notSpecified')
            )}
          </DataList.ItemValue>
        </DataList.Item>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.appstreamId')}</DataList.ItemLabel>
          <DataList.ItemValue>{app.appstreamId ?? t('common.notSpecified')}</DataList.ItemValue>
        </DataList.Item>
        <DataList.Item>
          <DataList.ItemLabel>{t('common.type')}</DataList.ItemLabel>
          <DataList.ItemValue>
            {t(appTypeKey(app.type), { defaultValue: app.type })}
          </DataList.ItemValue>
        </DataList.Item>
        {app.appstreamIdAliases.length > 0 && (
          <DataList.Item>
            <DataList.ItemLabel>{t('common.appstreamIdAliases')}</DataList.ItemLabel>
            <DataList.ItemValue>{app.appstreamIdAliases.join(', ')}</DataList.ItemValue>
          </DataList.Item>
        )}
        {app.pkgNames.length > 0 && (
          <DataList.Item>
            <DataList.ItemLabel>{t('common.pkgNames')}</DataList.ItemLabel>
            <DataList.ItemValue>
              {app.pkgNames.map(formatPkgNameMapping).join(', ')}
            </DataList.ItemValue>
          </DataList.Item>
        )}
        {app.categories.length > 0 && (
          <DataList.Item>
            <DataList.ItemLabel>{t('detail.categories')}</DataList.ItemLabel>
            <DataList.ItemValue>
              <CategoryBadges categories={app.categories} />
            </DataList.ItemValue>
          </DataList.Item>
        )}
      </DataList>

      {screenshots.length > 0 && (
        <section className={styles.screenshots}>
          <ScreenshotCarousel screenshots={screenshots} />
        </section>
      )}

      {description && (
        <section className={styles.description}>
          <div
            className={styles.descriptionBody}
            dangerouslySetInnerHTML={{ __html: description }}
          />
        </section>
      )}

      <section className={styles.sources}>
        <Title order={2}>{t('detail.sources')}</Title>
        <Group gap='xs'>
          {links.map(({ type, url }) =>
            url ? (
              <Button
                component='a'
                href={url}
                key={`${type}:${url}`}
                rel='noreferrer'
                target='_blank'
                rightSection={<ArrowSquareOutIcon size={18} />}
                variant='default'
              >
                {t(`detail.urlTypes.${type}`)}
              </Button>
            ) : (
              <Button disabled key={type} variant='default'>
                {t(`detail.urlTypes.${type}`)}
              </Button>
            ),
          )}
          {app.appstreamUrl && (
            <Button
              component='a'
              href={app.appstreamUrl}
              rel='noreferrer'
              target='_blank'
              rightSection={<ArrowSquareOutIcon size={18} />}
              variant='default'
            >
              {t('detail.appstreamMetadata')}
            </Button>
          )}
          {app.desktopUrl && (
            <Button
              component='a'
              href={app.desktopUrl}
              rel='noreferrer'
              target='_blank'
              rightSection={<ArrowSquareOutIcon size={18} />}
              variant='default'
            >
              {t('common.desktopEntry')}
            </Button>
          )}
        </Group>
      </section>

      {app.addons.length > 0 && (
        <section className={styles.sources}>
          <Title order={2}>{t('detail.addons')}</Title>
          <Stack gap='xs'>
            {app.addons.map((addon) => (
              <Group gap='sm' key={addon.id} wrap='nowrap'>
                {addon.icon && <img alt='' height={32} src={addon.icon.url} width={32} />}
                <div>
                  <Anchor component={Link} href={`/apps/${addon.id}`}>
                    {localized(addon.name, i18n.language) || addon.appstreamId}
                  </Anchor>
                  <Text c='dimmed' size='sm'>
                    {localized(addon.summary, i18n.language)}
                  </Text>
                </div>
              </Group>
            ))}
          </Stack>
        </section>
      )}

      <section className={styles.distros}>
        <Title order={2}>{t('detail.distros')}</Title>
        <DistroTable
          emptyMessage={t('detail.noDistros')}
          initialArch={null}
          load={readDistros}
          paramPrefix='distros'
        />
      </section>

      <section className={styles.packages}>
        <Group align='center' justify='space-between'>
          <Title order={2}>{t('common.packages')}</Title>
          {isAdmin && (
            <Group gap='xs'>
              <PackageUpload appId={app.id} onUploaded={handlePackageUploaded} />
              <Button
                component={Link}
                href={`/pkgs/new?appId=${app.id}`}
                leftSection={<PlusIcon size={16} weight='bold' />}
                size='xs'
              >
                {t('common.add')}
              </Button>
            </Group>
          )}
        </Group>
        <PkgList
          emptyMessage={t('detail.noPackages')}
          filteredEmptyMessage={t('common.packagesNotFound')}
          load={readPkgs}
          refreshKey={packagesRefresh}
          showDetails
        />
      </section>

      <section className={styles.reviews}>
        <Title order={2}>{t('reviews.title')}</Title>
        <ReviewForm appId={app.id} onSubmitted={handleReviewSubmitted} />
        {reviewsError && <Alert color='red'>{reviewsError}</Alert>}
        <ReviewList
          currentUserId={user?.id}
          deletingId={deletingReviewId}
          language={i18n.language}
          load={readReviews}
          onDelete={handleDeleteReview}
          refreshKey={reviewsRefresh}
          variant='app'
        />
      </section>
    </Container>
  )
}
