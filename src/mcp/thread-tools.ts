import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { StoreError } from '../core/errors'
import { threadInput } from '../shared/requests'
import { threadStatusSchema } from '../shared/threads'
import type { Workspace } from '../workspace'
import { respond } from './respond'

export function registerThreadTools(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'read_threads',
    {
      title: 'Read threads',
      description: 'List every comment thread on a page, including resolved ones.',
      inputSchema: { pageId: z.string() },
    },
    ({ pageId }) => respond(() => workspace.listPageThreads(pageId)),
  )

  server.registerTool(
    'open_threads',
    {
      title: 'Open threads',
      description:
        'List the open comment threads waiting for you: someone else wrote the last message or ' +
        'reopened the thread after your last message, and the thread names you, names nobody, or ' +
        'you have written in it. Pass all: true for every ' +
        'open thread, or to: "<name>" for the threads that name that person. Pass status for answered or ' +
        'resolved threads, and projectId for one project.',
      inputSchema: {
        to: z.string().optional(),
        all: z.boolean().optional(),
        projectId: z.string().optional(),
        status: threadStatusSchema.optional(),
      },
    },
    ({ to, all, projectId, status = 'open' }) =>
      respond(() => {
        if (to && all) throw new StoreError('invalid', 'Pass either to or all: true, not both')
        return to || all || status !== 'open'
          ? workspace.listThreads({ to, projectId, status })
          : workspace.threadsWaitingForMe(projectId)
      }),
  )

  server.registerTool(
    'reply',
    {
      title: 'Reply',
      description:
        'Reply to a comment thread. A reply from an addressed agent marks the thread answered.',
      inputSchema: { threadId: z.string(), body: z.string().min(1) },
    },
    ({ threadId, body }) => respond(() => workspace.reply(threadId, body)),
  )

  server.registerTool(
    'resolve',
    {
      title: 'Resolve thread',
      description: 'Mark a comment thread resolved.',
      inputSchema: { threadId: z.string() },
    },
    ({ threadId }) => respond(() => workspace.resolve(threadId)),
  )

  server.registerTool(
    'comment',
    {
      title: 'Comment',
      description:
        'Start a comment thread. With anchorText (text that appears in the page) the thread is ' +
        'attached to that text; without it, it is a page-level comment. Write @name in the body, or ' +
        'pass to, to address someone.',
      inputSchema: { pageId: z.string(), ...threadInput.shape },
    },
    ({ pageId, body, anchorText, context, to }) =>
      respond(() =>
        workspace.createThread(pageId, body, {
          ...(anchorText === undefined ? {} : { anchorText }),
          ...(context === undefined ? {} : { context }),
          ...(to === undefined ? {} : { to }),
        }),
      ),
  )
}
