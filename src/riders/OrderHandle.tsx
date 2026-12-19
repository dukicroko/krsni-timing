import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useLabels } from './labels';

type Props = {
  index: number;
  count: number;
  name: string;
  mark: (index?: number) => void;
  move: (to: number) => void;
};

function rowAt(x: number, y: number) {
  const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rider-index]');
  return row ? Number(row.dataset.riderIndex) : undefined;
}

export function OrderHandle({ index, count, name, mark, move }: Props) {
  const t = useLabels();
  const [open, setOpen] = useState(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  // Keep dragging through a long start list even when the finger stops at the edge.
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function scroll() {
    const point = pointer.current;
    if (!point) return;
    const delta = point.y < 48 ? -8 : point.y > window.innerHeight - 48 ? 8 : 0;
    if (delta) {
      window.scrollBy(0, delta);
      mark(rowAt(point.x, point.y));
    }
    frame.current = requestAnimationFrame(scroll);
  }

  function stopDragging() {
    cancelAnimationFrame(frame.current);
    pointer.current = null;
    mark();
  }

  function track(event: PointerEvent<HTMLButtonElement>) {
    if (!pointer.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (!dragged.current && Math.abs(event.clientY - pointer.current.y) < 6) return;
    if (!dragged.current) frame.current = requestAnimationFrame(scroll);
    dragged.current = true;
    pointer.current = { x: event.clientX, y: event.clientY };
    mark(rowAt(event.clientX, event.clientY));
  }

  return (
    <div className="rider-order">
      <button
        className="rider-icon rider-grip"
        aria-label={t.move + ' ' + name}
        aria-expanded={open}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointer.current = { x: event.clientX, y: event.clientY };
          dragged.current = false;
        }}
        onPointerMove={track}
        onPointerUp={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId) || !dragged.current) return;
          const destination = rowAt(event.clientX, event.clientY);
          stopDragging();
          if (destination !== undefined) move(destination);
        }}
        onLostPointerCapture={stopDragging}
        onClick={(event) => {
          if (event.detail === 0 || !dragged.current) setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
          event.preventDefault();
          move(index + (event.key === 'ArrowUp' ? -1 : 1));
        }}
      >
        <GripVertical size={21} />
      </button>
      {open && (
        <div className="rider-moves">
          <button
            className="rider-icon"
            aria-label={t.up}
            disabled={index === 0}
            onClick={() => move(index - 1)}
          >
            <ArrowUp size={18} />
          </button>
          <button
            className="rider-icon"
            aria-label={t.down}
            disabled={index === count - 1}
            onClick={() => move(index + 1)}
          >
            <ArrowDown size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
