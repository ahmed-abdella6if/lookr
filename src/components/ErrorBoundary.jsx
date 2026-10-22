import { Component } from 'react'
import { t } from '../i18n/core.js'

// Shows a readable message instead of a blank page if a screen crashes.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  // Clear the error when the user navigates somewhere else
  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  componentDidCatch(error, info) {
    console.error('LOOKR screen crashed:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 bg-bone px-5 text-center">
        <p className="eyebrow text-clay">{t('error.eyebrow')}</p>
        <h1 className="display text-5xl">{t('error.title')}</h1>
        <p className="max-w-md break-words font-mono text-xs text-ash">{String(this.state.error?.message ?? this.state.error)}</p>
        <div className="flex gap-2">
          <button onClick={() => window.location.reload()} className="btn-dark">{t('error.reload')}</button>
          <a href="/" className="btn-outline">{t('error.home')}</a>
        </div>
      </div>
    )
  }
}
