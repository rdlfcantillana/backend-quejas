import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  createResponseTemplate,
  updateResponseTemplate,
} from '@/api/responseTemplates';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';
import { getErrorMessage, getFieldErrors } from '@/lib/apiError';
import {
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  templateInputErrors,
  type TemplateErrors,
} from '@/lib/templates';
import type { ResponseTemplate } from '@/types';

interface TemplateFormModalProps {
  open: boolean;
  template: ResponseTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}

export function TemplateFormModal({
  open,
  template,
  onClose,
  onSaved,
}: TemplateFormModalProps) {
  if (!open) return null;
  return (
    <TemplateFormModalBody
      template={template}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function TemplateFormModalBody({
  template,
  onClose,
  onSaved,
}: {
  template: ResponseTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(template?.title ?? '');
  const [body, setBody] = useState(template?.body ?? '');
  const [active, setActive] = useState(template?.active ?? true);
  const [errors, setErrors] = useState<TemplateErrors>({});
  const [formError, setFormError] = useState('');

  const mutation = useMutation({
    mutationFn: async () => {
      const cleanTitle = title.trim();
      if (template) {
        return updateResponseTemplate(
          template.id,
          { title: cleanTitle, body, active },
          { silentError: true },
        );
      }
      const created = await createResponseTemplate(
        { title: cleanTitle, body },
        { silentError: true },
      );
      if (!active) {
        return updateResponseTemplate(
          created.id,
          { active: false },
          { silentError: true },
        );
      }
      return created;
    },
    onSuccess: () => {
      toast.success(template ? 'Plantilla actualizada' : 'Plantilla creada');
      void queryClient.invalidateQueries({ queryKey: ['response-templates'] });
      onSaved();
      onClose();
    },
    onError: (err) => {
      const fieldErrors: TemplateErrors = {};
      for (const item of getFieldErrors(err)) {
        if (item.field === 'title') fieldErrors.title = item.message;
        if (item.field === 'body') fieldErrors.body = item.message;
      }
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) {
        setFormError(getErrorMessage(err));
      }
    },
  });

  const pending = mutation.isPending;

  const handleClose = () => {
    if (pending) return;
    setErrors({});
    setFormError('');
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const nextErrors = templateInputErrors({ title, body });
    setErrors(nextErrors);
    setFormError('');
    if (nextErrors.title || nextErrors.body) return;
    mutation.mutate();
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title={template ? 'Editar plantilla' : 'Nueva plantilla'}
      description="Las plantillas se pueden insertar al responder una queja."
      icon={<FileText size={18} aria-hidden="true" />}
      iconTone="primary"
      size="lg"
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" form="template-form" isLoading={pending}>
            {template ? 'Guardar cambios' : 'Crear plantilla'}
          </Button>
        </>
      }
    >
      <form id="template-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField label="Título" required error={errors.title}>
          <Input
            type="text"
            maxLength={TEMPLATE_TITLE_MAX}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: '' }));
            }}
            placeholder="Ej. Acuse de recibido"
          />
        </FormField>

        <FormField label="Cuerpo" required error={errors.body}>
          <Textarea
            rows={6}
            maxLength={TEMPLATE_BODY_MAX}
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              setErrors((current) => ({ ...current, body: '' }));
            }}
            placeholder="Texto de la plantilla"
          />
        </FormField>
        <p
          className="text-right text-xs tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {body.length}/{TEMPLATE_BODY_MAX}
        </p>

        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="size-5 cursor-pointer accent-primary"
          />
          Activa
        </label>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3.5 py-3 text-sm font-medium text-destructive-strong"
          >
            <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
