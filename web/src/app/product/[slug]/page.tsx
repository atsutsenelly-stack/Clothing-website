import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProductGrid } from "@/components/product/ProductCard";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductPurchase } from "@/components/product/ProductPurchase";
import { RecentlyViewed } from "@/components/product/RecentlyViewed";
import { Reviews } from "@/components/product/Reviews";
import { getProduct, getRelated } from "@/lib/api";
import { formatCedis } from "@/lib/format";
import { site } from "@/lib/site";

export async function generateMetadata(props: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const product = await getProduct(slug).catch(() => null);
  if (!product) return { title: "Product not found" };
  const description =
    product.description.slice(0, 155) ||
    `${product.name} — ${product.category.name} at NellyShop for ${formatCedis(product.price_pesewas)}. Shop online in Ghana.`;
  return {
    title: product.name,
    description,
    alternates: { canonical: `/product/${product.slug}` },
    openGraph: { title: product.name, description, images: product.image ? [{ url: product.image }] : [] },
  };
}

export default function ProductPage(props: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={props.params} />
    </Suspense>
  );
}

async function ProductContent({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    image: product.images.map((i) => i.url),
    description: product.description || undefined,
    brand: { "@type": "Brand", name: site.name },
    category: product.category.name,
    offers: {
      "@type": "Offer",
      priceCurrency: "GHS",
      price: (product.price_pesewas / 100).toFixed(2),
      availability: product.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${site.url}/product/${product.slug}`,
    },
    ...(product.rating_count > 0 && {
      aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating_average, reviewCount: product.rating_count },
    }),
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON is escaped so product text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="container-page py-8">
        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted">
          <ol className="flex flex-wrap gap-1.5">
            <li><Link href="/" className="hover:text-ink">Home</Link> /</li>
            {product.department && (
              <li><Link href={`/shop/${product.department.slug}`} className="hover:text-ink">{product.department.name}</Link> /</li>
            )}
            <li><Link href={`/shop/${product.category.slug}`} className="hover:text-ink">{product.category.name}</Link> /</li>
            <li aria-current="page" className="text-ink">{product.name}</li>
          </ol>
        </nav>

        <div className="grid gap-10 md:grid-cols-2 lg:gap-16">
          <ProductGallery images={product.images} name={product.name} />

          <div className="md:sticky md:top-24 md:self-start">
            <p className="eyebrow">{product.category.name}</p>
            <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">{product.name}</h1>
            <p className="mt-4 text-2xl">
              {formatCedis(product.price_pesewas)}
              {product.compare_at_pesewas && product.compare_at_pesewas > product.price_pesewas && (
                <s className="ml-3 text-lg text-muted">{formatCedis(product.compare_at_pesewas)}</s>
              )}
            </p>
            {product.rating_count > 0 && (
              <p className="mt-2 text-sm text-ink-soft">
                ★ {product.rating_average} · {product.rating_count} review{product.rating_count === 1 ? "" : "s"}
              </p>
            )}

            <ProductPurchase product={product} />

            <div className="mt-10 divide-y divide-stone border-y border-stone">
              <Accordion title="Product details" defaultOpen>
                {product.description ? (
                  <p className="whitespace-pre-line">{product.description}</p>
                ) : null}
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                  <dt className="text-muted">Category</dt>
                  <dd>{product.department ? `${product.department.name} · ` : ""}{product.category.name}</dd>
                  <dt className="text-muted">Sizes</dt>
                  <dd>{product.variants.map((v) => v.size_label).join(", ") || "—"}</dd>
                  <dt className="text-muted">Product code</dt>
                  <dd>{product.sku.toUpperCase()}</dd>
                </dl>
              </Accordion>
              <Accordion title="Delivery">
                <p>
                  We deliver across Ghana. Delivery charges and estimated times are shown at checkout before you pay.{" "}
                  <Link href="/shipping" className="underline underline-offset-4">Shipping &amp; delivery policy</Link>
                </p>
              </Accordion>
              <Accordion title="Returns">
                <p>
                  Not the right fit? See our{" "}
                  <Link href="/returns" className="underline underline-offset-4">returns &amp; refunds policy</Link>.
                </p>
              </Accordion>
              <Accordion title="Secure payment">
                <p>Pay safely with Mobile Money or card through Paystack. We never see or store your card details.</p>
              </Accordion>
            </div>
          </div>
        </div>
      </div>

      <Reviews slug={product.slug} productName={product.name} />
      <Suspense fallback={null}>
        <Related slug={product.slug} />
      </Suspense>
      <RecentlyViewed excludeId={product.id} />
    </>
  );
}

function Accordion({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group py-4" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
        {title}
        <span className="text-lg transition-transform group-open:rotate-45" aria-hidden>+</span>
      </summary>
      <div className="mt-3 text-sm leading-6 text-ink-soft">{children}</div>
    </details>
  );
}

async function Related({ slug }: { slug: string }) {
  const related = await getRelated(slug, 4).catch(() => []);
  if (related.length === 0) return null;
  return (
    <section className="container-page py-14" aria-labelledby="related-heading">
      <h2 id="related-heading" className="mb-8 text-3xl font-semibold">You may also like</h2>
      <ProductGrid products={related} />
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="container-page grid gap-10 py-8 md:grid-cols-2" aria-busy="true">
      <div className="aspect-[3/4] animate-pulse bg-stone/70" />
      <div className="space-y-4 pt-8">
        <div className="h-3 w-24 animate-pulse bg-stone/70" />
        <div className="h-12 w-3/4 animate-pulse bg-stone/70" />
        <div className="h-7 w-32 animate-pulse bg-stone/70" />
        <div className="mt-8 flex gap-2">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-12 w-14 animate-pulse bg-stone/70" />)}
        </div>
        <div className="h-12 w-full animate-pulse bg-stone/70" />
      </div>
    </div>
  );
}
