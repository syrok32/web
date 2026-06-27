// useStore.ts — subscribe a component to the reactive data store.
// Pass a selector that returns a STABLE snapshot (e.g. store.getCreators());
// do filtering/derivation in the component (useMemo) to avoid render loops.

import { useSyncExternalStore } from 'react'
import { store } from '@/data/store'

export function useStore<T>(selector: () => T): T {
  return useSyncExternalStore(store.subscribe, selector, selector)
}
