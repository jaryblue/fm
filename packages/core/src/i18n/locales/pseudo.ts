/**
 * 开发期伪本地化生成器（Pseudo-Localization）
 * 自动将文本扩展约 1.8× 并包裹 [...]，用于检测纯 Canvas 2D 爆框与截断问题
 */

export function toPseudoString(input: string): string {
  if (!input) return input;
  const trimmed = input.trim();
  if (!trimmed) return input;
  // 按字符视觉长度估算扩展量（约 +75% ~ +85%）
  const padLen = Math.max(2, Math.ceil(trimmed.length * 0.75));
  const tilde = '~'.repeat(padLen);
  return `[${trimmed}${tilde}]`;
}
