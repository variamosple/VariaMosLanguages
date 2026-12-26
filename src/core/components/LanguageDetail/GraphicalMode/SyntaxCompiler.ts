/*
 * Conversion between the two JSON syntaxes of a language (Textual mode) and the
 * items edited by the forms (Graphical mode).
 *
 * Rule: what the forms do not edit is kept as it was. Each item read from a
 * syntax carries its source, and only the keys whose value has changed since
 * are written over it. Opening then saving a language changes nothing.
 */

// The source follows the item through the forms, which copy items by spreading
// them, even when it is renamed. JSON.stringify ignores symbol keys.
const SOURCE = Symbol("source");

type Json = Record<string, any>;

export class UnsupportedSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedSyntaxError";
    Object.setPrototypeOf(this, UnsupportedSyntaxError.prototype);
  }
}

const isMissing = (value: any) => value === undefined || value === null;

const isObject = (value: any) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: any) => typeof value === "string";

const isEmpty = (value: any) =>
  isMissing(value) ||
  value === "" ||
  (typeof value === "object" && Object.keys(value).length === 0);

function isEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && isEqual(a[key], b[key]))
  );
}

function removeEmptyValues(value: any): any {
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) {
    return value.map(removeEmptyValues).filter((item) => !isEmpty(item));
  }
  const result: Json = {};
  Object.keys(value).forEach((key) => {
    const cleaned = removeEmptyValues(value[key]);
    if (!isEmpty(cleaned)) result[key] = cleaned;
  });
  return result;
}

// undefined, not NaN: JSON.stringify writes NaN as null, which the editor of
// models reads as a bound of zero.
function toInteger(value: any): number | undefined {
  const integer = Number.parseInt(value, 10);
  return Number.isNaN(integer) ? undefined : integer;
}

/* ---------- Reading ---------- */

function parseSyntax(json: string, label: string): Json {
  let syntax: any;
  try {
    syntax = JSON.parse(json);
  } catch (error) {
    throw new UnsupportedSyntaxError(`the ${label} syntax is not valid JSON`);
  }
  if (!isObject(syntax)) {
    throw new UnsupportedSyntaxError(`the ${label} syntax must be an object`);
  }
  return syntax;
}

function readMap(value: any, path: string): Record<string, Json> {
  if (isMissing(value)) return {};
  if (!isObject(value) || !Object.values(value).every(isObject)) {
    throw new UnsupportedSyntaxError(`"${path}" must be an object of objects`);
  }
  return value;
}

function readList(
  value: any,
  path: string,
  isValidItem: (item: any) => boolean = isObject
): any[] {
  if (isEmpty(value)) {
    if (isObject(value)) {
      throw new UnsupportedSyntaxError(`"${path}" must be a list`);
    }
    return [];
  }
  if (!Array.isArray(value) || !value.every(isValidItem)) {
    throw new UnsupportedSyntaxError(
      `"${path}" must be a list, with items of the expected type`
    );
  }
  return value;
}

// The syntax holds a text ("a,b"); a list is accepted too.
function readPossibleValues(value: any, path = "possibleValues"): string[] {
  if (isEmpty(value) && !isObject(value)) return [];
  if (isText(value)) return value.split(",");
  if (Array.isArray(value) && value.every((v) => typeof v !== "object")) {
    return value.map(String);
  }
  throw new UnsupportedSyntaxError(`"${path}" must be a text or a list`);
}

function readProperties(value: any, path: string): Json[] {
  return readList(value, `${path}.properties`).map((property) => ({
    ...property,
    possibleValues: readPossibleValues(
      property.possibleValues,
      `${path}.${property.name}.possibleValues`
    ),
    [SOURCE]: property,
  }));
}

/**
 * Throws UnsupportedSyntaxError when the syntaxes cannot be shown by the forms:
 * the caller then opens the language in Textual mode.
 */
