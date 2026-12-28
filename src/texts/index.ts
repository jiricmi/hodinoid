import type { Language } from '../core';
import { cs } from './cs';
import { en } from './en';

/** Every text the user sees, by key. A text with values in it is a function. */
export type Texts = typeof en;

export const texts: Record<Language, Texts> = { cs, en };
