/** The methods in the left menu. Only the built ones have a link; the rest are placeholders. */
export const METHODS: { n: number; name: string; href?: string }[] = [
  { n: 1, name: "Clash", href: "/mechanisms/clash" },
  { n: 2, name: "Self-Organization", href: "/mechanisms/self-organization" },
  ...Array.from({ length: 8 }, (_, i) => ({ n: i + 3, name: "" })),
];
