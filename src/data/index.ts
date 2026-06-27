// data/index.ts — single import surface for domain data + types.
// Screens import from '@/data'. Today it resolves to the local mock fixtures;
// when the backend lands, point the api/ layer at real endpoints and have
// screens call those instead — the types here stay the same.

export * from './types'
export * from './mock'
