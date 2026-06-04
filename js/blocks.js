export const BLOCKS = {
  grass: {
    topColor:0x5D8A3C, color:0x8B7355, label:'Grass', emoji:'🌿',
    textures: { top: 'grass_block_top', bottom: 'dirt', side: 'grass_block_side' }
  },
  dirt:  {
    color:0x9B7554, label:'Dirt', emoji:'🟫',
    textures: { all: 'dirt' }
  },
  stone: {
    color:0x888888, label:'Stone', emoji:'🪨',
    textures: { all: 'stone' }
  },
  wood:  {
    color:0x9C6B3C, label:'Wood', emoji:'🪵',
    textures: { top: 'oak_log_top', bottom: 'oak_log_top', side: 'oak_log' }
  },
  leaves:{
    color:0x3A8A2B, transparent:true, label:'Leaves', emoji:'🍃',
    textures: { all: 'oak_leaves' }
  },
  sand:  {
    color:0xD4B96A, label:'Sand', emoji:'🏖️',
    textures: { all: 'sand' }
  },
  planks:{
    color:0xC49A3C, label:'Planks', emoji:'🔨',
    textures: { all: 'oak_planks' }
  },
  cobblestone: {
    color:0x888888, label:'Cobblestone', emoji:'🧱',
    textures: { all: 'cobblestone' }
  },
  glass: {
    color:0xADD8E6, transparent:true, label:'Glass', emoji:'🪟',
    textures: { all: 'glass' }
  },
};

export const HOTBAR = ['grass','dirt','stone','wood','leaves','sand','planks','cobblestone','glass'];
