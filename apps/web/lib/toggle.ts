import type { MouseEvent } from 'react';

/** For the <summary> of lists that share a name, so opening one closes the others.
 *  Closing a list above would pull the clicked one off the screen, so scroll by as much as it moved. */
export function toggle(e: MouseEvent<HTMLElement>) {
  const list = e.currentTarget.parentElement as HTMLDetailsElement;
  e.preventDefault();
  const before = list.getBoundingClientRect().top;
  list.open = !list.open;
  window.scrollBy({ top: list.getBoundingClientRect().top - before, behavior: 'instant' });
}
