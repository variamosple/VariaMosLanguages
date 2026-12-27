/*
 * What a "Save" is about to change: the difference between the language as it
 * was opened and the content that will be sent. The order of the keys of an
 * object does not count, the order of a list does.
 */

export interface Change {
  kind: "Added" | "Changed" | "Removed";
  path: string[];
  // Only for values short enough to be read
  before?: string;
  after?: string;
}

export interface ChangeSection {
  title: string;
  changes: Change[];
  // Set when the changes of this part cannot be listed
  error?: string;
}

type LanguageContent = {
  name?: string;
  type?: string;
  abstractSyntax?: unknown;
  concreteSyntax?: unknown;
  semantics?: unknown;
};

const MAX_LENGTH = 60;

// Long encoded values: say what they are instead of showing them
const ENCODED_KEYS: Record<string, string> = {
  draw: "drawing",
  icon: "image",
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isSame(item, b[index]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && isSame(a[key], b[key]))
  );
}

function describe(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null) return undefined;
  const text = JSON.stringify(value);
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text;
}

function createChange(kind: Change["kind"], path: string[], before: unknown, after: unknown): Change {
  const encoded = ENCODED_KEYS[path[path.length - 1]];
  if (encoded) {
    return { kind, path: [...path.slice(0, -1), `${path[path.length - 1]} (${encoded})`] };
  }
  const change: Change = { kind, path };
  if (kind !== "Added") change.before = describe(before);
  if (kind !== "Removed") change.after = describe(after);
  return change;
}

function compareObjects(before: Record<string, unknown>, after: Record<string, unknown>, path: string[]): Change[] {
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  return keys.flatMap((key) => {
    const keyPath = [...path, key];
    if (!(key in after)) return createChange("Removed", keyPath, before[key], undefined);
    if (!(key in before)) return createChange("Added", keyPath, undefined, after[key]);
    return compare(before[key], after[key], keyPath);
  });
}

// Properties, for example: found by their name, not by their position
function getByName(list: unknown[]): Record<string, unknown> | undefined {
  const names = list.map((item) => (isObject(item) ? item.name : undefined));
  const areUsable = names.every((name) => typeof name === "string" && name !== "");
  if (!areUsable || new Set(names).size !== names.length) return undefined;
  return Object.fromEntries(list.map((item, index) => [names[index], item]));
}

function compareLists(before: unknown[], after: unknown[], path: string[]): Change[] {
  const beforeByName = getByName(before);
  const afterByName = getByName(after);
  let changes: Change[];
  if (beforeByName && afterByName) {
    changes = compareObjects(beforeByName, afterByName, path);
  } else if (before.length === after.length && !hasSameItems(before, after)) {
    changes = before.flatMap((item, index) => compare(item, after[index], [...path, `#${index + 1}`]));
  } else {
    changes = [
      ...withoutItems(before, after).map(([item, index]) =>
        createChange("Removed", [...path, `#${index + 1}`], item, undefined)
      ),
      ...withoutItems(after, before).map(([item, index]) =>
        createChange("Added", [...path, `#${index + 1}`], undefined, item)
      ),
    ];
  }
  // Same items: only their order is different
  return changes.length ? changes : [{ kind: "Changed", path: [...path, "(order)"] }];
}

// The items of a list, with their position, once those of the other are taken away
function withoutItems(list: unknown[], others: unknown[]): [unknown, number][] {
  const left = [...others];
  return list
    .map((item, index): [unknown, number] => [item, index])
    .filter(([item]) => {
      const found = left.findIndex((other) => isSame(other, item));
      if (found !== -1) left.splice(found, 1);
      return found === -1;
    });
}

const hasSameItems = (a: unknown[], b: unknown[]) => withoutItems(a, b).length === 0;

function compare(before: unknown, after: unknown, path: string[]): Change[] {
  if (isSame(before, after)) return [];
  if (isObject(before) && isObject(after)) return compareObjects(before, after, path);
  if (Array.isArray(before) && Array.isArray(after)) return compareLists(before, after, path);
  return [createChange("Changed", path, before, after)];
}

function compareSyntax(title: string, before: unknown, after: string): ChangeSection {
  let parsed: unknown;
  try {
    parsed = JSON.parse(after);
  } catch (error) {
    return { title, changes: [], error: "This is not valid JSON: its changes cannot be listed." };
  }
  return { title, changes: compare(before || {}, parsed, []) };
}

/**
 * The parts of the language with something to show, none when nothing has
 * changed. `before` holds the syntaxes as objects, `after` as the JSON texts
 * of the editor.
 */
export function listLanguageChanges(
  before: LanguageContent,
  after: LanguageContent & {
    abstractSyntax: string;
    concreteSyntax: string;
    semantics: string;
  }
): ChangeSection[] {
  return [
    {
      title: "Information",
      changes: [
        ...compare(before.name || "", after.name || "", ["Name"]),
        ...compare((before.type || "").toUpperCase(), (after.type || "").toUpperCase(), ["Type"]),
      ],
    },
    compareSyntax("Abstract syntax", before.abstractSyntax, after.abstractSyntax),
    compareSyntax("Concrete syntax", before.concreteSyntax, after.concreteSyntax),
    compareSyntax("Semantics", before.semantics, after.semantics),
  ].filter(({ changes, error }: ChangeSection) => changes.length > 0 || error);
}
