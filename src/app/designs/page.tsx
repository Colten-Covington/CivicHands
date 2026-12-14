import { COMMUNITY } from "@/lib/community";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { designs } from "@/lib/designs";
import "./gallery.css";
export const metadata = {
  title: "Six directions for CivicHands",
  robots: { index: false, follow: false },
};
export default function Gallery() {
  return (
    <main className="gallery">
      <p className="eyebrow">CivicHands &nbsp; / &nbsp; {COMMUNITY}</p>
      <h1>Six ways to welcome neighbors.</h1>
      <p>
        Open a design to try the board. Use the numbered controls to switch
        layouts.
      </p>
      <div>
        {designs.map((item, i) => (
          <Link key={item.id} href={"/?design=" + item.id}>
            <div
              className="thumbnail"
              style={{ backgroundImage: "url(/designs/" + item.id + ".webp)" }}
            />
            <div className="gallery-label">
              <span>0{i + 1}</span>
              <h2>{item.name}</h2>
              {i === 0 && <strong>Live design</strong>}
              <ArrowUpRight />
            </div>
            <p>{item.note}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
