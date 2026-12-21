import PhaseA from "@/components/phase-a/PhaseA";

export const metadata = { title: "Mediating Hybrids" };

/** Phase A (steps 1–14). Each participant opens /?project=N&p=1 or /?project=N&p=2 from the admin page. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const project = Number(q.project);
  const p = Number(q.p);
  if (!Number.isInteger(project) || project < 1 || (p !== 1 && p !== 2)) {
    return (
      <main className="pa-landing">
        <h1>
          Mediating <span>Hybrids</span>
        </h1>
        <p>Open this page from a participant link. Links are created on the admin page.</p>
        <a className="primary" href="/admin">Go to the admin page</a>
      </main>
    );
  }
  return <PhaseA project={project} p={p as 1 | 2} />;
}
