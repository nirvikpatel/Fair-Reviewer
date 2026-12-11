import { ArrowRight } from "lucide-react";
import { GithubIcon } from "./GithubIcon";
import { Logo } from "./Logo";
import { LinkButton } from "./ui";
import { LINKS } from "../content/facts";

export function SiteHeader({ active }: { active?: "judges" }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="container-page flex h-14 items-center gap-6">
        <Logo tagline="inline" />
        <nav className="hidden items-center gap-5 text-sm text-muted-foreground lg:flex" aria-label="Site">
          <a href="/#ring" className="hover:text-foreground">The ring</a>
          <a href="/#results" className="hover:text-foreground">Results</a>
          <a href="/#why" className="hover:text-foreground">Why a graph</a>
          <a href="/#relate" className="hover:text-foreground">Built on Relate</a>
          <a href="/judges" className={active === "judges" ? "text-foreground" : "hover:text-foreground"}>For judges</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={LINKS.repo} target="_blank" rel="noreferrer" className="hidden rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex" aria-label="Source on GitHub">
            <GithubIcon size={18} />
          </a>
          <LinkButton href="/app" variant="primary" size="sm">
            Open the demo <ArrowRight size={14} />
          </LinkButton>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="container-page flex flex-col gap-6 py-10 text-sm text-muted-foreground md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <Logo tagline="stacked" />
          <p className="mt-3 leading-relaxed">
            Conflict and collusion checks for academic peer review: conferences, journals and grant panels. Built for the Relate by Neo4j Hackathon. Publication data from
            OpenAlex (CC0). In the demo, the conference, bids, scores and the ring are simulated.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-12 gap-y-6 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground">Product</div>
            <a href="/app" className="hover:text-foreground">Demo</a>
            <a href="/app/setup" className="hover:text-foreground">Your committee</a>
            <a href="/app/query" className="hover:text-foreground">Cypher console</a>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground">For judges</div>
            <a href="/judges" className="hover:text-foreground">The brief</a>
            <a href={LINKS.repo} target="_blank" rel="noreferrer" className="hover:text-foreground">Source code</a>
            <a href="/judges#why" className="hover:text-foreground">How we tested the AI</a>
            <a href="/judges#verify" className="hover:text-foreground">Reproduce the numbers</a>
          </div>
          <div className="flex flex-col gap-2">
            <div className="font-medium text-foreground">Data and privacy</div>
            <a href="/judges#data" className="hover:text-foreground">Where data lives</a>
            <a href={LINKS.openalex} target="_blank" rel="noreferrer" className="hover:text-foreground">OpenAlex (CC0)</a>
            <a href={LINKS.relate} target="_blank" rel="noreferrer" className="hover:text-foreground">Relate</a>
            <a href={LINKS.hackathon} target="_blank" rel="noreferrer" className="hover:text-foreground">Hackathon</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
