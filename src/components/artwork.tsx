import { COMMUNITY } from "@/lib/community";
import {
  Heart,
  Leaf,
  MapPin,
  Sprout,
  Sun,
  Trees,
  Waves,
  HandHeart,
} from "lucide-react";

export function Blocks() {
  return (
    <div className="blocks">
      <div className="block-sun">
        <Sun strokeWidth={2.3} />
      </div>
      <div className="block-tree">
        <Sprout strokeWidth={2.1} />
      </div>
      <div className="block-hand">
        <HandHeart strokeWidth={1.8} />
      </div>
      <div className="block-wave">
        <Waves strokeWidth={2.2} />
      </div>
    </div>
  );
}

export function Atlas() {
  return (
    <div className="atlas-art">
      <svg
        viewBox="0 0 600 500"
        preserveAspectRatio="xMidYMid slice"
        className="streets"
      >
        <defs>
          <pattern
            id="lots"
            width="104"
            height="74"
            patternUnits="userSpaceOnUse"
          >
            <rect width="104" height="74" fill="#d3e8ff" />
            <path
              d="M0 0H104V74H0Z M0 37H104 M70 0V74"
              stroke="white"
              strokeWidth="5"
              fill="none"
            />
            <path
              d="M9 26V11H24M39 47V64H60M85 9V28M85 47V65"
              fill="none"
              stroke="#b8d4ff"
              strokeWidth="9"
            />
          </pattern>
        </defs>
        <g transform="rotate(-23 300 250)">
          <rect x="-130" y="-150" width="950" height="820" fill="url(#lots)" />
          <path d="M-60 76H204V212H-60zM322 380H509V536H322z" fill="#86d897" />
          <path
            d="M-40 116Q140 213 240 86M297 487l180-130"
            fill="none"
            stroke="#fffde4"
            strokeWidth="6"
          />
          <path
            d="M-95 223H771M208-60V690M415-90V651"
            fill="none"
            stroke="#fff"
            strokeWidth="19"
          />
          <path
            d="M-132 451Q69 310 199 330T461 273T820 241"
            stroke="#fff"
            fill="none"
            strokeWidth="32"
          />
          <path
            d="M-132 451Q69 310 199 330T461 273T820 241"
            stroke="#ffcc4b"
            fill="none"
            strokeWidth="16"
          />
          <path
            d="M410-180C295 42 587 81 541 265S686 535 460 669H840V-180"
            fill="#77c6ff"
            stroke="#f9ffff"
            strokeWidth="12"
          />
        </g>
        <path
          d="M127 331 C266 242 98 181 316 165S459 216 438 300"
          stroke="#273cf0"
          strokeWidth="5"
          strokeDasharray="5 12"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <i>
        <Trees />
      </i>
      <i>
        <Heart fill="currentColor" />
      </i>
      <i>
        <Leaf />
      </i>
      <span>
        <MapPin size={18} />
        {COMMUNITY}
      </span>
    </div>
  );
}
