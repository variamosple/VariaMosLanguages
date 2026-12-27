import { existsSync, readFileSync } from "fs";
import mx from "../../../../../../../Infraestructure/Mxgraph/mxgraph";
import { BezierCurve } from "./BezierCurve";
import { Ellipse } from "./Ellipse";
import { Line } from "./Line";
import { PathShape } from "./PathShape";
import { Polygon } from "./Polygon";
import { Rectangle } from "./Rectangle";
import { ShapeCollection } from "./ShapeCollection";
import { ShapeUtils } from "./ShapeUtils";
import { TextElement } from "./TextElement";
import { Triangle } from "./Triangle";

const shapeXml = (background: string, foreground = "") =>
  `<shape strokewidth="inherit"><background>${background}</background><foreground>${foreground}</foreground></shape>`;

function open(xml: string) {
  const collection = new ShapeCollection();
  collection.fromXML(xml);
  return collection;
}

// What mxGraph, which draws the models, makes of the shape: the list of its
// drawing operations, each painting one with the style it uses.
function render(xml: string): string[] {
  const root = mx.mxUtils.createXmlDocument().createElement("output");
  const canvas = new mx.mxXmlCanvas2D(root);
  const stencil = new mx.mxStencil(mx.mxUtils.parseXml(xml).documentElement);
  const shape = new mx.mxShape(stencil);
  shape.style = {};
  const operations: string[] = [];
  ["begin", "moveTo", "lineTo", "quadTo", "curveTo", "arcTo", "close", "rect", "ellipse", "roundrect"].forEach((name) => {
    canvas[name] = (...values) =>
      operations.push([name, ...values.map((v) => (typeof v === "number" ? Number(v.toFixed(6)) : v))].join(" "));
  });
  const style = () => {
    const { fillColor, strokeColor, strokeWidth, dashed, dashPattern } = canvas.state;
    return { fillColor, stroke: [strokeColor, strokeWidth, dashed, dashed && dashPattern].join(" ") };
  };
  canvas.fill = () => operations.push(`fill ${style().fillColor}`);
  canvas.stroke = () => operations.push(`stroke ${style().stroke}`);
  canvas.fillAndStroke = () => operations.push(`fillstroke ${style().fillColor} ${style().stroke}`);
  canvas.text = (x, y, w, h, text) =>
    operations.push(`text ${x} ${y} ${text} ${canvas.state.fontColor} ${canvas.state.fontSize}`);
  stencil.drawShape(canvas, shape as any, 0, 0, 100, 100);
  return operations;
}

// Rewrites the XML without touching the shapes it holds
function rewrite(xml: string): string {
  const collection = open(xml);
  collection.addShape(new Line(100, 100, 130, 130));
  return collection.toXML();
}

const OPEN_LINE =
  '<path><move x="0" y="0"/><line x="50" y="50"/><line x="100" y="0"/></path><stroke/>';
const ROUNDED_CORNER =
  '<path><move x="0" y="0"/><line x="80" y="0"/><quad x1="100" y1="0" x2="100" y2="20"/>' +
  '<curve x1="100" y1="60" x2="90" y2="90" x3="60" y3="100"/>' +
  '<arc rx="5" ry="6" x-axis-rotation="10" large-arc-flag="0" sweep-flag="1" x="0" y="90"/><close/></path><fillstroke/>';
const SEVERAL_CONTOURS =
  '<path><move x="0" y="0"/><line x="9" y="9"/><line x="0" y="9"/><close/><move x="20" y="20"/><line x="30" y="30"/></path><fillstroke/>';
const SHARED_STATE =
  '<fillcolor color="#ff0000"/><strokecolor color="none"/><strokewidth width="3" fixed="1"/><rect x="0" y="0" w="10" h="10"/>';
const COMPUTED_TEXT =
  '<fontcolor color="#0000ff"/><fontstyle style="1"/><text x="5" y="5" propertyname="Type"><![CDATA[function(shape){ return "a" + (1 < 2); }]]></text>';
const UNKNOWN_TAGS =
  '<save/><linejoin join="round"/><path rounded="1" arcSize="5"><move x="0" y="0"/><line x="9" y="0"/><line x="9" y="9"/></path><stroke/><restore/><image src="a.png" x="0" y="0" w="5" h="5"/>';

