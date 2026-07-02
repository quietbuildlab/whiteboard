import { useState, useRef, useEffect, useCallback } from "react";
import {
  Pen, Eraser, Square, Circle, Minus, MoveUpRight,
  StickyNote, Undo2, Trash2, X, GripHorizontal
} from "lucide-react";

// ---------- constants ----------
const MARKERS = [
  { name: "Black", hex: "#1f2430" },
  { name: "Blue", hex: "#2456d6" },
  { name: "Red", hex: "#d63b3b" },
  { name: "Green", hex: "#1e8a4c" },
  { name: "Orange", hex: "#e07b18" },
  { name: "Purple", hex: "#7a3fd1" },
];
const NOTE_COLORS = ["#fef3a0", "#ffd6e0", "#c9e9ff", "#d5f5c6", "#ffe0b8"];
const WIDTHS = [2, 4, 8];

const TOOLS = [
  { id: "pen", icon: Pen, label: "Pen" },
  { id: "eraser", icon: Eraser, label: "Eraser" },
  { id: "rect", icon: Square, label: "Rectangle" },
  { id: "ellipse", icon: Circle, label: "Ellipse" },
  { id: "line", icon: Minus, label: "Line" },
  { id: "arrow", icon: MoveUpRight, label: "Arrow" },
  { id: "note", icon: StickyNote, label: "Sticky note" },
];

let idCounter = 1;
const nextId = () => `el_${idCounter++}`;

// ---------- drawing helpers ----------
function drawElement(ctx, el) {
  ctx.strokeStyle = el.color;
  ctx.lineWidth = el.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (el.type === "stroke") {
    if (el.points.length < 2) {
      const p = el.points[0];
      if (!p) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, el.width / 2, 0, Math.PI * 2);
      ctx.fillStyle = el.color;
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(el.points[0].x, el.points[0].y);
    for (let i = 1; i < el.points.length - 1; i++) {
      const midX = (el.points[i].x + el.points[i + 1].x) / 2;
      const midY = (el.points[i].y + el.points[i + 1].y) / 2;
      ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, midX, midY);
    }
    const last = el.points[el.points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  } else if (el.type === "rect") {
    ctx.strokeRect(
      Math.min(el.x1, el.x2),
      Math.min(el.y1, el.y2),
      Math.abs(el.x2 - el.x1),
      Math.abs(el.y2 - el.y1)
    );
  } else if (el.type === "ellipse") {
    ctx.beginPath();
    ctx.ellipse(
      (el.x1 + el.x2) / 2,
      (el.y1 + el.y2) / 2,
      Math.abs(el.x2 - el.x1) / 2,
      Math.abs(el.y2 - el.y1) / 2,
      0, 0, Math.PI * 2
    );
    ctx.stroke();
  } else if (el.type === "line" || el.type === "arrow") {
    ctx.beginPath();
    ctx.moveTo(el.x1, el.y1);
    ctx.lineTo(el.x2, el.y2);
    ctx.stroke();
    if (el.type === "arrow") {
      const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
      const size = 10 + el.width * 2;
      ctx.beginPath();
      ctx.moveTo(el.x2, el.y2);
      ctx.lineTo(
        el.x2 - size * Math.cos(angle - Math.PI / 6),
        el.y2 - size * Math.sin(angle - Math.PI / 6)
      );
      ctx.moveTo(el.x2, el.y2);
      ctx.lineTo(
        el.x2 - size * Math.cos(angle + Math.PI / 6),
        el.y2 - size * Math.sin(angle + Math.PI / 6)
      );
      ctx.stroke();
    }
  }
}

