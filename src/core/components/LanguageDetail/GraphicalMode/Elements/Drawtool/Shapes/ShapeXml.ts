/*
 * Reading and writing of the XML of a shape (an mxGraph stencil).
 *
 * Rule: what has not been changed is kept as it was. Each shape read from the
 * XML remembers the nodes it comes from. Writing starts from a copy of the
 * source and touches only the nodes of the shapes that have changed, so the
 * tags the Draw Tool does not know stay where they are.
 */
import { BezierCurve } from "./BezierCurve";
import { Ellipse } from "./Ellipse";
import { Line } from "./Line";
import { PathCommand, PathPoint, PathShape } from "./PathShape";
import { Polygon } from "./Polygon";
import { Rectangle } from "./Rectangle";
import { Shape } from "./Shape";
import { TextElement } from "./TextElement";
import { Triangle } from "./Triangle";

// A stencil is drawn on 100 x 100 units, the canvas shows it on 300 x 300
// pixels, 100 pixels from its borders.
const SCALE = 3;
const OFFSET = 100;

const BOX_TAGS = ["rect", "roundrect", "ellipse"];
const DRAWING_TAGS = [...BOX_TAGS, "path"];
const PAINT_TAGS = ["fill", "stroke", "fillstroke"];
const STYLE_TAGS = [
  "fillcolor",
  "strokecolor",
  "strokewidth",
  "dashed",
  "dashpattern",
  "fontcolor",
  "fontsize",
];

const COORDINATES: Record<string, [string, string][]> = {
  move: [["x", "y"]],
  line: [["x", "y"]],
  quad: [["x1", "y1"], ["x2", "y2"]],
  curve: [["x1", "y1"], ["x2", "y2"], ["x3", "y3"]],
  arc: [["x", "y"]],
  close: [],
};

const BLANK_DRAWING =
  '<shape name="compositeShape" aspect="variable" strokewidth="inherit"/>';

// What the tags met so far have set, with the default values of mxGraph
interface GraphicState {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  dashed: boolean;
  dashPattern: number[];
  fontColor: string;
  fontSize: number;
}

interface ShapeSource {
  shape: Shape;
  // Position of the nodes among the children of <background> and <foreground>
  node: number;
  paints: number[];
  // The shape as it was read
  geometry: string;
  style: Style;
}

type Style = ReturnType<typeof getStyle>;

export interface Drawing {
  document: Document;
  sources: ShapeSource[];
}

function getStyle(shape: Shape) {
  return {
    fillColor: shape.fillColor,
    lineColor: shape.lineColor,
    lineWidth: shape.lineWidth,
    lineStyle: shape.lineStyle.join(" "),
    hasFill: shape.hasFill,
    hasStroke: shape.hasStroke,
    fontSize: shape instanceof TextElement ? shape.fontSize : undefined,
  };
}

function getPoints(shape: Shape): PathPoint[] {
  if (shape instanceof Line) {
    return [
      { x: shape.x, y: shape.y },
      { x: shape.x2, y: shape.y2 },
    ];
  }
  if (shape instanceof BezierCurve) {
    return [
      { x: shape.x, y: shape.y },
      shape.controlPoint1,
      shape.controlPoint2,
      { x: shape.x2, y: shape.y2 },
    ];
  }
  if (shape instanceof Polygon) return shape.points;
  if (shape instanceof PathShape) {
    return shape.commands.flatMap(({ points }) => points);
  }
  return [];
}

function getGeometry(shape: Shape): string {
  if (shape instanceof TextElement) {
    return JSON.stringify([shape.x, shape.y, shape.content]);
  }
  const points = getPoints(shape);
  return JSON.stringify(
    points.length ? points : [shape.x, shape.y, shape.width, shape.height]
  );
}

const isChanged = ({ shape, geometry, style }: ShapeSource) =>
  getGeometry(shape) !== geometry ||
  JSON.stringify(getStyle(shape)) !== JSON.stringify(style);

/* ---------- Reading ---------- */

const getNumber = (node: Element, name: string) =>
  Number.parseFloat(node.getAttribute(name)) || 0;

