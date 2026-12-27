import { Shape } from './Shape';

export class Ellipse extends Shape {
  protected drawShape(ctx: CanvasRenderingContext2D): void {
    const outline = new Path2D();
    outline.ellipse(
      this.x + this.width / 2,
      this.y + this.height / 2,
      Math.abs(this.width) / 2,
      Math.abs(this.height) / 2,
      0,
      0,
      2 * Math.PI
    );
    this.paint(ctx, outline);
  }

  getType(): string {
    return 'ellipse';
  }
}
