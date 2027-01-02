import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { StoreError } from '../core/errors'

function result(value: unknown, isError = false): CallToolResult {
  const content = [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }]
  return isError ? { content, isError: true } : { content }
}

export async function respond(work: () => unknown): Promise<CallToolResult> {
  try {
    return result(await work())
  } catch (error) {
    if (error instanceof StoreError) {
      return result({ error: error.code, message: error.message, details: error.details }, true)
    }
    console.error(error)
    return result({ error: 'internal', message: 'Internal server error' }, true)
  }
}
