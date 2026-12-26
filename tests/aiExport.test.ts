import { describe, expect, it } from 'vitest';
import { buildAiExport } from '../src/domain/aiExport';
import { defaultSettings, newActivity, newArea, newGoal, newJournalEntry } from '../src/domain/factories';
import type { DataSnapshot } from '../src/domain/types';

function data(): DataSnapshot {
  const area = newArea({ name: 'Studium', weeklyTargetMinutes: 300 });
  const goal = newGoal({ areaId: area.id, title: 'Case Studies', type: 'quantitative', targetValue: 20, unit: 'Case Studies', startDate: '2026-12-01' });
  const open = newGoal({ areaId: area.id, title: 'Netzwerk', type: 'open', startDate: '2026-12-01' });
  return {
    areas: [area],
    goals: [goal, open],
    activities: [
      newActivity({ areaId: area.id, goalId: goal.id, date: '2026-12-22', durationMinutes: 90, quantity: 3, note: 'Markt | Analyse' }),
      newActivity({ areaId: area.id, date: '2026-10-01', durationMinutes: 60 }),
      newActivity({ areaId: area.id, date: '2026-12-23', durationMinutes: 30, deletedAt: '2026-12-24' }),
    ],
    journal: [newJournalEntry({ date: '2026-12-22', text: 'Geheime Erkenntnis', goalIds: [goal.id] })],
    dailyPriorities: [],
    weekPlans: [{ id: '2026-12-21', reflection: 'Gute Woche', updatedAt: '', priorities: [{ id: 'p', text: 'Lernen', done: false }] }],
    settings: defaultSettings(),
  };
}

describe('KI-Export', () => {
  it('enthält Kontext, Fortschritt, Wochen, Reflexionen und Protokoll', () => {
    const md = buildAiExport(data(), { from: null, to: '2026-12-26', includeJournal: true, includeActivityLog: true });
    expect(md).toContain('## Hinweise zur Interpretation');
    expect(md).toContain('Fortschritt: 3 von 20 Case Studies (15 %)');
    expect(md).toContain('Fortschritt: kein messbarer Zielwert');
    expect(md).toContain('KW 52');
    expect(md).toContain('Lernen – nicht erreicht');
    expect(md).toContain('Geheime Erkenntnis');
    expect(md).toContain('Markt \\| Analyse');
    expect(md).toContain('Erfasste Zeit gesamt: **2,5 h**'); // gelöschte Aktivität zählt nicht
  });

  it('respektiert Zeitraum und lässt Reflexionen auf Wunsch weg', () => {
    const md = buildAiExport(data(), { from: '2026-12-01', to: '2026-12-26', includeJournal: false, includeActivityLog: false });
    expect(md).not.toContain('Geheime Erkenntnis');
    expect(md).not.toContain('Gute Woche');
    expect(md).not.toContain('## Aktivitätsprotokoll');
    expect(md).toContain('Erfasste Zeit gesamt: **1,5 h**');
  });
});
