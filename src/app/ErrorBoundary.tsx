import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ERROR_SCREEN_COPY, reloadPage } from './error-boundary';
import '../design/app.css';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error tertangkap ErrorBoundary', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div className="fz-app" data-theme="light">
        <div className="fz-loading" role="alert">
          <span className="fz-brand-mark">F</span>
          <h1 className="fz-display">{ERROR_SCREEN_COPY.title}</h1>
          <p>{ERROR_SCREEN_COPY.body}</p>
          <button className="fz-primary-button" type="button" onClick={() => reloadPage()}>
            {ERROR_SCREEN_COPY.action}
          </button>
        </div>
      </div>
    );
  }
}
