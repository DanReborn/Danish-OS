import { Download, FileText, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildAiExport } from '../../domain/aiExport';
import { addDays, fmtDate, fmtMinutes, today } from '../../domain/dates';
import type { ThemePreference } from '../../domain/types';
import { useStore } from '../../state/store';
import { useFeedback } from '../components/feedback';
import { Button, Card, Empty, Field, IconButton, PageHeader, Segmented } from '../components/ui';
import { download } from '../download';
import { SyncPanel } from '../components/SyncPanel';
import { WidgetConfigurator } from './Dashboard';

type TrashItem = { store: 'areas' | 'goals' | 'activities' | 'journal'; id: string; label: string; kind: string; deletedAt: string };

export function SettingsPage() {
  const { data, updateSettings, exportBackup, importBackup, restore, purge, persisted } = useStore();
  const { toast, confirm } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const [importErrors, setImportErrors] = useState<string[] | null>(null);

  const trash: TrashItem[] = [
    ...data.areas.filter((a) => a.deletedAt).map((a) => ({ store: 'areas' as const, id: a.id, label: a.name, kind: 'Lebensbereich', deletedAt: a.deletedAt! })),
    ...data.goals.filter((g) => g.deletedAt).map((g) => ({ store: 'goals' as const, id: g.id, label: g.title, kind: 'Ziel', deletedAt: g.deletedAt! })),
    ...data.activities
      .filter((a) => a.deletedAt)
      .map((a) => ({
        store: 'activities' as const,
        id: a.id,
        label: `${fmtDate(a.date)} · ${data.areas.find((x) => x.id === a.areaId)?.name ?? ''} · ${fmtMinutes(a.durationMinutes)}${a.note ? ' · ' + a.note : ''}`,
        kind: 'Aktivität',
        deletedAt: a.deletedAt!,
      })),
    ...data.journal.filter((j) => j.deletedAt).map((j) => ({ store: 'journal' as const, id: j.id, label: j.title || j.text.slice(0, 60), kind: 'Reflexion', deletedAt: j.deletedAt! })),
  ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

  const onImport = async (file: File) => {
    setImportErrors(null);
    const text = await file.text();
    const ok = await confirm({
      title: 'Backup importieren?',
      message: 'Alle aktuellen Daten werden durch den Inhalt des Backups ersetzt – bei aktiver Synchronisation auf allen Geräten. Die Datei wird vorher vollständig geprüft; bei Fehlern bleibt alles unverändert.',
      confirmLabel: 'Importieren',
      danger: true,
    });
    if (!ok) return;
    const res = await importBackup(text);
    if (res.ok) toast('Backup erfolgreich importiert');
    else setImportErrors(res.errors);
  };

  return (
    <>
      <PageHeader title="Einstellungen" subtitle="Darstellung, Dashboard, Backups, Papierkorb und Datenschutz." />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Darstellung">
          <Segmented<ThemePreference>
            label="Farbschema"
            value={data.settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Hell' },
              { value: 'dark', label: 'Dunkel' },
            ]}
          />
        </Card>

        <Card title="Synchronisation (Dropbox)" subtitle="Hält iPhone, Mac und weitere Geräte automatisch auf dem gleichen Stand.">
          <SyncPanel />
        </Card>

        <Card title="Datenschutz & Speicherung">
          <ul className="space-y-2 text-sm text-muted">
            <li className="flex gap-2">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-ok" />
              <span>Alle Daten liegen ausschließlich lokal auf diesem Gerät. Kein Konto, keine Übertragung, keine Tracker.</span>
            </li>
            <li className="flex gap-2">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-ok" />
              <span>Dauerhafte Speicherung: {persisted == null ? 'wird geprüft' : persisted ? 'bestätigt' : 'nicht garantiert – regelmäßige Backups empfohlen'}.</span>
            </li>
            <li className="flex gap-2">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-ok" />
              <span>
                Synchronisation: nur wenn du sie selbst mit deinem Dropbox verbindest. Die Sync-Datei liegt unverschlüsselt in deinem
                Dropbox-App-Ordner.
              </span>
            </li>
          </ul>
        </Card>

        <Card title="Backup" subtitle="Vollständige Sicherung aller Daten als JSON – auch für den Umzug auf einen anderen Mac">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={() => {
                download(`danish-os-backup-${today()}.json`, exportBackup(), 'application/json');
                toast('Backup exportiert');
              }}
            >
              <Download size={15} /> Exportieren
            </Button>
            <Button onClick={() => fileRef.current?.click()}>
              <Upload size={15} /> Importieren
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) onImport(f);
              }}
            />
          </div>
          {importErrors && (
            <div role="alert" className="mt-4 rounded-lg border border-accent/40 bg-accent-soft p-3 text-sm">
              <p className="font-medium text-accent">Import abgebrochen – die Datei ist ungültig. Deine Daten wurden nicht verändert.</p>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted">
                {importErrors.slice(0, 10).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
                {importErrors.length > 10 && <li>… und {importErrors.length - 10} weitere</li>}
              </ul>
            </div>
          )}
          <p className="mt-3 text-xs text-faint">CSV-Exporte von Statistiken findest du unter „Statistik“.</p>
        </Card>

        <AiExportCard />

        <Card title="Dashboard-Widgets">
          <WidgetConfigurator />
        </Card>

        <Card
          title={`Papierkorb (${trash.length})`}
          subtitle="Gelöschte Einträge können wiederhergestellt oder endgültig entfernt werden."
          className="lg:col-span-2"
          action={
            trash.length > 0 && (
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  if (!(await confirm({ title: 'Papierkorb leeren?', message: `${trash.length} Einträge werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden.`, confirmLabel: 'Endgültig löschen', danger: true })))
                    return;
                  for (const t of trash) await purge(t.store, t.id).catch(() => undefined);
                  toast('Papierkorb geleert');
                }}
              >
                Leeren
              </Button>
            )
          }
        >
          {trash.length === 0 ? (
            <Empty>Der Papierkorb ist leer.</Empty>
          ) : (
            <ul className="-my-2 divide-y divide-line">
              {trash.map((t) => (
                <li key={t.store + t.id} className="flex items-center gap-3 py-2">
                  <span className="w-24 shrink-0 text-xs text-faint">{t.kind}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{t.label}</span>
                  <span className="hidden text-xs text-faint sm:inline">gelöscht {fmtDate(t.deletedAt.slice(0, 10))}</span>
                  <IconButton
                    label="Wiederherstellen"
                    onClick={async () => {
                      await restore(t.store, t.id);
                      toast(`${t.kind} wiederhergestellt`);
                    }}
                  >
                    <RotateCcw size={15} />
                  </IconButton>
                  <IconButton
                    label="Endgültig löschen"
                    onClick={async () => {
                      const msg =
                        t.store === 'areas'
                          ? 'Der Bereich wird mit allen zugehörigen Zielen und Aktivitäten endgültig gelöscht.'
                          : t.store === 'goals'
                            ? 'Das Ziel wird endgültig gelöscht. Verknüpfte Aktivitäten bleiben als Zeit im Bereich erhalten.'
                            : 'Der Eintrag wird endgültig gelöscht.';
                      if (await confirm({ title: 'Endgültig löschen?', message: msg, confirmLabel: 'Endgültig löschen', danger: true })) {
                        await purge(t.store, t.id);
                        toast('Endgültig gelöscht');
                      }
                    }}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <DangerZone />
      </div>
    </>
  );
}

function DangerZone() {
  const { resetAll } = useStore();
  const { confirm } = useFeedback();
  return (
    <Card title="Alle Daten zurücksetzen" className="lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Löscht sämtliche lokalen Daten und startet die Ersteinrichtung neu. Erstelle vorher ein Backup.</p>
        <Button
          variant="danger"
          onClick={async () => {
            if (!(await confirm({ title: 'Wirklich alles löschen?', message: 'Alle Bereiche, Ziele, Aktivitäten und Reflexionen werden unwiderruflich gelöscht – bei aktiver Synchronisation auch auf allen anderen Geräten.', confirmLabel: 'Alles löschen', danger: true })))
              return;
            await resetAll();
            window.location.hash = '/dashboard';
          }}
        >
          Alles löschen
        </Button>
      </div>
    </Card>
  );
}

const RANGES = [
  { value: 'all', label: 'Alle Daten', days: null },
  { value: '30', label: 'Letzte 30 Tage', days: 30 },
  { value: '90', label: 'Letzte 90 Tage', days: 90 },
  { value: '365', label: 'Letztes Jahr', days: 365 },
] as const;

/** Lesbarer Markdown-Export als Quelle für NotebookLM, ChatGPT & Co. */
function AiExportCard() {
  const { data } = useStore();
  const { toast } = useFeedback();
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('all');
  const [includeJournal, setIncludeJournal] = useState(true);
  const [includeActivityLog, setIncludeActivityLog] = useState(true);

  const run = () => {
    const days = RANGES.find((r) => r.value === range)!.days;
    const to = today();
    const text = buildAiExport(data, { from: days ? addDays(to, -(days - 1)) : null, to, includeJournal, includeActivityLog });
    download(`danish-os-ki-export-${to}.md`, text, 'text/markdown;charset=utf-8');
    toast('KI-Export erstellt');
  };

  return (
    <Card title="KI-Export (NotebookLM, ChatGPT …)" subtitle="Ein lesbares Markdown-Dokument mit allen Daten und Erklärungen – zum Hochladen als Quelle.">
      <div className="space-y-4">
        <Field label="Zeitraum">
          <select className="input" value={range} onChange={(e) => setRange(e.target.value as typeof range)}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={includeJournal} onChange={(e) => setIncludeJournal(e.target.checked)} />
          <span>
            Persönliche Reflexionen einschließen
            <span className="block text-xs text-faint">Private Texte – nur aktivieren, wenn du sie bewusst teilen möchtest.</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={includeActivityLog} onChange={(e) => setIncludeActivityLog(e.target.checked)} />
          <span>Vollständiges Aktivitätsprotokoll einschließen</span>
        </label>
        <Button variant="primary" onClick={run}>
          <FileText size={15} /> Als Markdown exportieren
        </Button>
        <p className="text-xs text-faint">
          Die Datei wird nur auf deinem Gerät erzeugt. Erst wenn du sie selbst bei einem KI-Dienst hochlädst, verlässt sie das Gerät.
        </p>
      </div>
    </Card>
  );
}
