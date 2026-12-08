import moire from './moire.js'
import wobbly from './wobbly.js'

// Alternate alphabets preserve the source programs' index ranges and animation.
export const sigils={...moire,label:'Sigils',chars:' ·∙∘○◦╱╲╳┼◇◆◈░▒▓██'}
export const shards={...wobbly,label:'Shards',chars:'◢◣◤◥╱╲╳┼◇◈◆✦·'}
