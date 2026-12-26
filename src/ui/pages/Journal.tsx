import { Lock, Pencil, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtLong, fmtMonth } from '../../domain/dates';
import { newJournalEntry } from '../../domain/factories';
import { currentGoals, liveGoals } from '../../domain/selectors';
import { searchJournal } from '../../domain/review';
import type { JournalEntry, JournalKind } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { Button, Card, Empty, Field, IconButton, Modal, PageHeader, Segmented, cx } from '../components/ui';

const KIND_LABEL: Record<JournalKind, string> = { daily: 'Tag', weekly: 'Woche', note: 'Erkenntnis' };
const MOODS = ['😞', '🙁', '😐', '🙂', '😄'];

export function JournalEntryForm({ initial, onDone, formId = 'journal-form' }: { initial: JournalEntry; onDone: () => void; formId?: string }) {
  const { data, saveJournal } = useStore();
  const { toast } = useFeedback();
  const [e, setE] = useState(initial);
  const goals = liveGoals(data).filter((g) => !g.archived || e.goalIds.includes(g.id));
  const selectable = [...currentGoals(data), ...goals.filter((g) => e.goalIds.includes(g.id) && !currentGoals(data).includes(g))];
  const set = <K extends keyof JournalEntry>(k: K, v: JournalEntry[K]) => setE((p) => ({ ...p, [k]: v }));

  return (
    <form
      id={formId}
      className="space-y-4"
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (!e.text.trim()) return;
        await saveJournal({ ...e, title: e.title.trim() });
        toast('Reflexion gespeichert');
        onDone();
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Segmented<JournalKind>
          label="Art"
          value={e.kind}
          onChange={(k) => set('kind', k)}
          options={(Object.keys(KIND_LABEL) as JournalKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        <input type="date" aria-label="Datum" className="input w-40" value={e.date} onChange={(ev) => set('date', ev.target.value)} />
        <div className="flex gap-1" role="radiogroup" aria-label="Stimmung">
          {MOODS.map((m, i) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={e.mood === i + 1}
              aria-label={`Stimmung ${i + 1} von 5`}
              onClick={() => set('mood', e.mood === i + 1 ? null : i + 1)}
              className={cx('h-9 w-9 rounded-lg text-lg', e.mood === i + 1 ? 'bg-surface-2 ring-1 ring-line' : 'opacity-40 grayscale hover:opacity-100')}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <input className="input" placeholder="Titel (optional)" value={e.title} onChange={(ev) => set('title', ev.target.value)} aria-label="Titel" />
      <textarea
        className="input min-h-36 leading-relaxed"
        placeholder={e.kind === 'weekly' ? 'Was lief gut? Was habe ich gelernt? Was ändere ich?' : 'Was beschäftigt dich? Was hast du erkannt?'}
        value={e.text}
        onChange={(ev) => set('text', ev.target.value)}
        aria-label="Text"
        required
      />
      {selectable.length > 0 && (
        <Field label="Mit Zielen verknüpfen (optional)">
          <div className="flex flex-wrap gap-1.5">
            {selectable.map((g) => {
              const on = e.goalIds.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('goalIds', on ? e.goalIds.filter((x) => x !== g.id) : [...e.goalIds, g.id])}
                  className={cx('rounded-full border px-2.5 py-1 text-xs', on ? 'border-ink bg-ink text-bg' : 'border-line text-muted hover:text-ink')}
                >
                  {g.title}
                </button>
              );
            })}
          </div>
        </Field>
      )}
    </form>
  );
}

export function JournalPage() {
  const { data, remove, restore } = useStore();
  const { toast, confirm } = useFeedback();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<JournalKind | 'all'>('all');
  const [draftKey, setDraftKey] = useState(0);
  const [editing, setEditing] = useState<JournalEntry | null>(null);

  const goalTitle = (id: string) => data.goals.find((g) => g.id === id)?.title ?? '';
  const entries = useMemo(() => {
    const base = data.journal
      .filter((e) => !e.deletedAt && (kind === 'all' || e.kind === kind))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    return searchJournal(base, query, goalTitle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.journal, data.goals, query, kind]);

  const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))];

  return (
    <>
      <PageHeader
        title="Reflexion"
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <Lock size={13} /> Privat – Einträge werden nur lokal gespeichert und nie an Dienste übertragen.
          </span>
        }
      />

      <Card title="Neuer Eintrag" className="mb-8">
        <JournalEntryForm key={draftKey} initial={newJournalEntry()} onDone={() => setDraftKey((k) => k + 1)} formId="journal-new" />
        <div className="mt-4 flex justify-end">
          <Button variant="primary" type="submit" form="journal-new">
            Speichern
          </Button>
        </div>
      </Card>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input type="search" className="input !pl-9" placeholder="Reflexionen durchsuchen …" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Suche" />
        </div>
        <Segmented<JournalKind | 'all'>
          label="Filter"
          value={kind}
          onChange={setKind}
          options={[{ value: 'all', label: 'Alle' }, ...(Object.keys(KIND_LABEL) as JournalKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))]}
        />
      </div>

      {entries.length === 0 ? (
        <Empty>{query ? 'Keine Treffer.' : 'Noch keine Einträge.'}</Empty>
      ) : (
        <div className="space-y-8">
          {months.map((m) => (
            <section key={m}>
              <h2 className="label-caps mb-3">{fmtMonth(m + '-01')}</h2>
              <ol className="relative space-y-4 border-l border-line pl-6">
                {entries
                  .filter((e) => e.date.startsWith(m))
                  .map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute -left-[29px] top-2 h-2.5 w-2.5 rounded-full border-2 border-bg bg-faint" />
                      <article className="rounded-xl border border-line bg-surface p-4">
                        <header className="mb-2 flex items-center gap-2 text-xs text-faint">
                          <span className="rounded bg-surface-2 px-1.5 py-0.5">{KIND_LABEL[e.kind]}</span>
                          <span>{fmtLong(e.date)}</span>
                          {e.mood && <span aria-label={`Stimmung ${e.mood}`}>{MOODS[e.mood - 1]}</span>}
                          <span className="flex-1" />
                          <IconButton label="Eintrag bearbeiten" onClick={() => setEditing(e)}>
                            <Pencil size={14} />
                          </IconButton>
                          <IconButton
                            label="Eintrag löschen"
                            onClick={async () => {
                              if (!(await confirm({ title: 'Eintrag löschen?', message: 'Der Eintrag wird in den Papierkorb verschoben.', confirmLabel: 'In Papierkorb', danger: true }))) return;
                              await remove('journal', e.id);
                              toast('Eintrag gelöscht', { label: 'Rückgängig', run: () => restore('journal', e.id) });
                            }}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        </header>
                        {e.title && <h3 className="mb-1 font-medium">{e.title}</h3>}
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">{e.text}</p>
                        {e.goalIds.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {e.goalIds.map((id) => (
                              <a key={id} href={`#/goals/${id}`} className="rounded-full border border-line px-2 py-0.5 text-xs text-muted hover:text-ink">
                                ↗ {goalTitle(id) || 'Ziel'}
                              </a>
                            ))}
                          </div>
                        )}
                      </article>
                    </li>
                  ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Eintrag bearbeiten"
        wide
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Abbrechen</Button>
            <Button variant="primary" type="submit" form="journal-edit">Speichern</Button>
          </>
        }
      >
        {editing && <JournalEntryForm key={editing.id} initial={editing} onDone={() => setEditing(null)} formId="journal-edit" />}
      </Modal>
    </>
  );
}
