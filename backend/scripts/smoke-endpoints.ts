import assert from 'node:assert/strict';

const BASE_URL = (
  process.env.SMOKE_BASE_URL ?? 'http://localhost:4010/api/v1'
).replace(/\/+$/, '');
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

interface ApiEnvelope {
  success?: unknown;
  message?: unknown;
  error?: unknown;
  data?: unknown;
  meta?: unknown;
}

interface SmokeResponse {
  status: number;
  body: ApiEnvelope | null;
  text: string;
  headers: Headers;
}

interface CallOptions {
  token?: string;
  body?: unknown;
  label?: string;
  check?: (res: SmokeResponse) => void;
}

interface SmokeResult {
  method: string;
  path: string;
  status: number;
  ok: boolean;
  note: string;
}

interface SessionData {
  accessToken: string;
  refreshToken: string;
  user: Record<string, unknown>;
}

const results: SmokeResult[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, label = 'objeto'): Record<string, unknown> {
  assert.ok(isRecord(value), `Se esperaba ${label}`);
  return value;
}

function asItems(
  value: unknown,
  label = 'arreglo',
): Array<Record<string, unknown>> {
  assert.ok(Array.isArray(value), `Se esperaba ${label}`);
  return value.map((item: unknown, index: number) => {
    assert.ok(isRecord(item), `Elemento ${index} de ${label} no es objeto`);
    return item;
  });
}

function asString(value: unknown, label: string): string {
  assert.equal(typeof value, 'string', `${label} debe ser string`);
  return value as string;
}

function asNumber(value: unknown, label: string): number {
  assert.equal(typeof value, 'number', `${label} debe ser number`);
  return value as number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseJson(text: string): unknown {
  if (text === '') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function query(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      search.set(key, String(value));
    }
  }
  const serialized = search.toString();
  return serialized === '' ? '' : `?${serialized}`;
}

