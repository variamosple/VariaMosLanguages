import { Shape } from './Shape';

export class Polygon extends Shape{
  points: { x: number, y: number }[];  // Array de vértices del polígono
  isClosed: boolean;
  tempPoint: { x: number, y: number } | null = null;

  constructor(
    x: number, 
    y: number, 
    fillColor: string = "#ffffff", 
    lineColor: string = "#000000",
    lineStyle: number[] = []
  ) {
    super(x, y, undefined, undefined, fillColor, lineColor, lineStyle);
    this.points = [{ x, y }];  // El primer punto se inicializa con las coordenadas iniciales
    this.hasFill = false;  // Painted once closed
    this.isClosed = false;  // Inicializa el polígono como abierto
    this.tempPoint = null;
  }

  protected drawShape(ctx: CanvasRenderingContext2D): void {
    if (this.points.length < 2) return;
    const outline = new Path2D();
    this.points.forEach(({ x, y }) => outline.lineTo(x, y));
    // Provisional line to the cursor
    if (this.tempPoint) outline.lineTo(this.tempPoint.x, this.tempPoint.y);
    if (this.isClosed) outline.closePath();
    this.paint(ctx, outline);
  }

  addPoint(x: number, y: number){
    this.points.push({ x, y });
  }

  closePolygon() {
    if (this.points.length > 2) {
      const startPoint = this.points[0];
      const endPoint = this.points[this.points.length - 1];
  
      // Si el último punto está cerca del primero, cierra el polígono
      const distance = Math.sqrt(
        Math.pow(startPoint.x - endPoint.x, 2) + Math.pow(startPoint.y - endPoint.y, 2)
      );
  
      if (distance < 10) {  // Umbral de cierre
        this.points.pop();  // Eliminar el último punto añadido
        this.isClosed = true;
        this.hasFill = true;
      }
    }
  }

  updateTempPoint(x: number, y: number) {
      this.tempPoint = { x, y };
  }

  contains(x: number, y: number): boolean {
    // An open line without fill is picked on its segments
    if (this.isNearOutline(x, y)) return true;
    if (!this.hasFill) return false;
    // Algoritmo de ray-casting para determinar si el punto está dentro del polígono
    let inside = false;
    for (let i = 0, j = this.points.length - 1; i < this.points.length; j = i++) {
      const xi = this.points[i].x, yi = this.points[i].y;
      const xj = this.points[j].x, yj = this.points[j].y;
  
      const intersect = ((yi > y) !== (yj > y)) &&
                        (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  private isNearOutline(x: number, y: number): boolean {
    return this.points.some((end, index) => {
      if (index === 0 && !this.isClosed) return false;
      const start = this.points[(index || this.points.length) - 1];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const position = ((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy || 1);
      const t = Math.min(1, Math.max(0, position));
      return Math.hypot(start.x + t * dx - x, start.y + t * dy - y) < 5;
    });
  }

  drawResizeHandles(ctx: CanvasRenderingContext2D) {
    this.points.forEach(point => {  
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI); // Handle en cada vértice
      ctx.fillStyle = '#00BFFF';
      ctx.fill();
      ctx.closePath();
    });
  }

  getResizeHandles(): { x: number, y: number }[] {
    // En polígonos, los handles son los vértices
    return this.points;
  }

  isOverHandle(mouseX: number, mouseY: number): boolean {
    // Verifica si el mouse está cerca de alguno de los vértices (handles)
    return this.points.some(point => {
        return (
            mouseX >= point.x - 5 && mouseX <= point.x + 5 &&
            mouseY >= point.y - 5 && mouseY <= point.y + 5
        );
    });
  }

  getType(): string {
    return 'polygon';
  }
    
}