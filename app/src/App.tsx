import { lazy, Suspense, useEffect, useState } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { useRoute } from "./lib/router";
import { Spinner, buttonClass } from "./components/ui";
import { ErrorBoundary } from "./components/ErrorBoundary";

import Landing from "./pages/Landing";
import Judges from "./pages/Judges";

// The landing and judges pages are small and come with the first download, so they show at once.
// The dashboard (graph engine, charts, Cypher editor) loads only when it is opened.
const Dashboard = lazy(() => import("./dashboard/Shell"));

/** Shown while the dashboard's code downloads. After a few seconds it says so and offers a reload. */
function Fallback() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <Spinner />
      <p className="text-sm text-muted-foreground">Loading Fair Reviewer</p>
      {slow && (
        <div className="mt-2 max-w-xs text-sm text-muted-foreground">
          <p>This is taking longer than usual. A slow connection, or a page opened before the latest update, can cause it.</p>
          <button className={buttonClass("outline", "sm", "mt-3")} onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}
    </div>
  );
}

const TITLES: Record<string, string> = {
  landing: "Fair Reviewer: conflict checks for academic peer review",
  judges: "For judges · Fair Reviewer",
  app: "Dashboard · Fair Reviewer",
};

export default function App() {
  const route = useRoute();
  useEffect(() => {
    document.title = TITLES[route.area];
  }, [route.area]);
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation} strict>
        <ErrorBoundary key={route.area}>
          <Suspense fallback={<Fallback />}>
            {route.area === "landing" && <Landing />}
            {route.area === "judges" && <Judges />}
            {route.area === "app" && <Dashboard page={route.page} arg={route.arg} query={route.query} />}
          </Suspense>
        </ErrorBoundary>
      </LazyMotion>
    </MotionConfig>
  );
}
