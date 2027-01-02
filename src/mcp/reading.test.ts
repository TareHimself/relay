import { afterEach, describe, expect, it } from 'vitest'
import { adminClient, cleanupStores, client } from '../test-support'
import { mcp, setup } from './test-client'

afterEach(cleanupStores)

async function agentOn(body?: string) {
  const { store, project, page, mint } = await setup()
  const human = await adminClient(store)
  const token = await mint({ name: 'claude' })
  const agent = mcp(store, token)
  const agentRest = client(store, token)
  if (body !== undefined) await agent.call('edit_page', { id: page.id, body })
  return { store, project, page, mint, human, agent, agentRest }
}

describe('read_page with section', () => {
  it('returns one heading, the text under it and the whole outline', async () => {
    const { agent, page } = await agentOn(
      '# Title\n\nintro\n\n## Goals\n\nour goals\n\n### Later\n\nlater goals\n\n## Risks\n\nour risks\n\n## #1 priority\n\nship\n',
    )
    const goals = (await agent.call('read_page', { id: page.id, section: 'Goals' })).data
    expect(goals.body).toBe('## Goals\n\nour goals\n\n### Later\n\nlater goals')
    expect(goals.outline.map((entry: { text: string }) => entry.text)).toEqual([
      'Title',
      'Goals',
      'Later',
      'Risks',
      '#1 priority',
    ])
    expect(goals).not.toHaveProperty('excerpt')
    for (const { text } of goals.outline as { text: string }[]) {
      const one = await agent.call('read_page', { id: page.id, section: text })
      expect(one.data.body.split('\n')[0]).toContain(text)
    }
    const marked = await agent.call('read_page', { id: page.id, section: '## Risks' })
    expect(marked.data.body).toBe('## Risks\n\nour risks')
  })

  it('refuses a missing or repeated section without sending the page', async () => {
    const { agent, page } = await agentOn('## Goals\n\nfirst text\n\n## Goals\n\nsecond text\n')
    const missing = await agent.call('read_page', { id: page.id, section: 'Nope' })
    expect(missing).toEqual({
      isError: true,
      data: { error: 'not_found', message: 'Section "Nope" not found' },
    })
    const repeated = await agent.call('read_page', { id: page.id, section: 'Goals' })
    expect(repeated).toEqual({
      isError: true,
      data: { error: 'ambiguous', message: 'Section "Goals" occurs more than once' },
    })
  })

  it('refuses section together with includeBody: false', async () => {
    const { agent, page } = await agentOn()
    const both = await agent.call('read_page', {
      id: page.id,
      section: 'Goals',
      includeBody: false,
    })
    expect(both.isError).toBe(true)
    expect(both.data.error).toBe('invalid')
    expect(both.data).not.toHaveProperty('body')
  })
})

describe('list_pages', () => {
  it('leaves out previews unless asked', async () => {
    const { agent, project } = await agentOn()
    const [plain] = (await agent.call('list_pages', { projectId: project.id })).data
    expect(plain).toMatchObject({ title: 'Plan', tags: [] })
    expect(plain).not.toHaveProperty('excerpt')
    const [full] = (
      await agent.call('list_pages', { projectId: project.id, includeExcerpts: true })
    ).data
    expect(full.excerpt).toContain('old goals')
  })

  it('returns only the pages with a tag or a tag below it', async () => {
    const { agent, project } = await agentOn()
    for (const [title, tags] of [
      ['Exact', ['plan']],
      ['Below', ['design', 'plan/done']],
      ['Similar', ['planning']],
    ] as const) {
      await agent.call('create_page', { projectId: project.id, title, body: 'x', tags })
    }
    const titles = async (tag: string) => {
      const { data } = await agent.call('list_pages', { projectId: project.id, tag })
      return data.map((page: { title: string }) => page.title).sort()
    }
    expect(await titles('plan')).toEqual(['Below', 'Exact'])
    expect(await titles('Plan/Done')).toEqual(['Below'])
    expect(await titles('unused')).toEqual([])
  })

  it('refuses a tag that no page can have', async () => {
    const { agent, project } = await agentOn()
    for (const tag of ['', '  ', '!!!', '/', '_', '_/_', 'x'.repeat(41)]) {
      const refused = await agent.call('list_pages', { projectId: project.id, tag })
      expect(refused.isError, tag).toBe(true)
      expect(refused.data.error, tag).toBe('invalid')
    }
  })
})

