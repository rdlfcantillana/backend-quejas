import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  deleteResponseTemplate,
  listResponseTemplates,
} from '@/api/responseTemplates';
import { TemplateFormModal } from '@/components/templates/TemplateFormModal';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import {
  CardListSkeleton,
  TableSkeleton,
} from '@/components/shared/TableSkeleton';
import { UpdatedAgo } from '@/components/shared/UpdatedAgo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { getErrorMessage } from '@/lib/apiError';
import type { ResponseTemplate } from '@/types';

export function ResponseTemplatesPage() {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ResponseTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResponseTemplate | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['response-templates', 'admin'],
    queryFn: () => listResponseTemplates(true),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      deleteResponseTemplate(id, { silentError: true }),
    onSuccess: () => {
      toast.success('Plantilla eliminada');
      void queryClient.invalidateQueries({ queryKey: ['response-templates'] });
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const templates = templatesQuery.data ?? [];

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (template: ResponseTemplate) => {
    setEditing(template);
    setFormOpen(true);
  };

  const content = templatesQuery.isLoading ? (
    <>
      <TableSkeleton className="hidden md:block" rows={4} columns={4} />
      <CardListSkeleton items={3} className="md:hidden" />
    </>
  ) : templatesQuery.isError ? (
    <ErrorState
      title="No se pudieron cargar las plantillas"
      message="Revisa tu conexión e inténtalo de nuevo."
      onRetry={() => void templatesQuery.refetch()}
    />
  ) : templates.length === 0 ? (
    <EmptyState
      icon={FileText}
      title="No hay plantillas de respuesta"
      description="Crea plantillas reutilizables para agilizar las respuestas a la ciudadanía."
      action={
        <Button onClick={openCreate} leftIcon={<Plus size={16} aria-hidden="true" />}>
          Nueva plantilla
        </Button>
      }
    />
  ) : (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader sticky>
            <TableRow>
              <TableHead>Título</TableHead>
              <TableHead>Extracto</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {templates.map((template) => (
              <TableRow key={template.id}>
                <TableCell className="max-w-[16rem] truncate font-medium" title={template.title}>
                  {template.title}
                </TableCell>
                <TableCell className="max-w-[30rem] whitespace-normal py-2.5">
                  <span className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                    {template.body}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge tone={template.active ? 'success' : 'neutral'}>
                    {template.active ? 'Activa' : 'Inactiva'}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => openEdit(template)}
                      aria-label={`Editar plantilla ${template.title}`}
                      title="Editar"
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleteTarget(template)}
                      aria-label={`Eliminar plantilla ${template.title}`}
                      title="Eliminar"
                      className="text-destructive hover:bg-destructive-soft"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-3 md:hidden">
        {templates.map((template) => (
          <Card key={template.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words text-sm font-semibold text-foreground">
                {template.title}
              </p>
              <Badge tone={template.active ? 'success' : 'neutral'}>
                {template.active ? 'Activa' : 'Inactiva'}
              </Badge>
            </div>
            <p className="mt-2 line-clamp-3 break-words text-sm text-muted-foreground">
              {template.body}
            </p>
            <div className="mt-3 flex items-center justify-end gap-2 border-t border-border pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openEdit(template)}
                aria-label={`Editar plantilla ${template.title}`}
                leftIcon={<Pencil size={15} aria-hidden="true" />}
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleteTarget(template)}
                aria-label={`Eliminar plantilla ${template.title}`}
                className="text-destructive hover:bg-destructive-soft"
                leftIcon={<Trash2 size={15} aria-hidden="true" />}
              >
                Eliminar
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Plantillas de respuesta"
        description="Administra respuestas frecuentes que el equipo puede insertar al atender quejas."
        actions={
          <>
            <UpdatedAgo timestamp={templatesQuery.dataUpdatedAt} className="hidden sm:inline" />
            <Button onClick={openCreate} leftIcon={<Plus size={16} aria-hidden="true" />}>
              Nueva plantilla
            </Button>
          </>
        }
      />

      {content}

      <TemplateFormModal
        open={formOpen}
        template={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => setFormOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar plantilla"
        message={`Se eliminará la plantilla "${deleteTarget?.title ?? ''}". Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        tone="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        onCancel={() => {
          if (deleteMutation.isPending) return;
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
