import { createHash, scryptSync } from 'node:crypto';

export const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
export const password = (value: string, salt: string): Buffer => scryptSync(value, salt, 64);
export const validPassword = (value: string): boolean => value.length >= 12 && value.length <= 256;
