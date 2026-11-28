import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEDICAL_ESCALATION_DELAY_MS,
  getCollaboratorEscalationDelayMs,
  isMedicalReminder,
} from '../medicalReminder.ts';

test('isMedicalReminder detects medical hashtags in title or HTML description', () => {
  assert.equal(isMedicalReminder('Tomar losartán #medicina', null), true);
  assert.equal(isMedicalReminder('Pastilla noche', '<p>Recordatorio #medicamento importante</p>'), true);
  assert.equal(isMedicalReminder('Control presión #Salud', ''), true);
  assert.equal(isMedicalReminder('Comprar pan #supermercado', 'Leche y huevos'), false);
  assert.equal(isMedicalReminder('Reunión equipo', null), false);
});

test('getCollaboratorEscalationDelayMs only delays shared medical reminders', () => {
  assert.equal(MEDICAL_ESCALATION_DELAY_MS, 3 * 60 * 1000);

  // Owner always gets 0 delay
  assert.equal(
    getCollaboratorEscalationDelayMs({ is_shared: 0, title: 'Tomar pastilla #medicina' }),
    0
  );

  // Shared non-medical reminder gets 0 delay
  assert.equal(
    getCollaboratorEscalationDelayMs({ is_shared: 1, title: 'Comprar pan' }),
    0
  );

  // Shared medical reminder gets 3-minute delay
  assert.equal(
    getCollaboratorEscalationDelayMs({
      is_shared: 1,
      title: 'Tomar losartán',
      description: 'Dosis de la noche #medicina',
    }),
    3 * 60 * 1000
  );
});
