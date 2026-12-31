export const TEMPLATE_TITLE_MIN = 2;
export const TEMPLATE_TITLE_MAX = 80;
export const TEMPLATE_BODY_MIN = 1;
export const TEMPLATE_BODY_MAX = 2000;

export interface TemplateInput {
  title: string;
  body: string;
}

export interface TemplateErrors {
  title?: string;
  body?: string;
}

export function templateInputErrors(input: TemplateInput): TemplateErrors {
  const errors: TemplateErrors = {};
  const title = input.title.trim();
  if (title.length < TEMPLATE_TITLE_MIN || title.length > TEMPLATE_TITLE_MAX) {
    errors.title = `El título debe tener entre ${TEMPLATE_TITLE_MIN} y ${TEMPLATE_TITLE_MAX} caracteres`;
  }
  const trimmedBody = input.body.trim();
  if (trimmedBody.length < TEMPLATE_BODY_MIN) {
    errors.body = 'Escribe el cuerpo de la plantilla';
  } else if (input.body.length > TEMPLATE_BODY_MAX) {
    errors.body = `El cuerpo no puede superar ${TEMPLATE_BODY_MAX} caracteres`;
  }
  return errors;
}
