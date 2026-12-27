'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { aiFor, useServer, webSearch } from '@/lib/api';
import { KEY_REFUSED } from '@/lib/ai/model-list';
import { ADDRESS } from '@/lib/config';
import { useT } from '@/lib/i18n';
import { forgetModels, loadModels, useModelList, usualModel } from '@/lib/models';
import { readSecret, saveSecret, saveSecretOnServer, secretName } from '@/lib/storage/secrets';
import { useSettings, type Service } from '@/stores/settings';
import { ListState, ModelPicker } from './model-picker';

export const SERVICES: { id: Service; name: string; note: string; without: string; openai: string }[] = [
  { id: 'text', name: 'Text', note: 'Writes lessons, reads your working and answers questions.', without: 'Without it: built-in maths, and other subjects from your notes. The AI can request a bounded web search.', openai: 'OpenAI or compatible' },
  { id: 'tts', name: 'Voices', note: 'Reads lessons aloud.', without: 'Without it: the voices on this device, or the free voice.', openai: 'OpenAI or compatible' },
  { id: 'stt', name: 'Voice typing', note: 'Turns speech into text.', without: 'Without it: the voice typing in your browser, if it has one.', openai: 'OpenAI or compatible' },
  { id: 'image', name: 'Pictures', note: 'Paints pictures for slides in the editor.', without: 'Without it: pictures are drawn with code, and you can add your own.', openai: 'OpenAI or compatible' },
  { id: 'search', name: 'Web search', note: 'Finds websites only when you test it or the AI explicitly requests it.', without: 'Until a key is saved, explicit searches use the free service.', openai: 'Tavily' },
  { id: 'docs', name: 'Reading files', note: 'Reads the words in photos you upload.', without: 'Without it: PDFs and text files still work.', openai: 'OpenAI or compatible' },
];
const KEYS_AT: Record<string, [string, string]> = { gemini: ['aistudio.google.com', 'https://aistudio.google.com/apikey'], openai: ['platform.openai.com', 'https://platform.openai.com/api-keys'], inferway: ['inferway.ai', 'https://inferway.ai/console#keys'], tavily: ['app.tavily.com', 'https://app.tavily.com'] };

