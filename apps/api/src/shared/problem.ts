export class Problem extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: unknown,
  ) {
    super(message);
  }
}
