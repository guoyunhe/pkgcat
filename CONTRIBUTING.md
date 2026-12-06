# Contributing

## Local development accounts

The database seed creates these accounts for local development and testing only:

| Role  | Email               | Password    |
| ----- | ------------------- | ----------- |
| admin | `admin@example.com` | `Admin123!` |
| user  | `user@example.com`  | `User123!`  |

Do not use these credentials outside a local development environment. Run `node ace migration:fresh --seed` to recreate the database and seed the accounts.

## System requirements

```bash
sudo zypper install git nodejs mariadb podman-compose dpkg
```

## Bootstrap

To bootstrap the development environment, run the following command:

```bash
pnpm install
cp .env.example .env
node ace migration:fresh --seed
node ace repo:sync
```

## Running the development environment

```bash
pnpm dev
```

## Application releases

Run `node ace app:release-sync` to backfill source repositories from stored AppStream metadata and
update versions and release dates from releases (or tags when no release exists) on GitHub, GitLab,
Gitea and Forgejo. Supported hosts are github.com, gitlab.com, gitlab.gnome.org,
gitlab.freedesktop.org, invent.kde.org, gitea.com and codeberg.org. Other forge URLs are retained
but are not queried. Pass an application ID to update just one application. Set `GITHUB_TOKEN` to a
GitHub token if the unauthenticated API rate limit is too low. The `AppReleaseSync` queue job
accepts `{ appId: number | null }` for the same operation. Each app is checked at most once per
seven days, including failed checks; the check time is stored before the request.
The scheduler runs the release sync daily at 05:00.
The app editor can select a source platform or leave it automatic. A selected platform must match
the repository host; Gitea and Forgejo may be selected interchangeably on their supported hosts.
