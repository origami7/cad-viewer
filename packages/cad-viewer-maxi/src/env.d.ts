/// <reference types="vite/client" />

declare module 'stats.js' {
  export default class Stats {
    constructor()
    showPanel(id: number): void
    begin(): void
    end(): void
    update(): void
    readonly dom: HTMLElement
    readonly panels: Stats.Panel[]
  }

  namespace Stats {
    interface Panel {
      readonly id: string
      readonly dom: HTMLElement
    }
  }
}
