import { COMMUNITY } from "@/lib/community";
import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./globals.css";
import "./home.css";

export const metadata: Metadata = {
  title: `CivicHands — ${COMMUNITY} community board`,
  description: `Report public cleanups and city issues in ${COMMUNITY}, Texas. Claim safe volunteer tasks and follow community updates.`,
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{process.env.CIVIC_SYNTHETIC === "1" && <div role="region" aria-label="Test environment" className="pilot-banner">Private test environment · Use fictional details only. Data resets on restart.</div>}{children}</body></html>}
