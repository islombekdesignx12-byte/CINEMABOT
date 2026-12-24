import { useEffect, useRef } from 'react';
import { tg } from './tg';

/** Stack of back handlers; the last registered one wins (sheets above pages). */
const handlers: Array<() => void> = [];
let bound = false;

function sync() {
  const b = tg()?.BackButton;
  if (!b) return;
  try {
    if (handlers.length) b.show();
    else b.hide();
  } catch {
    /* ignore */
  }
}

function onTgBack() {
  const top = handlers[handlers.length - 1];
  if (top) top();
}

function bind() {
  if (bound) return;
  bound = true;
  try {
    tg()?.BackButton?.onClick(onTgBack);
  } catch {
    /* ignore */
  }
}

export function useBackHandler(active: boolean, fn: () => void): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    bind();
    const h = () => ref.current();
    handlers.push(h);
    sync();
    return () => {
      const i = handlers.lastIndexOf(h);
      if (i >= 0) handlers.splice(i, 1);
      sync();
    };
  }, [active]);
}
