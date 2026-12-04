'use client';
/** The models each key can use. They are asked for when a key is saved and when Settings opens, and kept until the page is closed. */
import { create } from 'zustand';
import type { ModelInfo, ModelKind } from '@/lib/ai/model-list';
import { MODELS } from '@/lib/config';
import { useSettings, type Service, type ServiceConfig } from '@/stores/settings';
import { aiFor, useServer } from './api';

export interface ModelList { state: 'loading' | 'ready' | 'failed'; models: ModelInfo[]; why: string }
const useLists = create<Record<string, ModelList | undefined>>()(() => ({}));
const nameOf = (service: Service, c: ServiceConfig) => `${service}|${c.provider}|${c.provider === 'openai' ? c.baseUrl : ''}`;
/** The newest question for each list. An older answer that comes late is dropped. */
const turns: Record<string, number> = {};
export const kindOf = (service: Service): ModelKind => (service === 'search' || service === 'docs' ? 'text' : service);

export const useModelList = (service: Service) => { const config = useSettings((s) => s.services[service]); return useLists((s) => s[nameOf(service, config)]); };
export async function loadModels(service: Service, again = false): Promise<ModelList | undefined> {
  const { provider } = useSettings.getState().services[service];
  const name = nameOf(service, useSettings.getState().services[service]);
  const had = useLists.getState()[name];
  if (had && !again && had.state !== 'failed') return had;
  const turn = (turns[name] = (turns[name] ?? 0) + 1);
  const set = (list: ModelList | undefined) => { if (turns[name] === turn) useLists.setState({ [name]: list }); return list; };
  if (provider === 'server' && !useServer.getState().status?.text) return undefined;
  set({ state: 'loading', models: had?.models ?? [], why: '' });
  const { ai } = await aiFor(service);
  // Without a key of its own the answer would be the list of the site's key, which is another provider.
  if (provider !== 'server' && !ai) return set(undefined);
  try {
    const r = await fetch('/api/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: kindOf(service), ai }) });
    const info = (await r.json()) as { models?: ModelInfo[]; error?: string };
    if (!r.ok || !info.models) return set({ state: 'failed', models: [], why: info.error ?? 'The list of models could not be fetched.' });
    return set({ state: 'ready', models: info.models, why: info.models.length ? '' : 'This key has no models for this.' });
  } catch {
    return set({ state: 'failed', models: [], why: 'The list of models could not be fetched.' });
  }
}
export function forgetModels(service: Service) {
  const name = nameOf(service, useSettings.getState().services[service]);
  turns[name] = (turns[name] ?? 0) + 1;
  useLists.setState({ [name]: undefined });
}

/** The model used when nothing is chosen. A service with its own address may not have it, and then the student has to choose. */
export function usualModel(service: Service, config: ServiceConfig, list?: ModelList): string {
  if (config.provider === 'server') return '';
  const usual = MODELS[config.provider][kindOf(service)];
  const sure = config.provider === 'gemini' || (config.provider === 'openai' && !config.baseUrl);
  return sure || !list?.models.length || list.models.some((m) => m.id === usual) ? usual : '';
}
