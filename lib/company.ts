/**
 * Dados da empresa dona do Helivo, usados na privacidade e nos termos.
 * Preencha no .env.local quando a empresa estiver aberta:
 *   NEXT_PUBLIC_COMPANY_NAME, NEXT_PUBLIC_COMPANY_CNPJ, NEXT_PUBLIC_COMPANY_EMAIL
 */
export const COMPANY = {
  name: process.env.NEXT_PUBLIC_COMPANY_NAME?.trim() || "",
  cnpj: process.env.NEXT_PUBLIC_COMPANY_CNPJ?.trim() || "",
  email: process.env.NEXT_PUBLIC_COMPANY_EMAIL?.trim() || "",
};

export const COMPANY_READY = Boolean(COMPANY.name && COMPANY.cnpj && COMPANY.email);

/** Data da última revisão dos textos. Mude sempre que alterar o conteúdo. */
export const LEGAL_UPDATED = "25 de dezembro de 2026";
