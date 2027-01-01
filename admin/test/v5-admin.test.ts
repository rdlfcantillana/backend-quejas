import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CANCEL_REASON_LABELS,
  CANCEL_REASON_ORDER,
  STATUS_LABELS,
  STATUS_ORDER,
  auditActionLabel,
  cancelReasonLabel,
  historyActionLabel,
  statusBadgeTone,
} from '../src/lib/labels.ts';
import { auditDescription } from '../src/lib/audit.ts';
import {
  allowedStatusTransitions,
  canCancelComplaint,
  canRespond,
  canUnassign,
  isOverdue,
} from '../src/lib/complaints.ts';
import { MAP_STATUS_COLORS } from '../src/lib/map.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('ANULADA: etiqueta, orden final y tono neutral', () => {
  assert.equal(STATUS_LABELS.ANULADA, 'Anulada');
  assert.equal(STATUS_ORDER[STATUS_ORDER.length - 1], 'ANULADA');
  assert.equal(statusBadgeTone('ANULADA'), 'neutral');
  assert.equal(MAP_STATUS_COLORS.ANULADA, 'var(--muted-foreground)');
});

test('motivos de anulación: labels de los 5 valores y fallback', () => {
  assert.deepEqual(CANCEL_REASON_LABELS, {
    DUPLICADA: 'Duplicada',
    NO_PROCEDE: 'No procede',
    FUERA_DE_ALCANCE: 'Fuera de alcance',
    RETIRADA_POR_CIUDADANO: 'Retirada por el ciudadano',
    OTRO: 'Otro',
  });
  assert.deepEqual(CANCEL_REASON_ORDER, [
    'DUPLICADA',
    'NO_PROCEDE',
    'FUERA_DE_ALCANCE',
    'RETIRADA_POR_CIUDADANO',
    'OTRO',
  ]);
  for (const reason of CANCEL_REASON_ORDER) {
    assert.equal(cancelReasonLabel(reason), CANCEL_REASON_LABELS[reason]);
  }
  assert.equal(cancelReasonLabel('OTRO_MOTIVO'), '—');
  assert.equal(cancelReasonLabel(''), '—');
  assert.equal(cancelReasonLabel(null), '—');
  assert.equal(cancelReasonLabel(undefined), '—');
});

test('historial y auditoría: complaint.cancel se muestra como Anulada con motivo', () => {
  assert.equal(historyActionLabel('complaint.cancel'), 'Anulada');
  assert.equal(auditActionLabel('complaint.cancel'), 'Anulada');
  assert.equal(
    auditDescription('complaint.cancel', { from: 'PENDIENTE', reason: 'DUPLICADA' }),
    'Anulada: Duplicada',
  );
  assert.equal(
    auditDescription('complaint.cancel', { reason: 'NO_PROCEDE' }),
    'Anulada: No procede',
  );
  assert.equal(
    auditDescription('complaint.cancel', { reason: 'FUERA_DE_ALCANCE' }),
    'Anulada: Fuera de alcance',
  );
  assert.equal(
    auditDescription('complaint.cancel', { reason: 'RETIRADA_POR_CIUDADANO' }),
    'Anulada: Retirada por el ciudadano',
  );
  assert.equal(
    auditDescription('complaint.cancel', { reason: 'OTRO' }),
    'Anulada: Otro',
  );
  assert.equal(auditDescription('complaint.cancel', {}), 'Anulada');
  assert.equal(auditDescription('complaint.cancel', null), 'Anulada');
});

test('ANULADA es terminal: sin SLA, sin transiciones, sin responder, sin desasignar', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');
  assert.equal(isOverdue('2026-01-01T00:00:00.000Z', 'ANULADA', now), false);
  assert.equal(isOverdue('2026-12-30T12:00:00.000Z', 'ANULADA', now), false);
  assert.deepEqual(allowedStatusTransitions('ANULADA', 'SE', true), []);
  assert.deepEqual(allowedStatusTransitions('ANULADA', 'ADMIN', true), []);
  assert.equal(canRespond('ANULADA', 'SE', true), false);
  assert.equal(canUnassign('ANULADA'), false);
});

test('canCancelComplaint: solo ADMIN/SUPPORT en PENDIENTE o EN_PROCESO', () => {
  for (const role of ['ADMIN', 'SUPPORT'] as const) {
    assert.equal(canCancelComplaint('PENDIENTE', role), true);
    assert.equal(canCancelComplaint('EN_PROCESO', role), true);
    assert.equal(canCancelComplaint('REALIZADO', role), false);
    assert.equal(canCancelComplaint('ANULADA', role), false);
  }
  for (const role of ['SE', 'CIUDADANO', null, undefined] as const) {
    assert.equal(canCancelComplaint('PENDIENTE', role), false);
    assert.equal(canCancelComplaint('EN_PROCESO', role), false);
  }
});

test('tipos y API: campos de anulación y endpoint POST /complaints/:id/cancel', () => {
  const types = read('types/index.ts');
  for (const token of [
    "'ANULADA'",
    'CancelReason',
    'cancelledAt',
    'cancelReason',
    'cancelNote',
    'anuladas',
  ]) {
    assert.ok(types.includes(token), `types/index.ts debe contener ${token}`);
  }
  const api = read('api/complaints.ts');
  for (const token of [
    'CancelComplaintInput',
    'cancelComplaint',
    '`/complaints/${id}/cancel`',
    'reason: CancelReason',
    'apiClient.post<ApiResponse<ComplaintDetail>>',
  ]) {
    assert.ok(api.includes(token), `api/complaints.ts debe contener ${token}`);
  }
});

