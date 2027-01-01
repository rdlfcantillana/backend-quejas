import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PRIORITY_LABELS,
  PRIORITY_ORDER,
  PRIORITY_TONES,
  auditActionLabel,
  historyActionLabel,
  priorityBadgeTone,
  priorityLabel,
} from '../src/lib/labels.ts';
import {
  buildComplaintsQuery,
  buildExportParams,
  bulkResultText,
  exportAnalyticsFilename,
  exportFilename,
  exportUsersFilename,
  formatSla,
  formatSlaDuration,
  isOverdue,
  pickLeastLoadedAgent,
} from '../src/lib/complaints.ts';
import {
  AUDIT_ENTITY_OPTIONS,
  auditDetailsSummary,
  buildAuditQuery,
  shortId,
} from '../src/lib/audit.ts';
import {
  DEFAULT_ORG_NAME,
  orgNameOrDefault,
  validateSettingsInput,
} from '../src/lib/settings.ts';
import {
  TEMPLATE_BODY_MAX,
  templateInputErrors,
} from '../src/lib/templates.ts';
import { analyticsRangeParams } from '../src/lib/analytics.ts';
import { formatUpdatedAgo } from '../src/lib/date.ts';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('prioridades: orden, etiquetas y tonos de badge', () => {
  assert.deepEqual(PRIORITY_ORDER, ['BAJA', 'MEDIA', 'ALTA']);
  assert.deepEqual(PRIORITY_LABELS, { BAJA: 'Baja', MEDIA: 'Media', ALTA: 'Alta' });
  assert.deepEqual(PRIORITY_TONES, {
    ALTA: 'danger',
    MEDIA: 'warning',
    BAJA: 'neutral',
  });
  assert.equal(priorityLabel('ALTA'), 'Alta');
  assert.equal(priorityLabel(null), '—');
  assert.equal(priorityBadgeTone('MEDIA'), 'warning');
  assert.equal(priorityBadgeTone('desconocida'), 'neutral');
});

test('SLA: texto relativo y duración legible', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');
  assert.equal(formatSla(null, now), 'Sin fecha');
  assert.equal(formatSla('no-es-fecha', now), 'Sin fecha');
  assert.equal(formatSla('2026-12-31T15:00:00.000Z', now), 'Vence en 3 h');
  assert.equal(formatSla('2026-12-30T12:00:00.000Z', now), 'Vencida hace 1 día');
  assert.equal(formatSlaDuration(30_000), 'menos de 1 min');
  assert.equal(formatSlaDuration(5 * 60_000), '5 min');
  assert.equal(formatSlaDuration(3 * 3_600_000), '3 h');
  assert.equal(formatSlaDuration(2 * 86_400_000), '2 días');
});

test('isOverdue: solo vencidas y no realizadas', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');
  assert.equal(isOverdue('2026-12-30T12:00:00.000Z', 'PENDIENTE', now), true);
  assert.equal(isOverdue('2026-12-30T12:00:00.000Z', 'EN_PROCESO', now), true);
  assert.equal(isOverdue('2026-12-30T12:00:00.000Z', 'REALIZADO', now), false);
  assert.equal(isOverdue('2026-12-30T12:00:00.000Z', 'ANULADA', now), false);
  assert.equal(isOverdue('2027-01-01T12:00:00.000Z', 'PENDIENTE', now), false);
  assert.equal(isOverdue(null, 'PENDIENTE', now), false);
});

test('bulkResultText usa el formato X actualizadas · Y omitidas', () => {
  assert.equal(bulkResultText({ updated: 4, skipped: 2 }), '4 actualizadas · 2 omitidas');
  assert.equal(bulkResultText({ updated: 0, skipped: 0 }), '0 actualizadas · 0 omitidas');
});

