import { BadgeCheck, Globe2, Shirt, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { NewsletterForm } from "@/components/home/NewsletterForm";
import { ProductRow, PromotionBanners, RowSkeleton, Testimonials } from "@/components/home/Sections";
import { departments } from "@/lib/site";

// Values carried over from the original NellyShop "What We Offer" section.
const values = [
  { icon: Shirt, title: "Trendy fashion", text: "Stylish outfits for women, men and kids, selected to match the latest trends." },
  { icon: Wallet, title: "Affordable prices", text: "Quality clothing at prices that fit every budget." },
  { icon: Globe2, title: "African prints", text: "Beautiful Ankara and traditional prints for every occasion." },
  { icon: BadgeCheck, title: "Quality products", text: "Every piece chosen for durability, comfort and style." },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="overflow-hidden bg-sand">
        <div className="container-page grid items-center gap-10 py-12 md:grid-cols-2 md:py-20">
          <div className="animate-fade-up">
            <p className="eyebrow mb-4">Welcome to NellyShop</p>
            <h1 className="text-5xl font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
              Fashion that fits
              <br />
              <em className="font-medium text-terracotta">your</em> style.
            </h1>
            <p className="mt-6 max-w-md text-base leading-7 text-ink-soft">
              Elegant dresses, sharp suits, everyday basics and beautiful African prints for women, men and kids,
              at prices that make sense.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop/women" className="btn-primary">
                Shop Women
              </Link>
              <Link href="/shop/men" className="btn-outline">
                Shop Men
              </Link>
              <Link href="/shop/kids" className="btn-outline">
                Shop Kids
              </Link>
            </div>
          </div>
          <div className="relative grid grid-cols-5 gap-3 sm:gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hero-women.webp"
              alt="Woman wearing a red NellyShop dress"
              className="col-span-3 aspect-[4/5] w-full object-cover shadow-sm"
              fetchPriority="high"
            />
            <div className="col-span-2 flex flex-col gap-3 pt-10 sm:gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/hero-african.webp" alt="Ankara print dress" className="aspect-[3/4] w-full object-cover" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/hero-men.webp" alt="Man in a black traditional outfit" className="aspect-[3/4] w-full object-cover" />
            </div>
          </div>
        </div>
      </section>

      {/* Departments */}
      <section className="container-page py-14" aria-labelledby="shop-by">
        <h2 id="shop-by" className="mb-8 text-3xl font-semibold sm:text-4xl">
          Shop by department
        </h2>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[...departments, { slug: "women-african-prints", name: "African Prints", image: "/images/tile-african.webp" }].map((d) => (
            <li key={d.slug}>
              <Link href={`/shop/${d.slug}`} className="group relative block aspect-[3/4] overflow-hidden bg-stone">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={d.image}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
                <span className="absolute bottom-4 left-4 font-display text-2xl font-semibold text-ivory sm:text-3xl">{d.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Suspense fallback={<RowSkeleton />}>
        <ProductRow eyebrow="Just in" title="New arrivals" href="/shop?sort=newest" filters={{ sort: "newest" }} limit={8} />
      </Suspense>

      <Suspense fallback={null}>
        <PromotionBanners />
      </Suspense>

      {/* Featured / bestsellers: only shown once products are flagged by an admin */}
      <Suspense fallback={null}>
        <ProductRow eyebrow="Customer favourites" title="Best sellers" href="/shop?sort=popular" filters={{ bestseller: true }} />
      </Suspense>
      <Suspense fallback={null}>
        <ProductRow eyebrow="Editor's picks" title="Featured" href="/shop" filters={{ featured: true }} />
      </Suspense>

      {/* African print collection */}
      <section className="bg-forest text-ivory">
        <div className="container-page grid items-center gap-10 py-16 md:grid-cols-[2fr_3fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/banner-kente.webp" alt="Kente print dress" loading="lazy" className="mx-auto max-h-[520px] w-auto object-contain" />
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold">The African Print Collection</p>
            <h2 className="text-4xl font-semibold sm:text-5xl">Celebrate culture in colour.</h2>
            <p className="mt-5 max-w-lg leading-7 text-ivory/85">
              Ankara jackets, palazzos, off-shoulder styles and statement prints, made for weddings, church,
              celebrations and every day in between.
            </p>
            <Link href="/shop/women-african-prints" className="btn mt-8 bg-gold text-ink hover:bg-ivory">
              Explore African prints
            </Link>
          </div>
        </div>
      </section>

      <Suspense fallback={<RowSkeleton />}>
        <ProductRow eyebrow="For her" title="Women's fashion" href="/shop/women" filters={{ category: "women", sort: "popular" }} />
      </Suspense>
      <Suspense fallback={<RowSkeleton />}>
        <ProductRow eyebrow="For him" title="Men's fashion" href="/shop/men" filters={{ category: "men", sort: "popular" }} />
      </Suspense>
      <Suspense fallback={<RowSkeleton />}>
        <ProductRow eyebrow="For little ones" title="Children's fashion" href="/shop/kids" filters={{ category: "kids", sort: "popular" }} />
      </Suspense>

      {/* What we offer */}
      <section className="border-y border-stone bg-white">
        <ul className="container-page grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {values.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <Icon className="size-6 shrink-0 text-terracotta" aria-hidden />
              <div>
                <h3 className="font-sans text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-ink-soft">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Suspense fallback={null}>
        <Testimonials />
      </Suspense>

      {/* Newsletter */}
      <section className="container-page py-20 text-center">
        <p className="eyebrow mb-3">Stay in the loop</p>
        <h2 className="text-4xl font-semibold">New arrivals &amp; offers, first.</h2>
        <p className="mx-auto mt-3 max-w-md text-ink-soft">Join the NellyShop newsletter. No spam; unsubscribe any time.</p>
        <div className="mx-auto mt-8 max-w-md text-left">
          <NewsletterForm />
        </div>
      </section>
    </>
  );
}
