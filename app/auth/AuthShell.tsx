import { Logo } from "@/components/Logo";

export function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo />
        </div>
      </header>
      <main className="wrap" style={{ maxWidth: 460 }}>
        <div className="page-head">
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
        {children}
      </main>
    </>
  );
}
