# Relay

A self-hosted markdown store where people and AI agents edit documents together. Pages are plain markdown in one SQLite file, with full version history, anchored comment threads, a REST API, an MCP server for agents, and a React UI.

## Quick start

Requires Node 22+ and pnpm.

```sh
pnpm install
cp .env.example .env        # set ADMIN_PASSWORD
pnpm build
ADMIN_PASSWORD='choose a long passphrase' pnpm start
```

Open http://127.0.0.1:47821 and sign in as the admin (`ADMIN_HANDLE`, default `admin`). The example password from `.env.example` is refused, so pick your own. `ADMIN_PASSWORD` is only used to create the admin the first time; afterwards use `relay set-password`.

Development: `pnpm dev` (server, watches `src`) and `pnpm dev:web` (Vite UI). Checks: `pnpm check` (typecheck, lint, tests, format). Browser tests: `pnpm e2e` (Playwright; builds the app into `.e2e/`, starts it on port 47998 with a throwaway data folder, and drives it in Chromium).

### Docker

```sh
cp .env.example .env        # set ADMIN_PASSWORD
docker compose up -d --build
```

The port is published on `127.0.0.1` only. Put a TLS-terminating reverse proxy in front for anything beyond your own machine, and set `TRUST_PROXY=1` when it sets `X-Forwarded-For` / `X-Forwarded-Proto`. Set `BIND=0.0.0.0` only if you understand the exposure.

Relay's data (`DATA_DIR` inside the container) lives in the named Docker volume `relay_relay-data`, not a bind mount, because SQLite is much faster on a volume than on a Windows bind mount. The optional Tailscale sidecar below keeps its state in `./data/tailscale`.

#### Backup and restore

A backup is one `.tgz` holding the whole instance: every project, page, version, comment thread, token and account. Download one from **Settings, Backup** while Relay runs, or set `BACKUP_EVERY=1d` (and optionally `BACKUP_KEEP=14`) in `.env` to write one on a timer into `./data/backups`. Keep backups private: they contain password and token hashes.

Move to a new machine:

```sh
git clone https://github.com/TareHimself/relay.git && cd relay
cp /path/to/old/.env .                      # add RESTORE_FROM=/data/backups/relay-20260101-120000.tgz
cp /path/to/relay-20260101-120000.tgz data/backups/
docker compose up -d
```

`RESTORE_FROM` only acts while the data directory is empty, so it can stay in `.env`. Tokens survive, so MCP configs keep working, and the restored admin password applies (`ADMIN_PASSWORD` is only used when no admin exists). If `docker compose ps` shows the container restarting, the file could not be read: `docker compose logs relay` says why.

With the server stopped, the CLI does the same: `relay backup [file.tgz]` and `relay restore <file.tgz> [--replace]` (`--replace` moves the existing data to `replaced-<timestamp>/` inside the data directory first). In Docker: `docker compose stop relay`, then `docker compose run --rm relay relay backup /data/backups/manual.tgz`.

Backups from older Relay versions restore into newer ones, including format 1 archives that carry a git bundle: their pages are imported on the next start. The archive's `manifest.json` records a format number and the Relay version that wrote it; restore rejects a format it does not know. The database inside is a `VACUUM INTO` copy of `state.db`, so an older schema is brought up to date by the normal Drizzle migrations on the next start, and a backup made by a newer Relay is refused with a message to update first. When changing Relay: schema changes need only a new migration in `drizzle/`; bump `BACKUP_FORMAT` in `src/store/backup.ts` only when the archive layout itself changes.

#### Tailscale instead of a public port

