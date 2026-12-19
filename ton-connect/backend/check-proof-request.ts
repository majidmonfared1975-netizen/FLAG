import { z } from 'zod';

export const CheckProofRequest = z.object({
  address: z.string().min(1).max(128),
  network: z.string().regex(/^-?\\d{1,12}$/),
  public_key: z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
  proof: z.object({
    timestamp: z.coerce.number().int().nonnegative(),
    domain: z.object({
      lengthBytes: z.number().int().nonnegative().max(128),
      value: z.string().min(1).max(128)
    }),
    payload: z.string().min(1).max(128),
    signature: z.string().min(1).max(256),
    state_init: z.string().min(1).max(16384)
  })
});
export type CheckProofRequestDto = z.infer<typeof CheckProofRequest>;
