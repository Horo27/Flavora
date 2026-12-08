import { z } from 'zod';
import { Password, Username } from '../auth/schemas.js';

export const UpdateProfileBody = z
  .object({
    username: Username,
    displayName: z.string().trim().min(2).max(60),
    bio: z.string().trim().max(500).nullable(),
  })
  .partial();

export const DeleteAccountBody = z.object({
  password: z.string().min(1, 'Confirmă cu parola'),
});

export const ChangePasswordBody = z.object({
  currentPassword: z.string().min(1),
  newPassword: Password,
});
