import { COMMUNITY } from "@/lib/community";
import Link from "next/link";
import { designs } from "@/lib/designs";
import "./designs.css";
import { Building2, HeartHandshake, ShieldCheck, Sprout } from "lucide-react";
import { MapWorkspace } from "@/components/map-workspace";
import { SiteHeader } from "@/components/site-header";
import { databaseConfigured, getViewer, type Viewer } from "@/lib/auth";
import { demoNeeds } from "@/lib/demo-needs";
import { privateIntakeEnabled } from "@/lib/launch";
import type { MapNeed } from "@/lib/needs";
import { loadMapNeeds } from "@/lib/queries";

export const dynamic = "force-dynamic";

async function getNeeds(
  viewer: Viewer | null,
): Promise<{ needs: MapNeed[]; demo: boolean; unavailable?: boolean }> {
  if (!databaseConfigured())
    return {
      needs: demoNeeds.filter((need) => need.kind !== "neighbor_help"),
      demo: true,
    };
  try {
    return { needs: await loadMapNeeds(viewer), demo: false };
  } catch {
    return { needs: [], demo: false, unavailable: true };
  }
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ design?: string }>;
}) {
  const { design: choice } = await searchParams;
  const design = designs.find((item) => item.id === choice) ?? designs[0];
  const viewer = await getViewer();
  const { needs, demo, unavailable } = await getNeeds(viewer);
  return (
    <main id="top" className={"home " + design.id}>
      <nav className="switcher" aria-label="Compare designs">
        <Link href="/designs">All designs</Link>
        {designs.map((item, i) => (
          <Link
            key={item.id}
            href={"/?design=" + item.id}
            aria-label={item.name}
            title={item.name}
            aria-current={design.id === item.id ? "page" : undefined}
          >
            {i + 1}
          </Link>
        ))}
      </nav>
      <SiteHeader />
      {unavailable ? (
        <section id="explore" className="explore">
          <h1 className="page-title">Community board</h1>
          <div className="notice" role="alert">
            We couldn’t load the community board. Reporting is paused.{" "}
            <form method="get" action="/#explore">
              <button className="text-link">Try again</button>
            </form>
          </div>
        </section>
      ) : (
        <MapWorkspace
          design={design}
          initialNeeds={needs}
          signedIn={Boolean(viewer)}
          demo={demo}
          privateEnabled={privateIntakeEnabled()}
        />
      )}
      <section className="guide" id="principles" aria-labelledby="guide-title">
        <h2 id="guide-title">How it works</h2>
        <div>
          <article>
            <ShieldCheck />
            <h3>Report a public issue</h3>
            <p>
              Describe the spot with a nearby landmark. A pin is optional. Leave
              out home addresses and personal details. A moderator reviews each
              report.
            </p>
          </article>
          <article>
            <Sprout />
            <h3>Claim a cleanup</h3>
            <p>
              Sign in to claim an open cleanup in a public space. Release it if
              your plans change, or mark it complete when you finish.
            </p>
          </article>
          <article>
            <Building2 />
            <h3>Leave hazards to crews</h3>
            <p>
              CivicHands is an independent community board. City issues cannot
              be claimed. Contact the city directly for service. For
              emergencies, call <a href="tel:911">911</a>.
            </p>
          </article>
        </div>
      </section>
      <footer>
        <a className="brand" href="#top">
          <span className="brand-mark">
            <HeartHandshake size={23} />
          </span>
          CivicHands
        </a>
        <p>{COMMUNITY} community pilot · Private requests are paused.</p>
        <p className="footer-note">
          <Link href="/transparency">Public audit log</Link> ·{" "}
          <a
            href="https://github.com/Colten-Covington/CivicHands/issues"
            target="_blank"
            rel="noreferrer"
          >
            Website feedback
          </a>
        </p>
      </footer>
    </main>
  );
}
