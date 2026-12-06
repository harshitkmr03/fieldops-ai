import { Component } from 'react'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('FieldOps ErrorBoundary caught an error:', error, errorInfo)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-ops-canvas px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-ops-border bg-ops-surface p-6 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Something went wrong</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            We hit an unexpected glitch rendering this screen. Your saved repairs and warranty records are safe.
          </p>
          {this.state.errorMessage && (
            <p className="mt-3 rounded-xl border border-ops-border bg-ops-canvas px-3 py-2 font-mono text-xs text-slate-600">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-ops-cyan to-ops-indigo px-4 py-2 text-xs font-bold text-white shadow-ops-glow"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' })
                window.location.href = '/'
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-ops-border bg-ops-canvas px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-ops-elevated"
            >
              <Home className="h-3.5 w-3.5" />
              Go Home
            </button>
          </div>
        </div>
      </div>
    )
  }
}