export function textualToGraphical(
  abstractSyntaxJson: string,
  concreteSyntaxJson: string
) {
  const abstractSyntax = parseSyntax(abstractSyntaxJson, "abstract");
  const concreteSyntax = parseSyntax(concreteSyntaxJson, "concrete");
  const abstractElements = readMap(abstractSyntax.elements, "elements");
  const concreteElements = readMap(concreteSyntax.elements, "elements");
  const abstractRelationships = readMap(
    abstractSyntax.relationships,
    "relationships"
  );
  const concreteRelationships = readMap(
    concreteSyntax.relationships,
    "relationships"
  );

  const elements: any[] = Object.keys(concreteElements).map((name) => {
    const abstractElement = abstractElements[name];
    const concreteElement = concreteElements[name];
    readList(concreteElement.overlays, `${name}.overlays`);
    return {
      ...concreteElement,
      name,
      properties: readProperties(abstractElement?.properties, name),
      [SOURCE]: { abstract: abstractElement, concrete: concreteElement },
    };
  });

  const relationships: any[] = Object.keys(abstractRelationships).map(
    (name) => {
      const abstractRelationship = abstractRelationships[name];
      const concreteRelationship = concreteRelationships[name];
      readList(abstractRelationship.target, `${name}.target`, isText);
      return {
        ...abstractRelationship,
        name,
        properties: readProperties(abstractRelationship.properties, name),
        label_property: concreteRelationship?.label_property,
        styles: readList(concreteRelationship?.styles, `${name}.styles`),
        labels: readList(concreteRelationship?.labels, `${name}.labels`),
        [SOURCE]: {
          abstract: abstractRelationship,
          concrete: concreteRelationship,
        },
      };
    }
  );

  return {
    elements,
    relationships,
    restrictions: readRestrictions(abstractSyntax.restrictions),
  };
}

function readRestrictions(value: any) {
  if (!isMissing(value) && !isObject(value)) {
    throw new UnsupportedSyntaxError('"restrictions" must be an object');
  }
  const uniqueName = value?.unique_name;
  if (!isMissing(uniqueName) && !isObject(uniqueName)) {
    throw new UnsupportedSyntaxError('"unique_name" must be an object');
  }
  return {
    unique_name: {
      ...uniqueName,
      elements: isMissing(uniqueName?.elements)
        ? [[]]
        : readList(
            uniqueName.elements,
            "unique_name.elements",
            (set) => Array.isArray(set) && set.every(isText)
          ),
    },
    parent_child: readList(value?.parent_child, "parent_child"),
    quantity_element: readList(value?.quantity_element, "quantity_element"),
  };
}

/* ---------- Writing ---------- */

// Copies the source, then writes the values that have changed. An empty value
// is written only over a key the source already has; an integer left empty is
// omitted.
function writeChanges(source: Json | undefined, values: Json, integers = []) {
  const result: Json = { ...source };
  Object.keys(values).forEach((key) => {
    const value = values[key];
    const previous = source?.[key];
    if (source && key in source && isEqual(value, previous)) return;
    if (integers.includes(key)) {
      const integer = toInteger(value);
      if (integer === undefined) delete result[key];
      else result[key] = integer;
      return;
    }
    if (isEmpty(value) && !(source && key in source)) return;
    result[key] = Array.isArray(value)
      ? value.map((item) =>
          Array.isArray(previous) && previous.includes(item)
            ? item
            : removeEmptyValues(item)
        )
      : value;
  });
  return result;
}

function writeProperty(property: any): Json {
  const source = property[SOURCE];
  const { possibleValues, ...values } = property;
  const result = writeChanges(source, values);
  const sourceValues = source?.possibleValues;
  if (!isEqual(possibleValues ?? [], readPossibleValues(sourceValues))) {
    result.possibleValues = Array.isArray(sourceValues)
      ? possibleValues
      : possibleValues.join(",");
  }
  return result;
}

function writeAbstractItem(source: Json | undefined, item: Json, values: Json) {
  const result = writeChanges(source, values, ["min", "max"]);
  const properties = (item.properties ?? []).map(writeProperty);
  if (!isEqual(properties, source?.properties ?? [])) {
    result.properties = properties;
  }
  return result;
}

