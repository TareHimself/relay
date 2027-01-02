import type { Access } from './auth/access'
import type { Person, SessionRecord, Whoami } from './shared/accounts'
import { StoreError } from './core/errors'
import { exportFileName, exportMarkdown } from './core/export'
import { buildZip } from './core/zip'
import { markdownSupportSummary } from './shared/markdownSupport'
import { outlineOf, sectionOf } from './core/sections'
import { isWaitingFor } from './core/threads'
import type {
  HistoryEntry,
  OutlineEntry,
  Page,
  PageSummary,
  PageVersion,
  Project,
  StoreEvent,
} from './shared/pages'
import type { Thread, ThreadStatus } from './shared/threads'
import { searchKindSchema, type SearchHit, type SearchKind } from './shared/search'
import { hasTag, MAX_TAG_LENGTH, normalizeTag, type TagCount } from './shared/tags'
import type { HistoryQuery, PageChange, RelayStore } from './store/relay-store'
import type { PageThread } from './store/thread-service'

export interface EventsQuery {
  since?: string | undefined
  types?: string[] | undefined
  projectId?: string | undefined
  excludeActor?: string | undefined
  limit?: number | undefined
}

export interface ThreadOptions {
  anchorText?: string
  context?: { prefix: string; suffix: string }
  to?: string[]
}

const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u

export type PageMetadata = Omit<Page, 'body' | 'excerpt'>

export function pageMetadata({ body: _body, excerpt: _excerpt, ...metadata }: Page): PageMetadata {
  return metadata
}

export type PageRead =
  | (Page & { outline: OutlineEntry[] })
  | (PageMetadata & { outline: OutlineEntry[]; section: string; body: string })
  | (PageMetadata & { outline: OutlineEntry[] })
  | { id: string; revision: string; unchanged: true }

export class Workspace {
  constructor(
    private readonly store: RelayStore,
    readonly access: Access,
  ) {}

  whoami(): Whoami {
    const { actor, scope, projectId, kind, sessionId } = this.access.auth
    return {
      handle: actor,
      displayName: this.store.accounts.displayNameOf(actor) ?? actor,
      scope,
      projectId,
      kind,
      session: sessionId !== undefined,
    }
  }

  people(): Person[] {
    return this.store.people()
  }

  private account(): string {
    this.access.admin()
    const { sessionId } = this.access.auth
    if (!sessionId) throw new StoreError('forbidden', 'Sign in to manage your account')
    return sessionId
  }

  renameSelf(displayName: string): Whoami {
    this.account()
    this.store.renameAdmin(displayName)
    return this.whoami()
  }

  async changePassword(current: string, next: string): Promise<void> {
    await this.store.accounts.changePassword(current, next, this.account())
  }

  sessions(): SessionRecord[] {
    return this.store.accounts.listSessions(this.account())
  }

  revokeSession(id: string): void {
    this.account()
    this.store.accounts.revokeSession(id)
  }

  listProjects(): Project[] {
    const restricted = this.access.auth.projectId
    return this.store.listProjects().filter((project) => !restricted || project.id === restricted)
  }

  createProject(name: string, description: string): Project {
    this.access.write()
    this.access.unrestricted()
    return this.store.createProject(name, description, this.access.actor)
  }

  renameProject(id: string, name: string): Project {
    this.access.write()
    this.access.project(id)
    return this.store.renameProject(id, name, this.access.actor)
  }

  agentInstructions(): string {
    const sections = [this.store.settings.agentInstructions().text, markdownSupportSummary()]
    for (const project of this.listProjects()) {
      const text = this.store.settings.projectInstructions(project.id)
      if (text) {
        sections.push(
          [`Rules for project "${project.name}" (${project.id}), these take priority:`, text].join(
            '\n',
          ),
        )
      }
    }
    return sections.join('\n\n')
  }

  projectInstructions(projectId: string): string {
    this.access.project(projectId)
    return this.store.settings.projectInstructions(projectId)
  }