const readPosition = (node: Element, name: string) =>
  getNumber(node, name) * SCALE + OFFSET;

const readSize = (node: Element, name: string) => getNumber(node, name) * SCALE;

export function getShapeNode(document: Document): Element | undefined {
  return document.getElementsByTagName("shape")[0];
}

// mxGraph draws the background first, wherever it is
function getDrawingNodes(document: Document): Element[] {
  const shapeNode = getShapeNode(document);
  return ["background", "foreground"].flatMap((name) => {
    const section = shapeNode?.getElementsByTagName(name)[0];
    return section ? Array.from(section.children) : [];
  });
}

// In a path, mxGraph keeps only the last rectangle or ellipse
function getBoxNode(node: Element): Element | undefined {
  if (node.tagName !== "path") return node;
  return Array.from(node.children)
    .filter(({ tagName }) => BOX_TAGS.includes(tagName))
    .pop();
}

function getCommandNodes(node: Element): Element[] {
  return Array.from(node.children).filter(({ tagName }) => tagName in COORDINATES);
}

function readCommand(node: Element): PathCommand {
  const type = node.tagName as PathCommand["type"];
  return {
    type,
    points: COORDINATES[type].map(([x, y]) => ({
      x: readPosition(node, x),
      y: readPosition(node, y),
    })),
    ...(type === "arc" && {
      arc: {
        rx: readSize(node, "rx"),
        ry: readSize(node, "ry"),
        rotation: getNumber(node, "x-axis-rotation"),
        largeArc: getNumber(node, "large-arc-flag"),
        sweep: getNumber(node, "sweep-flag"),
      },
    }),
  };
}

function readPath(node: Element): Shape | undefined {
  const commands = getCommandNodes(node).map(readCommand);
  const types = commands.map(({ type }) => type).join(" ");
  const points = commands.flatMap((command) => command.points);
  if (points.length < 2) return undefined;

  const [start, second, third, end] = points;
  if (types === "move line") {
    return new Line(start.x, start.y, second.x, second.y);
  }
  if (types === "move curve") {
    return new BezierCurve(start.x, start.y, end.x, end.y, undefined, second, third);
  }
  if (/^move( line)+( close)?$/.test(types)) {
    const polygon = new Polygon(start.x, start.y);
    polygon.points = points;
    polygon.isClosed = types.endsWith("close");
    return polygon;
  }
  return new PathShape(commands);
}

function readDrawingNode(node: Element): Shape | undefined {
  const box = getBoxNode(node);
  if (!box) return readPath(node);
  const values = [
    readPosition(box, "x"),
    readPosition(box, "y"),
    readSize(box, "w"),
    readSize(box, "h"),
  ] as const;
  return box.tagName === "ellipse" ? new Ellipse(...values) : new Rectangle(...values);
}

function readText(node: Element, state: GraphicState): TextElement {
  const fontSize = state.fontSize * SCALE;
  return new TextElement(
    readPosition(node, "x"),
    readPosition(node, "y") + fontSize,
    node.getAttribute("str") || "",
    fontSize,
    node.getAttribute("fontfamily") || "Arial",
    state.fontColor
  );
}

function readState(node: Element, state: GraphicState): GraphicState {
  switch (node.tagName) {
    case "fillcolor":
      return { ...state, fillColor: node.getAttribute("color") || state.fillColor };
    case "strokecolor":
      return { ...state, strokeColor: node.getAttribute("color") || state.strokeColor };
    case "strokewidth":
      return { ...state, strokeWidth: getNumber(node, "width") || 1 };
    case "dashed":
      return { ...state, dashed: node.getAttribute("dashed") === "1" };
    case "dashpattern":
      return {
        ...state,
        dashPattern: (node.getAttribute("pattern") ?? "")
          .split(" ")
          .filter(Boolean)
          .map(Number),
      };
    case "fontcolor":
      return { ...state, fontColor: node.getAttribute("color") || state.fontColor };
    case "fontsize":
      return { ...state, fontSize: getNumber(node, "size") || state.fontSize };
    default:
      return state;
  }
}

