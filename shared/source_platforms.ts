export const sourcePlatforms = ['github', 'gitlab', 'gitea', 'forgejo'] as const

export type SourcePlatform = (typeof sourcePlatforms)[number]
