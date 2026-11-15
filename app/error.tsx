"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const notConnected = error.message?.includes("Supabase isn't connected");
  return (
    <main className="wrap" style={{ maxWidth: 520, paddingBlock: 56 }}>
      <div className="stack">
        <h1>{notConnected ? "Almost there" : "Something went wrong"}</h1>
        <p>{notConnected ? error.message : "Please try again. If it keeps happening, let us know."}</p>
        <p><button className="btn" onClick={() => reset()}>Try again</button></p>
      </div>
    </main>
  );
}
