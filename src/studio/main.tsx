/**
 * [INPUT]: depends on ReactDOM, Component from react, App from ./App, logoMark from ../assets/logo.png, and Tailwind stylesheet from ../styles/app.css
 * [OUTPUT]: mounts the Joka poster studio application into #root wrapped in a fallback error boundary
 * [POS]: React mount entrypoint for index.html with graceful crash recovery
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/app.css';
import logoMark from '../assets/logo.png';
import App from './App';

interface ErrorBoundaryState {
  error: Error | null;
}

class StudioErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-full flex-col items-center justify-center gap-3 bg-[#F5F4FA] p-6 text-center text-[#181426]">
          <img src={logoMark} alt="Joka" className="h-12 w-12 object-contain" />
          <p className="text-[15px] font-bold">工作室渲染遇到了一点问题</p>
          <p className="max-w-md text-[12px] text-[#57506E]">
            {this.state.error.message || '未知运行时错误'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="joka-btn-primary rounded-xl px-4 py-1.5 text-[12px] font-semibold text-white"
          >
            重新加载
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StudioErrorBoundary>
      <App />
    </StudioErrorBoundary>
  </StrictMode>,
);
