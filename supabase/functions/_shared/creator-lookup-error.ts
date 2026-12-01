export type CreatorLookupErrorCode =
  | "not_found"
  | "incomplete"
  | "invalid_response"
  | "unavailable";

export class CreatorLookupError extends Error {
  constructor(readonly code: CreatorLookupErrorCode, message: string) {
    super(message);
    this.name = "CreatorLookupError";
  }
}