  setProjectInstructions(projectId: string, text: string): string {
    this.access.admin()
    return this.store.settings.setProjectInstructions(projectId, text)
  }

  setProjectDescription(id: string, description: string): Project {
    this.access.write()
    this.access.project(id)
    return this.store.setProjectDescription(id, description, this.access.actor)
  }

  listPages(projectId: string, filter: { tag?: string | undefined } = {}): PageSummary[] {
    this.access.project(projectId)
    const pages = this.store.listPages(projectId)
    if (filter.tag === undefined) return pages
    const tag = normalizeTag(filter.tag)
    if (!tag || !HAS_LETTER_OR_DIGIT.test(tag)) {
      throw new StoreError(
        'invalid',
        `Invalid tag "${filter.tag}". A tag needs a letter or digit and can have up to ${MAX_TAG_LENGTH} characters, for example plan or plan/done`,
      )
    }
    return pages.filter((page) => hasTag(page.tags, tag))
  }

  createPage(projectId: string, title: string, body: string, tags: readonly string[] = []): Page {
    this.access.write()
    this.access.project(projectId)
    return this.store.createPage(projectId, title, body, this.access.actor, tags)
  }

  setTags(id: string, tags: readonly string[], ifRevision?: string): Page {
    this.access.write()
    this.access.page(id)
    return this.store.setTags(id, tags, ifRevision, this.access.actor)
  }

  listTags(projectId?: string): TagCount[] {
    return this.store.listTags(this.access.projectFilter(projectId))
  }

  readPage(
    id: string,
    options: {
      sinceRevision?: string | undefined
      includeBody?: boolean | undefined
      section?: string | undefined
    } = {},
  ): PageRead {
    if (options.section !== undefined && options.includeBody === false) {
      throw new StoreError('invalid', 'Pass either section or includeBody: false, not both')
    }
    this.access.page(id)
    const page = this.store.readPage(id)
    if (options.sinceRevision && options.sinceRevision === page.revision) {
      return { id: page.id, revision: page.revision, unchanged: true }
    }
    const outline = outlineOf(page.body)
    if (options.section !== undefined) {
      const body = sectionOf(page.body, options.section)
      return { ...pageMetadata(page), outline, section: options.section, body }
    }
    return options.includeBody === false ? { ...pageMetadata(page), outline } : { ...page, outline }
  }

  exportPage(id: string): { filename: string; markdown: string } {
    this.access.page(id)
    const page = this.store.readPage(id)
    return { filename: exportFileName(page.title), markdown: exportMarkdown(page.title, page.body) }
  }

  exportProject(projectId: string, pageIds?: readonly string[]): { filename: string; zip: Buffer } {
    this.access.project(projectId)
    const project = this.store.listProjects().find((entry) => entry.id === projectId)
    if (!project) throw new StoreError('not_found', 'Project not found')
    const summaries = this.store.listPages(projectId)
    const wanted = pageIds ? new Set(pageIds) : null
    const chosen = wanted ? summaries.filter((page) => wanted.has(page.id)) : summaries
    if (chosen.length === 0) throw new StoreError('invalid', 'No pages to export')
    const taken = new Set<string>()
    const entries = chosen.map((summary) => {
      const page = this.store.readPage(summary.id)
      return {
        name: exportFileName(page.title, taken),
        data: Buffer.from(exportMarkdown(page.title, page.body), 'utf8'),
        modified: new Date(page.updatedAt || Date.now()),
      }
    })
    return {
      filename: `${exportFileName(project.name).replace(/\.md$/, '')}.zip`,
      zip: buildZip(entries),
    }
  }

  editPage(id: string, change: PageChange, ifRevision?: string): Page {
    this.access.write()
    this.access.page(id)
    return this.store.editPage(id, change, ifRevision, this.access.actor)
  }

  replacePage(id: string, body: string, ifRevision: string): Page {
    this.access.write()
    this.access.page(id)
    return this.store.replacePage(id, body, ifRevision, this.access.actor)
  }

