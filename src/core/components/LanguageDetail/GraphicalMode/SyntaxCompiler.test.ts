import { existsSync, readFileSync } from "fs";
import {
  graphicalToTextual,
  textualToGraphical,
  UnsupportedSyntaxError,
} from "./SyntaxCompiler";

// Made up: holds every kind of key the forms do not show.
const abstractSyntax = {
  elements: {
    Root: {
      description: "kept",
      properties: [
        { name: "Name", type: "String", defaultValue: "", possibleValues: "a, b,c" },
        { name: "Selected", type: "Boolean", defaultValue: false, options: [] },
      ],
    },
    Bundle: { properties: [{ name: "Type", possibleValues: ["And", "Or"] }] },
    AbstractOnly: { properties: [], extra: "kept" },
    Empty: {},
  },
  relationships: {
    R1: { min: 0, max: 9999999, source: "Root", target: ["Bundle"], properties: [] },
    R2: { min: "1", max: "*", source: "Bundle", target: [], comment: "" },
    AbstractOnlyRelation: { source: "Root" },
  },
  restrictions: {
    unique_name: { elements: [["Root", "Bundle"]] },
    quantity_element: [
      { element: "Root", min: "1", max: "1" },
      { element: "Bundle", min: 0, max: "" },
    ],
    quantity_target: [{ element: "Bundle", min: 1, max: 1 }],
  },
  version: 2,
};

const concreteSyntax = {
  elements: {
    Root: {
      draw: "PHNoYXBl",
      width: 100,
      height: "33.5",
      design: "shape=rectangle;",
      styles: [{ style: "fillColor=#f00", linked_property: "Selected" }],
      label_fixed: "<<root>>",
      properties: [{ name: "Name" }],
    },
    Bundle: { draw: "", width: "", height: null, overlays: [] },
    Empty: {},
    ConcreteOnly: { draw: "d", label: "kept" },
  },
  relationships: {
    R1: {
      styles: [
        { style: "endArrow=none;", linked_property: "" },
        { style: "", linked_value: "" },
      ],
      labels: [{ align: "center", label_property: ["Type"], offset_x: 0 }],
      label_fixed: "kept",
    },
    R2: {},
    Orphan: { label_property: "None" },
  },
  palette: { columns: 2 },
};

type State = ReturnType<typeof textualToGraphical>;

const convert = (
  abstract: any,
  concrete: any,
  edit: (state: State) => Partial<State> = () => ({})
) => {
  const abstractJson = JSON.stringify(abstract);
  const concreteJson = JSON.stringify(concrete);
  const read = textualToGraphical(abstractJson, concreteJson);
  const state = { ...read, ...edit(read) };
  const written = graphicalToTextual(
    state.elements,
    state.relationships,
    state.restrictions,
    abstractJson,
    concreteJson
  );
  return {
    abstract: JSON.parse(written.abstractSyntax),
    concrete: JSON.parse(written.concreteSyntax),
  };
};

// What the forms do on "Apply": a copy of the item with the new values.
const change = (items: any[], name: string, values: object) =>
  items.map((item) => (item.name === name ? { ...item, ...values } : item));

describe("a language that is not modified", () => {
  it("is given back as it was", () => {
    expect(convert(abstractSyntax, concreteSyntax)).toStrictEqual({
      abstract: abstractSyntax,
      concrete: concreteSyntax,
    });
  });

  it("is given back as it was after an Apply without a change", () => {
    const copy = (items: any[]) => items.map((item) => ({ ...item }));
    const result = convert(abstractSyntax, concreteSyntax, (state) => ({
      elements: copy(state.elements),
      relationships: copy(state.relationships),
      restrictions: {
        ...state.restrictions,
        quantity_element: copy(state.restrictions.quantity_element),
      },
    }));
    expect(result).toStrictEqual({
      abstract: abstractSyntax,
      concrete: concreteSyntax,
    });
  });

  it("may be empty", () => {
    expect(convert({}, {})).toStrictEqual({ abstract: {}, concrete: {} });
  });
});

