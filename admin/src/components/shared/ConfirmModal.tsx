import type { ReactNode } from 'react';
import { Info, TriangleAlert } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  tone?: 'danger' | 'primary';
  error?: ReactNode;
  children?: ReactNode;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Eliminar',
  onConfirm,
  onCancel,
  loading,
  tone = 'danger',
  error,
  children,
}: ConfirmModalProps) {
  const destructive = tone === 'danger';

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      icon={destructive ? <TriangleAlert size={18} /> : <Info size={18} />}
      iconTone={destructive ? 'danger' : 'info'}
      footerHint={destructive ? 'Confirma solo si estás seguro.' : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            Cancelar
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            onClick={onConfirm}
            isLoading={loading}
          >
            {loading ? 'Procesando…' : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-body-md leading-relaxed text-muted-foreground">{message}</p>
      {children}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm text-destructive-strong"
        >
          {error}
        </div>
      )}
    </Modal>
  );
}
