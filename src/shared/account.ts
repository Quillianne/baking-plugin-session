/** Bots all have the same identifier, with no number. */
export function accountOf(id: string): string | null {
  const [platform, uid] = id.split("|");
  return platform && uid && !/^0*$/.test(uid) ? id : null;
}
