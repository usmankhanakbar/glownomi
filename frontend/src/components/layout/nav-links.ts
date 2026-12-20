export type NavLink = {
  href: string;
  label: string;
  description?: string;
  icon?: string;
};

export const toolsLinks: readonly NavLink[] = [
  { href: "/routine", label: "My Routine", description: "Build your daily ritual", icon: "☼" },
  { href: "/compare", label: "Compare Products", description: "See products side by side", icon: "⇄" },
  { href: "/shelves", label: "Shelves", description: "Your saved collections", icon: "♡" },
];

export const accountLinks: readonly NavLink[] = [
  { href: "/sign-in", label: "Sign in" },
  { href: "/sign-up", label: "Sign up" },
  { href: "/account", label: "My account" },
  { href: "/premium", label: "Premium" },
];