test('pickLeastLoadedAgent elige la menor carga abierta de agentes activos', () => {
  const base = { email: '', total: 0 };
  const agents = [
    {
      ...base,
      id: 'a',
      name: 'Ana',
      lastname: 'Zeta',
      counts: { PENDIENTE: 2, EN_PROCESO: 1, REALIZADO: 9, ANULADA: 0 },
    },
    {
      ...base,
      id: 'b',
      name: 'Beto',
      lastname: 'Alfa',
      counts: { PENDIENTE: 1, EN_PROCESO: 2, REALIZADO: 0, ANULADA: 0 },
    },
    {
      ...base,
      id: 'c',
      name: 'Carla',
      lastname: 'Beta',
      counts: { PENDIENTE: 0, EN_PROCESO: 1, REALIZADO: 4, ANULADA: 0 },
    },
    {
      ...base,
      id: 'd',
      name: 'Dani',
      lastname: 'Inactivo',
      isActive: false,
      counts: { PENDIENTE: 0, EN_PROCESO: 0, REALIZADO: 0, ANULADA: 0 },
    },
  ];
  assert.equal(pickLeastLoadedAgent(agents)?.id, 'c');
  assert.equal(pickLeastLoadedAgent([]), null);
  const tie = [
    {
      ...base,
      id: 'z',
      name: 'Zoe',
      lastname: 'A',
      counts: { PENDIENTE: 1, EN_PROCESO: 0, REALIZADO: 0, ANULADA: 0 },
    },
    {
      ...base,
      id: 'y',
      name: 'Ana',
      lastname: 'B',
      counts: { PENDIENTE: 0, EN_PROCESO: 1, REALIZADO: 0, ANULADA: 0 },
    },
  ];
  assert.equal(pickLeastLoadedAgent(tie)?.id, 'y');
});

test('etiquetas de auditoría comparten el mapa del historial', () => {
  assert.equal(auditActionLabel('complaint.edit'), 'Queja editada');
  assert.equal(auditActionLabel('complaint.duplicate'), 'Marcada como duplicada');
  assert.equal(auditActionLabel('settings.update'), 'Ajustes actualizados');
  assert.equal(auditActionLabel('user.force_password_change'), 'Cambio de contraseña forzado');
  assert.equal(historyActionLabel('user.revoke_sessions'), 'Sesiones cerradas');
  assert.equal(auditActionLabel('accion.desconocida'), 'accion.desconocida');
});

test('helpers de auditoría: entidades, id corto, resumen y query', () => {
  assert.ok(AUDIT_ENTITY_OPTIONS.some((option) => option.value === 'Complaint'));
  assert.equal(shortId('12345678-abcd'), '12345678');
  assert.equal(shortId(null), '—');
  assert.equal(auditDetailsSummary(null), '—');
  assert.equal(auditDetailsSummary({ to: 'REALIZADO' }), '{"to":"REALIZADO"}');
  assert.equal(auditDetailsSummary({ a: '1234567890' }, 8), '{"a":"12…');
  assert.equal(
    buildAuditQuery({ page: 2, limit: 20, action: ' complaint.* ', entityType: 'Complaint' }),
    '?page=2&limit=20&action=complaint.*&entityType=Complaint',
  );
});

test('orgNameOrDefault y validación de ajustes', () => {
  assert.equal(DEFAULT_ORG_NAME, 'Línea de Quejas');
  assert.equal(orgNameOrDefault(null), 'Línea de Quejas');
  assert.equal(orgNameOrDefault({ orgName: '   ' }), 'Línea de Quejas');
  assert.equal(orgNameOrDefault({ orgName: ' Municipalidad ' }), 'Municipalidad');
  assert.deepEqual(validateSettingsInput({ orgName: 'Municipalidad', supportEmail: '' }), {});
  const errors = validateSettingsInput({ orgName: 'X', supportEmail: 'malo' });
  assert.ok(errors.orgName);
  assert.ok(errors.supportEmail);
});

test('nombres de CSV: quejas, analítica y usuarios', () => {
  const date = new Date(2026, 11, 31);
  assert.equal(exportFilename(date), 'quejas-20261231.csv');
  assert.equal(exportAnalyticsFilename(date), 'analitica-20261231.csv');
  assert.equal(exportUsersFilename(date), 'usuarios-20261231.csv');
});

test('validación de plantillas: título 2..80 y cuerpo 1..2000', () => {
  assert.deepEqual(templateInputErrors({ title: 'Acuse', body: 'Gracias' }), {});
  assert.ok(templateInputErrors({ title: 'A', body: 'Gracias' }).title);
  assert.ok(templateInputErrors({ title: 'x'.repeat(81), body: 'Gracias' }).title);
  assert.ok(templateInputErrors({ title: 'Acuse', body: '   ' }).body);
  assert.ok(templateInputErrors({ title: 'Acuse', body: 'x'.repeat(TEMPLATE_BODY_MAX + 1) }).body);
});

