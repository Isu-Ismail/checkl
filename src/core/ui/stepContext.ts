/**
 * Step numbers for item rows (Settings -> Numbering). Editor and Viewer provide a
 * getter for the current doc's id -> step map; ItemNode / ViewItem read it.
 */
import { getContext, setContext } from 'svelte';

const KEY = Symbol('steps');
const EMPTY = new Map<string, string>();

export function provideSteps(get: () => Map<string, string>): void {
  setContext(KEY, get);
}

export function useSteps(): () => Map<string, string> {
  return getContext<(() => Map<string, string>) | undefined>(KEY) ?? (() => EMPTY);
}
