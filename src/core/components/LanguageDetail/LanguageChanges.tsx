import { ChangeSection } from "./listLanguageChanges";

const COLORS = { Added: "success", Changed: "primary", Removed: "danger" };

export default function LanguageChanges({ sections }: { sections: ChangeSection[] }) {
  return (
    <>
      {sections.map(({ title, changes, error }) => (
        <section key={title} className="mb-3">
          <h6>{title}</h6>
          {error && <p className="text-danger mb-0">{error}</p>}
          <ul className="list-unstyled mb-0">
            {changes.map(({ kind, path, before, after }) => (
              <li key={`${kind} ${path.join("/")}`} style={{ overflowWrap: "anywhere" }}>
                <span className={`badge bg-${COLORS[kind]} me-2`}>{kind}</span>
                {path.join(" › ")}
                {(before !== undefined || after !== undefined) && ": "}
                {before}
                {before !== undefined && after !== undefined && " → "}
                {after}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
