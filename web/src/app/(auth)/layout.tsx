export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-page grid min-h-[70vh] items-center gap-12 py-12 lg:grid-cols-2">
      <div className="mx-auto w-full max-w-md">{children}</div>
      <div className="relative hidden aspect-[4/5] overflow-hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/hero-african.webp" alt="" className="size-full object-cover" />
      </div>
    </div>
  );
}