const DRAWINGS: [string, string][] = [
  ["an open line", shapeXml(OPEN_LINE)],
  ["a contour of lines, curves and arcs", shapeXml(ROUNDED_CORNER)],
  ["several contours in one path", shapeXml(SEVERAL_CONTOURS)],
  ["a style shared by the background and the foreground", shapeXml(SHARED_STATE, '<fillstroke/><rect x="20" y="0" w="10" h="10"/><fill/>')],
  ["a computed text", shapeXml(OPEN_LINE, COMPUTED_TEXT)],
  ["tags the Draw Tool does not know", shapeXml(UNKNOWN_TAGS)],
  ["an ellipse inside a path", shapeXml('<path><ellipse x="0" y="0" w="9" h="9"/></path><fillstroke/>')],
];

describe("a drawing that has not been changed", () => {
  it.each(DRAWINGS)("keeps %s", (_, xml) => {
    const collection = open(xml);
    expect(collection.isModified()).toBe(false);
    expect(collection.toXML()).toBe(xml);
  });

  it.each(DRAWINGS)("still keeps %s when another shape is added", (_, xml) => {
    const operations = render(xml);
    const rewritten = render(rewrite(xml));
    expect(rewritten.slice(0, operations.length)).toEqual(operations);
    expect(rewritten.slice(operations.length)).toEqual([
      "begin", "moveTo 0 0", "lineTo 10 10", "stroke #000000 2 false false",
    ]);
  });

  it("keeps the source of a computed text", () => {
    expect(rewrite(shapeXml(OPEN_LINE, COMPUTED_TEXT))).toContain(COMPUTED_TEXT);
  });
});

describe("reading", () => {
  it("does not close or fill an open line", () => {
    const [shape] = open(shapeXml(OPEN_LINE)).shapes as Polygon[];
    expect(shape).toBeInstanceOf(Polygon);
    expect([shape.isClosed, shape.hasFill, shape.hasStroke]).toEqual([false, false, true]);
    expect(shape.contains(175, 175)).toBe(true);
    expect(shape.contains(250, 130)).toBe(false);
  });

  it("keeps a contour with curves in one shape", () => {
    const { shapes } = open(shapeXml(ROUNDED_CORNER));
    expect(shapes).toHaveLength(1);
    expect((shapes[0] as PathShape).toSvgPath()).toBe(
      "M100 100L340 100Q400 100 400 160C400 280 370 370 280 400A15 18 10 0 1 100 370Z"
    );
  });

  it("gives the foreground the style set by the background, and the default width of mxGraph", () => {
    const [first, second] = open(
      shapeXml('<fillcolor color="#ff0000"/><rect w="9" h="9"/>', '<fillstroke/><ellipse w="9" h="9"/><fillstroke/>')
    ).shapes;
    expect(first).toBeInstanceOf(Rectangle);
    expect(second).toBeInstanceOf(Ellipse);
    expect([first.fillColor, second.fillColor]).toEqual(["#ff0000", "#ff0000"]);
    expect([first.lineWidth, second.lineWidth]).toEqual([1, 1]);
  });

  it("reads a dash pattern only when the line is dashed", () => {
    const dash = '<dashpattern pattern="5 5"/>';
    const read = (tags: string) => open(shapeXml(tags + OPEN_LINE)).shapes[0].getLineStyle();
    expect(read(dash)).toBe("solid");
    expect(read(`<dashed dashed="1"/>${dash}`)).toBe("dashed");
  });

  it("reads nothing from an XML that is not valid, and gives it back", () => {
    const collection = open("<shape><background>");
    expect(collection.shapes).toEqual([]);
    expect(collection.toXML()).toBe("<shape><background>");
  });
});

