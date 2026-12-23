import Image from "next/image";
import Link from "next/link";
import styles from "@/app/marketing.module.css";

/**
 * The frame shared by sign-in, sign-up, the password pages and onboarding. It
 * is a layout, so the cover stays mounted while a person moves between them.
 * There is deliberately no loading.tsx here: the current screen stays in place
 * until the next one is ready.
 */
export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={styles.authLayout}>
      <main className={styles.authPage}>
        <section className={styles.authCover} aria-label="Garderobe">
          <div className={styles.authGrain} />
          <div className={styles.authVignette} />
          <div className={styles.authCoverInner}>
            <Link href="/" className={styles.authMasthead}>garderobe</Link>
            <Image
              src="/marketing/cover-green-blazer.webp"
              alt="Figure wearing a green blazer"
              width={1122}
              height={1402}
              priority
              sizes="(max-width: 900px) 100vw, 42vw"
              className={styles.authFigure}
            />
          </div>
        </section>

        <section className={styles.authColumn}>
          <nav className={styles.authNav} aria-label="Marketing">
            <span>
              <Link href="/how-it-works">how it works</Link>
              <Link href="/pricing">pricing</Link>
            </span>
            <Link href="/">back home</Link>
          </nav>
          {children}
        </section>
      </main>
      <footer className={styles.authFullLegal} aria-label="Garderobe legal information">
        <span className={styles.authLegalWord}>garderobe pty ltd</span>
        <span>adelaide</span>
        <span className={styles.authLegalLinks}>privacy&nbsp;&nbsp;&nbsp; terms&nbsp;&nbsp;&nbsp; contact</span>
      </footer>
    </div>
  );
}
