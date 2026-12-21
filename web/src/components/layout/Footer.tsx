import { Mail, MapPin, Phone } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";

import { NewsletterForm } from "@/components/home/NewsletterForm";
import { site, type NavLink } from "@/lib/site";
import { StockedLinks } from "@/lib/stocked";

const columns: { title: string; links: NavLink[] }[] = [
  {
    title: "Shop",
    links: [
      { name: "Women", href: "/shop/women" },
      { name: "Men", href: "/shop/men" },
      { name: "Kids", href: "/shop/kids" },
      { name: "Accessories", href: "/shop/accessories", onlyWhenStocked: "accessories" },
      { name: "African Prints", href: "/shop/women-african-prints" },
      { name: "New In", href: "/shop?sort=newest" },
    ],
  },
  {
    title: "Help",
    links: [
      { name: "Contact us", href: "/contact" },
      { name: "FAQ", href: "/faq" },
      { name: "Shipping & delivery", href: "/shipping" },
      { name: "Returns & refunds", href: "/returns" },
      { name: "My account", href: "/account" },
    ],
  },
  {
    title: "Nellora",
    links: [
      { name: "About us", href: "/about" },
      { name: "Privacy policy", href: "/privacy" },
      { name: "Terms & conditions", href: "/terms" },
    ],
  },
];

const socials = [
  { name: "Instagram", href: site.social.instagram },
  { name: "Facebook", href: site.social.facebook },
  { name: "TikTok", href: site.social.tiktok },
].filter((s) => s.href);

export function Footer() {
  return (
    <footer className="mt-24 bg-ink text-stone">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-[1.4fr_2fr]">
        <div>
          <p className="font-display text-3xl font-semibold text-ivory">
            Nell<span className="text-gold">ora</span>
          </p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-stone/80">{site.tagline}</p>
          <div className="mt-8 max-w-md">
            <p className="mb-3 text-sm font-semibold text-ivory">Join our newsletter</p>
            <NewsletterForm tone="dark" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {columns.map((col) => (
            <div key={col.title}>
              <p className="mb-4 text-sm font-semibold text-ivory">{col.title}</p>
              <ul className="space-y-2.5 text-sm">
                {col.links.map((l) =>
                  l.onlyWhenStocked ? (
                    <StockedLinks key={l.href} links={[l]} className="text-stone/80 transition-colors hover:text-gold" />
                  ) : (
                    <li key={l.href + l.name}>
                      <Link href={l.href} className="text-stone/80 transition-colors hover:text-gold">
                        {l.name}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
          <div>
            <p className="mb-4 text-sm font-semibold text-ivory">Get in touch</p>
            <ul className="space-y-2.5 text-sm text-stone/80">
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a href={site.phoneHref} className="hover:text-gold">
                  {site.phone}
                </a>
              </li>
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a href={`mailto:${site.email}`} className="break-all hover:text-gold">
                  {site.email}
                </a>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                {site.location}
              </li>
            </ul>
            {socials.length > 0 && (
              <ul className="mt-4 flex gap-4 text-sm">
                {socials.map((s) => (
                  <li key={s.name}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer" className="hover:text-gold">
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-6 text-xs text-stone/60 sm:flex-row">
          <p>© <CopyrightYear /> Nellora. All rights reserved.</p>
          <p>Prices in Ghana cedis (GH₵) · Secure payments by Paystack</p>
        </div>
      </div>
    </footer>
  );
}

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
