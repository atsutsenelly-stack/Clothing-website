import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";

import { StaticPage } from "@/components/content/StaticPage";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Contact us", description: "Get in touch with NellyShop by phone, WhatsApp or email." };

export default function ContactPage() {
  const items = [
    { icon: Phone, label: "Call us", value: site.phone, href: site.phoneHref },
    { icon: MessageCircle, label: "WhatsApp", value: site.phone, href: site.whatsappHref },
    { icon: Mail, label: "Email", value: site.email, href: `mailto:${site.email}` },
    { icon: MapPin, label: "Location", value: site.location },
  ];
  return (
    <StaticPage eyebrow="We're here to help" title="Contact us" intro="Questions about an order, sizing or delivery? Reach us on any of the channels below.">
      <ul className="not-prose grid gap-4 sm:grid-cols-2">
        {items.map(({ icon: Icon, label, value, href }) => (
          <li key={label} className="border border-stone bg-white p-6">
            <Icon className="size-5 text-terracotta" aria-hidden />
            <p className="mt-3 text-sm font-semibold">{label}</p>
            {href ? (
              <a href={href} className="mt-1 block break-all text-ink-soft underline-offset-4 hover:underline" {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {value}
              </a>
            ) : (
              <p className="mt-1 text-ink-soft">{value}</p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-8">When asking about an order, please include your order number so we can help you faster.</p>
    </StaticPage>
  );
}