An optional `tailscale` service proxies Relay over your tailnet instead of publishing a port at all. Generate a device auth key at [login.tailscale.com/admin/settings/keys](https://login.tailscale.com/admin/settings/keys) — **"Generate auth key"**, not an OAuth client secret or other API key, or the container will reject it as invalid — and set it as `TS_AUTHKEY` in `.env`, along with `TRUST_PROXY=1`:

```sh
# in .env: TS_AUTHKEY=tskey-auth-..., TS_HOSTNAME=relay (default), TRUST_PROXY=1
docker compose --profile tailscale up -d --build
```

Relay becomes reachable at `https://relay.<your-tailnet>.ts.net` (or your `TS_HOSTNAME`) with TLS handled by Tailscale. `TRUST_PROXY=1` is required so Relay sees the real client IP and HTTPS from the `X-Forwarded-*` headers Tailscale's proxy sets.

Without `TS_AUTHKEY`, the container falls back to an interactive login link in `docker compose logs tailscale` — but `tailscale up` there times out and restarts (generating a new link, and a new pending-node entry in your tailnet) roughly every 60–90 seconds, so it's easy to miss. The auth key avoids that entirely and is the recommended path.

## Configuration

| Variable         | Default     | Purpose                                                                                       |
| ---------------- | ----------- | --------------------------------------------------------------------------------------------- |
| `DATA_DIR`       | `./data`    | Holds `db/state.db` and `backups/`, see [Data](#data)                                         |
| `PORT`           | `47821`     | Listen port                                                                                   |
| `HOST`           | `127.0.0.1` | Listen address (the Docker image uses `0.0.0.0` inside)                                       |
| `ADMIN_PASSWORD` | -           | Creates the admin on first start                                                              |
| `ADMIN_HANDLE`   | `admin`     | Admin handle when first created                                                               |
| `ADMIN_NAME`     | handle      | Admin display name when first created                                                         |
| `TRUST_PROXY`    | unset       | `1` to trust `X-Forwarded-*` (client IP for login throttling, HTTPS detection for the cookie) |
| `PUBLIC_URL`     | unset       | Makes the `url` field on pages absolute (see [Page API](#page-api)); no trailing slash        |
| `BIND`           | `127.0.0.1` | Docker Compose only: host address the port is published on                                    |
| `TS_AUTHKEY`     | -           | Docker Compose `tailscale` profile only: tailnet auth key (blank = login link in the logs)    |
| `TS_HOSTNAME`    | `relay`     | Docker Compose `tailscale` profile only: MagicDNS name (`https://<name>.<tailnet>.ts.net`)    |

## Data

Everything lives in one SQLite file, `DATA_DIR/db/state.db`: pages, versions, comment threads, projects, accounts, API tokens, the event log and the search index. Back it up with the backup commands above rather than copying the file while the server runs.

Every save writes one transaction: the page row, a full snapshot in `page_versions` and the event. Saves by the same person within a few minutes merge into one version. Old history thins itself nightly: every version is kept for 7 days, then the last one per person per day until 90 days, then one per week. Creates, renames, tag changes, restores, deletes and the newest version are never removed. Change the windows with `HISTORY_KEEP_ALL_DAYS` and `HISTORY_KEEP_DAILY_DAYS`. Run `relay thin-history --dry-run` to see what would go, and `relay check` for an integrity check and table sizes.

Deleting a page is a soft delete: the rows stay, so an administrator can recover it.

Older Relay versions kept pages in a git repository at `DATA_DIR/projects`. If that folder exists on start and no pages have been imported, Relay imports the pages, history and comments, then renames the folder to `projects.imported-<timestamp>`. Delete it once you are happy with the result. The import needs `git`, which the Docker image still includes.

## Page API

- Writes accept only the markdown body. A body that starts with Relay frontmatter (`id`, `title` or `tags` keys) is rejected.
- `edit_page` takes `edits` (`{ find, replace }` or `{ section, replace }`) **or** `body` (replace the whole body, keeping the id, history and threads). Pass `ifRevision` to refuse the change if the page moved.
- `rename_page` changes a page's title (its id, history and comment threads stay). `rename_project` changes a project's display name; `set_project_description` changes its description.
- `read_page` returns `body` and an `outline` of headings; `includeBody: false` returns metadata and outline only, and `section` returns one heading with the text under it.
- `list_pages` returns no previews unless `includeExcerpts` is set. `tag` returns only the pages with that tag (`plan` also finds `plan/done`).
- `open_threads` returns the open threads waiting for the caller: someone else wrote the last message or reopened the thread after the caller's last message, and the thread names the caller, names nobody, or the caller has written in it. `all: true` returns every open thread, and `to` returns the threads that name one person.
- `create_page`, `edit_page`, `set_tags` and `rename_page` return metadata only (`id`, `url`, `revision`, `updatedAt`, `tags`) unless `includeBody` is set. `url` is a short link (`/doc/<id>`, page ids are unique on their own) that the web app resolves and forwards to the page's real location — relative by default, so it's correct under any host Relay is reachable at; set `PUBLIC_URL` to get an absolute, clickable link instead (worth it once Relay has one settled address, e.g. behind Tailscale).

## Agents (MCP)

Create an API token in the UI (Settings), then point an MCP client at `http://<host>:<port>/mcp` with the header `Authorization: Bearer rly_...`. Tokens are read or write scoped and can be limited to one project. Tools: `whoami`, `markdown_support`, `list_projects`, `create_project`, `rename_project`, `set_project_description`, `list_pages`, `read_page`, `create_page`, `edit_page`, `rename_page`, `set_tags`, `list_tags`, `search`, `history`, `diff`, `read_version`, `restore_version`, `delete_page`, `read_threads`, `open_threads`, `comment`, `reply`, `resolve`, `poll_events`.

The same operations are available over REST under `/api` (Bearer token or session cookie). Over REST, the page list always has previews, and `GET /api/threads` returns every open thread.

Export: a page downloads as `.md` from its menu (`GET /api/pages/:id/export`), and a project exports as a `.zip` of `.md` files, either all pages or a selection (`GET /api/projects/:id/export?ids=a,b`).

## CLI

`relay <command>` (`node dist/index.js <command>`): `serve` (default), `set-password`, `set-name`, `admin`, `watch`, `backup`, `restore`, `thin-history`, `check`, `import-git`, `help`.

## Security notes

- A single admin signs in with a password (scrypt); sessions and API tokens are stored only as hashes. There is no anonymous mode.
- The server listens on loopback by default. Serve it over HTTPS if it is reachable by anyone else; the session cookie is `Secure` when HTTPS is detected.
- Cookie-authenticated writes must be same-origin; login is throttled per client address.
- Responses carry a strict Content-Security-Policy and other hardening headers; request bodies are capped at 5 MB.
- Treat API tokens like passwords. Revoke them in Settings.
- Report security issues privately rather than in a public issue.

## License

[MIT](LICENSE)
