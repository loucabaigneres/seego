/** The API's own message when it refuses (role, rate limit…); without an answer, the connection. */
export const saveErrorMessage = (
  { data, message }: { data?: { httpStatus: number } | null; message: string },
  failure: string,
) => (data && data.httpStatus < 500 ? message : `${failure} Vérifie ta connexion et réessaie.`);
