/** The methods in the left menu. Only the built ones have a link; the rest are placeholders. */
export const METHODS: { n: number; name: string; href?: string }[] = [
  { n: 1, name: "Clash", href: "/mechanisms/clash" },
  { n: 2, name: "Self-Organization", href: "/mechanisms/self-organization" },
  { n: 3, name: "Split", href: "/mechanisms/split" },
  { n: 4, name: "Symbolic Transfer", href: "/mechanisms/symbolic-transfer" },
  { n: 5, name: "Negotiation", href: "/mechanisms/negotiation" },
  { n: 6, name: "Plus and Minus", href: "/mechanisms/plus-and-minus" },
  { n: 7, name: "Side by Side", href: "/mechanisms/side-by-side" },
  { n: 8, name: "Flip and combine", href: "/mechanisms/grid" },
  ...Array.from({ length: 2 }, (_, i) => ({ n: i + 9, name: "" })),
];
