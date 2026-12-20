import type { RaceSetup } from '../race';

export const categories = ['Senior', 'Junior', 'E-Bike'] as const;
export type Category = (typeof categories)[number];
export type Profile = { name: string; club: string; category: Category | null };
export type Rider = {
  id: string;
  bib: number;
  name: string;
  club: string;
  category: Category;
  withdrawn: boolean;
};

export type Phase = RaceSetup['format'] | 'final';
export type Run = {
  id: string;
  riderId: string;
  phase: Phase;
  number: number;
  status: 'racing' | 'finished' | 'dns' | 'dnf';
  start: number | null;
  dnfAt?: number;
  finish: number | null;
  finishId: string | null;
};

export type Board = {
  revision: number;
  phase: Phase;
  armedAt: number | null;
  locked: boolean;
  riders: Rider[];
  runs: Run[];
  unassigned: { id: string; at: number }[];
};

export type Action =
  | { type: 'add'; riders: Rider[] }
  | { type: 'edit'; rider: Rider }
  | { type: 'remove' | 'withdraw' | 'restore'; riderId: string }
  | { type: 'reorder'; riderIds: string[] }
  | { type: 'arm' | 'finals' | 'lock' | 'reopen' }
  | { type: 'start' | 'dns'; riderId: string }
  | { type: 'undoStart' | 'undoDns' | 'dnf' | 'undoDnf'; runId: string }
  | { type: 'finish'; runId?: string }
  | { type: 'assign'; crossingId: string; runId: string }
  | { type: 'undoFinish'; runId: string; finishId: string }
  | { type: 'reassign'; runId: string; finishId: string; toRunId: string }
  | { type: 'discard'; crossingId: string };

export type Command = { id: string; at: number; phase: Phase; action: Action };
export type Dispatch = (action: Action, at?: number) => boolean;
