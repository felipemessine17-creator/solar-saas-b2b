/** Conferência de nome e telefone, usada na tela e no servidor. */

/** DDDs em uso no Brasil. */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31,
  32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73,
  74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92,
  93, 94, 95, 96, 97, 98, 99,
]);

/** Só letras (com acento), espaço, apóstrofo, ponto e hífen, com 2 letras ou mais. */
export function isValidName(name: string): boolean {
  const clean = name.trim();
  return /^[\p{L}\p{M}\s.'’-]+$/u.test(clean) && (clean.match(/\p{L}/gu) ?? []).length >= 2;
}

/** Celular (9 dígitos) ou fixo (8 dígitos), com DDD real. Aceita o 55 na frente. */
export function isValidPhoneBR(phone: string): boolean {
  let digits = phone.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return false;
  if (!DDDS.has(Number(digits.slice(0, 2)))) return false;

  const number = digits.slice(2);
  if (number.length === 9 ? number[0] !== "9" : !/^[2-9]/.test(number)) return false;
  return !/^(\d)\1+$/.test(number); // 99999-9999, 2222-2222...
}
