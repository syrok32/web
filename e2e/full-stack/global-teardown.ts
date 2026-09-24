import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export default async function removeFullStackStorageState(): Promise<void> {
  const storageState = process.env.FULL_STACK_STORAGE_STATE ?? join(tmpdir(), 'smip-full-stack-owner.json')
  await rm(storageState, { force: true })
}
