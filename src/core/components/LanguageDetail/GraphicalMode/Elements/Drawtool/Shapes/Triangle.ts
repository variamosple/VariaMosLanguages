import { Shape } from './Shape';

export class Triangle extends Shape {
  protected drawShape(ctx: CanvasRenderingContext2D): void {
    const outline = new Path2D();
    outline.moveTo(this.x, this.y + this.height);
    outline.lineTo(this.x + this.width / 2, this.y);
    outline.lineTo(this.x + this.width, this.y + this.height);
    outline.closePath();
    this.paint(ctx, outline);
  }

  getType(): string {
    return 'triangle';
  }
}