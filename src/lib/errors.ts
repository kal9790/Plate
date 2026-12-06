export class LookupError extends Error {
  status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'LookupError'
    this.status = status
  }
}
