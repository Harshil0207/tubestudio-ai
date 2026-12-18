import Link from "next/link";
export default function NotFound() {
  return (
    <main style={{ padding: "10vw" }}>
      <h1>Page not found</h1>
      <p>We couldn’t find this page.</p>
      <Link href="/">← Back to TubeStudio</Link>
    </main>
  );
}
