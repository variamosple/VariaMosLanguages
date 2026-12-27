import { Shape } from "./Shape";

export class Rectangle extends Shape {
  protected drawShape(ctx: CanvasRenderingContext2D): void {
    const outline = new Path2D();
    outline.rect(this.x, this.y, this.width, this.height);
    this.paint(ctx, outline);
  }

    getType(): string {
      return 'rectangle';
    }
  }