describe("changing a shape", () => {
  const TWO = shapeXml(
    '<strokecolor color="#111111"/><fillcolor color="#222222"/>' + ROUNDED_CORNER + '<rect x="1" y="2" w="3" h="4"/><fillstroke/>'
  );

  it("moves every point of a path, and nothing else", () => {
    const collection = open(TWO);
    ShapeUtils.translateShape(collection.shapes[0], 30, -15);
    const operations = render(collection.toXML());
    expect(operations.slice(0, 7)).toEqual([
      "begin", "moveTo 10 -5", "lineTo 90 -5", "quadTo 110 -5 110 15",
      "curveTo 110 55 100 85 70 95", "arcTo 5 6 10 0 1 10 85", "close",
    ]);
    expect(operations.slice(7)).toEqual(render(TWO).slice(7));
  });

  it("colors one shape without coloring the next ones", () => {
    const collection = open(TWO);
    collection.shapes[0].setFillColor("#00ff00");
    collection.shapes[0].setLineWidth(4);
    const paints = render(collection.toXML()).filter((operation) => operation.startsWith("fillstroke"));
    expect(paints).toEqual(["fillstroke #00ff00 #111111 4 false false", "fillstroke #222222 #111111 1 false false"]);
  });

  it("fills an open line only when a fill color is chosen", () => {
    const collection = open(shapeXml(OPEN_LINE));
    collection.shapes[0].setLineColor("#ff0000");
    expect(render(collection.toXML()).pop()).toBe("stroke #ff0000 1 false false");
    collection.shapes[0].setFillColor("#ffffff");
    expect(render(collection.toXML()).pop()).toBe("fillstroke #ffffff #ff0000 1 false false");
  });

  it("does not pile up tags when the same style changes again", () => {
    const collection = open(TWO);
    collection.shapes[0].setLineColor("#aaaaaa");
    const again = open(collection.toXML());
    again.shapes[0].setLineColor("#bbbbbb");
    const xml = again.toXML();
    expect(xml.match(/<save\/>/g)).toHaveLength(1);
    expect(xml).not.toContain("#aaaaaa");
    expect(xml).toContain("#bbbbbb");
  });

  it("removes a shape with what paints it", () => {
    const collection = open(TWO);
    collection.deleteShape(collection.shapes[0]);
    expect(render(collection.toXML())).toEqual(render(TWO).slice(8));
  });

  it("edits a text, with its special characters", () => {
    const collection = open(shapeXml("", '<text str="a" x="1" y="2" align="center"/>'));
    const text = collection.shapes[0] as TextElement;
    text.updateContent('é & "b" < → 😀');
    text.setFillColor("#ff0000");
    const xml = collection.toXML();
    expect(() => btoa(xml)).not.toThrow();
    expect(xml).toContain('align="center"');
    expect(render(xml)).toEqual(['text 1 2 é & "b" < → 😀 #ff0000 11']);
  });
});

describe("a new drawing", () => {
  it("is read back as it was drawn", () => {
    const collection = new ShapeCollection();
    const polygon = new Polygon(100, 100);
    polygon.addPoint(200, 100);
    polygon.addPoint(200, 200);
    polygon.addPoint(101, 101);
    polygon.closePolygon();
    const curve = new BezierCurve(100, 100, 400, 400);
    curve.setLineStyle("dotted");
    [new Rectangle(100, 100, 30, 60), new Triangle(100, 100, 60, 60), polygon, new Line(100, 100, 130, 160),
      new TextElement(130, 160, "a < b"), curve].forEach((shape) => collection.addShape(shape));

    const xml = collection.toXML();
    const read = open(xml);

    expect(read.shapes.map((shape) => shape.getType())).toEqual([
      "rectangle", "polygon", "polygon", "line", "curve", "text",
    ]);
    expect(read.shapes.map((shape) => shape.hasFill)).toEqual([true, true, true, false, false, true]);
    expect(read.shapes[4].getLineStyle()).toBe("dotted");
    expect((read.shapes[5] as TextElement).content).toBe("a < b");
    expect(read.isModified()).toBe(false);
  });

  it("writes the connectors that are added or removed", () => {
    const collection = open(shapeXml(OPEN_LINE));
    collection.changeConnections(4);
    expect(open(collection.toXML()).connectorsCount).toBe(4);
    collection.changeConnections(0);
    expect(collection.toXML()).not.toContain("constraint");
  });
});

// Real languages stay out of this public repository. To check them, export the
// "language" table as a JSON array and give its path in LANGUAGES_FILE.
const languagesFile = process.env.LANGUAGES_FILE;
const describeRealLanguages =
  languagesFile && existsSync(languagesFile) ? describe : describe.skip;

describeRealLanguages("drawings of real languages", () => {
  const languages: any[] = languagesFile ? JSON.parse(readFileSync(languagesFile, "utf8")) : [];
  const drawings = languages.flatMap(({ id, concreteSyntax }) =>
    Object.entries<any>(concreteSyntax?.elements ?? {})
      .filter(([, element]) => element.draw)
      .map(([name, element]) => [`${id} ${name}`, atob(element.draw)])
  );

  it.each(drawings)("%s is drawn as before", (_, xml) => {
    expect(open(xml).toXML()).toBe(xml);
    const operations = render(xml);
    expect(operations.length).toBeGreaterThan(0);
    expect(render(rewrite(xml)).slice(0, operations.length)).toEqual(operations);
  });
});
