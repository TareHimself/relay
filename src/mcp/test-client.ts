import { createApp } from '../http/app'
import { adminClient, json, tempStore } from '../test-support'

export function mcp(store: Awaited<ReturnType<typeof tempStore>>, token?: string) {
  const app = createApp(store)
  let id = 0
  const post = (body: unknown) =>
    app.request('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  const rpc = async (method: string, params: unknown = {}) =>
    json(await post({ jsonrpc: '2.0', id: ++id, method, params }))
  const call = async (name: string, args: unknown = {}) => {
    const reply = await rpc('tools/call', { name, arguments: args })
    const result = reply.result
    return { isError: result.isError === true, data: JSON.parse(result.content[0].text) }
  }
  return { post, rpc, call }
}

export async function setup() {
  const store = await tempStore()
  const admin = await adminClient(store)
  const project = await json(await admin.send('POST', '/api/projects', { name: 'Alpha' }))
  const page = await json(
    await admin.send('POST', `/api/projects/${project.id}/pages`, {
      title: 'Plan',
      body: '## Goals\n\nold goals\n\n## Risks\n\nold risks\n',
    }),
  )
  const mint = async (input: Record<string, unknown>) =>
    (await json(await admin.send('POST', '/api/tokens', input))).token as string
  return { store, project, page, mint }
}
