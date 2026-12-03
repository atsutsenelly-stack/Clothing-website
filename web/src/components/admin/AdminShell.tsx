"use client";

import {
  BarChart3, CreditCard, FolderTree, History, Mail, Megaphone, Package, ShoppingCart, Star, Tag, Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/context/auth";

export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: BarChart3 },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories & sizes", icon: FolderTree },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/coupons", label: "Coupons", icon: Tag },
  { href: "/admin/promotions", label: "Promotions", icon: Megaphone },
  { href: "/admin/reviews", label: "Reviews", icon: Star },
  { href: "/admin/newsletter", label: "Newsletter", icon: Mail },
  { href: "/admin/audit", label: "Audit log", icon: History },
] as const;

/**
 * Client-side guard for the admin area. This only hides the screens — the real protection
 * is on the API, where every /admin route requires an administrator.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/admin");
  }, [loading, user, router]);

  if (loading || !user) return <div className="container-page min-h-[60vh] py-12" aria-busy="true" />;
  if (user.role !== "admin") {
    return (
      <div className="container-page flex min-h-[50vh] flex-col items-center justify-center text-center">
        <h1 className="text-3xl font-semibold">Administrators only</h1>
        <p className="mt-2 text-ink-soft">Your account doesn&apos;t have access to the admin dashboard.</p>
        <Link href="/" className="btn-primary mt-6">Back to the shop</Link>
      </div>
    );
  }

  return (
    <div className="bg-ivory">
      <div className="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)] gap-6 px-4 py-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:px-6">
        <nav aria-label="Admin" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <p className="eyebrow mb-3 hidden lg:block">Admin</p>
          <ul className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:pb-0">
            {ADMIN_NAV.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="flex items-center gap-2 whitespace-nowrap px-3 py-2 text-sm hover:bg-stone/60">
                  <Icon className="size-4 text-muted" aria-hidden /> {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
