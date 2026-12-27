import { Line } from "./Line";
import { BezierCurve } from "./BezierCurve";
import { Triangle } from "./Triangle";
import { Shape } from "./Shape";
import { Polygon } from "./Polygon";
import { PathShape } from "./PathShape";
import { Drawing, getShapeNode, isDrawingChanged, readDrawing, writeDrawing } from "./ShapeXml";

export class ShapeCollection {
    shapes: Shape[] = [];
    connectionsXML: string = "";
    // The XML the shapes were read from, if any
    private source: string = "";
    private sourceConnectionsXML: string = "";
    private drawing?: Drawing;
    connectorsCount: number = 0;
    scale: number;

    constructor(scale: number = 1) {
        this.scale = scale;
    }

    getScaleFactor(): number {
        return this.scale;
    }

    addShape(shape: Shape) {
        this.shapes.push(shape);
    }

    deleteShape(shape: Shape){
        this.shapes = this.shapes.filter(s => s !== shape);
        return this;
    }

    toJSON(): any {
        return this.shapes.map(shape => ({
            type: shape.getType(),
            x: shape.x,
            y: shape.y,
            width: shape.width,
            height: shape.height,
            fillColor: shape.fillColor
        }));
    }

    getArea(): { x: number, y: number, width: number, height: number } {
        // Inicializamos las variables para encontrar el bounding box de todas las figuras
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    
        // Primero, recorremos todas las figuras para calcular el bounding box global
        this.shapes.forEach(shape => {
            switch (shape.getType()) {
                case 'rectangle':
                case 'ellipse':
                    minX = Math.min(minX, shape.x);
                    minY = Math.min(minY, shape.y);
                    maxX = Math.max(maxX, shape.x + shape.width);
                    maxY = Math.max(maxY, shape.y + shape.height);
                    break;
                case 'line':
                    const line = shape as Line;
                    minX = Math.min(minX, line.x, line.x2);
                    minY = Math.min(minY, line.y, line.y2);
                    maxX = Math.max(maxX, line.x, line.x2);
                    maxY = Math.max(maxY, line.y, line.y2);
                    break;
                case 'curve':
                    const curve = shape as BezierCurve;
                
                    // Puntos iniciales y finales
                    const points = [
                        { x: curve.x, y: curve.y },
                        { x: curve.x2, y: curve.y2 }
                    ];
                
                    // Derivada para X e Y
                    const getBezierDerivativeRoots = (p0: number, p1: number, p2: number, p3: number): number[] => {
                        const a = -3 * p0 + 9 * p1 - 9 * p2 + 3 * p3;
                        const b = 6 * p0 - 12 * p1 + 6 * p2;
                        const c = -3 * p0 + 3 * p1;
                
                        const roots = [];
                        if (a === 0) { // Ecuación cuadrática (si 'a' es cero)
                            if (b !== 0) {
                                roots.push(-c / b);
                            }
                        } else { // Ecuación cuadrática normal
                            const discriminant = b * b - 4 * a * c;
                            if (discriminant >= 0) {
                                const sqrtDisc = Math.sqrt(discriminant);
                                roots.push((-b + sqrtDisc) / (2 * a));
                                roots.push((-b - sqrtDisc) / (2 * a));
                            }
                        }
                
                        return roots.filter(t => t >= 0 && t <= 1); // Solo valores entre 0 y 1
                    };
                
                    // Calcular raíces para X e Y
                    const rootsX = getBezierDerivativeRoots(curve.x, curve.controlPoint1.x, curve.controlPoint2.x, curve.x2);
                    const rootsY = getBezierDerivativeRoots(curve.y, curve.controlPoint1.y, curve.controlPoint2.y, curve.y2);
                
                    // Evaluar puntos críticos en la curva
                    const evaluateBezier = (t: number, p0: number, p1: number, p2: number, p3: number): number => {
                        return Math.pow(1 - t, 3) * p0 +
                                3 * Math.pow(1 - t, 2) * t * p1 +
                                3 * (1 - t) * Math.pow(t, 2) * p2 +
                                Math.pow(t, 3) * p3;
                    };
                
                    rootsX.forEach(t => {
                        points.push({ 
                            x: evaluateBezier(t, curve.x, curve.controlPoint1.x, curve.controlPoint2.x, curve.x2),
                            y: evaluateBezier(t, curve.y, curve.controlPoint1.y, curve.controlPoint2.y, curve.y2)
                        });
                    });
                
                    rootsY.forEach(t => {
                        points.push({ 
                            x: evaluateBezier(t, curve.x, curve.controlPoint1.x, curve.controlPoint2.x, curve.x2),
                            y: evaluateBezier(t, curve.y, curve.controlPoint1.y, curve.controlPoint2.y, curve.y2)
                        });
                    });
                
                    // Calcular límites
                    points.forEach(point => {
                        minX = Math.min(minX, point.x);
                        minY = Math.min(minY, point.y);
                        maxX = Math.max(maxX, point.x);
                        maxY = Math.max(maxY, point.y);
                    });
                    break;                    
                case 'triangle':
                    const triangle = shape as Triangle;
                    minX = Math.min(minX, triangle.x, triangle.x + triangle.width / 2, triangle.x + triangle.width);
                    minY = Math.min(minY, triangle.y, triangle.y + triangle.height);
                    maxX = Math.max(maxX, triangle.x, triangle.x + triangle.width / 2, triangle.x + triangle.width);
                    maxY = Math.max(maxY, triangle.y, triangle.y + triangle.height);
                    break;
                case 'polygon':
                    const polygon = shape as Polygon;
                    polygon.points.forEach(point => {
                        minX = Math.min(minX, point.x);
                        minY = Math.min(minY, point.y);
                        maxX = Math.max(maxX, point.x);
                        maxY = Math.max(maxY, point.y);
                    });
                    break;
                case 'path':
                    (shape as PathShape).getOutline().forEach(point => {
                        minX = Math.min(minX, point.x);
                        minY = Math.min(minY, point.y);
                        maxX = Math.max(maxX, point.x);
                        maxY = Math.max(maxY, point.y);
                    });
                    break;
                default:
                    minX = minY = maxX = maxY = 0
                    break;
            }
        });
        
        return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }

    // Nothing to write as long as this is false: the source is still right
    isModified(): boolean {
        return this.connectionsXML !== this.sourceConnectionsXML || isDrawingChanged(this.drawing, this.shapes);
    }

    toXML(): string {
        this.scale = 1/3;
        if (this.drawing && !this.isModified()) return this.source;
        const connections = this.connectionsXML === this.sourceConnectionsXML ? undefined : this.connectionsXML;
        return writeDrawing(this.drawing, this.shapes, connections);
    }

    // Método para obtener y crear figuras a partir de un XML
    fromXML(xml: string): void {
        this.source = xml;
        this.drawing = readDrawing(xml);
        this.shapes = this.drawing.sources.map(({ shape }) => shape);

        // Extraer y almacenar conexiones
        const connectionsNode = getShapeNode(this.drawing.document)?.getElementsByTagName("connections")[0];
        if (connectionsNode) {
            this.connectionsXML = new XMLSerializer().serializeToString(connectionsNode);
            this.sourceConnectionsXML = this.connectionsXML;

            // Contar el número de conectores
            this.countConnectors(connectionsNode.getElementsByTagName("constraint"));
        }
    }

    countConnectors(constraintNodes: HTMLCollectionOf<Element>): void {
        // Inicializar el contador de conectores
        this.connectorsCount = 0;

        // Retornar si no hay nodos de conexión
        if (constraintNodes.length === 0) {
            this.connectorsCount = 0;
            return;
        };

        // Contar el número de conectores
        for (let i = 0; i < constraintNodes.length; i++) {
            const constraint = constraintNodes[i];
            const x = constraint.getAttribute("x");
            const y = constraint.getAttribute("y");

            // Verifica si los valores de x e y son 0, 0.5, o 1
            if (["0", "0.25", "0.5", "0.75", "1"].includes(x) && ["0", "0.25", "0.5", "0.75", "1"].includes(y)) {
                this.connectorsCount++;
            }
        }
    }