function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function hitTest(el, p, threshold) {
  if (el.type === "stroke") {
    for (let i = 0; i < el.points.length - 1; i++) {
      if (distToSegment(p, el.points[i], el.points[i + 1]) < threshold) return true;
    }
    return el.points.length === 1 &&
      Math.hypot(p.x - el.points[0].x, p.y - el.points[0].y) < threshold;
  }
  if (el.type === "line" || el.type === "arrow") {
    return distToSegment(p, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }) < threshold;
  }
  if (el.type === "rect") {
    const x = Math.min(el.x1, el.x2), y = Math.min(el.y1, el.y2);
    const w = Math.abs(el.x2 - el.x1), h = Math.abs(el.y2 - el.y1);
    const corners = [
      { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
    ];
    for (let i = 0; i < 4; i++) {
      if (distToSegment(p, corners[i], corners[(i + 1) % 4]) < threshold) return true;
    }
    return false;
  }
  if (el.type === "ellipse") {
    const cx = (el.x1 + el.x2) / 2, cy = (el.y1 + el.y2) / 2;
    const rx = Math.abs(el.x2 - el.x1) / 2 || 1, ry = Math.abs(el.y2 - el.y1) / 2 || 1;
    const norm = ((p.x - cx) ** 2) / (rx * rx) + ((p.y - cy) ** 2) / (ry * ry);
    const band = threshold / Math.min(rx, ry) + 0.15;
    return norm > (1 - band) ** 2 && norm < (1 + band) ** 2;
  }
  return false;
}

// ---------- sticky note ----------
function Note({ note, onChange, onDelete, onDragStart, isDragging }) {
  return (
    <div
      style={{
        position: "absolute",
        left: note.x,
        top: note.y,
        width: 176,
        background: note.color,
        borderRadius: 4,
        boxShadow: isDragging
          ? "0 12px 28px rgba(30,34,45,0.28)"
          : "0 3px 10px rgba(30,34,45,0.18)",
        transform: isDragging ? "rotate(-1.5deg) scale(1.03)" : "rotate(-0.6deg)",
        transition: "box-shadow 0.15s, transform 0.15s",
        zIndex: isDragging ? 30 : 20,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        onPointerDown={(e) => onDragStart(e, note.id)}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px 6px 0 8px",
          cursor: "grab",
          touchAction: "none",
        }}
      >
        <GripHorizontal size={14} color="rgba(30,34,45,0.35)" />
        <button
          onClick={() => onDelete(note.id)}
          aria-label="Delete note"
          style={{
            border: "none", background: "transparent", cursor: "pointer",
            padding: 2, borderRadius: 3, display: "flex", color: "rgba(30,34,45,0.45)",
          }}
        >
          <X size={14} />
        </button>
      </div>
      <textarea
        value={note.text}
        onChange={(e) => onChange(note.id, e.target.value)}
        placeholder="Write something…"
        style={{
          border: "none",
          outline: "none",
          background: "transparent",
          resize: "none",
          width: "100%",
          minHeight: 96,
          padding: "2px 10px 12px",
          fontFamily: "'Caveat', 'Comic Sans MS', cursive",
          fontSize: 20,
          lineHeight: 1.25,
          color: "#2a2d38",
        }}
      />
    </div>
  );
}

