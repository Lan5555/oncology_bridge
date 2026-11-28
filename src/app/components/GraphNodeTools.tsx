"use client";

import { Compass, Plus, SlidersHorizontal } from "lucide-react";
import {
  type MouseEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  compatibleGraphNodes,
  GRAPH_NODE_WIDTH,
  type GraphNodeChoice,
  type GraphNodeOption,
  type GraphPoint,
  type GraphPort,
  graphNodePosition,
} from "@/app/lib/graph-wires";
import styles from "./TransferGraph.module.css";

type NodeMenu = {
  client: GraphPoint;
  point: GraphPoint;
  anchor?: GraphPort;
  nodeId?: string;
};

export function useGraphNodeTools<Kind extends string>({
  options,
  nodes,
  world,
  canvas,
  zoom,
  disabled,
}: {
  options: GraphNodeOption<Kind>[];
  nodes: { id: string; kind: Kind }[];
  world: RefObject<HTMLDivElement | null>;
  canvas: RefObject<HTMLElement | null>;
  zoom: number;
  disabled: boolean;
}) {
  const [menu, setMenu] = useState<NodeMenu | null>(null);
  const available = options.filter(
    (option) =>
      !option.singleton || !nodes.some((node) => node.kind === option.kind),
  );
  const choices = (anchor?: GraphPort) => {
    if (!anchor) return available;
    const node = nodes.find(({ id }) => id === anchor.node);
    const source = options.find(({ kind }) => kind === node?.kind);
    return source ? compatibleGraphNodes(available, anchor, source) : [];
  };

  return {
    menu: disabled ? null : menu,
    choices,
    close: () => setMenu(null),
    openPalette: (event: MouseEvent<HTMLButtonElement>) => {
      if (disabled || !canvas.current) return;
      const trigger = event.currentTarget.getBoundingClientRect();
      setMenu({
        client: { x: trigger.left, y: trigger.bottom + 6 },
        point: {
          x: canvas.current.scrollLeft / zoom + 40,
          y: canvas.current.scrollTop / zoom + 60,
        },
      });
    },
    openDrop: (anchor: GraphPort, point: GraphPoint, client: GraphPoint) => {
      if (disabled || !choices(anchor).length) return false;
      setMenu({ anchor, point, client });
      return true;
    },
    openContext: (event: MouseEvent<HTMLElement>) => {
      if (
        !(event.target instanceof Element) ||
        event.target.closest("input, textarea, select, [contenteditable]")
      )
        return;
      event.preventDefault();
      if (disabled || !world.current) return;
      const target = event.target.getBoundingClientRect();
      const x = event.clientX || target.left + Math.min(24, target.width / 2);
      const y = event.clientY || target.top + Math.min(24, target.height / 2);
      const rect = world.current.getBoundingClientRect();
      setMenu({
        client: { x, y },
        point: { x: (x - rect.left) / zoom, y: (y - rect.top) / zoom },
        nodeId:
          event.target.closest<HTMLElement>("[data-graph-node]")?.dataset
            .graphNode,
      });
    },
  };
}

export function GraphNodeMenu<Kind extends string>({
  menu,
  choices,
  onClose,
  onAdd,
  onEdit,
}: {
  menu: NodeMenu;
  choices: GraphNodeChoice<Kind>[];
  onClose: () => void;
  onAdd: (
    choice: GraphNodeChoice<Kind>,
    point: GraphPoint,
    anchor?: GraphPort,
  ) => void;
  onEdit: (nodeId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const visible = choices.filter((choice) =>
    `${choice.label} ${choice.portLabel ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: The popup keeps the close callback for its own lifetime.
  useEffect(() => {
    const previous = document.activeElement;
    if (window.matchMedia("(pointer: coarse)").matches) panel.current?.focus();
    else search.current?.focus();
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target)
      )
        onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      tabIndex={-1}
      aria-label={menu.anchor ? "Add a compatible node" : "Graph actions"}
      className={styles.nodeMenu}
      style={{
        left: Math.max(
          8,
          Math.min(
            menu.client.x,
            window.innerWidth - Math.min(302, window.innerWidth - 16) - 8,
          ),
        ),
        top: Math.max(
          8,
          Math.min(
            menu.client.y,
            window.innerHeight - Math.min(350, window.innerHeight - 16) - 8,
          ),
        ),
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {menu.nodeId && (
        <button
          type="button"
          className={styles.menuAction}
          onClick={() => {
            if (menu.nodeId) onEdit(menu.nodeId);
            onClose();
          }}
        >
          <SlidersHorizontal size={15} aria-hidden="true" /> Edit properties
        </button>
      )}
      <label className={styles.menuLabel}>
        {menu.anchor ? "Add a compatible node" : "Add a node"}
        <input
          ref={search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a node"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              panel.current
                ?.querySelector<HTMLButtonElement>("[data-node-choice]")
                ?.focus();
            }
          }}
        />
      </label>
      <div className={styles.menuChoices}>
        {visible.map((choice) => (
          <button
            key={`${choice.kind}-${choice.input ?? "out"}`}
            type="button"
            data-node-choice=""
            className={styles.menuAction}
            onClick={() => {
              onAdd(
                choice,
                graphNodePosition(menu.point, menu.anchor, choice.input),
                menu.anchor,
              );
              onClose();
            }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>
              {choice.label}
              {choice.portLabel && <small>{choice.portLabel}</small>}
            </span>
          </button>
        ))}
        {!visible.length && <p>No matching nodes.</p>}
      </div>
    </div>,
    document.body,
  );
}

export function GraphNodeHint({
  point,
  anchor,
  choice,
  width,
  height,
}: {
  point: GraphPoint;
  anchor: GraphPort;
  choice: GraphNodeChoice<string>;
  width: number;
  height: number;
}) {
  const position = graphNodePosition(point, anchor, choice.input);
  const hintHeight = Math.max(100, 95 + (choice.input ?? 0) * 32);
  return (
    <div
      aria-hidden="true"
      className={styles.nodeHint}
      style={{
        left: Math.min(position.x, width - GRAPH_NODE_WIDTH),
        top: Math.min(position.y, height - hintHeight),
        width: GRAPH_NODE_WIDTH,
        minHeight: hintHeight,
      }}
    >
      <Plus size={16} />
      <span>
        <strong>{choice.label}</strong>
        <small>
          {choice.portLabel ?? "Connect its output"} · Release to choose
        </small>
      </span>
    </div>
  );
}

export function GraphWorkflowMap({
  nodes,
  selected,
  onSelect,
}: {
  nodes: { id: string; label: string; x: number; y: number }[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  if (nodes.length === 0) return null;
  const width = Math.max(
    600,
    ...nodes.map((node) => node.x + GRAPH_NODE_WIDTH + 30),
  );
  const height = Math.max(350, ...nodes.map((node) => node.y + 150));
  return (
    <nav className={styles.workflowMap} aria-label="Workflow map">
      <strong>
        <Compass size={13} aria-hidden="true" /> Workflow map
      </strong>
      <div className={styles.mapSurface}>
        {nodes.map((node) => (
          <button
            key={node.id}
            type="button"
            aria-label={`Jump to ${node.label}`}
            aria-current={selected === node.id ? "location" : undefined}
            title={node.label}
            style={{
              left: `${(node.x / width) * 100}%`,
              top: `${(node.y / height) * 100}%`,
              width: `${(GRAPH_NODE_WIDTH / width) * 100}%`,
            }}
            onClick={() => onSelect(node.id)}
          />
        ))}
      </div>
    </nav>
  );
}