    changeConnections(newConnections: number): void {
        // Verificar si el número de conectores no cambió
        if (newConnections === this.connectorsCount) return;

        if (!this.connectionsXML.includes('<connections>')) {
            this.connectionsXML += '\n<connections>\n</connections>';
        }
    
        // Función para verificar si una constraint ya existe en connectionsXML
        const constraintExists = (x: string, y: string): boolean => {
            const regex = new RegExp(`<constraint x="${x}" y="${y}" perimeter="0"/>`);
            return regex.test(this.connectionsXML);
        };
    
        // Función para agregar una nueva constraint si no existe
        const addConstraint = (x: string, y: string): void => {
            if (!constraintExists(x, y)) {
                const newConstraint = `<constraint x="${x}" y="${y}" perimeter="0"/>`;
                const closingTag = '</connections>';
                // Insertar antes del cierre de la etiqueta <connections>
                this.connectionsXML = this.connectionsXML.replace(closingTag, `    ${newConstraint}\n${closingTag}`);
            }
        };
    
        // Función para eliminar todas las constraints que coincidan con los valores predeterminados
        const removeDefaultConstraints = (defaultConstraints: Array<{ x: string; y: string }>): void => {
            // Crear un Set con las constraints predeterminadas (para comparación rápida)
            const defaultSet = new Set(
                defaultConstraints.map(({ x, y }) => `<constraint x="${x}" y="${y}" perimeter="0"/>`)
            );
        
            // Extraer solo las constraints personalizadas (no en el set predeterminado)
            const connectionsMatch = this.connectionsXML.match(/<connections>([\s\S]*?)<\/connections>/);
            if (connectionsMatch) {
                const allConstraints = connectionsMatch[1]
                    .trim()
                    .split(/\n/)
                    .filter((line) => line.trim() !== "");
        
                const customConstraints = allConstraints.filter((line) => !defaultSet.has(line.trim()));
        
                // Si hay constraints personalizadas, reconstruir la etiqueta <connections>
                if (customConstraints.length > 0) {
                    const newConnections = `<connections>\n    ${customConstraints.join("\n    ")}\n</connections>`;
                    this.connectionsXML = this.connectionsXML.replace(/<connections>[\s\S]*?<\/connections>/, newConnections);
                } else {
                    // Si no hay constraints personalizadas, eliminar toda la etiqueta <connections>
                    this.connectionsXML = this.connectionsXML.replace(/<connections>[\s\S]*?<\/connections>/, "");
                }
            }
        };          
    
        // Casos para agregar más conectores
        if (newConnections > this.connectorsCount) {
            switch (newConnections) {
                case 4:
                    // Agregar los conectores centrales
                    [
                        { x: "0.5", y: "0" },
                        { x: "0.5", y: "1" },
                        { x: "0", y: "0.5" },
                        { x: "1", y: "0.5" }
                    ].forEach(({ x, y }) => addConstraint(x, y));
                    break;
                case 8:
                    // Agregar los conectores centrales y las esquinas
                    [
                        { x: "0.5", y: "0" },
                        { x: "0.5", y: "1" },
                        { x: "0", y: "0.5" },
                        { x: "1", y: "0.5" },
                        { x: "0", y: "0" },
                        { x: "1", y: "0" },
                        { x: "1", y: "1" },
                        { x: "0", y: "1" }
                    ].forEach(({ x, y }) => addConstraint(x, y));
                    break;
                case 16:
                    // Agregar todos los conectores
                    [
                        { x: "0.5", y: "0" },
                        { x: "0.5", y: "1" },
                        { x: "0", y: "0.5" },
                        { x: "1", y: "0.5" },
                        { x: "0", y: "0" },
                        { x: "1", y: "0" },
                        { x: "1", y: "1" },
                        { x: "0", y: "1" },
                        { x: "0.25", y: "0.25" },
                        { x: "0.75", y: "0.25" },
                        { x: "0.25", y: "0.75" },
                        { x: "0.75", y: "0.75" },
                        { x: "0", y: "0.25" },
                        { x: "1", y: "0.25" },
                        { x: "1", y: "0.75" },
                        { x: "0", y: "0.75" }
                    ].forEach(({ x, y }) => addConstraint(x, y));
                    break;
            }
        }
    
        // Casos para eliminar conectores
        if (newConnections < this.connectorsCount) {
            switch (newConnections) {
                case 0:
                    // Eliminar todas las constraints predeterminadas, conservar las personalizadas
                    const defaultConstraints = [
                        { x: "0.5", y: "0" },
                        { x: "0.5", y: "1" },
                        { x: "0", y: "0.5" },
                        { x: "1", y: "0.5" },
                        { x: "0", y: "0" },
                        { x: "1", y: "0" },
                        { x: "1", y: "1" },
                        { x: "0", y: "1" },
                        { x: "0.25", y: "0.25" },
                        { x: "0.75", y: "0.25" },
                        { x: "0.25", y: "0.75" },
                        { x: "0.75", y: "0.75" },
                        { x: "0", y: "0.25" },
                        { x: "1", y: "0.25" },
                        { x: "1", y: "0.75" },
                        { x: "0", y: "0.75" }
                    ];
                    removeDefaultConstraints(defaultConstraints);
                    break;
                case 4:
                    // Eliminar las esquinas, conservar los puntos centrales y las personalizadas
                    const cornerConstraints = [
                        { x: "0", y: "0" },
                        { x: "1", y: "0" },
                        { x: "1", y: "1" },
                        { x: "0", y: "1" }
                    ];
                    removeDefaultConstraints(cornerConstraints);
                    break;
                case 8:
                    // Eliminar los conectores del 25% y 75%, conservar los puntos centrales y las personalizadas
                    const quarterConstraints = [
                        { x: "0.25", y: "0.25" },
                        { x: "0.75", y: "0.25" },
                        { x: "0.25", y: "0.75" },
                        { x: "0.75", y: "0.75" }
                    ];
                    removeDefaultConstraints(quarterConstraints);
                    break;
            }
        }
    
        // Actualizar el número de conectores
        this.connectorsCount = newConnections;
    }

}
