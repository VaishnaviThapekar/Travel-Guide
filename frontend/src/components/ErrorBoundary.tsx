import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    }

    private handleReset = () => {
        this.setState({ hasError: false, error: null });
        window.location.href = '/planner';
    };

    public render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-800">
                    <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-slate-100 text-center">
                        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto text-3xl mb-4">
                            ⚠️
                        </div>
                        <h2 className="text-2xl font-black tracking-tight text-slate-900">Something went wrong</h2>
                        <p className="mt-2 text-sm text-slate-500 leading-relaxed">
                            {this.state.error?.message || 'An unexpected error occurred while rendering this view.'}
                        </p>
                        <div className="mt-6 flex flex-col gap-2.5">
                            <button
                                onClick={this.handleReset}
                                className="w-full rounded-full bg-[#ef775b] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#dd6249] transition cursor-pointer"
                            >
                                Reload Trip Studio
                            </button>
                            <button
                                onClick={() => { window.location.href = '/'; }}
                                className="w-full rounded-full bg-slate-100 py-3 text-sm font-bold text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                            >
                                Return to Home
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