function errorCode(res: SmokeResponse): string | undefined {
  const error = res.body?.error;
  if (!isRecord(error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

function expectErrorCode(res: SmokeResponse, code: string): void {
  assert.equal(res.body?.success, false, 'success debe ser false');
  assert.equal(errorCode(res), code);
}

function dataRecord(
  res: SmokeResponse,
  label = 'data',
): Record<string, unknown> {
  assert.equal(res.body?.success, true, 'success debe ser true');
  return asRecord(res.body?.data, label);
}

function dataItems(
  res: SmokeResponse,
  label = 'data',
): Array<Record<string, unknown>> {
  assert.equal(res.body?.success, true, 'success debe ser true');
  return asItems(res.body?.data, label);
}

function expectCsv(res: SmokeResponse, includes?: string): void {
  const contentType = res.headers.get('content-type') ?? '';
  assert.match(contentType, /text\/csv/i);
  assert.ok(res.text.length > 0, 'CSV vacío');
  if (includes !== undefined) {
    assert.ok(res.text.includes(includes), `CSV sin ${includes}`);
  }
}

function extractSession(res: SmokeResponse): SessionData {
  const data = dataRecord(res, 'data de sesión');
  assert.equal(res.body?.success, true);
  const user = asRecord(data.user, 'user de sesión');
  return {
    accessToken: asString(data.accessToken, 'accessToken'),
    refreshToken: asString(data.refreshToken, 'refreshToken'),
    user,
  };
}

async function call(
  method: string,
  path: string,
  expected: number,
  options: CallOptions = {},
): Promise<SmokeResponse> {
  const headers = new Headers();
  if (options.token !== undefined && options.token !== '') {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  let response: SmokeResponse = {
    status: 0,
    body: null,
    text: '',
    headers: new Headers(),
  };
  let ok = false;
  let note = '';

  try {
    const fetchResponse = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await fetchResponse.text();
    const parsed = parseJson(text);
    response = {
      status: fetchResponse.status,
      body: isRecord(parsed) ? parsed : null,
      text,
      headers: fetchResponse.headers,
    };
    if (response.status !== expected) {
      note = `esperado ${expected}, obtenido ${response.status}`;
    } else {
      ok = true;
      if (options.check !== undefined) options.check(response);
    }
  } catch (error: unknown) {
    ok = false;
    note = note === '' ? errorMessage(error) : note;
  }

  const label = options.label;
  const displayNote =
    label !== undefined ? (ok ? label : `${label}: ${note}`) : note;
  results.push({
    method,
    path,
    status: response.status,
    ok,
    note: displayNote,
  });
  return response;
}

function randomCi(exclude?: string): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const ci = String(100000000 + Math.floor(Math.random() * 900000000));
    if (ci !== exclude) return ci;
  }
  throw new Error('No se pudo generar una CI única');
}

async function loginAs(
  label: string,
  identifier: string,
  password: string,
  client: 'admin' | 'app',
  expectedRole: string,
  assign: (session: SessionData) => void,
): Promise<void> {
  await call('POST', '/auth/login', 200, {
    label,
    body: { identifier, password, client },
    check: (res) => {
      const session = extractSession(res);
      assert.equal(session.user.email, identifier.toLowerCase());
      assert.equal(session.user.role, expectedRole);
      assign(session);
    },
  });
}

function printReport(): void {
  const methodWidth = Math.max(
    6,
    ...results.map((result) => result.method.length),
  );
  const pathWidth = Math.max(4, ...results.map((result) => result.path.length));
  const statusWidth = 6;
  console.log(
    `\n${'METHOD'.padEnd(methodWidth)}  ${'PATH'.padEnd(pathWidth)}  ${'STATUS'.padStart(statusWidth)}  OK    NOTE`,
  );
  console.log(
    `${'-'.repeat(methodWidth)}  ${'-'.repeat(pathWidth)}  ${'-'.repeat(statusWidth)}  ----  ----`,
  );
  for (const result of results) {
    console.log(
      `${result.method.padEnd(methodWidth)}  ${result.path.padEnd(pathWidth)}  ${String(result.status).padStart(statusWidth)}  ${result.ok ? 'PASS' : 'FAIL'}  ${result.note}`,
    );
  }
  const failures = results.filter((result) => !result.ok);
  const passed = results.length - failures.length;
  console.log(
    `\nRESUMEN: ${passed} PASS, ${failures.length} FAIL, ${results.length} total`,
  );
  if (failures.length > 0) {
    console.log('\nFALLOS:');
    for (const failure of failures) {
      console.log(
        `- ${failure.method} ${failure.path} -> ${failure.status} (${failure.note})`,
      );
    }
  }
}

async function main(): Promise<void> {
  const ts = `${Date.now()}`;
  const tokenPart = `smoke-queja-${ts}`;

  let adminToken: string | undefined;
  let adminRefresh: string | undefined;
  let adminId: string | undefined;
  let supportToken: string | undefined;
  let seToken: string | undefined;
  let seId: string | undefined;
  let seededCitizenToken: string | undefined;

  let tempCitizenToken: string | undefined;
  let tempCitizenRefresh: string | undefined;
  let tempCitizenId: string | undefined;
  const tempCitizenEmail = `smoke+${ts}@quejas.local`;
  const tempCitizenCi = randomCi();
  const tempCitizenPassword = 'Smoke12345!';
  const tempCitizenNewPassword = 'NuevaSmoke12345!';

  let tempEmployeeId: string | undefined;
  let tempEmployeeToken: string | undefined;
  const tempEmployeeEmail = `smoke.se.${ts}@quejas.local`;
  const tempEmployeePassword = 'Empleado12345!';
  const tempEmployeeNewPassword = 'EmpleadoNueva12345!';

  let typeId = MISSING_ID;
  let typeId2 = MISSING_ID;
  let newTypeId: string | undefined;

  let mainId: string | undefined;
  let cancelId: string | undefined;
  let dupSourceId: string | undefined;
  let deleteId: string | undefined;
  let bulkId1: string | undefined;
  let bulkId2: string | undefined;
  let oldMainDueAt: string | undefined;

  let templateId: string | undefined;
  let originalSettings: { orgName: string; supportEmail: string } | undefined;

  // ------------------------------------------------------------------
  // Health
  // ------------------------------------------------------------------
  await call('GET', '/health', 200, {
    label: 'health público',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'ok');
      assert.equal(data.database, 'connected');
    },
  });

  // ------------------------------------------------------------------
  // Auth: registro de ciudadano temporal
  // ------------------------------------------------------------------
  await call('POST', '/auth/register', 201, {
    label: 'registro ciudadano temporal',
    body: {
      name: 'Smoke',
      lastname: 'Ciudadano',
      ci: tempCitizenCi,
      email: tempCitizenEmail,
      password: tempCitizenPassword,
    },
    check: (res) => {
      assert.equal(res.body?.success, true);
      const data = asRecord(res.body?.data, 'data de registro');
      const user = asRecord(data.user, 'user de registro');
      assert.equal(user.email, tempCitizenEmail);
      assert.equal(user.role, 'CIUDADANO');
      tempCitizenId = asString(user.id, 'user.id');
    },
  });

  // ------------------------------------------------------------------
  // Auth: login de las 4 cuentas semilla
  // ------------------------------------------------------------------
  await loginAs(
    'login ADMIN',
    'admin@quejas.local',
    'Admin12345!',
    'admin',
    'ADMIN',
    (session) => {
      adminToken = session.accessToken;
      adminRefresh = session.refreshToken;
      adminId = asString(session.user.id, 'admin.id');
    },
  );
  await loginAs(
    'login SUPPORT',
    'soporte@quejas.local',
    'Soporte12345!',
    'admin',
    'SUPPORT',
    (session) => {
      supportToken = session.accessToken;
    },
  );
  await loginAs(
    'login SE',
    'se@quejas.local',
    'Agente12345!',
    'admin',
    'SE',
    (session) => {
      seToken = session.accessToken;
      seId = asString(session.user.id, 'se.id');
    },
  );
  await loginAs(
    'login CIUDADANO',
    'ciudadano@quejas.local',
    'Ciudadano12345!',
    'app',
    'CIUDADANO',
    (session) => {
      seededCitizenToken = session.accessToken;
    },
  );

  // Login inicial del ciudadano temporal
  await loginAs(
    'login ciudadano temporal inicial',
    tempCitizenEmail,
    tempCitizenPassword,
    'app',
    'CIUDADANO',
    (session) => {
      tempCitizenToken = session.accessToken;
      tempCitizenRefresh = session.refreshToken;
    },
  );

  // Auth: me y PATCH me
  await call('GET', '/auth/me', 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.email, 'admin@quejas.local');
      assert.equal(data.role, 'ADMIN');
      assert.equal(data.mustChangePassword, false);
    },
  });
  await call('PATCH', '/auth/me', 200, {
    token: tempCitizenToken,
    body: { name: 'Smoke Editado' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.name, 'Smoke Editado');
      assert.equal(data.email, tempCitizenEmail);
    },
  });

  // Auth: change-password del ciudadano temporal y login con nueva contraseña
  await call('PATCH', '/auth/change-password', 200, {
    token: tempCitizenToken,
    label: 'change-password ciudadano temporal',
    body: {
      currentPassword: tempCitizenPassword,
      newPassword: tempCitizenNewPassword,
    },
    check: (res) => {
      const session = extractSession(res);
      assert.equal(session.user.mustChangePassword, false);
      tempCitizenToken = session.accessToken;
      tempCitizenRefresh = session.refreshToken;
    },
  });
  await loginAs(
    'login ciudadano temporal nueva contraseña',
    tempCitizenEmail,
    tempCitizenNewPassword,
    'app',
    'CIUDADANO',
    (session) => {
      tempCitizenToken = session.accessToken;
      tempCitizenRefresh = session.refreshToken;
    },
  );

  // Auth: refresh rotation cookie-less
  let oldAdminRefresh: string | undefined;
  await call('POST', '/auth/refresh', 200, {
    label: 'refresh rotation ADMIN',
    body: { refreshToken: adminRefresh },
    check: (res) => {
      assert.equal(res.body?.success, true);
      const session = extractSession(res);
      assert.notEqual(session.refreshToken, adminRefresh);
      oldAdminRefresh = adminRefresh;
      adminToken = session.accessToken;
      adminRefresh = session.refreshToken;
    },
  });
  await call('POST', '/auth/refresh', 401, {
    label: 'refresh token rotado rechazado',
    body: { refreshToken: oldAdminRefresh ?? MISSING_ID },
    check: (res) => expectErrorCode(res, 'REFRESH_INVALID'),
  });

  // Auth: recuperación con 200 neutral y casos inválidos
  await call('POST', '/auth/forgot-password', 200, {
    body: { email: tempCitizenEmail },
    check: (res) => {
      assert.equal(res.body?.success, true);
      assert.equal(
        res.body?.message,
        'Si el correo está registrado, recibirás un código de recuperación.',
      );
    },
  });
  await call('POST', '/auth/verify-reset-code', 400, {
    body: { email: tempCitizenEmail, code: '000000' },
    check: (res) => expectErrorCode(res, 'INVALID_RESET_CODE'),
  });
  await call('POST', '/auth/reset-password', 400, {
    body: { token: 'token-invalido-smoke', newPassword: 'OtraSmoke12345!' },
    check: (res) => expectErrorCode(res, 'INVALID_RESET_CODE'),
  });

  // ------------------------------------------------------------------
  // Users
  // ------------------------------------------------------------------
  await call(
    'GET',
    `/users${query({ page: 1, limit: 20, role: 'SE', isActive: true, q: 'se@quejas.local' })}`,
    200,
    {
      token: adminToken,
      label: 'listado usuarios filtros',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(
          items.some((item) => item.email === 'se@quejas.local'),
          'listado sin la cuenta SE semilla',
        );
      },
    },
  );
  await call('GET', '/users/se/workload', 200, {
    token: adminToken,
    check: (res) => {
      const items = dataItems(res);
      assert.ok(
        items.some((item) => item.id === seId),
        'carga SE sin el agente semilla',
      );
      const agent = items.find((item) => item.id === seId);
      assert.ok(agent !== undefined);
      assert.equal(typeof agent.total, 'number');
    },
  });
  await call('GET', `/users/${seId ?? MISSING_ID}`, 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.email, 'se@quejas.local');
      assert.equal(data.role, 'SE');
    },
  });

  // Crear empleado SE temporal
  const tempEmployeeCi = randomCi(tempCitizenCi);
  await call('POST', '/users', 201, {
    token: adminToken,
    label: 'crear empleado SE temporal',
    body: {
      name: 'Smoke',
      lastname: 'Empleado',
      ci: tempEmployeeCi,
      email: tempEmployeeEmail,
      password: tempEmployeePassword,
      role: 'SE',
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.email, tempEmployeeEmail);
      assert.equal(data.role, 'SE');
      assert.equal(data.mustChangePassword, true);
      tempEmployeeId = asString(data.id, 'empleado.id');
    },
  });

  await call('POST', '/auth/login', 200, {
    token: undefined,
    label: 'login empleado temporal mustChangePassword',
    body: {
      identifier: tempEmployeeEmail,
      password: tempEmployeePassword,
      client: 'admin',
    },
    check: (res) => {
      const session = extractSession(res);
      assert.equal(session.user.mustChangePassword, true);
      tempEmployeeToken = session.accessToken;
    },
  });

  await call('GET', '/complaints/assigned', 403, {
    token: tempEmployeeToken,
    label: 'empleado temporal bloqueado por cambio obligatorio',
    check: (res) => expectErrorCode(res, 'PASSWORD_CHANGE_REQUIRED'),
  });

  await call('PATCH', '/auth/change-password', 200, {
    token: tempEmployeeToken,
    label: 'change-password empleado temporal',
    body: {
      currentPassword: tempEmployeePassword,
      newPassword: tempEmployeeNewPassword,
    },
    check: (res) => {
      const session = extractSession(res);
      assert.equal(session.user.mustChangePassword, false);
      tempEmployeeToken = session.accessToken;
    },
  });

  await call('GET', '/complaints/assigned', 200, {
    token: tempEmployeeToken,
    label: 'empleado temporal desbloqueado tras cambiar contraseña',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(Array.isArray(items));
    },
  });

  await call('PATCH', `/users/${tempEmployeeId ?? MISSING_ID}`, 200, {
    token: adminToken,
    body: { name: 'Smoke Editado' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.name, 'Smoke Editado');
      assert.equal(data.id, tempEmployeeId);
    },
  });

  await call(
    'POST',
    `/users/${tempEmployeeId ?? MISSING_ID}/revoke-sessions`,
    200,
    {
      token: adminToken,
      check: (res) => {
        assert.equal(res.body?.success, true);
        assert.equal(res.body?.message, 'Sesiones cerradas');
      },
    },
  );

  await call(
    'GET',
    `/users/${seId ?? MISSING_ID}/complaints${query({ page: 1, limit: 10 })}`,
    200,
    {
      token: adminToken,
      check: (res) => {
        const items = dataItems(res);
        assert.ok(Array.isArray(items));
        assert.ok(isRecord(res.body?.meta), 'meta de paginación ausente');
      },
    },
  );

  await call('GET', `/users/export${query({ role: 'SE' })}`, 200, {
    token: adminToken,
    check: (res) => {
      expectCsv(res, 'id,nombre,apellido,ci,email,rol,activo,eliminado');
    },
  });

  await call(
    'POST',
    `/users/${tempEmployeeId ?? MISSING_ID}/force-password-change`,
    200,
    {
      token: adminToken,
      check: (res) => {
        assert.equal(res.body?.success, true);
        assert.equal(
          res.body?.message,
          'Cambio de contraseña obligatorio activado',
        );
      },
    },
  );

  await call('GET', '/complaints/assigned', 403, {
    token: tempEmployeeToken,
    label: 'empleado temporal rebloqueado por force-password-change',
    check: (res) => expectErrorCode(res, 'PASSWORD_CHANGE_REQUIRED'),
  });

  await call('DELETE', `/users/${tempEmployeeId ?? MISSING_ID}`, 200, {
    token: adminToken,
    label: 'eliminar empleado temporal',
    check: (res) => {
      assert.equal(res.body?.success, true);
    },
  });
  await call('GET', `/users/${tempEmployeeId ?? MISSING_ID}`, 404, {
    token: adminToken,
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });
  await call(
    'GET',
    `/users${query({ deleted: true, role: 'SE', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'listado usuarios eliminados',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(
          items.some((item) => item.id === tempEmployeeId),
          'empleado eliminado no aparece con deleted=true',
        );
      },
    },
  );
  await call('POST', `/users/${tempEmployeeId ?? MISSING_ID}/restore`, 201, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.id, tempEmployeeId);
      assert.equal(data.isActive, true);
    },
  });

  // ------------------------------------------------------------------
  // Complaint types
  // ------------------------------------------------------------------
  await call('GET', '/complaints/types', 200, {
    token: tempCitizenToken,
    check: (res) => {
      const items = dataItems(res);
      assert.ok(items.length >= 1, 'sin tipos de queja activos');
      assert.ok(
        items.every(
          (item) => typeof item.id === 'string' && item.active === true,
        ),
      );
      const preferred = items.find((item) => item.name === 'Otros') ?? items[0];
      typeId = asString(preferred.id, 'typeId');
      const second = items.find((item) => item.id !== typeId);
      typeId2 = second !== undefined ? asString(second.id, 'typeId2') : typeId;
    },
  });
  await call('POST', '/complaints/types', 201, {
    token: adminToken,
    label: 'crear tipo de queja temporal',
    body: { name: `Smoke Tipo ${ts}` },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.name, `Smoke Tipo ${ts}`);
      assert.equal(data.active, true);
      newTypeId = asString(data.id, 'newTypeId');
    },
  });
  await call('PATCH', `/complaints/types/${newTypeId ?? MISSING_ID}`, 200, {
    token: adminToken,
    body: { name: `Smoke Tipo Editado ${ts}` },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.name, `Smoke Tipo Editado ${ts}`);
      assert.equal(data.id, newTypeId);
    },
  });
  await call('GET', '/complaints/types?includeInactive=true', 200, {
    token: adminToken,
    check: (res) => {
      const items = dataItems(res);
      const found = items.find((item) => item.id === newTypeId);
      assert.ok(
        found !== undefined,
        'tipo temporal ausente con includeInactive',
      );
      assert.equal(found.name, `Smoke Tipo Editado ${ts}`);
    },
  });
  await call('DELETE', `/complaints/types/${newTypeId ?? MISSING_ID}`, 200, {
    token: adminToken,
    label: 'eliminar tipo de queja temporal',
    check: (res) => {
      assert.equal(res.body?.success, true);
    },
  });

  // ------------------------------------------------------------------
  // Complaints: ciclo de vida principal
  // ------------------------------------------------------------------
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja principal',
    body: {
      description: `${tokenPart} principal: bache grande en la avenida.`,
      typeId,
      locationLat: 10.4806,
      locationLon: -66.9036,
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'PENDIENTE');
      assert.equal(data.priority, 'MEDIA');
      assert.equal(data.locationLat, 10.4806);
      assert.equal(data.locationLon, -66.9036);
      assert.equal(asRecord(data.createdBy).id, tempCitizenId);
      assert.equal(data.assignedTo, null);
      mainId = asString(data.id, 'mainId');
    },
  });
  await call('GET', `/complaints/mine${query({ page: 1, limit: 20 })}`, 200, {
    token: tempCitizenToken,
    check: (res) => {
      const items = dataItems(res);
      assert.ok(items.some((item) => item.id === mainId));
    },
  });

  // Listado con filtros
  const listBase = `/complaints${query({ page: 1, limit: 100 })}`;
  await call(
    'GET',
    `/complaints${query({ status: 'PENDIENTE', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'filtro status=PENDIENTE',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.some((item) => item.id === mainId));
        assert.ok(items.every((item) => item.status === 'PENDIENTE'));
      },
    },
  );
  await call(
    'GET',
    `/complaints${query({ priority: 'MEDIA', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'filtro priority=MEDIA',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.some((item) => item.id === mainId));
        assert.ok(items.every((item) => item.priority === 'MEDIA'));
      },
    },
  );
  await call(
    'GET',
    `/complaints${query({ unassigned: true, limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'filtro unassigned=true',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.some((item) => item.id === mainId));
        assert.ok(items.every((item) => item.assignedTo === null));
      },
    },
  );
  await call('GET', `/complaints${query({ overdue: true, limit: 100 })}`, 200, {
    token: adminToken,
    label: 'filtro overdue=true',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(Array.isArray(items));
    },
  });
  await call(
    'GET',
    `/complaints${query({ createdById: tempCitizenId ?? MISSING_ID, limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'filtro createdById',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.some((item) => item.id === mainId));
        assert.ok(
          items.every((item) => asRecord(item.createdBy).id === tempCitizenId),
        );
      },
    },
  );
  await call('GET', `/complaints${query({ q: tokenPart, limit: 100 })}`, 200, {
    token: adminToken,
    label: 'filtro q',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(items.some((item) => item.id === mainId));
    },
  });
  await call(
    'GET',
    `/complaints${query({ sort: 'priority', order: 'asc', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'filtro sort/order',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(Array.isArray(items));
      },
    },
  );
  await call('GET', listBase, 200, {
    token: adminToken,
    label: 'listado general',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(Array.isArray(items));
    },
  });

  await call('GET', '/complaints/stats', 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(typeof data.total, 'number');
      const porEstado = asRecord(data.porEstado, 'porEstado');
      assert.equal(typeof porEstado.PENDIENTE, 'number');
      assert.equal(typeof porEstado.ANULADA, 'number');
    },
  });

  await call('GET', `/complaints/export${query({ q: tokenPart })}`, 200, {
    token: adminToken,
    check: (res) => {
      expectCsv(res, 'motivo_anulacion');
      assert.ok(res.text.includes(tokenPart));
    },
  });

  const now = Date.now();
  const analyticsFrom = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const analyticsTo = new Date(now + 60 * 60 * 1000).toISOString();
  await call(
    'GET',
    `/complaints/analytics${query({ from: analyticsFrom, to: analyticsTo, days: 7 })}`,
    200,
    {
      token: adminToken,
      check: (res) => {
        const data = dataRecord(res);
        assert.equal(typeof data.total, 'number');
        assert.equal(typeof data.anuladas, 'number');
        assert.ok(isRecord(data.porEstado), 'analytics sin porEstado');
      },
    },
  );
  await call(
    'GET',
    `/complaints/analytics/export${query({ from: analyticsFrom, to: analyticsTo })}`,
    200,
    {
      token: adminToken,
      check: (res) => {
        expectCsv(res, 'pendientes');
      },
    },
  );

  // Detalle por roles
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: adminToken,
    label: 'detalle queja ADMIN',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.id, mainId);
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: supportToken,
    label: 'detalle queja SUPPORT',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.id, mainId);
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: tempCitizenToken,
    label: 'detalle queja CIUDADANO dueño',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.id, mainId);
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 404, {
    token: seToken,
    label: 'SE no asignado no ve la queja',
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });

  // Edición ADMIN y SUPPORT
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: adminToken,
    label: 'editar queja ADMIN',
    body: {
      description: `${tokenPart} editada: bache principal actualizado.`,
      typeId: typeId2,
      priority: 'ALTA',
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(
        data.description,
        `${tokenPart} editada: bache principal actualizado.`,
      );
      assert.equal(asRecord(data.type).id, typeId2);
      assert.equal(data.priority, 'ALTA');
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: supportToken,
    label: 'SUPPORT solo prioridad',
    body: { priority: 'BAJA' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.priority, 'BAJA');
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}`, 403, {
    token: supportToken,
    label: 'SUPPORT descripción prohibida',
    body: { description: 'Cambio de descripcion no permitido para soporte.' },
    check: (res) => expectErrorCode(res, 'FORBIDDEN'),
  });

  // Asignar, desasignar y reasignar
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/assign`, 200, {
    token: supportToken,
    body: { assignedToId: seId ?? MISSING_ID },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(asRecord(data.assignedTo).id, seId);
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/unassign`, 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.assignedTo, null);
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/assign`, 200, {
    token: supportToken,
    label: 'reasignar queja principal',
    body: { assignedToId: seId ?? MISSING_ID },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(asRecord(data.assignedTo).id, seId);
    },
  });

  // Agente SE asignado
  await call('GET', '/complaints/assigned', 200, {
    token: seToken,
    label: 'bandeja SE asignada',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(items.some((item) => item.id === mainId));
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: seToken,
    label: 'detalle queja SE asignado',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.id, mainId);
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/status`, 200, {
    token: seToken,
    body: { status: 'EN_PROCESO' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'EN_PROCESO');
    },
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/responses`, 201, {
    token: seToken,
    body: { response: `Respuesta smoke ${ts}: caso en revisión.` },
    check: (res) => {
      const data = dataRecord(res);
      const responses = asItems(data.responses, 'responses');
      assert.ok(
        responses.some(
          (item) =>
            item.response === `Respuesta smoke ${ts}: caso en revisión.`,
        ),
      );
    },
  });
  await call(
    'GET',
    `/complaints/mine/responses${query({ page: 1, limit: 20 })}`,
    200,
    {
      token: tempCitizenToken,
      check: (res) => {
        const items = dataItems(res);
        assert.ok(
          items.some(
            (item) =>
              asRecord(item.complaint).id === mainId &&
              item.response === `Respuesta smoke ${ts}: caso en revisión.`,
          ),
        );
      },
    },
  );
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/status`, 200, {
    token: seToken,
    label: 'cerrar queja principal REALIZADO',
    body: { status: 'REALIZADO' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'REALIZADO');
      assert.notEqual(data.resolvedAt, null);
    },
  });

  // Ciudadano: calificación, mensajes, historial, reapertura
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/rating`, 201, {
    token: tempCitizenToken,
    body: { rating: 5, comment: 'Excelente atención smoke' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.rating, 5);
      assert.equal(data.ratingComment, 'Excelente atención smoke');
    },
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/messages`, 201, {
    token: tempCitizenToken,
    body: { body: `Mensaje smoke ${ts} del ciudadano.` },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.body, `Mensaje smoke ${ts} del ciudadano.`);
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}/messages`, 200, {
    token: tempCitizenToken,
    check: (res) => {
      const items = dataItems(res);
      assert.ok(
        items.some(
          (item) => item.body === `Mensaje smoke ${ts} del ciudadano.`,
        ),
      );
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}/history`, 200, {
    token: tempCitizenToken,
    check: (res) => {
      const items = dataItems(res);
      assert.ok(items.length > 0, 'historial vacío');
      assert.ok(
        items.some((item) => item.action === 'complaint.status'),
        'historial sin cambio de estado',
      );
    },
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 200, {
    token: adminToken,
    label: 'dueAt previo a reapertura',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'REALIZADO');
      oldMainDueAt = asString(data.dueAt, 'dueAt previo');
    },
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/reopen`, 201, {
    token: tempCitizenToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'EN_PROCESO');
      assert.equal(data.reopenedCount, 1);
      assert.equal(data.resolvedAt, null);
      const newDueAt = asString(data.dueAt, 'dueAt reabierto');
      assert.ok(
        new Date(newDueAt).getTime() > new Date(oldMainDueAt ?? 0).getTime(),
        'dueAt no fue recalculado',
      );
    },
  });

  // Anulación: desde PENDIENTE y 409 en REALIZADO
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja para anular',
    body: {
      description: `${tokenPart} cancelar: queja para anulacion.`,
      typeId,
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'PENDIENTE');
      cancelId = asString(data.id, 'cancelId');
    },
  });
  await call('POST', `/complaints/${cancelId ?? MISSING_ID}/cancel`, 201, {
    token: adminToken,
    body: { reason: 'FUERA_DE_ALCANCE', note: 'Anulación smoke' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'ANULADA');
      assert.equal(data.cancelReason, 'FUERA_DE_ALCANCE');
      assert.equal(data.cancelNote, 'Anulación smoke');
      assert.notEqual(data.cancelledAt, null);
    },
  });
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/status`, 200, {
    token: seToken,
    label: 'pasar queja principal a REALIZADO antes de cancelar',
    body: { status: 'REALIZADO' },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.status, 'REALIZADO');
    },
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/cancel`, 409, {
    token: adminToken,
    label: 'cancelar queja REALIZADO devuelve 409',
    body: { reason: 'DUPLICADA' },
    check: (res) => expectErrorCode(res, 'CONFLICT'),
  });

  // Duplicado
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja para duplicar',
    body: {
      description: `${tokenPart} duplicar: queja duplicada.`,
      typeId,
    },
    check: (res) => {
      const data = dataRecord(res);
      dupSourceId = asString(data.id, 'dupSourceId');
    },
  });
  await call(
    'POST',
    `/complaints/${dupSourceId ?? MISSING_ID}/duplicate`,
    201,
    {
      token: adminToken,
      body: { duplicateOfId: mainId ?? MISSING_ID },
      check: (res) => {
        const data = dataRecord(res);
        assert.equal(data.status, 'REALIZADO');
        assert.equal(data.duplicateOfId, mainId);
      },
    },
  );

  // Acciones masivas con dos quejas temporales
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja bulk 1',
    body: { description: `${tokenPart} bulk-1: queja masiva.`, typeId },
    check: (res) => {
      bulkId1 = asString(dataRecord(res).id, 'bulkId1');
    },
  });
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja bulk 2',
    body: { description: `${tokenPart} bulk-2: queja masiva.`, typeId },
    check: (res) => {
      bulkId2 = asString(dataRecord(res).id, 'bulkId2');
    },
  });
  await call('POST', '/complaints/bulk-assign', 201, {
    token: adminToken,
    body: {
      ids: [bulkId1 ?? MISSING_ID, bulkId2 ?? MISSING_ID],
      assignedToId: seId ?? MISSING_ID,
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.updated, 2);
      assert.equal(data.skipped, 0);
    },
  });
  await call('POST', '/complaints/bulk-unassign', 201, {
    token: adminToken,
    body: { ids: [bulkId1 ?? MISSING_ID, bulkId2 ?? MISSING_ID] },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.updated, 2);
      assert.equal(data.skipped, 0);
    },
  });
  await call('POST', '/complaints/bulk-delete', 201, {
    token: adminToken,
    body: { ids: [bulkId1 ?? MISSING_ID, bulkId2 ?? MISSING_ID] },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.updated, 2);
      assert.equal(data.skipped, 0);
    },
  });

  // DELETE soft
  await call('POST', '/complaints', 201, {
    token: tempCitizenToken,
    label: 'crear queja para delete soft',
    body: { description: `${tokenPart} borrar: queja para delete.`, typeId },
    check: (res) => {
      deleteId = asString(dataRecord(res).id, 'deleteId');
    },
  });
  await call('DELETE', `/complaints/${deleteId ?? MISSING_ID}`, 200, {
    token: adminToken,
    check: (res) => {
      assert.equal(res.body?.success, true);
    },
  });
  await call('GET', `/complaints/${deleteId ?? MISSING_ID}`, 404, {
    token: adminToken,
    label: 'queja eliminada no visible',
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });

  // Probes de roles
  await call('PATCH', `/complaints/${mainId ?? MISSING_ID}/status`, 403, {
    token: adminToken,
    label: 'ADMIN no cambia estado',
    body: { status: 'PENDIENTE' },
    check: (res) => expectErrorCode(res, 'FORBIDDEN'),
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/responses`, 403, {
    token: adminToken,
    label: 'ADMIN no responde',
    body: { response: 'No permitido' },
    check: (res) => expectErrorCode(res, 'FORBIDDEN'),
  });
  await call('GET', `/complaints/${dupSourceId ?? MISSING_ID}`, 404, {
    token: seToken,
    label: 'SE no asignado GET devuelve 404',
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });
  await call('PATCH', `/complaints/${dupSourceId ?? MISSING_ID}/status`, 404, {
    token: seToken,
    label: 'SE no asignado PATCH status devuelve 404',
    body: { status: 'EN_PROCESO' },
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });
  await call('GET', `/complaints/${mainId ?? MISSING_ID}`, 404, {
    token: seededCitizenToken,
    label: 'CIUDADANO ajeno GET devuelve 404',
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });
  await call('POST', `/complaints/${mainId ?? MISSING_ID}/messages`, 404, {
    token: seededCitizenToken,
    label: 'CIUDADANO ajeno mensaje devuelve 404',
    body: { body: 'Mensaje no permitido' },
    check: (res) => expectErrorCode(res, 'NOT_FOUND'),
  });
  await call('GET', '/auth/me', 401, {
    label: 'anónimo 401',
    check: (res) => expectErrorCode(res, 'INVALID_CREDENTIALS'),
  });
  await call('GET', '/complaints', 401, {
    label: 'anónimo complaints 401',
    check: (res) => expectErrorCode(res, 'INVALID_CREDENTIALS'),
  });
  await call('GET', '/users', 403, {
    token: seToken,
    label: 'SE en ruta admin 403',
    check: (res) => expectErrorCode(res, 'FORBIDDEN'),
  });

  // ------------------------------------------------------------------
  // Notificaciones
  // ------------------------------------------------------------------
  let notificationId: string | undefined;
  await call('GET', '/notifications/unread-count', 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(typeof data.count, 'number');
      assert.ok(asNumber(data.count, 'unread-count') >= 1);
    },
  });
  await call('GET', `/notifications${query({ page: 1, limit: 50 })}`, 200, {
    token: adminToken,
    label: 'listado notificaciones',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(Array.isArray(items));
    },
  });
  await call(
    'GET',
    `/notifications${query({ unread: true, page: 1, limit: 50 })}`,
    200,
    {
      token: adminToken,
      label: 'listado notificaciones unread=true',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.length > 0, 'sin notificaciones no leídas para admin');
        notificationId = asString(items[0].id, 'notificationId');
        assert.ok(items.every((item) => item.read === false));
      },
    },
  );
  await call(
    'PATCH',
    `/notifications/${notificationId ?? MISSING_ID}/read`,
    200,
    {
      token: adminToken,
      check: (res) => {
        const data = dataRecord(res);
        assert.equal(data.id, notificationId);
        assert.equal(data.read, true);
      },
    },
  );
  await call('PATCH', '/notifications/read-all', 200, {
    token: adminToken,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(typeof data.updated, 'number');
    },
  });
  await call('GET', '/notifications/unread-count', 200, {
    token: adminToken,
    label: 'unread-count tras read-all',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.count, 0);
    },
  });

  // ------------------------------------------------------------------
  // Plantillas de respuesta
  // ------------------------------------------------------------------
  await call('GET', '/response-templates', 200, {
    token: seToken,
    label: 'listar plantillas como SE',
    check: (res) => {
      const items = dataItems(res);
      assert.ok(Array.isArray(items));
    },
  });
  await call('POST', '/response-templates', 201, {
    token: adminToken,
    body: {
      title: `Smoke Plantilla ${ts}`,
      body: 'Respuesta de plantilla smoke',
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.title, `Smoke Plantilla ${ts}`);
      assert.equal(data.active, true);
      templateId = asString(data.id, 'templateId');
    },
  });
  await call('PATCH', `/response-templates/${templateId ?? MISSING_ID}`, 200, {
    token: adminToken,
    body: {
      title: `Smoke Plantilla Edit ${ts}`,
      body: 'Cuerpo editado smoke',
      active: false,
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.title, `Smoke Plantilla Edit ${ts}`);
      assert.equal(data.body, 'Cuerpo editado smoke');
      assert.equal(data.active, false);
    },
  });
  await call('DELETE', `/response-templates/${templateId ?? MISSING_ID}`, 200, {
    token: adminToken,
    check: (res) => {
      assert.equal(res.body?.success, true);
    },
  });

  // ------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------
  await call('GET', '/settings', 200, {
    label: 'settings público sin token',
    check: (res) => {
      const data = dataRecord(res);
      const orgName = asString(data.orgName, 'orgName');
      const supportEmail = asString(data.supportEmail, 'supportEmail');
      originalSettings = { orgName, supportEmail };
    },
  });
  await call('PATCH', '/settings', 200, {
    token: adminToken,
    body: {
      orgName: `Smoke Org ${ts}`,
      supportEmail: `smoke.settings.${ts}@quejas.local`,
    },
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.orgName, `Smoke Org ${ts}`);
      assert.equal(data.supportEmail, `smoke.settings.${ts}@quejas.local`);
    },
  });
  await call('GET', '/settings', 200, {
    label: 'settings público refleja cambio',
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.orgName, `Smoke Org ${ts}`);
      assert.equal(data.supportEmail, `smoke.settings.${ts}@quejas.local`);
    },
  });

  // ------------------------------------------------------------------
  // Auditoría
  // ------------------------------------------------------------------
  await call(
    'GET',
    `/audit${query({ action: 'complaint.*', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'auditoría action prefijo*',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.length > 0, 'auditoría sin acciones complaint.*');
        assert.ok(
          items.every(
            (item) =>
              typeof item.action === 'string' &&
              item.action.startsWith('complaint.'),
          ),
        );
      },
    },
  );
  await call(
    'GET',
    `/audit${query({ entityType: 'Complaint', limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'auditoría entityType',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.length > 0, 'auditoría sin entidades Complaint');
        assert.ok(items.every((item) => item.entityType === 'Complaint'));
      },
    },
  );
  await call(
    'GET',
    `/audit${query({ actorId: adminId ?? MISSING_ID, limit: 100 })}`,
    200,
    {
      token: adminToken,
      label: 'auditoría actorId',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(items.length > 0, 'auditoría sin registros del admin');
        assert.ok(
          items.every((item) => asRecord(item.actor).id === adminId),
          'auditoría con actor distinto',
        );
      },
    },
  );
  await call(
    'GET',
    `/audit${query({
      from: new Date(now - 60 * 60 * 1000).toISOString(),
      to: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      limit: 100,
    })}`,
    200,
    {
      token: adminToken,
      label: 'auditoría from/to',
      check: (res) => {
        const items = dataItems(res);
        assert.ok(Array.isArray(items));
      },
    },
  );

  // ------------------------------------------------------------------
  // Logout con sesión fresca del ciudadano temporal
  // ------------------------------------------------------------------
  await call('POST', '/auth/logout', 200, {
    token: tempCitizenToken,
    label: 'logout sesión fresca ciudadano temporal',
    body: { refreshToken: tempCitizenRefresh },
    check: (res) => {
      assert.equal(res.body?.success, true);
      assert.equal(res.body?.message, 'Sesión cerrada');
    },
  });
  await call('POST', '/auth/refresh', 401, {
    label: 'refresh tras logout rechazado',
    body: { refreshToken: tempCitizenRefresh ?? MISSING_ID },
    check: (res) => expectErrorCode(res, 'REFRESH_INVALID'),
  });

  // ------------------------------------------------------------------
  // Cleanup
  // ------------------------------------------------------------------
  for (const [label, id] of [
    ['cleanup queja principal', mainId],
    ['cleanup queja anulada', cancelId],
    ['cleanup queja duplicada', dupSourceId],
  ] as Array<[string, string | undefined]>) {
    if (id !== undefined) {
      await call('DELETE', `/complaints/${id}`, 200, {
        token: adminToken,
        label,
        check: (res) => {
          assert.equal(res.body?.success, true);
        },
      });
    }
  }

  const restoreSettings = originalSettings ?? {
    orgName: 'Línea de Quejas',
    supportEmail: '',
  };
  await call('PATCH', '/settings', 200, {
    token: adminToken,
    label: 'cleanup restaurar settings originales',
    body: restoreSettings,
    check: (res) => {
      const data = dataRecord(res);
      assert.equal(data.orgName, restoreSettings.orgName);
      assert.equal(data.supportEmail, restoreSettings.supportEmail);
    },
  });

  if (tempEmployeeId !== undefined) {
    await call('DELETE', `/users/${tempEmployeeId}`, 200, {
      token: adminToken,
      label: 'cleanup eliminar empleado temporal restaurado',
      check: (res) => {
        assert.equal(res.body?.success, true);
      },
    });
  }
  if (tempCitizenId !== undefined) {
    await call('DELETE', `/users/${tempCitizenId}`, 200, {
      token: adminToken,
      label: 'cleanup eliminar ciudadano temporal',
      check: (res) => {
        assert.equal(res.body?.success, true);
      },
    });
    await call('GET', `/users/${tempCitizenId}`, 404, {
      token: adminToken,
      label: 'cleanup ciudadano temporal oculto',
      check: (res) => expectErrorCode(res, 'NOT_FOUND'),
    });
  }

  printReport();
  const failures = results.filter((result) => !result.ok);
  process.exitCode = failures.length > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(`Smoke script abortado: ${errorMessage(error)}`);
  if (results.length > 0) printReport();
  process.exitCode = 1;
});
