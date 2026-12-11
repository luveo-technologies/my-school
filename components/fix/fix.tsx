'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Cover } from '@/components/app/header';
import { useMounted } from '@/lib/hooks';
import { useT } from '@/lib/i18n';
import { useLearning } from '@/stores/learning';
import { MistakeDoctor } from './doctor';
import { Practice } from './practice';
import { StartKit } from './start-kit';
import { Translator } from './translator';

const TABS = [
  { id: 'doctor', name: 'Find my mistake', title: 'Where did it go wrong?', note: 'Give me your work, line by line. I will show you the first wrong line and why, before I show the fix.' },
  { id: 'start', name: 'Help me start', title: 'You do not know how to begin?', note: 'We read the question together until you can write the first line yourself.' },
  { id: 'words', name: 'Word problems', title: 'Turn the story into maths', note: 'See what is given and what is asked, then build the equation piece by piece.' },
  { id: 'practice', name: 'Practice', title: 'Practise what you get wrong', note: 'These are the questions you got wrong. Get one right on two different days and it leaves the list.' },
];
export function FixMyMaths() {
  const t = useT();
  const params = useSearchParams();
  const router = useRouter();
  const mounted = useMounted();
  const ready = useLearning((s) => s.ready);
  const tab = TABS.find((x) => x.id === params.get('tab')) ?? TABS[0];
  return (
    <Tabs value={tab.id} onValueChange={(v) => router.replace(`/fix-my-maths?tab=${v}`, { scroll: false })} className="mx-auto w-full max-w-3xl gap-0 px-3 pb-10 sm:px-6">
      <Cover tone="coral" title={t(tab.title)} note={t(tab.note)} className="mb-7 sm:mb-9">
        <TabsList className="-mx-1 mb-5 h-auto justify-start gap-1 rounded-full bg-tile-ink/12 p-1 max-sm:grid max-sm:w-[calc(100%+0.5rem)] max-sm:grid-cols-2 max-sm:rounded-3xl">
          {TABS.map((x) => <TabsTrigger key={x.id} value={x.id} className="h-9 flex-none rounded-full px-3.5 max-sm:h-auto max-sm:min-h-11 max-sm:px-2 max-sm:leading-tight max-sm:whitespace-normal font-semibold text-tile-ink hover:text-tile-ink data-[state=active]:bg-tile-ink data-[state=active]:text-white dark:text-tile-ink dark:hover:text-tile-ink dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-tile-ink dark:data-[state=active]:text-white">{t(x.name)}</TabsTrigger>)}
        </TabsList>
      </Cover>
      <div>
        <TabsContent value="doctor"><MistakeDoctor /></TabsContent>
        <TabsContent value="start"><StartKit /></TabsContent>
        <TabsContent value="words"><Translator /></TabsContent>
        <TabsContent value="practice">{mounted && ready && <Practice key={params.get('topic')} first={params.get('topic') ?? undefined} />}</TabsContent>
      </div>
    </Tabs>
  );
}
