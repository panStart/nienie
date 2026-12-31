import { groups } from '../groups.js'
export function mount(i) {
  switch (groups[i]) {
    case 'soft':
      return import('./soft.js')
    case 'fresh':
      return import('./fresh.js')
    case 'snack':
      return import('./snack.js')
    case 'summer':
      return import('./summer.js')
    case 'bistro':
      return import('./bistro.js')
    default:
      return Promise.resolve()
  }
}