test('buildComplaintsQuery incluye filtros nuevos, sort y booleanos', () => {
  assert.equal(
    buildComplaintsQuery({
      priority: 'ALTA',
      unassigned: true,
      overdue: true,
      createdById: 'u1',
      sort: 'dueAt',
      order: 'asc',
      q: ' agua ',
    }),
    '?priority=ALTA&unassigned=true&overdue=true&createdById=u1&q=agua&sort=dueAt&order=asc',
  );
  assert.equal(
    buildComplaintsQuery({ unassigned: false, overdue: false, createdById: '' }),
    '',
  );
  assert.deepEqual(
    buildExportParams({
      priority: 'MEDIA',
      unassigned: true,
      overdue: true,
      createdById: 'u1',
      sort: 'priority',
    }),
    { priority: 'MEDIA', unassigned: 'true', overdue: 'true', createdById: 'u1' },
  );
});

test('analyticsRangeParams y formatUpdatedAgo', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');
  assert.deepEqual(analyticsRangeParams('all', now), {});
  const seven = analyticsRangeParams('7', now);
  assert.equal(seven.to, now.toISOString());
  assert.ok(seven.from);
  assert.equal(new Date(seven.from).getTime(), now.getTime() - 7 * 86_400_000);
  assert.equal(formatUpdatedAgo(now.getTime() - 30_000, now.getTime()), 'Actualizado hace menos de 1 min');
  assert.equal(formatUpdatedAgo(now.getTime() - 5 * 60_000, now.getTime()), 'Actualizado hace 5 min');
  assert.equal(formatUpdatedAgo(now.getTime() - 3 * 3_600_000, now.getTime()), 'Actualizado hace 3 h');
  assert.equal(formatUpdatedAgo(now.getTime() - 2 * 86_400_000, now.getTime()), 'Actualizado hace 2 días');
  assert.equal(formatUpdatedAgo(null), '');
});

test('API de quejas expone edición, duplicado, acciones masivas y export analítica', () => {
  const src = read('api/complaints.ts');
  for (const token of [
    '/complaints/bulk-assign',
    '/complaints/bulk-unassign',
    '/complaints/bulk-delete',
    '/complaints/${id}/duplicate',
    '/complaints/analytics/export',
    'editComplaint',
    'duplicateComplaint',
    'bulkAssignComplaints',
    'bulkUnassignComplaints',
    'bulkDeleteComplaints',
    'exportAnalyticsCsv',
  ]) {
    assert.ok(src.includes(token), `api/complaints.ts debe contener ${token}`);
  }
});

test('API de usuarios expone revoke-sessions, force-password-change y export', () => {
  const src = read('api/users.ts');
  for (const token of [
    '/users/${id}/revoke-sessions',
    '/users/${id}/force-password-change',
    '/users/export',
    'revokeUserSessions',
    'forcePasswordChange',
    'exportUsersCsv',
  ]) {
    assert.ok(src.includes(token), `api/users.ts debe contener ${token}`);
  }
});

test('ComplaintsPage: orden, filtros nuevos, selección múltiple y acciones masivas', () => {
  const src = read('pages/complaints/ComplaintsPage.tsx');
  for (const token of [
    'aria-sort',
    'SortableHead',
    'setSort',
    'setOrder',
    'priority',
    'overdue',
    'unassigned',
    'createdById',
    "'Sin asignar'",
    'Vencidas',
    'BulkAssignModal',
    'bulkUnassignComplaints',
    'bulkDeleteComplaints',
    'Seleccionar todas las quejas de la página',
    'type="checkbox"',
    'priorityBadgeTone',
    'Vencida',
    'UpdatedAgo',
    'Exportar CSV',
    'Quitar filtro de ciudadano',
    'Asignar…',
    'Desasignar',
  ]) {
    assert.ok(src.includes(token), `ComplaintsPage.tsx debe contener ${token}`);
  }
});

