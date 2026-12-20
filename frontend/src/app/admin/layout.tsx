import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminProvider } from "@/features/admin/AdminProvider";

export const metadata: Metadata = {
  title: { default: "Admin demo", template: "%s · Admin demo · GlowNomi prototype" },
  robots: { index: false, follow: false },
};

// Every admin page shares one in-memory demo state, separate from the customer app's saved data.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminProvider>{children}</AdminProvider>;
}
