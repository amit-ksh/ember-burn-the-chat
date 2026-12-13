// The OpenUI library the model writes against. Rendering is done by our own 3D renderer
// (src/scene/PanelView.tsx), so the React `component` here is never used: it only exists
// because defineComponent requires one. Props order = positional argument order in OpenUI Lang.
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { z } from 'zod/v4';

const none = () => null;

export const Text = defineComponent({
  name: 'Text',
  description: 'A short paragraph of plain text (max ~40 words). Never use it for lists, numbers or comparisons.',
  props: z.object({ content: z.string() }),
  component: none,
});

export const Stat = defineComponent({
  name: 'Stat',
  description: 'One key number shown big, e.g. a total budget, a temperature, a duration.',
  props: z.object({
    label: z.string().describe('What the number is, 1-4 words'),
    value: z.string().describe('The number itself, short, e.g. "1,240" or "25"'),
    unit: z.optional(z.string()).describe('Optional unit, e.g. "USD", "min", "°C"'),
  }),
  component: none,
});

export const Checklist = defineComponent({
  name: 'Checklist',
  description: 'Steps, ingredients, packing items or todos the user can tick off. 3-8 items, each under 8 words.',
  props: z.object({ items: z.array(z.string()) }),
  component: none,
});

export const Table = defineComponent({
  name: 'Table',
  description: 'A comparison grid. 2-4 columns, 2-5 rows, each cell under 4 words.',
  props: z.object({
    columns: z.array(z.string()),
    rows: z.array(z.array(z.string())).describe('Each row has one cell per column'),
  }),
  component: none,
});

export const BarChart = defineComponent({
  name: 'BarChart',
  description: 'Compare 2-6 quantities visually. labels and values have the same length; values are plain numbers.',
  props: z.object({
    labels: z.array(z.string()),
    values: z.array(z.number()),
    unit: z.optional(z.string()),
  }),
  component: none,
});

export const Timer = defineComponent({
  name: 'Timer',
  description: 'A countdown the user can start, for cooking, workouts, breaks or focus sessions.',
  props: z.object({
    label: z.string().describe('What is being timed, 1-4 words'),
    seconds: z.number().describe('Duration in seconds, 10-3600'),
  }),
  component: none,
});

export const Button = defineComponent({
  name: 'Button',
  description: 'A follow-up question the user can tap to dig deeper. Clicking it asks followUp as the next question.',
  props: z.object({
    label: z.string().describe('Button text, 2-5 words'),
    followUp: z.string().describe('The full follow-up question to ask'),
  }),
  component: none,
});

const child = z.union([Text.ref, Stat.ref, Checklist.ref, Table.ref, BarChart.ref, Timer.ref, Button.ref]);

export const Panel = defineComponent({
  name: 'Panel',
  description: 'One floating parchment panel around the user. Holds 1-4 children.',
  props: z.object({
    title: z.string().describe('Panel heading, 1-5 words'),
    children: z.array(child),
  }),
  component: none,
});

export const Scene = defineComponent({
  name: 'Scene',
  description: 'The root: 2-4 panels that float around the user by the fireplace.',
  props: z.object({ panels: z.array(Panel.ref) }),
  component: none,
});

export const emberLibrary = createLibrary({
  components: [Scene, Panel, Text, Stat, Checklist, Table, BarChart, Timer, Button],
  root: 'Scene',
});