test('ComplaintDetailPage y modales: prioridad, SLA, edición, duplicado, plantillas y menor carga', () => {
  const src = read('pages/complaints/ComplaintDetailPage.tsx');
  for (const token of [
    'formatSla',
    'isOverdue',
    'priorityBadgeTone',
    'priorityMutation',
    'Editar queja',
    'Marcar como duplicada',
    'Duplicada de:',
    'listResponseTemplates',
    'Plantilla de respuesta',
    'Insertar',
    'pickLeastLoadedAgent',
    'getSeWorkload',
    'UpdatedAgo',
    'onDuplicated',
    'StatusPipeline',
    'AssignmentPanel',
    'Solo el agente SE asignado puede responder esta queja.',
    'canRespond',
  ]) {
    assert.ok(src.includes(token), `ComplaintDetailPage.tsx debe contener ${token}`);
  }
  assert.ok(
    !src.includes('onSelectTransition'),
    'ComplaintDetailPage.tsx no manda selección de estado de ADMIN',
  );
  const assignment = read('components/complaints/AssignmentPanel.tsx');
  for (const token of [
    'Asignar al de menor carga',
    'Sin asignar',
    'Desasignar',
    'Reasignar',
  ]) {
    assert.ok(assignment.includes(token), `AssignmentPanel.tsx debe contener ${token}`);
  }
  const edit = read('components/complaints/EditComplaintModal.tsx');
  assert.ok(edit.includes('editComplaint'));
  assert.ok(edit.includes('getComplaintTypes'));
  const dup = read('components/complaints/DuplicateComplaintModal.tsx');
  assert.ok(dup.includes('duplicateComplaint'));
  assert.ok(dup.includes('listComplaints'));
  assert.ok(dup.includes('limit: 8'));
});

test('DashboardPage: rango, KPIs nuevos, listas, por agente vencidas y export analítica', () => {
  const src = read('pages/dashboard/DashboardPage.tsx');
  for (const token of [
    'ANALYTICS_RANGE_OPTIONS',
    'analyticsRangeParams',
    'Exportar analítica CSV',
    'exportAnalyticsCsv',
    'Quejas por prioridad',
    'Sin asignar más antiguas',
    'Top ciudadanos',
    "createdById=",
    'Vencidas',
    'porPrioridad',
    'Prioridad alta',
    'agent.vencidas',
    'ariaLabel="Rango de fechas de la analítica"',
  ]) {
    assert.ok(src.includes(token), `DashboardPage.tsx debe contener ${token}`);
  }
});

test('UsersPage: último acceso, acciones y export usuarios', () => {
  const src = read('pages/users/UsersPage.tsx');
  for (const token of [
    'Último acceso',
    'lastLoginAt',
    'formatDateTime',
    '/complaints?createdById=',
    'Ver quejas',
    'Forzar cambio de contraseña',
    'Cerrar sesiones',
    'Exportar usuarios CSV',
    'forcePasswordChange',
    'revokeUserSessions',
    'exportUsersCsv',
  ]) {
    assert.ok(src.includes(token), `UsersPage.tsx debe contener ${token}`);
  }
});

test('Notificaciones: página, campana y API con filtro unread', () => {
  const pageSrc = read('pages/notifications/NotificationsPage.tsx');
  for (const token of [
    'listNotifications',
    'unread',
    'markNotificationRead',
    'markAllNotificationsRead',
    'Marcar todas como leídas',
    'No leídas',
    'complaintId',
    'navigate(`/complaints/${complaintId}`)',
    'EmptyState',
    'ErrorState',
  ]) {
    assert.ok(pageSrc.includes(token), `NotificationsPage.tsx debe contener ${token}`);
  }
  const bell = read('components/layout/NotificationBell.tsx');
  for (const token of ['navigate(`/complaints/${item.complaintId}`)', 'Ver todas', '/notifications']) {
    assert.ok(bell.includes(token), `NotificationBell.tsx debe contener ${token}`);
  }
  assert.ok(read('api/notifications.ts').includes('unread?: boolean'));
});

test('Plantillas: página, modal y API', () => {
  const page = read('pages/templates/ResponseTemplatesPage.tsx');
  for (const token of ['listResponseTemplates', 'deleteResponseTemplate', 'Nueva plantilla', 'Editar plantilla', 'Eliminar plantilla', 'EmptyState', 'ConfirmModal']) {
    assert.ok(page.includes(token), `ResponseTemplatesPage.tsx debe contener ${token}`);
  }
  const modal = read('components/templates/TemplateFormModal.tsx');
  for (const token of ['templateInputErrors', 'createResponseTemplate', 'updateResponseTemplate', 'TEMPLATE_BODY_MAX', 'Título', 'Cuerpo', 'Activa']) {
    assert.ok(modal.includes(token), `TemplateFormModal.tsx debe contener ${token}`);
  }
  const api = read('api/responseTemplates.ts');
  for (const token of ['/response-templates', 'includeInactive=true', 'createResponseTemplate', 'updateResponseTemplate', 'deleteResponseTemplate']) {
    assert.ok(api.includes(token), `api/responseTemplates.ts debe contener ${token}`);
  }
});

