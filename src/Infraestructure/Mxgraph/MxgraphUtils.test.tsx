import MxgraphUtils from "./MxgraphUtils";
import mx from "./mxgraph";
import { Model } from "../../Domain/ProductLineEngineering/Entities/Model";

function createGraph() {
    return new mx.mxGraph(document.createElement("div"));
}

function createNode(uid?: string) {
    const node = mx.mxUtils.createXmlDocument().createElement("Type");
    if (uid) node.setAttribute("uid", uid);
    return node;
}

function insertVertex(graph, uid?: string, parent = graph.getDefaultParent()) {
    return graph.insertVertex(parent, null, createNode(uid), 0, 0, 40, 50);
}

function insertEdge(graph, uid: string, source, target, parent = graph.getDefaultParent()) {
    return graph.insertEdge(parent, null, createNode(uid), source, target);
}

const model = new Model("Model Id", "Model Name", "Type");

describe('Testing deleteSelection', function () {
    test('Only the selected cells are removed, with their edges', () => {
        const graph = createGraph();
        const kept = insertVertex(graph, "kept");
        const removed = insertVertex(graph, "removed");
        insertEdge(graph, "edge", kept, removed);
        graph.setSelectionCell(removed);

        MxgraphUtils.deleteSelection(graph, model);

        expect(graph.getChildVertices(graph.getDefaultParent())).toEqual([kept]);
        expect(graph.getChildEdges(graph.getDefaultParent())).toEqual([]);
        expect(graph.getSelectionCells()).toEqual([]);
    })

    test('Nothing is removed from a disabled graph', () => {
        const graph = createGraph();
        const vertex = insertVertex(graph, "vertex");
        graph.setSelectionCell(vertex);
        graph.setEnabled(false);

        MxgraphUtils.deleteSelection(graph, model);

        expect(graph.getChildVertices(graph.getDefaultParent())).toEqual([vertex]);
    })
})

describe('Testing findVerticeById', function () {
    test('A vertex is found at any depth, null otherwise', () => {
        const graph = createGraph();
        const parent = insertVertex(graph, "parent");
        const child = insertVertex(graph, "child", parent);

        expect(MxgraphUtils.findVerticeById(graph, "parent", null)).toBe(parent);
        expect(MxgraphUtils.findVerticeById(graph, "child", null)).toBe(child);
        expect(MxgraphUtils.findVerticeById(graph, "missing", null)).toBeNull();
    })
})

describe('Testing findEdgeById', function () {
    test('An edge is found among the edges of its parent, null otherwise', () => {
        const graph = createGraph();
        const source = insertVertex(graph, "source");
        const target = insertVertex(graph, "target");
        insertEdge(graph, "other", target, source);
        const edge = insertEdge(graph, "edge", source, target);

        expect(MxgraphUtils.findEdgeById(graph, "edge", null)).toBe(edge);
        expect(MxgraphUtils.findEdgeById(graph, "source", null)).toBeNull();
    })
})

describe('Testing the ids of the selection', function () {
    test('Selected cells without uid are left out', () => {
        const graph = createGraph();
        graph.setSelectionCells([insertVertex(graph, "a"), insertVertex(graph), insertVertex(graph, "b")]);

        expect(MxgraphUtils.GetSelectedElementsIds(graph, model)).toEqual(["a", "b"]);
        expect(MxgraphUtils.GetSelectedRelationshipsIds(graph, model)).toEqual(["a", "b"]);
    })
})
