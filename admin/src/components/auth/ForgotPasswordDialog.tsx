import { useId, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/api/auth';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { getErrorMessage } from '@/lib/apiError';
import {
  EMAIL_REGEX,
  PASSWORD_POLICY_MESSAGE,
  isPasswordValid,
} from '@/lib/validation';

type Step = 'email' | 'code';

export interface ForgotPasswordDialogProps {
  open: boolean;
  onClose: () => void;
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
    >
      <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function ForgotPasswordDialog({ open, onClose }: ForgotPasswordDialogProps) {
  const formId = useId();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [codeError, setCodeError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const resetAll = () => {
    setStep('email');
    setEmail('');
    setCode('');
    setNewPassword('');
    setConfirmPassword('');
    setEmailError('');
    setCodeError('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setError('');
  };

  const handleClose = () => {
    if (loading) return;
    resetAll();
    onClose();
  };

  const goBackToEmail = () => {
    setStep('email');
    setCode('');
    setCodeError('');
    setNewPassword('');
    setConfirmPassword('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setError('');
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setEmailError('');

    const cleanEmail = email.trim();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setEmailError('Ingresa un correo electrónico válido');
      return;
    }

    setLoading(true);
    try {
      await authApi.forgotPassword(cleanEmail);
      setEmail(cleanEmail);
      setStep('code');
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (!status || status === 429) {
        setError(getErrorMessage(err));
        return;
      }
      // Cualquier otra respuesta avanza igual: no se revela si el correo existe.
      setEmail(cleanEmail);
      setStep('code');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setCodeError('');
    setNewPasswordError('');
    setConfirmPasswordError('');

    let valid = true;
    if (!/^\d{6}$/.test(code)) {
      setCodeError('Ingresa el código de verificación de 6 dígitos');
      valid = false;
    }
    if (newPassword !== confirmPassword) {
      setConfirmPasswordError('Las contraseñas no coinciden');
      valid = false;
    }
    if (!isPasswordValid(newPassword)) {
      setNewPasswordError(PASSWORD_POLICY_MESSAGE);
      valid = false;
    }
    if (!valid) return;

    setLoading(true);
    try {
      const { resetToken } = await authApi.verifyResetCode({ email, code });
      await authApi.resetPassword({ token: resetToken, newPassword });
      toast.success('Contraseña actualizada. Ya puedes iniciar sesión.');
      resetAll();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const footer =
    step === 'email' ? (
      <>
        <Button variant="secondary" onClick={handleClose} disabled={loading}>
          Cancelar
        </Button>
        <Button type="submit" form={formId} isLoading={loading} disabled={loading}>
          Enviar código
        </Button>
      </>
    ) : (
      <>
        <Button
          variant="secondary"
          onClick={goBackToEmail}
          disabled={loading}
          leftIcon={<ArrowLeft size={15} aria-hidden="true" />}
        >
          Volver
        </Button>
        <Button type="submit" form={formId} isLoading={loading} disabled={loading}>
          Restablecer contraseña
        </Button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Recuperar contraseña"
      description={
        step === 'email'
          ? 'Ingresa tu correo para recibir un código de recuperación.'
          : 'Escribe el código que enviamos a tu correo y define una contraseña nueva.'
      }
      icon={<MailCheck size={18} aria-hidden="true" />}
      size="md"
      footer={footer}
    >
      {step === 'email' && (
        <form id={formId} onSubmit={(event) => void handleEmailSubmit(event)} noValidate className="space-y-4">
          <FormField label="Correo electrónico" required error={emailError}>
            <Input
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="tu@correo.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailError('');
                setError('');
              }}
              error={Boolean(emailError)}
            />
          </FormField>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Te enviaremos un código de 6 dígitos para verificar tu identidad.
          </p>

          {error && <ErrorAlert message={error} />}
        </form>
      )}

      {step === 'code' && (
        <form id={formId} onSubmit={(event) => void handleCodeSubmit(event)} noValidate className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-info/25 bg-info-soft px-3.5 py-3 text-sm leading-relaxed text-info-foreground"
          >
            <MailCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <p>Si el correo está registrado, recibirás un código de recuperación.</p>
          </div>

          <FormField label="Código de verificación" required error={codeError}>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              placeholder="000000"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                setCodeError('');
                setError('');
              }}
              error={Boolean(codeError)}
            />
          </FormField>

          <FormField
            label="Nueva contraseña"
            required
            hint={PASSWORD_POLICY_MESSAGE}
            error={newPasswordError}
          >
            <PasswordInput
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                setNewPasswordError('');
                setError('');
              }}
              error={Boolean(newPasswordError)}
            />
          </FormField>

          <FormField label="Confirmar contraseña" required error={confirmPasswordError}>
            <PasswordInput
              autoComplete="new-password"
              placeholder="Repite la nueva contraseña"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setConfirmPasswordError('');
                setError('');
              }}
              error={Boolean(confirmPasswordError)}
            />
          </FormField>

          {error && <ErrorAlert message={error} />}
        </form>
      )}
    </Modal>
  );
}