describe("a modified language", () => {
  it("changes only the edited key", () => {
    const { abstract, concrete } = convert(
      abstractSyntax,
      concreteSyntax,
      ({ elements }) => ({ elements: change(elements, "Root", { width: "120" }) })
    );
    expect(abstract).toStrictEqual(abstractSyntax);
    expect(concrete).toStrictEqual({
      ...concreteSyntax,
      elements: {
        ...concreteSyntax.elements,
        Root: { ...concreteSyntax.elements.Root, width: 120 },
      },
    });
  });

  it("keeps the unknown keys of renamed items", () => {
    const { abstract, concrete } = convert(
      abstractSyntax,
      concreteSyntax,
      ({ elements, relationships }) => ({
        elements: change(elements, "Root", { name: "Top" }),
        relationships: change(relationships, "R1", { name: "Link" }),
      })
    );
    expect(abstract.elements.Top).toStrictEqual(abstractSyntax.elements.Root);
    expect(concrete.elements.Top).toStrictEqual(concreteSyntax.elements.Root);
    expect(concrete.relationships.Link).toStrictEqual(
      concreteSyntax.relationships.R1
    );
    [abstract.elements, concrete.elements].forEach((items) =>
      expect(items).not.toHaveProperty("Root")
    );
    expect(concrete.relationships).not.toHaveProperty("R1");
  });

  it("removes a deleted item from both syntaxes, and only that one", () => {
    const { abstract, concrete } = convert(
      abstractSyntax,
      concreteSyntax,
      ({ elements, relationships }) => ({
        elements: elements.filter(({ name }) => name !== "Bundle"),
        relationships: relationships.filter(({ name }) => name !== "R1"),
      })
    );
    expect(Object.keys(abstract.elements)).toEqual(["Root", "Empty", "AbstractOnly"]);
    expect(Object.keys(concrete.elements)).toEqual(["Root", "Empty", "ConcreteOnly"]);
    expect(Object.keys(abstract.relationships)).toEqual(["R2", "AbstractOnlyRelation"]);
    expect(Object.keys(concrete.relationships)).toEqual(["R2", "Orphan"]);
  });

  it("omits an integer left empty and never writes null", () => {
    const { abstract, concrete } = convert(
      abstractSyntax,
      concreteSyntax,
      ({ elements, relationships, restrictions }) => ({
        elements: change(elements, "Root", { width: "" }),
        relationships: change(relationships, "R1", { max: "" }),
        restrictions: {
          ...restrictions,
          quantity_element: [{ element: "Root", min: "2", max: "" }],
        },
      })
    );
    expect(concrete.elements.Root).not.toHaveProperty("width");
    expect(abstract.relationships.R1).toStrictEqual({
      min: 0,
      source: "Root",
      target: ["Bundle"],
      properties: [],
    });
    expect(abstract.restrictions).toStrictEqual({
      ...abstractSyntax.restrictions,
      quantity_element: [{ element: "Root", min: 2 }],
    });
  });

  it("keeps the form of the possible values", () => {
    const { abstract } = convert(abstractSyntax, concreteSyntax, ({ elements }) => ({
      elements: elements.map((element) => ({
        ...element,
        properties: element.properties.map((property) => ({
          ...property,
          possibleValues: [...property.possibleValues, "z"],
        })),
      })),
    }));
    expect(abstract.elements.Root.properties[0].possibleValues).toBe("a, b,c,z");
    expect(abstract.elements.Root.properties[1].possibleValues).toBe("z");
    expect(abstract.elements.Bundle.properties[0].possibleValues).toEqual(["And", "Or", "z"]);
  });

  it("removes a unique_name left without elements", () => {
    const { abstract } = convert(abstractSyntax, concreteSyntax, ({ restrictions }) => ({
      restrictions: { ...restrictions, unique_name: { elements: [[]] } },
    }));
    expect(abstract.restrictions).not.toHaveProperty("unique_name");
    expect(abstract.restrictions).toHaveProperty("quantity_target");
  });

  it("writes a new language", () => {
    const { abstract, concrete } = convert({}, {}, ({ restrictions }) => ({
      elements: [
        {
          name: "A",
          draw: "d",
          width: "100",
          height: "",
          overlays: [],
          properties: [{ name: "P", possibleValues: ["1..5"], linked_property: "" }],
        },
        { name: "B", width: "1", height: "2", properties: [] },
      ],
      relationships: [
        { name: "R", min: "0", max: "9", source: "A", target: "", properties: [], styles: [], labels: [], label_property: "" },
      ],
      restrictions,
    }));
    expect(abstract).toStrictEqual({
      elements: { A: { properties: [{ name: "P", possibleValues: "1..5" }] }, B: {} },
      relationships: { R: { min: 0, max: 9, source: "A" } },
    });
    expect(concrete).toStrictEqual({
      elements: {
        A: { draw: "d", width: 100, overlays: [] },
        B: { width: 1, height: 2 },
      },
      relationships: { R: {} },
    });
  });
});

describe("a syntax the forms cannot show", () => {
  it.each([
    ["properties that are not a list", { elements: { A: { properties: {} } } }, { elements: { A: {} } }],
    ["possible values that are an object", { elements: { A: { properties: [{ possibleValues: {} }] } } }, { elements: { A: {} } }],
    ["a target that is a text", { relationships: { R: { target: "A" } } }, {}],
    ["elements in a list", {}, { elements: [{}] }],
    ["styles that are a text", { relationships: { R: {} } }, { relationships: { R: { styles: "x" } } }],
    ["restrictions in a list", { restrictions: [1] }, {}],
    ["a quantity that is not a list", { restrictions: { quantity_element: {} } }, {}],
    ["a syntax that is a list", [], {}],
    ["a syntax that is null", {}, null],
  ])("is refused with a reason: %s", (_, abstract, concrete) => {
    expect(() =>
      textualToGraphical(JSON.stringify(abstract), JSON.stringify(concrete))
    ).toThrow(UnsupportedSyntaxError);
  });

  it("is refused when it is not JSON", () => {
    expect(() => textualToGraphical("{", "{}")).toThrow("not valid JSON");
  });
});

// Real languages stay out of this public repository. To check them, export the
// "language" table as a JSON array and give its path in LANGUAGES_FILE.
const languagesFile = process.env.LANGUAGES_FILE;
const describeRealLanguages =
  languagesFile && existsSync(languagesFile) ? describe : describe.skip;

describeRealLanguages("real languages", () => {
  const languages: any[] = languagesFile ? JSON.parse(readFileSync(languagesFile, "utf8")) : [];
  it.each(languages.map(({ id }) => String(id)))(
    "language %s is given back as it was",
    (id: string) => {
      const language = languages.find((other) => String(other.id) === id);
      expect(convert(language.abstractSyntax, language.concreteSyntax)).toStrictEqual({
        abstract: language.abstractSyntax,
        concrete: language.concreteSyntax,
      });
    }
  );
});
