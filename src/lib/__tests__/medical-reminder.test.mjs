import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ESCALATION_DELAY_MINUTES,
  getCollaboratorEscalationDelayMs,
  hasEscalationEnabled,
} from '../reminderEscalation.ts';

test('hasEscalationEnabled only enables escalation when explicitly set on reminder', () => {
  assert.equal(hasEscalationEnabled({ escalation_enabled: true }), true);
  assert.equal(hasEscalationEnabled({ escalation_enabled: false }), false);
  assert.equal(hasEscalationEnabled({}), false);
  assert.equal(hasEscalationEnabled(null), false);
});

test('getCollaboratorEscalationDelayMs only delays shared reminders with escalation_enabled', () => {
  assert.equal(DEFAULT_ESCALATION_DELAY_MINUTES, 3);

  // Owner always gets 0 delay even if escalation is enabled
  assert.equal(
    getCollaboratorEscalationDelayMs({
      is_shared: 0,
      escalation_enabled: true,
      escalation_delay_minutes: 5,
    }),
    0
  );

  // Shared reminder without escalation_enabled gets 0 delay (even if title has hashtags)
  assert.equal(
    getCollaboratorEscalationDelayMs({
      is_shared: 1,
      escalation_enabled: false,
      title: 'Tomar losartán #medicina',
    }),
    0
  );

  // Shared reminder with escalation_enabled uses default 3-minute delay
  assert.equal(
    getCollaboratorEscalationDelayMs({
      is_shared: 1,
      escalation_enabled: true,
    }),
    3 * 60 * 1000
  );

  // Shared reminder with custom escalation_delay_minutes uses that value
  assert.equal(
    getCollaboratorEscalationDelayMs({
      is_shared: 1,
      escalation_enabled: true,
      escalation_delay_minutes: 5,
    }),
    5 * 60 * 1000
  );
});
