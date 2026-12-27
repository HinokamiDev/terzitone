export type Theme = 'light' | 'dark';
export type Job =
  | 'text'
  | 'mutedText'
  | 'link'
  | 'icon'
  | 'button'
  | 'buttonText'
  | 'buttonActive'
  | 'buttonActiveText'
  | 'border'
  | 'focus'
  | 'error'
  | 'success'
  | 'warning'
  | 'info';
type Message = 'error' | 'success' | 'warning' | 'info';

/** Cyan, magenta, yellow and black, 0 to 100. */
export type Ink = [number, number, number, number];

export interface Brand {
  name?: string;
  /** The color the brand is known by. It comes back exactly as given. */
  color: string;
  /** Other colors of the brand, by name. They do not change either. */
  colors?: Record<string, string>;
  /** Page first, then cards. */
  grounds: Partial<Record<Theme, string[]>>;
  /** The brand's own message colors, or false for none. */
  status?: false | Partial<Record<Theme, Partial<Record<Message, string>>>>;
  /** Jobs the brand decides itself, by the name of one of its colors or as a hex value. */
  jobs?: Partial<Record<Theme, Partial<Record<Job, string>>>>;
  /** solidButtons: a button must stand out from the page by itself, 3:1. */
  rules?: { solidButtons?: boolean };
  /** Ink the brand decided itself, by the name of one of its colors ("brand" is the first). */
  print?: Record<string, { cmyk?: Ink; spot?: string }>;
  /** For `terzitone check`: parts of a page that are not the brand's, as CSS selectors. */
  ignore?: string[];
}

export interface Result {
  hex: string;
  source: 'locked' | 'added';
  /** WCAG 2.2 contrast on the weakest of its grounds. */
  contrast: number;
  least: number;
}

export interface Tone {
  hex: string;
  kind: 'brand' | 'neutral' | 'status';
  theme: Theme;
  job: Job;
  instead?: { hex: string; contrast: number };
}

export interface Answer {
  signature: string;
  locked: Record<string, string>;
  grounds: Partial<Record<Theme, string[]>>;
  themes: Partial<Record<Theme, Record<Job, Result>>>;
  added: Tone[];
}

export function solve(brand: Brand): Answer;
export function explain(
  answer: Answer,
  language?: 'en' | 'tr',
): Record<'tones' | 'notes' | 'fails', { hex?: string; theme: Theme; why: string }[]>;
export interface Options {
  /** How colors.css writes a color. hex by default. */
  format?: 'hex' | 'rgb' | 'hsl' | 'oklch';
  /** `print` of the brand file. */
  print?: Brand['print'];
  /** The language of the card and of its sentences. */
  language?: 'en' | 'tr';
}
type Text = 'colors.css' | 'tailwind.css' | 'tokens.json' | 'DESIGN.md' | 'card.html';
export function files(
  answer: Answer,
  name?: string,
  options?: Options,
): Record<Text, string> & { 'swatches.ase': Uint8Array };
export function toCss(answer: Answer, name?: string, options?: Options): string;
export function toTailwind(answer: Answer): string;
export function toTokens(answer: Answer, name?: string): string;
export function toDesignMd(answer: Answer, name?: string, options?: Options): string;
/** One page for a printer or a colleague. */
export function toCard(answer: Answer, name?: string, options?: Options): string;
/** Adobe Swatch Exchange, for Illustrator, InDesign and Photoshop. */
export function toSwatches(answer: Answer, name?: string, options?: Options): Uint8Array;

export interface Paper {
  /** The cleanest mix that comes closest on coated paper, FOGRA39. */
  cmyk: Ink;
  /** What it will look like, as a color for a screen. */
  seen: string;
  /** CIEDE2000 between the screen and the paper. */
  drift: number;
  change: 'none' | 'some' | 'far';
  looks: 'duller' | 'stronger' | 'darker' | 'lighter';
}
export function onPaper(hex: string, chosen?: Ink): Paper;
/** The colors that get printed, in every notation. */
export function sheet(
  answer: Answer,
  options?: Options,
): (Paper & {
  title: string;
  hex: string;
  rgb: string;
  hsl: string;
  oklch: string;
  spot?: string;
  why: string;
})[];
export const notations: Record<'hex' | 'rgb' | 'hsl' | 'oklch', (hex: string) => string>;
/** WCAG contrast of two hex colors, 1 to 21. */
export function contrast(a: string, b: string): number;
