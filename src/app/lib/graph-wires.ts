import type { GraphEdge, GraphNode } from "./transfer-graph";

export type GraphPort = {
  node: string;
  direction: "input" | "output";
  input: number;
};
export const GRAPH_NODE_WIDTH = 260;
export const PORT_OFFSET_Y = 71;

export type GraphPoint = { x: number; y: number };
export type GraphNodeOption<Kind extends string> = {
  kind: Kind;
  label: string;
  inputs: readonly { name: string; type: string }[];
  output: string | null;
  singleton?: boolean;
};
export type GraphNodeChoice<Kind extends string> = {
  kind: Kind;
  label: string;
  input?: number;
  portLabel?: string;
};

export function compatibleGraphNodes<Kind extends string>(
  options: readonly GraphNodeOption<Kind>[],
  anchor: GraphPort,
  source: GraphNodeOption<Kind>,
): GraphNodeChoice<Kind>[] {
  if (anchor.direction === "input") {
    const type = source.inputs[anchor.input]?.type;
    return options
      .filter((option) => option.output === type)
      .map(({ kind, label }) => ({ kind, label }));
  }
  return options.flatMap(({ kind, label, inputs }) =>
    inputs.flatMap((port, input) =>
      port.type === source.output
        ? [{ kind, label, input, portLabel: port.name }]
        : [],
    ),
  );
}

export function graphNodePosition(
  point: GraphPoint,
  anchor?: GraphPort,
  input = 0,
): GraphPoint {
  return {
    x: Math.max(
      10,
      Math.round(
        point.x - (anchor?.direction === "input" ? GRAPH_NODE_WIDTH : 0),
      ),
    ),
    y: Math.max(
      10,
      Math.round(
        point.y -
          (anchor
            ? PORT_OFFSET_Y + (anchor.direction === "output" ? input * 32 : 0)
            : 0),
      ),
    ),
  };
}

export function edgeToNewNode(
  anchor: GraphPort,
  id: string,
  input = 0,
): GraphEdge {
  return anchor.direction === "output"
    ? { from: anchor.node, to: id, input }
    : { from: id, to: anchor.node, input: anchor.input };
}

/** Normalize both drag directions into the same typed edge. */
export function edgeBetweenPorts(a: GraphPort, b: GraphPort): GraphEdge | null {
  if (a.direction === b.direction) return null;
  const output = a.direction === "output" ? a : b;
  const input = a.direction === "input" ? a : b;
  return { from: output.node, to: input.node, input: input.input };
}
export function portPoint(
  nodes: Pick<GraphNode, "id" | "x" | "y">[],
  port: GraphPort,
): { x: number; y: number } | null {
  const node = nodes.find((item) => item.id === port.node);
  return node
    ? {
        x: node.x + (port.direction === "output" ? GRAPH_NODE_WIDTH : 0),
        y:
          node.y +
          PORT_OFFSET_Y +
          (port.direction === "input" ? port.input * 32 : 0),
      }
    : null;
}
export function wireCurve(
  from: { x: number; y: number },
  to: { x: number; y: number },
): string {
  const bend = Math.max(70, Math.abs(to.x - from.x) / 2);
  return `M${from.x},${from.y} C${from.x + bend},${from.y} ${to.x - bend},${to.y} ${to.x},${to.y}`;
}
