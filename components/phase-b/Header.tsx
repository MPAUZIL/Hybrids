/** The line at the top of the shared screen. */
export default function Header({ project }: { project?: number | null }) {
  return (
    <header className="pb-head">
      <h1>
        Mediating <span>Hybrids</span>
      </h1>
      {project ? <small>Project {project}</small> : null}
    </header>
  );
}
