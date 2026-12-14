import Link from "next/link";
import { COMMUNITY } from "@/lib/community";
import {
  ArrowDown,
  HeartHandshake,
  MapPin,
  Plus,
  ShieldCheck,
} from "lucide-react";

function CommunitySeal() {
  return (
    <svg className="seal" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path
          id="seal-ring"
          d="M60,60m-42,0a42,42 0 1,1 84,0a42,42 0 1,1 -84,0"
        />
      </defs>
      <circle cx="60" cy="60" r="59" fill="#ffcf56" />
      <circle
        cx="60"
        cy="60"
        r="35"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <text fontSize="10.8" fontWeight="900" letterSpacing="1.25">
        <textPath href="#seal-ring" textLength="262">
          NEIGHBORS HELPING NEIGHBORS ✦ {COMMUNITY.toUpperCase()} ✦{" "}
        </textPath>
      </text>
      <HeartHandshake x="36" y="36" width="48" height="48" strokeWidth={1.8} />
    </svg>
  );
}

export function Welcome({
  onReport,
  demo,
}: {
  onReport: () => void;
  demo: boolean;
}) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <p className="place">
          <MapPin size={16} strokeWidth={2.5} /> {COMMUNITY}, Texas
        </p>
        <h1 id="welcome-title">
          A city is its
          <br />
          <em>neighbors.</em>
        </h1>
        <p className="intro">
          Spot a park that needs a cleanup or a sidewalk that needs repair?
          Share it here, or lend a hand with a cleanup nearby.
        </p>
        <div className="welcome-links">
          <button className="start" onClick={onReport}>
            <Plus size={20} strokeWidth={2.5} /> Report a need
          </button>
          <a href="#explore">
            Browse the board <ArrowDown size={17} />
          </a>
        </div>
        <p className="review">
          <ShieldCheck size={17} />
          {demo
            ? "Sample board · submissions unavailable"
            : "Every report is reviewed before it appears."}
        </p>
        {!demo && <Link className="volunteer-link" href="/volunteer">
          <HeartHandshake size={20}/> Become a trusted helper
        </Link>}
      </div>
      <div className="welcome-art" aria-hidden="true">
        <div className="garden" />
        <CommunitySeal />
      </div>
    </section>
  );
}
