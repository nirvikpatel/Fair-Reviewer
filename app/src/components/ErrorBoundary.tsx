import { Component, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { isChunkError, reloadForNewVersion } from "../lib/recover";
import { buttonClass, Spinner } from "./ui";

interface State {
  error: unknown;
  reloading: boolean;
}

/**
 * Catches a page that fails to load or render, so the visitor never sees a blank
 * screen. A tab older than the current deploy reloads itself to the new version.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; compact?: boolean }, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (isChunkError(error)) this.setState({ reloading: reloadForNewVersion() });
  }

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    const update = isChunkError(error);
    return (
      <div className={this.props.compact ? "py-16" : "flex min-h-screen items-center justify-center px-6"}>
        <div className="mx-auto max-w-sm text-center">
          {update && reloading ? (
            <>
              <Spinner className="mx-auto" />
              <p className="mt-4 text-[15px] font-medium">Loading the latest version</p>
              <p className="mt-1 text-sm text-muted-foreground">Fair Reviewer was updated while this page was open.</p>
            </>
          ) : (
            <>
              <p className="text-[15px] font-medium">{update ? "This page could not load" : "Something went wrong"}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {update ? "The site was just updated, or the connection dropped. Reloading usually fixes it." : "Reloading the page usually fixes it."}
              </p>
            </>
          )}
          <div className="mt-5 flex justify-center gap-2">
            <button className={buttonClass("primary", "md")} onClick={() => window.location.reload()}>
              <RotateCcw size={14} /> Reload now
            </button>
            <a className={buttonClass("outline", "md")} href="/">Home page</a>
          </div>
        </div>
      </div>
    );
  }
}