test('CancelComplaintModal: motivo obligatorio, nota opcional 500, aviso y confirmación peligrosa', () => {
  const src = read('components/complaints/CancelComplaintModal.tsx');
  for (const token of [
    'export function CancelComplaintModal',
    'cancelComplaint(',
    'Anular queja',
    'La queja quedará anulada y no contará para SLA ni métricas. No se puede deshacer.',
    'role="note"',
    'label="Motivo"',
    'required',
    'CANCEL_REASON_LABELS',
    'CANCEL_REASON_ORDER',
    'Selecciona un motivo',
    'label="Nota (opcional)"',
    'maxLength={500}',
    '{note.length}/500',
    'Selecciona un motivo de anulación',
    'La nota no puede superar 500 caracteres',
    'variant="destructive"',
    'isLoading={pending}',
    'getErrorMessage(err)',
    'getFieldErrors(err)',
    "toast.success('Queja anulada')",
    "invalidateQueries({ queryKey: ['complaints'] })",
    "queryKey: ['complaint', complaintId]",
    "invalidateQueries({ queryKey: ['analytics'] })",
    'onCancelled()',
    'onClose()',
    'role="alert"',
  ]) {
    assert.ok(src.includes(token), `CancelComplaintModal.tsx debe contener ${token}`);
  }
});

test('ComplaintDetailPage: botón Anular, modal y estado ANULADA en solo lectura', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  for (const token of [
    'CancelComplaintModal',
    'canCancelComplaint',
    'Anular queja',
    'const isAnnulled = complaint.status === \'ANULADA\'',
    'const showAdminActions = isAdmin && !isAnnulled',
    'showAdminActions || canCancel',
    'isAnnulled={isAnnulled}',
    'cancelReason={complaint.cancelReason}',
    'cancelNote={complaint.cancelNote}',
    'cancelledAt={complaint.cancelledAt}',
    'La queja está anulada.',
    'priorityMutation.isPending || isAnnulled',
    'canManage && !isAnnulled',
    'isAdmin && !isAnnulled',
    'complaint.cancelledAt',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
  const prioritySelect = src.slice(
    src.indexOf('id="complaint-priority"'),
    src.indexOf('id="complaint-priority"') + 500,
  );
  assert.ok(
    prioritySelect.includes('disabled={priorityMutation.isPending || isAnnulled}'),
    'el select de prioridad se deshabilita en ANULADA',
  );
});

test('StatusPipeline: 3 pasos atenuados y bloque terminal Anulada con motivo y nota', () => {
  const src = read('components/complaints/StatusPipeline.tsx');
  for (const token of [
    'const PIPELINE_STEPS',
    "'PENDIENTE'",
    "'EN_PROCESO'",
    "'REALIZADO'",
    'const isAnnulled = status === \'ANULADA\'',
    'const isDone = !isAnnulled && index < currentIndex',
    'const isCurrent = !isAnnulled && index === currentIndex',
    "aria-current={isCurrent ? 'step' : undefined}",
    'cancelReasonLabel(cancelReason)',
    'Queja anulada',
    'Motivo:',
    'Nota: {cancelNote}',
    'Anulada el {formatDateTime(cancelledAt)}',
    'La queja está anulada.',
    'statusBadgeTone(status)',
  ]) {
    assert.ok(src.includes(token), `StatusPipeline.tsx debe contener ${token}`);
  }
  assert.ok(
    !src.includes('STATUS_ORDER.map'),
    'StatusPipeline no debe pintar ANULADA como cuarto paso del stepper',
  );
});

test('AssignmentPanel: ANULADA muestra agente asignado en solo lectura sin acciones', () => {
  const src = read('components/complaints/AssignmentPanel.tsx');
  for (const token of [
    'isAnnulled?: boolean',
    'La queja está anulada; la asignación es de solo lectura.',
    '{isAnnulled ? (',
    '{canManage && (',
    "{assignedTo ? 'Reasignar' : 'Asignar'}",
  ]) {
    assert.ok(src.includes(token), `AssignmentPanel.tsx debe contener ${token}`);
  }
  const annulledBranch = src.slice(
    src.indexOf('{isAnnulled ? ('),
    src.indexOf(') : (', src.indexOf('{isAnnulled ? (')),
  );
  assert.ok(!annulledBranch.includes('Button'), 'ANULADA no debe renderizar botones');
  assert.ok(
    !annulledBranch.includes('onAssignClick'),
    'ANULADA no debe exponer acciones de asignación',
  );
});

test('ComplaintsPage: filtro, chip Anuladas y asignación bloqueada en ANULADA', () => {
  const src = read('pages/complaints/ComplaintsPage.tsx');
  for (const token of [
    "ANULADA: 'Anuladas'",
    'STATUS_ORDER.map',
    'statsQuery.data?.porEstado?.[value]',
    "complaint.status === 'REALIZADO' || complaint.status === 'ANULADA'",
  ]) {
    assert.ok(src.includes(token), `ComplaintsPage.tsx debe contener ${token}`);
  }
});

test('Dashboard: tarjetas Anuladas con analytics.anuladas y stats.porEstado.ANULADA sin NaN', () => {
  const src = read('pages/dashboard/DashboardPage.tsx');
  for (const token of [
    'label="Anuladas"',
    'value={data.anuladas ?? 0}',
    'value={stats?.porEstado?.ANULADA ?? 0}',
    'icon={Ban}',
  ]) {
    assert.ok(src.includes(token), `DashboardPage.tsx debe contener ${token}`);
  }
});