function writeRestrictions(source: any, restrictions: any): Json {
  const previous = readRestrictions(source);
  const result: Json = { ...source };

  if (!isEqual(restrictions.unique_name, previous.unique_name)) {
    const sets = restrictions.unique_name.elements.filter((set) => set.length);
    // The editor of models fails on a unique_name without elements.
    if (sets.length) {
      result.unique_name = { ...restrictions.unique_name, elements: sets };
    } else {
      delete result.unique_name;
    }
  }
  if (!isEqual(restrictions.parent_child, previous.parent_child)) {
    result.parent_child = restrictions.parent_child;
  }
  if (!isEqual(restrictions.quantity_element, previous.quantity_element)) {
    result.quantity_element = restrictions.quantity_element.map((item) =>
      previous.quantity_element.some((other) => isEqual(other, item))
        ? item
        : writeChanges(undefined, item, ["min", "max"])
    );
  }
  return result;
}

function readSource(json?: string): Json {
  try {
    const syntax = JSON.parse(json);
    return isObject(syntax) ? syntax : {};
  } catch (error) {
    return {};
  }
}

function writeSyntax(source: Json, parts: Json): string {
  const result: Json = { ...source };
  Object.keys(parts).forEach((key) => {
    if (!isEmpty(parts[key]) || !isMissing(source[key])) {
      result[key] = parts[key];
    }
  });
  return JSON.stringify(result, null, 2); // Use 2 spaces for indentation
}

/**
 * The two source syntaxes are the ones textualToGraphical has read: they give
 * back what the items do not show.
 */
export function graphicalToTextual(
  elements: any[],
  relationships: any[],
  restrictions: any,
  abstractSourceJson?: string,
  concreteSourceJson?: string
) {
  const abstractSource = readSource(abstractSourceJson);
  const concreteSource = readSource(concreteSourceJson);
  const abstractElements: Json = {};
  const concreteElements: Json = {};
  const abstractRelationships: Json = {};
  const concreteRelationships: Json = {};

  elements.forEach((element) => {
    const source = element[SOURCE];
    const { name, properties, ...concrete } = element;
    concreteElements[name] = source
      ? writeChanges(source.concrete, concrete, ["width", "height"])
      : {
          ...concrete,
          width: toInteger(concrete.width),
          height: toInteger(concrete.height),
        };
    const abstract = writeAbstractItem(source?.abstract, element, {});
    // An element that was missing from the abstract syntax stays so, unless it
    // now has properties.
    if (!source || source.abstract || !isEmpty(abstract)) {
      abstractElements[name] = abstract;
    }
  });

  relationships.forEach((relationship) => {
    const source = relationship[SOURCE];
    const { name, properties, styles, labels, label_property, ...abstract } =
      relationship;
    abstractRelationships[name] = writeAbstractItem(
      source?.abstract,
      relationship,
      abstract
    );
    const concrete = writeChanges(source?.concrete, {
      styles,
      labels,
      label_property,
    });
    if (!source || source.concrete || !isEmpty(concrete)) {
      concreteRelationships[name] = concrete;
    }
  });

  // Items present in one syntax only: the forms do not show them.
  copyHidden(abstractSource.elements, concreteSource.elements, abstractElements);
  copyHidden(
    concreteSource.relationships,
    abstractSource.relationships,
    concreteRelationships
  );

  return {
    abstractSyntax: writeSyntax(abstractSource, {
      elements: abstractElements,
      relationships: abstractRelationships,
      restrictions: writeRestrictions(
        abstractSource.restrictions,
        restrictions
      ),
    }),
    concreteSyntax: writeSyntax(concreteSource, {
      elements: concreteElements,
      relationships: concreteRelationships,
    }),
  };
}

function copyHidden(source: any, shown: any, target: Json) {
  Object.keys(source ?? {}).forEach((name) => {
    if (!(name in (shown ?? {})) && !(name in target)) {
      target[name] = source[name];
    }
  });
}
