// ErrorBoundary.tsx — catches render-time crashes and shows a friendly fallback
// instead of a blank white screen, so a single broken screen never kills the app.

import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('SMIP render crash:', error, info.componentStack)
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="dk">
          <div className="missing">
            <div className="t">Что-то пошло не так</div>
            <div style={{ color: 'var(--ink-3)', maxWidth: '46ch' }}>{this.state.error.message}</div>
            <button className="btn primary" onClick={() => window.location.reload()}>
              Перезагрузить
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
