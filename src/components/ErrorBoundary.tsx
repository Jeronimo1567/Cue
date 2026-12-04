import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  /** What to show instead of the crashed part. Receives a retry callback. */
  fallback: (retry: () => void, error: Error) => ReactNode
  children: ReactNode
}

/** Keeps an error in one part of the screen from blanking the whole app. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Cue error', error, info.componentStack)
  }

  render() {
    if (this.state.error) return this.props.fallback(() => this.setState({ error: null }), this.state.error)
    return this.props.children
  }
}