function applyPaint(shape: Shape, tag: string, state: GraphicState): void {
  if (tag !== "stroke") {
    shape.hasFill = true;
    shape.fillColor = state.fillColor;
  }
  if (tag !== "fill") {
    shape.hasStroke = true;
    shape.lineColor = state.strokeColor;
    shape.lineWidth = state.strokeWidth;
    shape.lineStyle = state.dashed ? state.dashPattern : [];
  }
}

export function readDrawing(xml: string): Drawing {
  const document = new DOMParser().parseFromString(xml, "text/xml");
  let state: GraphicState = {
    fillColor: "#FFFFFF",
    strokeColor: "#000000",
    strokeWidth: getNumber(getShapeNode(document) ?? document.documentElement, "strokewidth") || 1,
    dashed: false,
    dashPattern: [3, 3],
    fontColor: "#000000",
    fontSize: 11,
  };
  const saved: GraphicState[] = [];
  const read: { shape: Shape; node: number; paints: number[] }[] = [];
  // What the next painting tag paints; it may be in the other section
  let current: { shape: Shape; paints: number[] } | undefined;

  getDrawingNodes(document).forEach((node, index) => {
    const tag = node.tagName;
    if (DRAWING_TAGS.includes(tag)) {
      const shape = readDrawingNode(node);
      current = undefined;
      if (shape) {
        shape.hasFill = false;
        shape.hasStroke = false;
        const source = { shape, node: index, paints: [] };
        read.push(source);
        current = source;
      }
    } else if (PAINT_TAGS.includes(tag)) {
      if (current) {
        current.paints.push(index);
        applyPaint(current.shape, tag, state);
      }
    } else if (tag === "text") {
      read.push({ shape: readText(node, state), node: index, paints: [] });
    } else if (tag === "save") {
      saved.push(state);
    } else if (tag === "restore") {
      state = saved.pop() ?? state;
    } else {
      state = readState(node, state);
    }
  });

  return {
    document,
    sources: read.map((source) => ({
      ...source,
      geometry: getGeometry(source.shape),
      style: getStyle(source.shape),
    })),
  };
}

/* ---------- Writing ---------- */

const toUnits = (value: number, offset = 0) => (value - offset) / SCALE;

// Leaves the attribute as it is when its value is the same
function setNumber(node: Element, name: string, value: number): void {
  if (Math.abs(getNumber(node, name) - value) > 1e-9) {
    node.setAttribute(name, String(value));
  }
}

function writeText(node: Element, text: TextElement): void {
  setNumber(node, "x", toUnits(text.x, OFFSET));
  setNumber(node, "y", toUnits(text.y - text.fontSize, OFFSET));
  if (text.content !== (node.getAttribute("str") || "")) {
    node.setAttribute("str", text.content);
  }
}

function writeGeometry(node: Element, shape: Shape): void {
  if (shape instanceof TextElement) {
    writeText(node, shape);
    return;
  }
  const box = getBoxNode(node);
  if (box) {
    setNumber(box, "x", toUnits(shape.x, OFFSET));
    setNumber(box, "y", toUnits(shape.y, OFFSET));
    setNumber(box, "w", toUnits(shape.width));
    setNumber(box, "h", toUnits(shape.height));
    return;
  }
  const points = getPoints(shape);
  let next = 0;
  getCommandNodes(node).forEach((command) =>
    COORDINATES[command.tagName].forEach(([x, y]) => {
      const point = points[next++];
      setNumber(command, x, toUnits(point.x, OFFSET));
      setNumber(command, y, toUnits(point.y, OFFSET));
    })
  );
}