  renamePage(id: string, title: string, ifRevision?: string): Page {
    this.access.write()
    this.access.page(id)
    return this.store.renamePage(id, title, ifRevision, this.access.actor)
  }

  history(id: string, query: HistoryQuery = {}): HistoryEntry[] {
    this.access.page(id)
    return this.store.history(id, query)
  }

  version(id: string, versionId: string): PageVersion {
    this.access.page(id)
    return this.store.readVersion(id, versionId)
  }

  deletePage(id: string, ifRevision?: string): void {
    this.access.write()
    this.access.page(id)
    this.store.deletePage(id, ifRevision, this.access.actor)
  }

  restore(id: string, versionId: string, ifRevision: string): Page {
    this.access.write()
    this.access.page(id)
    return this.store.restoreVersion(id, versionId, ifRevision, this.access.actor)
  }

  diff(id: string, from: string, to?: string): { diff: string } {
    this.access.page(id)
    if (!from) throw new StoreError('invalid', 'from is required')
    return { diff: this.store.diff(id, from, to) }
  }

  listPageThreads(pageId: string): Thread[] {
    this.access.page(pageId)
    return this.store.threads.listForPage(pageId)
  }

  listThreads(filter: {
    projectId?: string | undefined
    to?: string | undefined
    status?: ThreadStatus | undefined
  }): PageThread[] {
    return this.store.threads.list({
      ...filter,
      projectId: this.access.projectFilter(filter.projectId),
    })
  }

  threadsWaitingForMe(projectId?: string): PageThread[] {
    const known = new Set(this.people().map((person) => person.handle.toLowerCase()))
    const reopenings = this.store.threads.reopenings(this.access.projectFilter(projectId))
    return this.listThreads({ projectId, status: 'open' }).filter((thread) =>
      isWaitingFor(thread, this.access.actor, known, reopenings),
    )
  }

  createThread(pageId: string, body: string, options: ThreadOptions = {}): Thread {
    this.access.write()
    this.access.page(pageId)
    return this.store.threads.create(pageId, body, options, this.access.actor)
  }

  reply(threadId: string, body: string): Thread {
    this.access.write()
    this.access.thread(threadId)
    return this.store.threads.reply(threadId, body, this.access.actor)
  }

  editMessage(threadId: string, messageId: string, body: string): Thread {
    this.access.write()
    this.access.thread(threadId)
    return this.store.threads.editMessage(threadId, messageId, body, this.access.actor)
  }

  deleteMessage(threadId: string, messageId: string): { threadRemoved: boolean } {
    this.access.write()
    this.access.thread(threadId)
    return this.store.threads.deleteMessage(threadId, messageId, this.access.actor)
  }

  reopen(threadId: string): Thread {
    this.access.write()
    this.access.thread(threadId)
    return this.store.threads.reopen(threadId, this.access.actor)
  }

  resolve(threadId: string): Thread {
    this.access.write()
    this.access.thread(threadId)
    return this.store.threads.resolve(threadId, this.access.actor)
  }

  subscribe(listener: (event: StoreEvent) => void): () => void {
    const { projectId } = this.access.auth
    return this.store.subscribe((event) => {
      if (!projectId || event.projectId === projectId) listener(event)
    })
  }

  search(
    query: string,
    options: {
      projectId?: string | undefined
      kinds?: string[] | undefined
      limit?: number | undefined
    } = {},
  ): SearchHit[] {
    return this.store.search.query({
      query,
      projectId: this.access.projectFilter(options.projectId),
      kinds: options.kinds?.filter(
        (kind): kind is SearchKind => searchKindSchema.safeParse(kind).success,
      ),
      limit: options.limit,
    })
  }

  events(query: EventsQuery): { events: StoreEvent[]; next: string } {
    const events = this.store.listEvents({
      ...query,
      projectId: this.access.projectFilter(query.projectId),
    })
    return { events, next: events.at(-1)?.id ?? query.since ?? '' }
  }
}
