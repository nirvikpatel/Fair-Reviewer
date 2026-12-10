import { lazy, Suspense, useEffect } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { useRoute } from "./lib/router";
import { Spinner } from "./components/ui";

const Landing = lazy(() => import("./pages/Landing"));
const Judges = lazy(() => import("./pages/Judges"));
const Dashboard = lazy(() => import("./dashboard/Shell"));

function Fallback() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Spinner />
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
        <Suspense fallback={<Fallback />}>
          {route.area === "landing" && <Landing />}
          {route.area === "judges" && <Judges />}
          {route.area === "app" && <Dashboard page={route.page} arg={route.arg} query={route.query} />}
        </Suspense>
      </LazyMotion>
    </MotionConfig>
  );
}
