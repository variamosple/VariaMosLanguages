import { Shape } from "./Shape";

export interface PathPoint {
  x: number;
  y: number;
}

export interface PathCommand {
  type: "move" | "line" | "quad" | "curve" | "arc" | "close";
  // Control points first, end point last; none for "close"
  points: PathPoint[];
  // "arc" only, in canvas units
  arc?: { rx: number; ry: number; rotation: number; largeArc: number; sweep: number };
}

/**
 * A path the simpler shapes cannot hold: curves among lines, arcs, or several
 * contours. It keeps its commands in order.
 */
export class PathShape extends Shape {
  constructor(public commands: PathCommand[]) {
    super(commands[0]?.points[0]?.x ?? 0, commands[0]?.points[0]?.y ?? 0);
  }

  // The end point of each command
  get points(): PathPoint[] {
    return this.commands
      .filter(({ points }) => points.length > 0)
      .map(({ points }) => points[points.length - 1]);
  }

  // The path in the syntax of the "d" attribute of SVG
  toSvgPath(): string {
    const letters = { move: "M", line: "L", quad: "Q", curve: "C", arc: "A", close: "Z" };
    return this.commands
      .map(({ type, points, arc }) => {
        const numbers = points.flatMap(({ x, y }) => [x, y]);
        if (arc) {
          numbers.unshift(arc.rx, arc.ry, arc.rotation, arc.largeArc, arc.sweep);
        }
        return letters[type] + numbers.join(" ");
      })
      .join("");
  }

  protected drawShape(ctx: CanvasRenderingContext2D): void {
    this.paint(ctx, new Path2D(this.toSvgPath()));
  }

  contains(x: number, y: number): boolean {
    const ctx = document.createElement("canvas").getContext("2d");
    const path = new Path2D(this.toSvgPath());
    ctx.lineWidth = 10;
    return (this.hasFill && ctx.isPointInPath(path, x, y)) || ctx.isPointInStroke(path, x, y);
  }

  translate(deltaX: number, deltaY: number): void {
    this.commands.forEach(({ points }) =>
      points.forEach((point) => {
        point.x += deltaX;
        point.y += deltaY;
      })
    );
  }

  // Points of the outline, to find the area it covers
  getOutline(): PathPoint[] {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", this.toSvgPath());
    const steps = 200;
    const length = path.getTotalLength();
    const outline = this.points.map(({ x, y }) => ({ x, y }));
    for (let i = 0; i <= steps; i++) {
      const { x, y } = path.getPointAtLength((length * i) / steps);
      outline.push({ x, y });
    }
    return outline;
  }

  getResizeHandles(): PathPoint[] {
    return this.points;
  }

  getType(): string {
    return "path";
  }
}
