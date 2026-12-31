import { useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, KeyRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/auth';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { cn } from '@/lib/cn';
import { getErrorCode, getErrorMessage } from '@/lib/apiError';
import { homePathForRole } from '@/lib/roles';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  getPasswordChecks,
  isPasswordValid,
} from '@/lib/validation';
import { useAuthStore } from '@/stores/auth.store';

export interface ChangePasswordModalProps {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ChangePasswordModal({
  open,
  forced = false,
  onClose,
  onSuccess,
}: ChangePasswordModalProps) {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const checks = getPasswordChecks(newPassword);
  const requirements = [
    { key: 'length', label: `Al menos ${PASSWORD_MIN_LENGTH} caracteres`, ok: checks.length },
    { key: 'upper', label: 'Una mayúscula', ok: checks.upper },
    { key: 'lower', label: 'Una minúscula', ok: checks.lower },
    { key: 'number', label: 'Un número', ok: checks.number },
    { key: 'symbol', label: 'Un símbolo', ok: checks.symbol },
  ];
  const complete = requirements.every((requirement) => requirement.ok);
  const canSubmit =
    !loading &&
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    complete;

  const resetFields = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
  };

  const handleClose = () => {
    if (loading) return;
    resetFields();
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!currentPassword) {
      setError('Ingresa tu contraseña actual.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }
    if (!isPasswordValid(newPassword)) {
      setError(PASSWORD_POLICY_MESSAGE);
      return;
    }

    setLoading(true);
    try {
      const session = await authApi.changePassword({ currentPassword, newPassword });
      setAuth(session.user, session.accessToken);
      resetFields();
      toast.success('Contraseña actualizada correctamente');
      onSuccess?.();

      if (forced) {
        navigate(homePathForRole(session.user.role), { replace: true });
      } else {
        onClose();
      }
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || getErrorCode(err) === 'INVALID_CREDENTIALS') {
        setError('La contraseña actual no es correcta.');
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const formContent = (
    <form
      ref={formRef}
      id={formId}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      className="space-y-4"
    >
      {forced && (
        <div className="flex items-start gap-2.5 rounded-md border border-info/25 bg-info-soft px-3.5 py-3 text-sm leading-relaxed text-info-foreground">
          <KeyRound size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>Usa una contraseña que solo tú conozcas. La necesitarás para iniciar sesión.</p>
        </div>
      )}

      <FormField label="Contraseña actual" required>
        <PasswordInput
          autoComplete="current-password"
          placeholder="Tu contraseña actual"
          value={currentPassword}
          onChange={(event) => {
            setCurrentPassword(event.target.value);
            setError('');
          }}
        />
      </FormField>

      <div>
        <FormField label="Nueva contraseña" required hint={PASSWORD_POLICY_MESSAGE}>
          <PasswordInput
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setError('');
            }}
          />
        </FormField>

        <ul
          className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2"
          aria-label="Requisitos de la nueva contraseña"
        >
          {requirements.map((requirement) => (
            <li
              key={requirement.key}
              className={cn(
                'flex items-center gap-1.5',
                requirement.ok ? 'text-success-foreground' : 'text-muted-foreground',
              )}
            >
              {requirement.ok ? (
                <Check size={13} aria-hidden="true" className="shrink-0" />
              ) : (
                <X size={13} aria-hidden="true" className="shrink-0" />
              )}
              <span>{requirement.label}</span>
              <span className="sr-only">
                {requirement.ok ? ': cumple' : ': pendiente'}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <FormField label="Confirmar nueva contraseña" required>
        <PasswordInput
          autoComplete="new-password"
          placeholder="Repite la nueva contraseña"
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value);
            setError('');
          }}
        />
      </FormField>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
        >
          <X size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );

  const footer = (
    <>
      {!forced && (
        <Button variant="secondary" onClick={handleClose} disabled={loading}>
          Cancelar
        </Button>
      )}
      <Button
        type="submit"
        form={formId}
        isLoading={loading}
        disabled={!canSubmit}
      >
        {loading ? 'Guardando…' : 'Guardar'}
      </Button>
    </>
  );

  if (forced) {
    return (
      <Modal
        open={open}
        onClose={handleClose}
        title="Cambia tu contraseña"
        description="Por seguridad, define una contraseña nueva antes de continuar."
        icon={<KeyRound size={18} aria-hidden="true" />}
        size="sm"
        dismissible={false}
        footerHint={PASSWORD_POLICY_MESSAGE}
        submitOnModifier={() => formRef.current?.requestSubmit()}
        footer={footer}
      >
        {formContent}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Cambiar contraseña"
      description="Necesitas tu contraseña actual para definir una nueva."
      icon={<KeyRound size={18} aria-hidden="true" />}
      size="sm"
      footerHint={PASSWORD_POLICY_MESSAGE}
      submitOnModifier={() => formRef.current?.requestSubmit()}
      footer={footer}
    >
      {formContent}
    </Modal>
  );
}