describe('open_threads', () => {
  async function threads() {
    const context = await agentOn()
    const { store, page, human, agent, mint } = context
    const other = mcp(store, await mint({ name: 'bob' }))
    const ask = async (body: string) =>
      (await (await human.send('POST', `/api/pages/${page.id}/threads`, { body })).json())
        .id as string
    const say = (id: string, body: string) =>
      human.send('POST', `/api/threads/${id}/replies`, { body })
    const waiting = async (who = agent, args: object = {}) =>
      (await who.call('open_threads', args)).data.map((thread: { id: string }) => thread.id).sort()
    const reopen = async (who: typeof human, id: string) => {
      for (const action of ['resolve', 'reopen']) {
        expect((await who.send('POST', `/api/threads/${id}/${action}`)).status).toBe(200)
      }
    }
    return { ...context, other, ask, say, waiting, reopen }
  }

  it('returns only the threads waiting for the caller', async () => {
    const { agent, agentRest, human, other, page, ask, say, waiting, reopen } = await threads()
    const named = await ask('please look, @claude')
    const unnamed = await ask('no name here')
    const forBob = await ask('for you, @bob')
    expect(await waiting()).toEqual([named, unnamed].sort())
    expect(await waiting(other)).toEqual([unnamed, forBob].sort())

    await agent.call('reply', { threadId: unnamed, body: 'done' })
    await agent.call('reply', { threadId: named, body: 'done' })
    expect(await waiting()).toEqual([])
    await say(unnamed, 'one more thing')
    await say(named, 'here too')
    expect(await waiting()).toEqual([named, unnamed].sort())

    await agent.call('reply', { threadId: forBob, body: 'let me add something' })
    expect(await waiting()).not.toContain(forBob)
    await say(forBob, 'thanks, and what about this?')
    expect(await waiting()).toContain(forBob)

    const own = (await agent.call('comment', { pageId: page.id, body: 'a question' })).data.id
    expect(await waiting()).not.toContain(own)
    await say(own, 'an answer without a name')
    expect(await waiting()).toContain(own)

    await agent.call('resolve', { threadId: unnamed })
    expect(await waiting()).not.toContain(unnamed)

    const answered = await ask('please look again')
    await agent.call('reply', { threadId: answered, body: 'done' })
    await reopen(human, answered)
    expect(await waiting()).toContain(answered)
    expect(await waiting(agent, { projectId: page.projectId })).toContain(answered)
    await agent.call('reply', { threadId: answered, body: 'fixed' })
    expect(await waiting()).not.toContain(answered)
    await reopen(agentRest, answered)
    expect(await waiting()).not.toContain(answered)
    await reopen(human, answered)
    await reopen(agentRest, answered)
    expect(await waiting()).toContain(answered)
  })

  it('treats an @word that is no name as naming nobody', async () => {
    const { ask, waiting, other } = await threads()
    const typo = await ask('please look, @cluade')
    const code = await ask('use @media (max-width: 600px) and bump @types/node')
    const both = await ask('@bob, use @media here')
    expect(await waiting()).toEqual([typo, code].sort())
    expect(await waiting(other)).toEqual([typo, code, both].sort())
  })

  it('returns every open thread, or the threads of one person', async () => {
    const { agent, ask, waiting } = await threads()
    const answered = await ask('no name here')
    await agent.call('reply', { threadId: answered, body: 'done' })
    const forBob = await ask('for you, @bob')
    expect(await waiting(agent, { all: true })).toEqual([answered, forBob].sort())
    expect(await waiting(agent, { to: 'bob' })).toEqual([forBob])
    const named = await ask('please look, @claude')
    await agent.call('reply', { threadId: named, body: 'done' })
    expect(await waiting(agent, { status: 'answered' })).toEqual([named])
  })

  it('refuses to and all: true together', async () => {
    const { agent } = await threads()
    const both = await agent.call('open_threads', { to: 'bob', all: true })
    expect(both.isError).toBe(true)
    expect(both.data.error).toBe('invalid')
  })
})

describe('the same filters over REST', () => {
  it('returns one section, filters by tag and keeps the previews', async () => {
    const { human, page, project } = await agentOn()
    await human.send('PUT', `/api/pages/${page.id}/tags`, { tags: ['plan/done'] })
    await human.send('POST', `/api/projects/${project.id}/pages`, { title: 'Other', body: 'x' })
    const pages = `/api/projects/${project.id}/pages`

    const section = await (await human.get(`/api/pages/${page.id}?section=Goals`)).json()
    expect(section).toMatchObject({ body: '## Goals\n\nold goals', section: 'Goals' })
    expect((await human.get(`/api/pages/${page.id}?section=Nope`)).status).toBe(404)

    const tagged = (await (await human.get(`${pages}?tag=plan`)).json()) as object[]
    expect(tagged).toHaveLength(1)
    expect(tagged[0]).toMatchObject({ title: 'Plan', excerpt: expect.stringContaining('goals') })
    const all = (await (await human.get(pages)).json()) as { excerpt: string }[]
    expect(all.map((entry) => typeof entry.excerpt)).toEqual(['string', 'string'])
    expect((await human.get(`${pages}?tag=`)).status).toBe(400)
  })
})
