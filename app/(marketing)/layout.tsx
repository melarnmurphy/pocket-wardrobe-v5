/**
 * Marketing pages are static, and stay out of the signed-in shell so that they
 * never wait for a session. A page that reads searchParams belongs elsewhere:
 * force-static would hand it empty values, which is why sign-in and sign-up
 * live in the (auth) group.
 */
export const dynamic = "force-static";

export default function MarketingLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