export function ServiceCard({ service }: { service: (typeof SERVICES)[number] }) {
  const t = useT();
  const { id } = service;
  const config = useSettings((s) => s.services[id]);
  const setService = useSettings((s) => s.setService);
  const status = useServer((s) => s.status);
  const [key, setKey] = useState('');
  /** The provider whose key is stored here. */
  const [savedFor, setSavedFor] = useState('');
  const [address, setAddress] = useState(config.baseUrl);
  const [busy, setBusy] = useState(false);
  const { provider, baseUrl } = config;
  const name = provider === 'server' ? '' : secretName(id, provider);
  const savedOnServer = !!name && !!status?.savedSecrets?.includes(name);
  useEffect(() => { setAddress(baseUrl); }, [baseUrl]);
  const tavily = id === 'search' && provider === 'openai';
  const saved = savedFor === provider;
  const list = useModelList(id);
  useEffect(() => {
    if (provider === 'server') { setSavedFor(''); return; }
    let here = true;
    void readSecret(name).then((k) => { if (here) setSavedFor(k || savedOnServer ? provider : ''); });
    return () => { here = false; };
  }, [id, provider, name, savedOnServer]);
  useEffect(() => { if (saved && !tavily) void loadModels(id); }, [id, saved, tavily, baseUrl]);
  const onServer = id === 'text' ? !!status?.text : id === 'docs' ? !!status?.text : !!status?.[id];
  const usual = usualModel(id, config, list);
  const refused = saved && list?.why === KEY_REFUSED;
  /** The search also works without any key. */
  const free = id === 'search' && provider === 'server' && !onServer;
  const works = free ? true : provider === 'server' ? onServer : saved && !refused && (tavily || !!(config.model || usual));
  const store = async () => {
    const next = key.trim();
    const serverSaved = await saveSecretOnServer(name, next);
    // Keep the encrypted browser copy as a fallback for hosts without a folder.
    if (next || serverSaved || !savedOnServer) await saveSecret(name, next).catch(() => {});
    setKey('');
    await useServer.getState().load();
    const localSaved = !!(await readSecret(name));
    const serverNow = useServer.getState().status?.savedSecrets?.includes(name) ?? serverSaved;
    setSavedFor(next && (localSaved || serverNow) ? provider : '');
    if (next) {
      if (serverSaved) toast.success(t('Key saved on this device'), { description: t('Also saved on the server.') });
      else toast.warning(t('Key saved on this device'), { description: t('The server could not save it. It will remain in this browser.') });
    } else if (serverSaved || !savedOnServer) toast.success(t('Key removed'));
    else toast.error(t('The server could not remove the saved key. Try again.'));
    if (!next) forgetModels(id);
    else if (!tavily) void loadModels(id, true);
  };
  const change = (to: string) => {
    setService(id, { provider: to as typeof provider, model: '' });
    // A model chosen for one job has a name that only the old provider knows.
    if (id === 'text') { const { jobs, set } = useSettings.getState(); set({ jobs: Object.fromEntries(Object.keys(jobs).map((job) => [job, ''])) as typeof jobs }); }
  };
  const keepAddress = () => { if (address.trim() !== baseUrl) setService(id, { baseUrl: address.trim() }); };
  const test = async () => {
    setBusy(true);
    if (id === 'search') {
      const began = Date.now();
      const found = await webSearch('How do volcanoes erupt?').catch(() => null);
      if (found?.notes) toast.success(t('It works'), { description: `${found.via}, ${t('{n} websites', { n: found.sources.length })}, ${Date.now() - began} ms` });
      else toast.error(t('There was no answer.'));
      if (found?.warning) toast.warning(t(found.warning));
      return setBusy(false);
    }
    const r = await fetch('/api/test-model', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await aiFor(id)) }).catch(() => null);
    const info = (await r?.json().catch(() => null)) as { ok?: boolean; model?: string; ms?: number; error?: string } | null;
    if (info?.ok) toast.success(t('It works'), { description: `${info.model}, ${info.ms} ms` });
    else toast.error(t(info?.error ?? 'There was no answer.'));
    setBusy(false);
  };
  const keysAt = tavily ? KEYS_AT.tavily : provider === 'openai' && baseUrl ? undefined : KEYS_AT[provider];
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5" aria-label={t(service.name)}>
      <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h3 className="font-medium">{t(service.name)}</h3><p className="text-sm text-muted-foreground">{t(service.note)} {!works && t(service.without)}{free && t('Free, no key needed. It stops for a while after many searches. What you search for is sent to Tavily or Firecrawl. A free key from Tavily gives more searches.')}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${works ? 'bg-good-soft text-good-text' : 'bg-muted text-muted-foreground'}`}>{works ? t('Ready') : refused ? t('Check the key') : t('Not set')}</span></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor={`${id}-provider`}>{t('Provider')}</Label><Select value={provider} onValueChange={change}><SelectTrigger id={`${id}-provider`} className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="server">{id === 'search' && !status?.search ? t('Free search, no key') : t('This site’s own key')}</SelectItem><SelectItem value="gemini">Google Gemini</SelectItem><SelectItem value="openai">{service.openai}</SelectItem>{id === 'text' && <SelectItem value="inferway">Inferway</SelectItem>}</SelectContent></Select></div>
        {provider !== 'server' && <>
          <div className="space-y-1.5"><Label htmlFor={`${id}-key`}>{t('API key')}</Label><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void store(); }}><Input id={`${id}-key`} type="password" autoComplete="off" dir="ltr" value={key} onChange={(e) => setKey(e.target.value)} /><Button type="submit" variant="outline" disabled={!key.trim() && !saved}>{key.trim() || !saved ? t('Save') : t('Remove')}</Button></form>{saved ? <p className="text-sm text-muted-foreground">{t('Saved. Type to replace it.')}</p> : keysAt && <p className="text-sm text-muted-foreground">{t('Get a key at')} <a href={keysAt[1]} target="_blank" rel="noreferrer" className="underline underline-offset-4">{keysAt[0]}</a></p>}</div>
          {provider === 'openai' && !tavily && <div className="space-y-1.5"><Label htmlFor={`${id}-url`}>{t('Address')}</Label><Input id={`${id}-url`} dir="ltr" inputMode="url" value={address} onChange={(e) => setAddress(e.target.value)} onBlur={keepAddress} onKeyDown={(e) => { if (e.key === 'Enter') keepAddress(); }} className="font-mono text-sm" /><p className="text-sm text-muted-foreground">{t('Empty means {name}.', { name: ADDRESS.openai })}</p></div>}
          {!tavily && <div className="space-y-1.5"><Label htmlFor={`${id}-model`}>{t('Model')}</Label><ModelPicker id={`${id}-model`} label={t('Model')} service={id} value={config.model} shown={usual} none={usual ? t('Usual: {name}', { name: usual }) : undefined} onChange={(model) => setService(id, { model })} /><ListState service={id} /></div>}
        </>}
      </div>
      {(id === 'text' || id === 'search') && <Button variant="outline" size="sm" onClick={() => void test()} disabled={!works || busy}>{busy && <Spinner />}{t('Test it')}</Button>}
    </section>
  );
}