// ---------- main ----------
export default function MiniWhiteboard() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState(MARKERS[0].hex);
  const [width, setWidth] = useState(4);
  const [elements, setElements] = useState([]);
  const [notes, setNotes] = useState([]);
  const [history, setHistory] = useState([]);

  const drawing = useRef(null); // in-progress element
  const dragging = useRef(null); // { id, offX, offY }
  const [dragId, setDragId] = useState(null);
  const noteColorIdx = useRef(0);

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h.slice(-49), { elements, notes }]);
  }, [elements, notes]);

  // redraw
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    for (const el of elements) drawElement(ctx, el);
    if (drawing.current) drawElement(ctx, drawing.current);
  }, [elements]);

  // resize canvas to container
  useEffect(() => {
    const resize = () => {
      const canvas = canvasRef.current;
      const box = containerRef.current;
      if (!canvas || !box) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = box.clientWidth * dpr;
      canvas.height = box.clientHeight * dpr;
      canvas.style.width = box.clientWidth + "px";
      canvas.style.height = box.clientHeight + "px";
      redraw();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [redraw]);

  useEffect(() => { redraw(); }, [elements, redraw]);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const eraseAt = (p) => {
    setElements((els) => {
      const keep = els.filter((el) => !hitTest(el, p, 12));
      return keep.length === els.length ? els : keep;
    });
  };

  // ----- canvas pointer events -----
  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const p = getPos(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === "note") {
      pushHistory();
      const c = NOTE_COLORS[noteColorIdx.current++ % NOTE_COLORS.length];
      setNotes((n) => [...n, {
        id: nextId(), x: Math.max(4, p.x - 88), y: Math.max(4, p.y - 20),
        text: "", color: c,
      }]);
      setTool("pen");
      return;
    }
    if (tool === "eraser") {
      pushHistory();
      drawing.current = { type: "erasing" };
      eraseAt(p);
      return;
    }
    pushHistory();
    if (tool === "pen") {
      drawing.current = { type: "stroke", points: [p], color, width };
    } else {
      drawing.current = { type: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color, width };
    }
    redraw();
  };

  const onPointerMove = (e) => {
    if (!drawing.current) return;
    const p = getPos(e);
    if (drawing.current.type === "erasing") { eraseAt(p); return; }
    if (drawing.current.type === "stroke") {
      drawing.current.points.push(p);
    } else {
      drawing.current.x2 = p.x;
      drawing.current.y2 = p.y;
    }
    redraw();
  };

  const onPointerUp = () => {
    if (!drawing.current) return;
    const el = drawing.current;
    drawing.current = null;
    if (el.type !== "erasing") {
      setElements((els) => [...els, { ...el, id: nextId() }]);
    }
  };

  // ----- note dragging -----
  const onNoteDragStart = (e, id) => {
    e.preventDefault();
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    pushHistory();
    const rect = containerRef.current.getBoundingClientRect();
    dragging.current = {
      id,
      offX: e.clientX - rect.left - note.x,
      offY: e.clientY - rect.top - note.y,
    };
    setDragId(id);
  };

  useEffect(() => {
    const move = (e) => {
      if (!dragging.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const { id, offX, offY } = dragging.current;
      const x = Math.min(Math.max(e.clientX - rect.left - offX, -60), rect.width - 60);
      const y = Math.min(Math.max(e.clientY - rect.top - offY, 0), rect.height - 40);
      setNotes((n) => n.map((nt) => (nt.id === id ? { ...nt, x, y } : nt)));
    };
    const up = () => { dragging.current = null; setDragId(null); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  // ----- actions -----
  const undo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setElements(prev.elements);
      setNotes(prev.notes);
      return h.slice(0, -1);
    });
  };

  const clearAll = () => {
    if (elements.length === 0 && notes.length === 0) return;
    pushHistory();
    setElements([]);
    setNotes([]);
  };

  const cursor =
    tool === "eraser" ? "cell" :
    tool === "note" ? "copy" : "crosshair";

  // ----- UI -----
  return (
    <div style={{
      width: "100%", height: "100vh", display: "flex", flexDirection: "column",
      fontFamily: "'Sora', system-ui, sans-serif", background: "#eceef2",
      overflow: "hidden", position: "relative",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=Sora:wght@400;600&display=swap');
        .tb-btn { border: none; background: transparent; border-radius: 10px; padding: 9px;
          cursor: pointer; display: flex; color: #4a4f5c; transition: background 0.12s, color 0.12s; }
        .tb-btn:hover { background: #eef0f4; }
        .tb-btn.active { background: #1f2430; color: #fff; }
        .tb-btn:focus-visible { outline: 2px solid #2456d6; outline-offset: 1px; }
        .cap { width: 22px; height: 22px; border-radius: 50% 50% 6px 6px; cursor: pointer;
          border: 2px solid transparent; transition: transform 0.12s; }
        .cap:hover { transform: translateY(-2px); }
        .cap.active { border-color: #1f2430; transform: translateY(-3px); }
        .wdot { border: none; background: #eef0f4; border-radius: 8px; width: 30px; height: 30px;
          cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .wdot.active { background: #1f2430; }
        .wdot.active span { background: #fff !important; }
      `}</style>

      {/* header */}
      <div style={{
        padding: "12px 18px 6px", display: "flex", alignItems: "baseline", gap: 10,
      }}>
        <span style={{ fontWeight: 600, fontSize: 15, color: "#1f2430", letterSpacing: "-0.01em" }}>
          Mini whiteboard
        </span>
        <span style={{ fontSize: 12, color: "#8a8f9c" }}>
          draw · shapes · sticky notes
        </span>
      </div>

      {/* board */}
      <div
        ref={containerRef}
        style={{
          flex: 1, margin: "4px 14px 84px", position: "relative",
          background: "#fdfdfc",
          backgroundImage: "radial-gradient(rgba(31,36,48,0.10) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          borderRadius: 14,
          boxShadow: "inset 0 0 0 1px rgba(31,36,48,0.08), 0 2px 8px rgba(31,36,48,0.05)",
          overflow: "hidden",
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          style={{ display: "block", touchAction: "none", cursor }}
        />
        {notes.map((n) => (
          <Note
            key={n.id}
            note={n}
            isDragging={dragId === n.id}
            onChange={(id, text) =>
              setNotes((ns) => ns.map((x) => (x.id === id ? { ...x, text } : x)))}
            onDelete={(id) => { pushHistory(); setNotes((ns) => ns.filter((x) => x.id !== id)); }}
            onDragStart={onNoteDragStart}
          />
        ))}
        {elements.length === 0 && notes.length === 0 && (
          <div style={{
            position: "absolute", inset: 0, display: "flex", alignItems: "center",
            justifyContent: "center", pointerEvents: "none", color: "#b6bac4",
            fontSize: 14,
          }}>
            Pick a tool below and start drawing
          </div>
        )}
      </div>

      {/* marker tray */}
      <div style={{
        position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)",
        background: "#ffffff", borderRadius: 16,
        boxShadow: "0 8px 30px rgba(31,36,48,0.16), 0 0 0 1px rgba(31,36,48,0.06)",
        padding: "8px 12px", display: "flex", alignItems: "center", gap: 6,
        maxWidth: "calc(100% - 24px)", flexWrap: "wrap", justifyContent: "center",
      }}>
        {TOOLS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            className={`tb-btn ${tool === id ? "active" : ""}`}
            onClick={() => setTool(id)}
            title={label}
            aria-label={label}
          >
            <Icon size={17} />
          </button>
        ))}

        <div style={{ width: 1, height: 24, background: "#e4e6eb", margin: "0 4px" }} />

        <div style={{ display: "flex", gap: 7, alignItems: "flex-end", paddingBottom: 2 }}>
          {MARKERS.map((m) => (
            <button
              key={m.hex}
              className={`cap ${color === m.hex ? "active" : ""}`}
              style={{ background: m.hex }}
              onClick={() => setColor(m.hex)}
              title={m.name}
              aria-label={`${m.name} marker`}
            />
          ))}
        </div>

        <div style={{ width: 1, height: 24, background: "#e4e6eb", margin: "0 4px" }} />

        {WIDTHS.map((w) => (
          <button
            key={w}
            className={`wdot ${width === w ? "active" : ""}`}
            onClick={() => setWidth(w)}
            title={`${w}px`}
            aria-label={`Stroke width ${w}px`}
          >
            <span style={{
              width: w + 3, height: w + 3, borderRadius: "50%", background: "#4a4f5c",
              display: "block",
            }} />
          </button>
        ))}

        <div style={{ width: 1, height: 24, background: "#e4e6eb", margin: "0 4px" }} />

        <button className="tb-btn" onClick={undo} title="Undo" aria-label="Undo"
          disabled={history.length === 0}
          style={{ opacity: history.length === 0 ? 0.35 : 1 }}>
          <Undo2 size={17} />
        </button>
        <button className="tb-btn" onClick={clearAll} title="Clear board" aria-label="Clear board">
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}
