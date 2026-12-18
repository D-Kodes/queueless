import { customAlphabet } from 'nanoid';

const suffix = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 5);

export function slugify(name: string) {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'business'}-${suffix()}`;
}
