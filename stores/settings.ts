'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, Pace, Role, TutorTier } from '@/types';
import { DEFAULT_ROLES, type Provider } from '@/lib/config';

export type Theme = 'light' | 'dark' | 'system';
export type Service = 'text' | 'tts' | 'stt' | 'image' | 'search' | 'docs';
export type Job = 'lessons' | 'doctor' | 'start' | 'translate' | 'chat' | 'mentor';
export interface ServiceConfig {
  provider: 'server' | Provider;
  baseUrl: string;
  model: string;
}
const blank: ServiceConfig = { provider: 'server', baseUrl: '', model: '' };

export interface Settings {
  theme: Theme;
  locale: Locale;
  pace: Pace;
  lite: boolean;
  nickname: string;
  roles: Role[];
  voiceOn: boolean;
  voiceEngine: 'browser' | 'kokoro' | 'cloud';
  /** True after the student chose a voice. Until then the good free voice is used when the server has it. */
  voicePicked?: boolean;
  volume: number;
  rate: number;
  autoNext: boolean;
  /** Search the web before a lesson is planned. */
  searchWeb: boolean;
  workedFirst: boolean;
  examMode: boolean;
  services: Record<Service, ServiceConfig>;
  jobs: Record<Job, string>;
  panels: Record<string, number>;
  research: { on: boolean; consentAt: number | null; code: string; tier: TutorTier; shareText: boolean };
}
export const DEFAULTS: Settings = {
  theme: 'system',
  locale: 'mixed',
  pace: 'guided',
  lite: false,
  nickname: '',
  roles: DEFAULT_ROLES,
  voiceOn: true,
  voiceEngine: 'browser',
  volume: 1,
  rate: 1,
  autoNext: true,
  searchWeb: false,
  workedFirst: true,
  examMode: false,
  services: { text: blank, tts: blank, stt: blank, image: blank, search: blank, docs: blank },
  jobs: { lessons: '', doctor: '', start: '', translate: '', chat: '', mentor: '' },
  panels: {},
  research: { on: false, consentAt: null, code: '', tier: 'T1', shareText: false },
};

interface Store extends Settings {
  set: (patch: Partial<Settings>) => void;
  setService: (service: Service, patch: Partial<ServiceConfig>) => void;
  setResearch: (patch: Partial<Settings['research']>) => void;
  setRole: (id: string, patch: Partial<Role>) => void;
}
export const useSettings = create<Store>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (patch) => set(patch),
      setService: (service, patch) =>
        set((s) => ({ services: { ...s.services, [service]: { ...s.services[service], ...patch } } })),
      setResearch: (patch) => set((s) => ({ research: { ...s.research, ...patch } })),
      setRole: (id, patch) => set((s) => ({ roles: s.roles.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
    }),
    { name: 'my-school', version: 1, skipHydration: true },
  ),
);

export { DIRECTION } from './settings.boot';