test('Auditoría: página con filtros, tabla y estados; API module', () => {
  const page = read('pages/audit/AuditPage.tsx');
  for (const token of [
    'listAudit',
    'listUsers',
    'q: debouncedActorSearch.trim() || undefined',
    'entityType',
    'actorId',
    'historyActionLabel',
    'shortId',
    'auditDetailsSummary',
    'AUDIT_ENTITY_OPTIONS',
    'Desde',
    'Hasta',
    'EmptyState',
    'ErrorState',
    'Pagination',
  ]) {
    assert.ok(page.includes(token), `AuditPage.tsx debe contener ${token}`);
  }
  const api = read('api/audit.ts');
  assert.ok(api.includes('/audit${buildAuditQuery(params)}'));
  assert.ok(api.includes('listAudit'));
});

test('Ajustes y branding: página, hook, sidebar y login', () => {
  const page = read('pages/settings/SettingsPage.tsx');
  for (const token of ['getSettings', 'updateSettings', 'orgName', 'supportEmail', 'validateSettingsInput', 'Guardar ajustes', 'Ajustes guardados']) {
    assert.ok(page.includes(token), `SettingsPage.tsx debe contener ${token}`);
  }
  const api = read('api/settings.ts');
  assert.ok(api.includes("apiClient.get<ApiResponse<Settings>>('/settings'"));
  assert.ok(api.includes("apiClient.patch<ApiResponse<Settings>>('/settings'"));
  const hook = read('hooks/useOrgName.ts');
  for (const token of ["queryKey: ['settings']", 'getSettings', 'orgNameOrDefault']) {
    assert.ok(hook.includes(token), `useOrgName.ts debe contener ${token}`);
  }
  assert.ok(read('components/layout/Sidebar.tsx').includes('useOrgName'));
  assert.ok(read('pages/login/LoginPage.tsx').includes('useOrgName'));
});

test('Router: rutas nuevas, ErrorBoundary y títulos/nav por rol', () => {
  const app = read('App.tsx');
  for (const token of [
    "'/notifications'",
    "'/response-templates'",
    "'/audit'",
    "'/settings'",
    'ErrorBoundary',
    '<ErrorBoundary>',
    '<Routes>',
    'NotificationsPage',
    'ResponseTemplatesPage',
    'AuditPage',
    'SettingsPage',
  ]) {
    assert.ok(app.includes(token), `App.tsx debe contener ${token}`);
  }
  const nav = read('components/layout/nav-config.ts');
  for (const token of [
    "to: '/notifications'",
    "to: '/response-templates'",
    "to: '/audit'",
    "to: '/settings'",
    "prefix: '/notifications'",
    "prefix: '/response-templates'",
    "prefix: '/audit'",
    "prefix: '/settings'",
    'Plantillas de respuesta',
    'Auditoría',
    'Ajustes',
  ]) {
    assert.ok(nav.includes(token), `nav-config.ts debe contener ${token}`);
  }
});

test('ErrorBoundary muestra fallback sin stack y recarga', () => {
  const src = read('components/shared/ErrorBoundary.tsx');
  for (const token of ['class ErrorBoundary', 'Algo salió mal', 'Recargar', 'window.location.reload()', 'getDerivedStateFromError']) {
    assert.ok(src.includes(token), `ErrorBoundary.tsx debe contener ${token}`);
  }
  assert.ok(!src.includes('.stack'));
  assert.ok(!src.includes('{error'));
});

test('Tipos v4 y cliente con skipAuthRefresh', () => {
  const types = read('types/index.ts');
  for (const token of ['Priority', 'dueAt', 'duplicateOfId', 'duplicateOf', 'lastLoginAt', 'porPrioridad', 'vencidas', 'topCiudadanos', 'ResponseTemplate', 'AuditItem', 'Settings', 'unassigned', 'overdue', 'createdById']) {
    assert.ok(types.includes(token), `types/index.ts debe contener ${token}`);
  }
  const client = read('api/client.ts');
  assert.ok(client.includes('skipAuthRefresh'));
});
