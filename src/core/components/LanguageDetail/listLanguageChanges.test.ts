import { existsSync, readFileSync } from "fs";
import { graphicalToTextual, textualToGraphical } from "./GraphicalMode/SyntaxCompiler";
import { listLanguageChanges } from "./listLanguageChanges";

const LANGUAGE = {
  name: "Features",
  type: "DOMAIN",
  abstractSyntax: {
    elements: { Root: { properties: [{ name: "Type", type: "String" }, { name: "Size", type: "Integer" }] }, Leaf: {} },
    restrictions: { unique_name: { elements: [["Root"], ["Leaf"]] }, parent_child: [{ childElement: "Leaf" }] },
  },
  concreteSyntax: { elements: { Root: { draw: "PHNoYXBlLz4=", width: 100, label: "Root" } } },
  semantics: null,
};

function list(edit: (language: any) => void = () => {}) {
  const after = JSON.parse(JSON.stringify(LANGUAGE));
  edit(after);
  return listLanguageChanges(LANGUAGE, {
    name: after.name,
    type: after.type,
    abstractSyntax: JSON.stringify(after.abstractSyntax),
    concreteSyntax: JSON.stringify(after.concreteSyntax),
    semantics: JSON.stringify(after.semantics ?? {}),
  });
}

const listOne = (edit: (language: any) => void) => {
  const sections = list(edit);
  expect(sections).toHaveLength(1);
  return sections[0];
};

describe("listLanguageChanges", () => {
  it("lists nothing for a language left as it was", () => {
    expect(list()).toEqual([]);
  });

  it("ignores the order of the keys and the case of the type", () => {
    expect(
      list((language) => {
        const { elements, restrictions } = language.abstractSyntax;
        language.abstractSyntax = { restrictions, elements };
        language.type = "Domain";
      })
    ).toEqual([]);
  });

  it("tells the name and the type", () => {
    expect(listOne((language) => { language.name = "Features 2"; language.type = "Scope"; })).toEqual({
      title: "Information",
      changes: [
        { kind: "Changed", path: ["Name"], before: '"Features"', after: '"Features 2"' },
        { kind: "Changed", path: ["Type"], before: '"DOMAIN"', after: '"SCOPE"' },
      ],
    });
  });

  it("tells added, changed and removed keys, with short values only", () => {
    const { title, changes } = listOne(({ concreteSyntax: { elements } }) => {
      elements.Root.width = 120;
      elements.Root.draw = "PHNoYXBlPjwvc2hhcGU+";
      elements.Root.design = "x".repeat(100);
      delete elements.Root.label;
      elements.Other = { width: 1 };
    });
    expect(title).toBe("Concrete syntax");
    expect(changes).toEqual([
      { kind: "Changed", path: ["elements", "Root", "draw (drawing)"] },
      { kind: "Changed", path: ["elements", "Root", "width"], before: "100", after: "120" },
      { kind: "Removed", path: ["elements", "Root", "label"], before: '"Root"' },
      { kind: "Added", path: ["elements", "Root", "design"], after: `"${"x".repeat(59)}…` },
      { kind: "Added", path: ["elements", "Other"], after: undefined },
    ]);
  });

  it("names the items of a list that have a name", () => {
    const { changes } = listOne(({ abstractSyntax: { elements } }) => {
      elements.Root.properties = [{ name: "Size", type: "String" }, { name: "Color" }];
    });
    expect(changes).toEqual([
      { kind: "Removed", path: ["elements", "Root", "properties", "Type"], before: undefined },
      { kind: "Changed", path: ["elements", "Root", "properties", "Size", "type"], before: '"Integer"', after: '"String"' },
      { kind: "Added", path: ["elements", "Root", "properties", "Color"], after: undefined },
    ]);
  });

  it("gives the position of the other items", () => {
    const { changes } = listOne(({ abstractSyntax: { restrictions } }) => {
      restrictions.unique_name.elements[1].push("Root");
      restrictions.parent_child = [];
    });
    expect(changes).toEqual([
      { kind: "Added", path: ["restrictions", "unique_name", "elements", "#2", "#2"], after: '"Root"' },
      { kind: "Removed", path: ["restrictions", "parent_child", "#1"], before: undefined },
    ]);
  });

  it("tells when only the order of a list has changed", () => {
    const orders = listOne(({ abstractSyntax: { elements, restrictions } }) => {
      elements.Root.properties.reverse();
      restrictions.unique_name.elements.reverse();
    }).changes.map(({ kind, path }) => `${kind} ${path.join("/")}`);
    expect(orders).toEqual([
      "Changed elements/Root/properties/(order)",
      "Changed restrictions/unique_name/elements/(order)",
    ]);
  });

  it("says when a syntax is not valid JSON, and still lists the others", () => {
    const sections = listLanguageChanges(LANGUAGE, {
      ...LANGUAGE,
      abstractSyntax: "{",
      concreteSyntax: "{}",
      semantics: "{}",
    });
    expect(sections.map(({ title, error, changes }) => [title, !!error, changes.length])).toEqual([
      ["Abstract syntax", true, 0],
      ["Concrete syntax", false, 1],
    ]);
  });
});

// Real languages stay out of this public repository. To check them, export the
// "language" table as a JSON array and give its path in LANGUAGES_FILE.
const languagesFile = process.env.LANGUAGES_FILE;
const describeRealLanguages =
  languagesFile && existsSync(languagesFile) ? describe : describe.skip;

describeRealLanguages("real languages", () => {
  const languages: any[] = languagesFile ? JSON.parse(readFileSync(languagesFile, "utf8")) : [];
  it.each(languages.map((language) => [String(language.id), language]))(
    "language %s has nothing to save once opened in Graphical mode",
    (_, language: any) => {
      const sources = [language.abstractSyntax, language.concreteSyntax].map((syntax) =>
        JSON.stringify(syntax || {})
      ) as [string, string];
      const { elements, relationships, restrictions } = textualToGraphical(...sources);
      const after = (rows: any[]) => ({
        ...language,
        ...graphicalToTextual(rows, relationships, restrictions, ...sources),
        semantics: JSON.stringify(language.semantics || {}),
      });
      expect(listLanguageChanges(language, after(elements))).toEqual([]);
      if (!elements.length) return;
      const [first, ...others] = elements;
      const { changes } = listLanguageChanges(language, after([{ ...first, width: 12345 }, ...others]))[0];
      expect(changes.map(({ path }) => path)).toEqual([["elements", first.name, "width"]]);
    }
  );
});
