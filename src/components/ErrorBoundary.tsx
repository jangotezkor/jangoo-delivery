import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-50 dark:bg-slate-950 text-gray-900 dark:text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4 shadow-sm">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black mb-2">Kichik texnik uzilish yuz berdi</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400 max-w-sm mb-6 leading-relaxed">
            Ilova xavfsiz holatda saqlandi. Ma'lumotlarni qayta yuklash uchun quyidagi tugmani bosing.
          </p>
          <button
            onClick={this.handleReload}
            className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md active:scale-95 flex items-center space-x-2 transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Ilovani qayta yuklash</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
