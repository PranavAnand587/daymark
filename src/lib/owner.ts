/** Daymark is single-user: only OWNER_EMAIL can sign in or use the API. Plain env read so middleware can use it too. */
export function ownerEmail() {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() ?? "";
}

export function isOwnerEmail(email: string | null | undefined) {
  const owner = ownerEmail();
  return Boolean(owner) && email?.trim().toLowerCase() === owner;
}