function createNode(document: Document, tag: string, attributes: Record<string, unknown> = {}) {
  const node = document.createElementNS(null, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
  return node;
}

type StyleKey = keyof Style;

function createStyleNodes(document: Document, shape: Shape, keys: StyleKey[]): Element[] {
  const create = (tag: string, attributes: Record<string, unknown>) =>
    createNode(document, tag, attributes);
  return keys.flatMap((key) => {
    switch (key) {
      case "fillColor":
        return create(shape instanceof TextElement ? "fontcolor" : "fillcolor", {
          color: shape.fillColor,
        });
      case "lineColor":
        return create("strokecolor", { color: shape.lineColor });
      case "lineWidth":
        return create("strokewidth", { width: shape.lineWidth });
      case "lineStyle":
        return shape.lineStyle.length
          ? [
              create("dashed", { dashed: 1 }),
              create("dashpattern", { pattern: shape.lineStyle.join(" ") }),
            ]
          : create("dashed", { dashed: 0 });
      case "fontSize":
        return create("fontsize", { size: toUnits((shape as TextElement).fontSize) });
      default:
        return [];
    }
  });
}

// The new style holds for this node only: the shapes after it keep theirs
function insertStyle(node: Element, styleNodes: Element[]): void {
  if (!styleNodes.length) return;
  const document = node.ownerDocument;

  // Already between <save/> and <restore/> since an earlier change
  const previous: Element[] = [];
  let sibling = node.previousElementSibling;
  while (sibling && STYLE_TAGS.includes(sibling.tagName)) {
    previous.push(sibling);
    sibling = sibling.previousElementSibling;
  }
  if (sibling?.tagName === "save" && node.nextElementSibling?.tagName === "restore") {
    const replaced = styleNodes.map(({ tagName }) => tagName);
    previous.filter(({ tagName }) => replaced.includes(tagName)).forEach((old) => old.remove());
    node.before(...styleNodes);
    return;
  }
  node.before(createNode(document, "save"), ...styleNodes);
  node.after(createNode(document, "restore"));
}

const STROKE_KEYS: StyleKey[] = ["lineColor", "lineWidth", "lineStyle"];

function writeStyle(node: Element, paints: Element[], source: ShapeSource): void {
  const { shape } = source;
  const style = getStyle(shape);
  const changed = (Object.keys(style) as StyleKey[]).filter(
    (key) =>
      style[key] !== source.style[key] ||
      // A part painted from now on needs its whole style
      (key === "fillColor" && style.hasFill !== source.style.hasFill) ||
      (STROKE_KEYS.includes(key) && style.hasStroke !== source.style.hasStroke)
  );
  if (!changed.length) return;
  const document = node.ownerDocument;

  if (shape instanceof TextElement) {
    insertStyle(
      node,
      createStyleNodes(document, shape, changed.filter((key) => !STROKE_KEYS.includes(key)))
    );
    return;
  }

  const fills = (paint: Element) => paint.tagName !== "stroke";
  const strokes = (paint: Element) => paint.tagName !== "fill";
  const changesFill = changed.includes("fillColor") && !(shape instanceof Line);
  const changesStroke = changed.some((key) => STROKE_KEYS.includes(key));
  const targets = [...paints];

  // A color given to a part that was not painted: paint it from now on
  if (
    !targets.length ||
    (changesFill && !targets.some(fills)) ||
    (changesStroke && !targets.some(strokes))
  ) {
    const both = createNode(document, "fillstroke");
    const last = targets.pop();
    if (last) last.replaceWith(both);
    else node.after(both);
    targets.push(both);
  }

  targets.forEach((paint) => {
    const keys = changed.filter((key) =>
      key === "fillColor" ? changesFill && fills(paint) : strokes(paint)
    );
    insertStyle(paint, createStyleNodes(document, shape, keys));
  });
}

function createBox(document: Document, tag: string, shape: Shape): Element {
  const node = createNode(document, tag);
  ["x", "y", "w", "h"].forEach((name) => node.setAttribute(name, "0"));
  writeGeometry(node, shape);
  return node;
}

function createPath(document: Document, shape: Shape): Element {
  const path = createNode(document, "path");
  let tags: string[] = getPoints(shape).map((_, index) => (index ? "line" : "move"));
  if (shape instanceof BezierCurve) tags = ["move", "curve"];
  if (shape instanceof Polygon && shape.isClosed) tags.push("close");
  tags.forEach((tag) => {
    const command = createNode(document, tag);
    COORDINATES[tag].flat().forEach((name) => command.setAttribute(name, "0"));
    path.append(command);
  });
  writeGeometry(path, shape);
  return path;
}

function createShapeNodes(document: Document, shape: Shape): Element[] {
  if (shape instanceof TextElement) {
    const text = createNode(document, "text", { str: "", x: 0, y: 0 });
    writeText(text, shape);
    return [...createStyleNodes(document, shape, ["fillColor", "fontSize"]), text];
  }

  let drawing: Element;
  if (shape instanceof Rectangle) drawing = createBox(document, "rect", shape);
  else if (shape instanceof Ellipse) drawing = createBox(document, "ellipse", shape);
  else if (shape instanceof Triangle) {
    const { x, y, width, height } = shape;
    const outline = new Polygon(x, y + height);
    outline.addPoint(x + width / 2, y);
    outline.addPoint(x + width, y + height);
    outline.isClosed = true;
    drawing = createPath(document, outline);
  } else drawing = createPath(document, shape);

  const keys: StyleKey[] = shape.hasFill ? ["fillColor", ...STROKE_KEYS] : STROKE_KEYS;
  return [
    ...createStyleNodes(document, shape, keys),
    drawing,
    createNode(document, shape.hasFill ? "fillstroke" : "stroke"),
  ];
}

export function isDrawingChanged(drawing: Drawing | undefined, shapes: Shape[]): boolean {
  if (!drawing) return shapes.length > 0;
  return (
    shapes.length !== drawing.sources.length ||
    drawing.sources.some((source, index) => source.shape !== shapes[index] || isChanged(source))
  );
}

function getSection(document: Document, name: string): Element {
  const shapeNode = getShapeNode(document);
  let section = shapeNode.getElementsByTagName(name)[0];
  if (!section) {
    section = createNode(document, name);
    const foreground = shapeNode.getElementsByTagName("foreground")[0];
    if (name === "background" && foreground) foreground.before(section);
    else shapeNode.append(section);
  }
  return section;
}

function writeConnections(document: Document, connectionsXml: string): void {
  const shapeNode = getShapeNode(document);
  shapeNode.getElementsByTagName("connections")[0]?.remove();
  if (!connectionsXml.trim()) return;
  const connections = new DOMParser().parseFromString(connectionsXml.trim(), "text/xml");
  shapeNode.prepend(document.importNode(connections.documentElement, true));
}

export function writeDrawing(
  drawing: Drawing | undefined,
  shapes: Shape[],
  // Given only when it has changed
  connectionsXml?: string
): string {
  const hasSource = !!drawing && !!getShapeNode(drawing.document);
  const document = hasSource
    ? (drawing.document.cloneNode(true) as Document)
    : new DOMParser().parseFromString(BLANK_DRAWING, "text/xml");

  if (hasSource) {
    const nodes = getDrawingNodes(document);
    drawing.sources.forEach((source) => {
      const node = nodes[source.node];
      const paints = source.paints.map((index) => nodes[index]);
      if (!shapes.includes(source.shape)) {
        [node, ...paints].forEach((removed) => removed.remove());
      } else if (isChanged(source)) {
        writeGeometry(node, source.shape);
        writeStyle(node, paints, source);
      }
    });
  }

  const background = getSection(document, "background");
  const foreground = getSection(document, "foreground");
  const known = new Set(hasSource ? drawing.sources.map(({ shape }) => shape) : []);
  shapes
    .filter((shape) => !known.has(shape))
    .forEach((shape) => {
      // Above everything the source draws
      const section = hasSource || shape instanceof TextElement ? foreground : background;
      section.append(...createShapeNodes(document, shape));
    });

  if (connectionsXml !== undefined) writeConnections(document, connectionsXml);

  // The syntax holds the drawing in base64, which btoa makes from Latin-1 only
  return new XMLSerializer()
    .serializeToString(getShapeNode(document))
    .replace(/[\u0100-\u{10ffff}]/gu, (character) => `&#${character.codePointAt(0)};`);
}
