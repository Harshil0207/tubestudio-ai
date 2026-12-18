import Link from "next/link";
export default function Demo() {
  return (
    <>
      <div
        style={{
          height: 48,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-around",
          background: "#202420",
          fontSize: 13,
        }}
      >
        <Link href="/">← Home</Link>
        <span>Demo · sample data</span>
        <Link href="/register">Create account →</Link>
      </div>
      <iframe
        sandbox="allow-scripts"
        title="TubeStudio interactive prototype"
        src="/demo.html"
        style={{
          width: "100%",
          height: "calc(100dvh - 48px)",
          border: 0,
          display: "block",
        }}
      />
    </>
  );
}
