import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="font-display text-8xl font-semibold text-terracotta">404</p>
      <h1 className="mt-4 text-4xl font-semibold">This page has walked off the runway</h1>
      <p className="mt-3 max-w-md text-ink-soft">The page you are looking for doesn&apos;t exist or may have moved.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn-primary">Back to home</Link>
        <Link href="/shop" className="btn-outline">Browse the shop</Link>
      </div>
    </div>
  );
}
