// Side-on mouth diagrams, facing left. Gold is the tongue: the part you move.
const T = {
  th:       { tongue: 'M104 156 C84 142 74 126 62 114 C58 108 66 105 76 110 C98 114 120 104 146 112 C172 120 184 142 182 166 L172 196 L122 180 Z', air: [[50, 108], [46, 114]], cap: 'Tongue tip between the teeth' },
  ridge:    { tongue: 'M108 158 C92 142 84 116 87 98 C90 91 98 93 101 102 C108 116 126 114 146 116 C172 120 184 142 182 166 L172 196 L122 180 Z', dot: [89, 95], cap: 'Tongue tip touches the ridge' },
  hiss:     { tongue: 'M106 158 C90 144 84 122 90 107 C95 100 104 102 112 104 C128 106 142 108 154 114 C174 122 184 142 182 166 L172 196 L122 180 Z', air: [[52, 110], [48, 116]], cap: 'A narrow gap for the air' },
  ee:       { tongue: 'M106 158 C90 146 84 128 92 114 C98 96 112 84 130 83 C156 84 176 116 182 160 L172 196 L122 180 Z', ghost: 'M92 124 C102 106 120 99 136 100 C158 103 174 126 182 160', cap: 'Solid: sheep. Dashed: ship' },
  open:     { tongue: 'M112 170 C96 160 88 148 95 141 C108 134 128 140 146 136 C170 132 184 148 182 170 L172 198 L126 188 Z', jaw: 16, cap: 'Jaw drops, tongue lies low' },
  er:       { tongue: 'M106 160 C92 148 86 136 94 128 C104 114 124 107 140 109 C166 113 182 138 182 164 L172 196 L122 180 Z', jaw: 4, cap: 'Tongue floats in the middle' },
  lipteeth: { tongue: 'M106 160 C92 148 88 138 96 132 C108 122 126 118 142 119 C166 122 182 142 182 166 L172 196 L122 180 Z', lip: 'bite', air: [[48, 106], [44, 111]], cap: 'Top teeth rest on the bottom lip' },
  round:    { tongue: 'M112 162 C98 152 94 142 104 135 C120 126 132 98 154 91 C174 90 184 130 182 166 L172 196 L122 182 Z', lip: 'round', cap: 'Lips round, tongue pulled back' },
  back:     { tongue: 'M112 162 C96 152 92 140 102 133 C120 124 134 92 156 83 C176 84 184 130 182 166 L172 196 L122 182 Z', dot: [158, 83], cap: 'Back of the tongue lifts and touches' },
  sh:       { tongue: 'M106 158 C92 146 90 122 101 108 C108 96 120 91 134 92 C158 97 178 124 182 162 L172 196 L122 180 Z', lip: 'round', air: [[42, 108], [38, 114]], cap: 'Lips forward, wide gap for the air' },
};
export const MOUTHS = Object.entries(T).map(([id, m]) => [id, m.cap]);
export function mouth(id) {
  const m = T[id]; if (!m) return '';
  const j = m.jaw || 0, r = m.lip === 'round' ? -11 : 0, bite = m.lip === 'bite';
  const low = bite ? 'M94 140 C78 142 66 134 66 122 C67 111 78 107 84 111 C90 118 88 128 98 134 Z'
    : `M80 ${138 + j} C70 ${141 + j} ${61 + r} ${138 + j} ${60 + r} ${128 + j} C${61 + r} ${119 + j} ${71 + r / 2} ${117 + j} 77 ${121 + j} C79 ${126 + j} 80 ${132 + j} 80 ${138 + j} Z`;
  return `<figure class="mouth"><svg viewBox="20 8 200 198" role="img" aria-label="${m.cap}">
  <path fill="#CFE5FF" d="M212 8 H92 C78 22 74 34 72 46 C62 58 48 68 40 78 C38 86 48 88 58 88 L${64 + r} 96 L66 ${132 + j} L${68} ${144 + j} C60 ${154 + j} 60 ${172 + j / 2} 74 ${182 + j / 3} C92 192 116 194 126 206 H212 Z"/>
  <path fill="#0B2A5B" d="M74 104 L84 88 C100 74 122 66 142 68 C166 70 180 84 188 100 L196 206 H128 C120 188 104 178 96 ${166 + j / 2} C88 ${156 + j / 2} 84 ${140 + j} 78 ${132 + j} L62 ${118 + j / 2} Z"/>
  <path fill="#CFE5FF" d="M150 60 C172 64 182 84 180 106 C178 116 170 114 169 104 C168 88 158 76 144 70 Z"/>
  <path fill="#D4A84B" d="${m.tongue}"/>
  ${m.ghost ? `<path fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="5 5" d="${m.ghost}"/>` : ''}
  <path fill="#fff" stroke="#0B2A5B" stroke-width="1.2" d="M73 88 L85 86 C86 96 82 104 77 108 C73 104 72 96 73 88 Z"/>
  <path fill="#6FAEEF" d="M72 84 C${60 + r} 86 ${55 + r} 94 ${58 + r} 101 C${62 + r} 107 ${70 + r / 2} 106 74 101 Z"/>
  <path fill="#6FAEEF" d="${low}"/>
  <path fill="#fff" stroke="#0B2A5B" stroke-width="1.2" d="M77 ${120 + j} C82 ${124 + j} 87 ${132 + j} 87 ${142 + j} L76 ${142 + j} C74 ${134 + j} 74 ${126 + j} 77 ${120 + j} Z"/>
  ${(m.air || []).map(([x, y]) => `<path fill="none" stroke="#2F6FB5" stroke-width="2.5" stroke-linecap="round" d="M${x} ${y} q-6 -4 -10 1 t-10 1"/>`).join('')}
  ${m.dot ? `<circle cx="${m.dot[0]}" cy="${m.dot[1]}" r="7" fill="none" stroke="#fff" stroke-width="2.5"/>` : ''}
  </svg><figcaption>${m.cap}</figcaption></figure>`;
}
