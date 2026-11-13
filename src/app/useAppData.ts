import { createContext, useContext } from 'react';
import type { Settings } from '../domain/settings';
import type { AppData } from './appData';

export interface AudioSaveState {
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'failed';
  saved: number;
  total: number;
}

export interface AppState extends AppData {
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  /** null until checked */
  storagePersisted: boolean | null;
  audioSave: AudioSaveState;
  startAudioSave(): void;
  cancelAudioSave(): void;
}

export const AppDataContext = createContext<AppState | null>(null);

export function useAppData(): AppState {
  const data = useContext(AppDataContext);
  if (!data) throw new Error('useAppData must be used inside AppDataProvider');
  return data;
}
