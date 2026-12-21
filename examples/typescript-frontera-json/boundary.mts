export interface PublicUser { id: string; profile: { displayName: string } }
export interface InternalUser {
  id: string;
  token: string;
  profile: { displayName: string; internalNote: string };
}

// El compilador debe rechazar este literal fresco; no se usa como respuesta.
// @ts-expect-error token no es una propiedad declarada en PublicUser
const direct: PublicUser = { id: '42', token: 'ejemplo', profile: { displayName: 'Ada' } };
void direct;

export function narrow(user: InternalUser): PublicUser { return user; }
export function shallow(user: InternalUser): PublicUser { return { id: user.id, profile: user.profile }; }
export function project(user: InternalUser): PublicUser {
  return { id: user.id, profile: { displayName: user.profile.displayName } };
}
