// kind: 'code' | 'limit' | 'network' | 'denied' | 'unknown'
export class StoreError extends Error {
  constructor(kind, message = kind, options) {
    super(message, options)
    this.name = 'StoreError'
    this.kind = kind
  }
}
