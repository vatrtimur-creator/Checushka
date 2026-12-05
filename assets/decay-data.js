export const DECAY_MATERIALS = [
  {id:'twig', label:['Ветки','Twig'], maxHp:10, fullHours:1},
  {id:'wood', label:['Дерево','Wood'], maxHp:250, fullHours:3},
  {id:'stone', label:['Камень','Stone'], maxHp:500, fullHours:5},
  {id:'sheet-metal', label:['Листовой металл','Sheet Metal'], maxHp:1000, fullHours:8},
  {id:'armored', label:['Бронированный / HQM','Armoured / HQM'], maxHp:2000, fullHours:12}
];

export function calculateDecay(material, currentHp, scale = 1) {
  if (!material || !Number.isFinite(currentHp) || !Number.isFinite(scale) || scale <= 0) return null;
  const hp = Math.min(material.maxHp, Math.max(0, currentHp));
  const hours = material.fullHours * (hp / material.maxHp) / scale;
  return {hp, hours, maxHp:material.maxHp, fullHours:material.fullHours / scale, damagePerHour:material.maxHp / (material.fullHours / scale)};
}
