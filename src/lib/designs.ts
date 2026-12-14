export const designs = [
  {
    id: "porch",
    name: "Front Porch",
    note: "A warm welcome with a photo and two clear actions.",
    first: "A city is its",
    second: "neighbors.",
  },
  {
    id: "daylight",
    name: "Daylight",
    note: "An illustrated neighborhood with a wide horizon.",
    first: "Our city,",
    second: "our hands.",
  },
  {
    id: "atlas",
    name: "Block by Block",
    note: "A bold blue map with a direct invitation to report.",
    first: "Small fixes.",
    second: "Big difference.",
  },
  {
    id: "paper",
    name: "Local Paper",
    note: "A neighborhood gazette with a lead story and field guide.",
    first: "What needs a",
    second: "hand today?",
  },
  {
    id: "patch",
    name: "Patchwork",
    note: "Playful graphics and high-contrast controls.",
    first: "Pitch in.",
    second: "Look out.",
  },
  {
    id: "harbor",
    name: "Afterglow",
    note: "A coastal panorama with large type for a big screen.",
    first: "This is home.",
    second: "Let’s care for it.",
  },
] as const;
export type Design = (typeof designs)[number];
