import { z } from 'zod';

export const MIN_AGE = 16; // GDPR art. 8, vârsta consimțământului digital în România (CG9)

export function ageOn(birthDate: Date, today = new Date()): number {
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return age;
}

export const Username = z
  .string()
  .trim()
  .min(3, 'Minimum 3 caractere')
  .max(30)
  .regex(/^[a-zA-Z0-9_.]+$/, 'Doar litere, cifre, „_” și „.”');

export const Password = z
  .string()
  .min(8, 'Parola trebuie să aibă minimum 8 caractere')
  .max(128)
  .regex(/[a-zA-Z]/, 'Parola trebuie să conțină o literă')
  .regex(/[0-9]/, 'Parola trebuie să conțină o cifră');

export const RegisterBody = z.object({
  email: z.email('Adresă de e-mail invalidă').trim().toLowerCase(),
  username: Username,
  displayName: z.string().trim().min(2).max(60),
  password: Password,
  birthDate: z.iso
    .date('Data nașterii trebuie să fie în formatul AAAA-LL-ZZ')
    .transform((s) => new Date(`${s}T00:00:00Z`))
    .refine((d) => ageOn(d) >= MIN_AGE, `Trebuie să ai cel puțin ${MIN_AGE} ani`)
    .refine((d) => ageOn(d) <= 120, 'Data nașterii nu este validă'),
  gdprConsent: z.literal(true, 'Trebuie să accepți politica de confidențialitate'),
});

export const LoginBody = z.object({
  identifier: z.string().trim().min(1, 'Introdu e-mailul sau numele de utilizator'),
  password: z.string().min(1),
});
