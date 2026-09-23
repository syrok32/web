import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

type AuthMessage = { type?: string }

const channels = new Map<string, Set<MockBroadcastChannel>>()

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent<AuthMessage>) => void) | null = null

  constructor(private readonly name: string) {
    const subscribers = channels.get(name) ?? new Set<MockBroadcastChannel>()
    subscribers.add(this)
    channels.set(name, subscribers)
  }

  postMessage(data: AuthMessage) {
    for (const subscriber of channels.get(this.name) ?? []) {
      if (subscriber !== this) subscriber.onmessage?.({ data } as MessageEvent<AuthMessage>)
    }
  }

  close() {
    channels.get(this.name)?.delete(this)
  }
}

Object.defineProperty(window, 'BroadcastChannel', {
  configurable: true,
  value: MockBroadcastChannel,
})
vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)

const values = new Map<string, string>()
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, String(value)),
  },
})

afterEach(() => {
  cleanup()
  channels.clear()
  vi.useRealTimers()
})
